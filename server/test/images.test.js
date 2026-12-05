import { test, describe, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import sharp from 'sharp';
import { createFakeSupabase } from './support/fakeSupabase.js';
import { reencodeImage } from '../src/utils/images.js';

// XSS hardening: description images are re-encoded like logos, so only the
// pixels of an upload are ever stored.

const SCRIPT = '<script>alert(1)</script>';
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

// A valid PNG with a script appended after its end: browsers show the image,
// but the same file also contains HTML.
async function polyglotPng() {
  const png = await sharp({ create: { width: 8, height: 8, channels: 3, background: 'blue' } })
    .png()
    .toBuffer();
  return Buffer.concat([png, Buffer.from(SCRIPT)]);
}

// A sideways phone photo: 40x20 pixels, EXIF says "rotate 90°", plus private EXIF text.
function sidewaysJpegWithExif() {
  return sharp({ create: { width: 40, height: 20, channels: 3, background: 'red' } })
    .jpeg()
    .withExif({ IFD0: { Copyright: 'SECRET-LOCATION' } })
    .withMetadata({ orientation: 6 })
    .toBuffer();
}

describe('reencodeImage', () => {
  test('drops a script appended to a PNG and stays a PNG', async () => {
    const input = await polyglotPng();
    assert.ok(input.includes(SCRIPT));

    const output = await reencodeImage(input, 'png');

    assert.ok(!output.includes(SCRIPT));
    assert.equal((await sharp(output).metadata()).format, 'png');
  });

  test('drops EXIF metadata from a JPEG and keeps the photo upright', async () => {
    const input = await sidewaysJpegWithExif();
    assert.ok(input.includes('SECRET-LOCATION'));

    const output = await reencodeImage(input, 'jpg');
    const meta = await sharp(output).metadata();

    assert.ok(!output.includes('SECRET-LOCATION'));
    assert.equal(meta.format, 'jpeg');
    assert.equal(meta.exif, undefined);
    assert.equal(meta.orientation, undefined);
    assert.deepEqual([meta.width, meta.height], [20, 40], 'rotated into its upright shape');
  });

  test('throws for a file with an image signature that is not a real image', async () => {
    const fake = Buffer.concat([PNG_SIGNATURE, Buffer.from(SCRIPT)]);
    await assert.rejects(reencodeImage(fake, 'png'));
  });
});

// ---------- POST /api/clubs/description/images ----------

process.env.SUPABASE_URL = 'http://127.0.0.1:9';
process.env.SUPABASE_SERVICE_KEY = 'test';
const { setSupabaseForTests } = await import('../src/services/supabase.js');
const { default: app } = await import('../src/app.js');

describe('description image upload', () => {
  let server;
  let baseUrl;
  let fake;
  let cookie;

  before(async () => {
    server = app.listen(0);
    await once(server, 'listening');
    baseUrl = `http://127.0.0.1:${server.address().port}`;
  });

  after(() => {
    server.closeAllConnections();
    server.close();
  });

  beforeEach(() => {
    fake = createFakeSupabase();
    setSupabaseForTests({ admin: fake.admin, authClient: fake.createAuthClient });
    const session = fake.startSession(fake.addUser({ email: 'club@ucla.edu', ownsClub: true }));
    cookie = `ct_access=${session.accessToken}; ct_refresh=${session.refreshToken}`;
  });

  function upload(files) {
    const form = new FormData();
    for (const { name, bytes, type } of files) {
      form.append('images', new Blob([bytes], { type }), name);
    }
    return fetch(`${baseUrl}/api/clubs/description/images`, {
      method: 'POST',
      headers: { Cookie: cookie },
      body: form,
    });
  }

  test('stores a re-encoded copy, never the uploaded bytes', async () => {
    const res = await upload([{ name: 'poster.png', bytes: await polyglotPng(), type: 'image/png' }]);

    assert.equal(res.status, 201);
    assert.equal(fake.uploads.length, 1);
    const [stored] = fake.uploads;
    assert.equal(stored.bucket, 'club-drafts');
    assert.match(stored.path, /\.png$/);
    assert.equal(stored.options.contentType, 'image/png');
    assert.ok(!stored.body.includes(SCRIPT), 'the appended script must not be stored');
    assert.equal((await sharp(stored.body).metadata()).format, 'png');
  });

  test('a fake image is rejected with the usual message and nothing is stored', async () => {
    const res = await upload([
      { name: 'ok.png', bytes: await polyglotPng(), type: 'image/png' },
      { name: 'fake.png', bytes: Buffer.concat([PNG_SIGNATURE, Buffer.from(SCRIPT)]), type: 'image/png' },
    ]);

    assert.equal(res.status, 400);
    assert.deepEqual(await res.json(), { error: 'fake.png: Only valid JPG and PNG images are allowed.' });
    assert.equal(fake.uploads.length, 0, 'every file is checked before any is uploaded');
  });

  test('files over 5 MB are still rejected', async () => {
    const big = Buffer.concat([PNG_SIGNATURE, Buffer.alloc(5 * 1024 * 1024)]);
    const res = await upload([{ name: 'big.png', bytes: big, type: 'image/png' }]);

    assert.equal(res.status, 400);
    assert.deepEqual(await res.json(), { error: 'Each image must be 5 MB or smaller.' });
    assert.equal(fake.uploads.length, 0);
  });
});
