import express from 'express';
import crypto from 'node:crypto';
import { supabase } from '../services/supabase.js';
import { uploadImages } from '../middleware/upload.js';

import { requireAuth } from '../middleware/requireAuth.js';
import { authenticate, hasSessionCookie } from '../services/session.js';
import { validateLink } from '../utils/links.js';
import { parseLogo, detectImageType, squareLogo } from '../middleware/uploadLogo.js';
import { isClubAccount } from '../controllers/auth.js';
import { validateApplication } from '../utils/application.js';
import { parseCategoryIds, validateClubCategories, rankClubs } from '../utils/categories.js';
import { reencodeImage } from '../utils/images.js';

const router = express.Router();
const MAX_DESCRIPTION_LENGTH = 2000;

router.post('/signup', async (req, res) => {
    const { name, email, password} = req.body;
    const trimmedName = name?.trim();
    if (!trimmedName) {
        return res.status(400).json({ error: 'Club name is required.' });
    }

    const safeName = trimmedName.replace(/[\\%_]/g, '\\$&');

    const { data: existingClub, error: lookupError } = await supabase.from('clubs').select('id').ilike('name', safeName).maybeSingle();
    if (lookupError) {
        return res.status(500).json({ error: lookupError.message });
    }
    if (existingClub) {
        return res.status(409).json({ error: 'A club with that name already exists.' });
    }

    const { data: authData, error: authError } = await supabase.auth.signUp({ email, password });
    if (authError) {
        return res.status(400).json({ error: authError.message });
    }
    
    const ownerId = authData.user.id;
    
    const { error: insertError } = await supabase.from('clubs').insert({ owner_id: ownerId, name: trimmedName });
    if (insertError) {
        if (insertError.message.includes('clubs_name_unique')) {
            return res.status(409).json({ error: 'A club with that name already exists.' });
        }
        return res.status(500).json({ error: insertError.message });
    }
    res.status(201).json({ message: "Check your email to verify your account." });
});


async function getAuthenticatedClub(req, res) {
  if (!hasSessionCookie(req)) {
    res.status(401).json({ error: 'Login required.' });
    return null;
  }

  const user = await authenticate(req, res);
  if (!user) {
    res.status(401).json({ error: 'Invalid login session.'});
    return null;
  }

  const { data: club, error: clubError } = await supabase
    .from('clubs')
    .select('*')
    .eq('owner_id', user.id)
    .maybeSingle();

  if (clubError) {
    res.status(500).json({ error: clubError.message });
    return null;
  }

  if (!club) {
    res.status(403).json({ error: 'Club account required.' });
    return null;
  }

  return club;
}

router.put('/description/draft', async (req, res) => {
  try {
    const club = await getAuthenticatedClub(req, res);
    if (!club) return;

    const { description, images } = req.body;

    if (typeof description !== 'string') {
      return res.status(400).json({
        error: 'Description must be text.',
      });
    }

    if (description.length > MAX_DESCRIPTION_LENGTH) {
      return res.status(400).json({
        error: `Description must be ${MAX_DESCRIPTION_LENGTH} characters or fewer.`,
      });
    }

    if (images !== undefined) {
      if (
    	!Array.isArray(images) ||
        images.length > 10 ||
	!images.every(
	  (path) =>
	    typeof path === 'string' &&
	    path.startsWith(`${club.id}/`) &&
	    /^[a-f0-9-]+\/[a-f0-9-]+\.(jpg|png)$/.test(path)
        )
      ) {
      return res.status(400).json({
        error: 'Invalid image paths.',
      });
    }

    for (const path of images) {
      const filename = path.slice(`${club.id}/`.length);

      const { data, error } = await supabase.storage
        .from('club-drafts')
        .info(`${club.id}/${filename}`);

      if (error || !data) {
        return res.status(400).json({
          error: 'One or more draft images do not exist.',
        });
      }
   }
}


    const { data, error } = await supabase
      .from('clubs')
      .update({
  	draft_description: description,
  	...(images !== undefined ? { draft_images: images } : {}),
	})
      .eq('id', club.id)
      .select('id, draft_description, draft_images')
      .single();

    if (error) {
      return res.status(500).json({ error: error.message });
    }

    await removeUnusedDraftImages(club.id, data.draft_images || []);

    res.json({
      message: 'Draft saved successfully.',
      club: data,
    });
  } catch (error) {
    res.status(500).json({ error: 'Could not save draft.' });
  }
});

router.post('/description/publish', async (req, res) => {
  const uploadedPaths = [];
  let databaseUpdated = false;

  try {
    const club = await getAuthenticatedClub(req, res);
    if (!club) return;

    if (club.draft_description.length > MAX_DESCRIPTION_LENGTH) {
      return res.status(400).json({
        error: `Description must be ${MAX_DESCRIPTION_LENGTH} characters or fewer.`,
      });
    }

    const oldPublishedPaths = (club.published_images || [])
      .map((url) => getPublishedImagePath(url, club.id))
      .filter(Boolean);

    const publishedImages = [];

    for (const draftPath of club.draft_images || []) {
      const { data: image, error: downloadError } =
        await supabase.storage
          .from(DRAFT_BUCKET)
          .download(draftPath);

      if (downloadError) throw downloadError;

      const extension = draftPath.endsWith('.png')
        ? 'png'
        : 'jpg';

      const contentType = extension === 'png'
        ? 'image/png'
        : 'image/jpeg';

      const publishedPath =
        `${club.id}/${crypto.randomUUID()}.${extension}`;

      const { error: uploadError } =
        await supabase.storage
          .from(PUBLISHED_BUCKET)
          .upload(publishedPath, image, {
            contentType,
            upsert: false,
          });

      if (uploadError) throw uploadError;

      uploadedPaths.push(publishedPath);

      const { data: publicData } = supabase.storage
        .from(PUBLISHED_BUCKET)
        .getPublicUrl(publishedPath);

      publishedImages.push(publicData.publicUrl);
    }

    const { data, error } = await supabase
      .from('clubs')
      .update({
        published_description: club.draft_description,
        published_images: publishedImages,
      })
      .eq('id', club.id)
      .select('id, published_description, published_images')
      .single();

    if (error) throw error;

    databaseUpdated = true;

    const obsoletePaths = oldPublishedPaths.filter(
      (path) => !uploadedPaths.includes(path)
    );

    if (obsoletePaths.length > 0) {
      try {
        const { error: cleanupError } = await supabase.storage
          .from(PUBLISHED_BUCKET)
          .remove(obsoletePaths);

        if (cleanupError) {
          console.error(
            'Old published image cleanup failed:',
            cleanupError.message
          );
        }
      } catch (cleanupError) {
        console.error(
          'Old published image cleanup failed:',
          cleanupError.message
        );
      }
    }

    return res.json({
      message: 'Description published successfully.',
      club: data,
    });
  } catch (error) {
    if (!databaseUpdated && uploadedPaths.length > 0) {
      await supabase.storage
        .from(PUBLISHED_BUCKET)
        .remove(uploadedPaths);
    }

    console.error('Publish failed:', error.message);

    return res.status(500).json({
      error: 'Could not publish description.',
    });
  }
});

router.get('/description', async (req, res) => {
  try {
    const club = await getAuthenticatedClub(req, res);
    if (!club) return;

    res.json({
      id: club.id,
      name: club.name,
      draft_description: club.draft_description,
      published_description: club.published_description,
      draft_images: club.draft_images,
      published_images: club.published_images,
    });
  } catch (error) {
    res.status(500).json({
      error: 'Could not load club description.',
    });
  }
});


const DRAFT_BUCKET = 'club-drafts';
const PUBLISHED_BUCKET = 'club-images';

async function removeUnusedDraftImages(clubId, keptPaths) {
  const {data: files, error } = await supabase.storage.from(DRAFT_BUCKET).list(clubId, { limit: 1000 });
  if (error) {
    console.error('Could not list draft images:', error.message);
    return;
  }

  const unused = files.map((file) => `${clubId}/${file.name}`).filter((path) => !keptPaths.includes(path));
  if (unused.length === 0) return;

  const { error: removeError } = await supabase.storage.from(DRAFT_BUCKET).remove(unused);
  if (removeError) {
    console.error('Could not delete unused draft images: ', removeError.message);
    return;
  }
}

function getPublishedImagePath(url, clubId) {
  if (typeof url !== 'string') return null;

  const { data } = supabase.storage
    .from(PUBLISHED_BUCKET)
    .getPublicUrl(`${clubId}/`);

  const prefix = data.publicUrl;

  if (!url.startsWith(prefix)) return null;

  const filename = url.slice(prefix.length);

  if (!/^[a-f0-9-]+\.(jpg|png)$/.test(filename)) {
    return null;
  }

  return `${clubId}/${filename}`;
}

router.get('/description/images', async (req, res) => {
  try {
    const club = await getAuthenticatedClub(req, res);
    if (!club) return;

    const paths = club.draft_images || [];

    if (paths.length === 0) {
      return res.json({ images: [] });
    }

    const { data, error } = await supabase.storage
      .from(DRAFT_BUCKET)
      .createSignedUrls(paths, 3600);

    if (error) throw error;

    return res.json({
      images: data.map((image) => ({
        path: image.path,
        url: image.signedUrl,
      })),
    });
  } catch (error) {
    return res.status(500).json({
      error: 'Could not load draft images.',
    });
  }
});

function detectDescriptionImageType(buffer) {
  if (
    buffer.length >= 3 &&
    buffer[0] === 0xff &&
    buffer[1] === 0xd8 &&
    buffer[2] === 0xff
  ) {
    return { mime: 'image/jpeg', extension: 'jpg' };
  }

  const pngSignature = [
    0x89, 0x50, 0x4e, 0x47,
    0x0d, 0x0a, 0x1a, 0x0a,
  ];

  if (
    buffer.length >= 8 &&
    pngSignature.every((byte, i) => buffer[i] === byte)
  ) {
    return { mime: 'image/png', extension: 'png' };
  }

  return null;
}

router.post('/description/images', async (req, res) => {
  try {
    const club = await getAuthenticatedClub(req, res);
    if (!club) return;

    uploadImages(req, res, async (uploadError) => {
      if (uploadError) {
        return res.status(400).json({
          error: uploadError.code === 'LIMIT_FILE_SIZE'
            ? 'Each image must be 5 MB or smaller.'
            : uploadError.message,
        });
      }

      const files = req.files || [];

      if (files.length === 0) {
        return res.status(400).json({
          error: 'Please select at least one image.',
        });
      }

      const uploadedPaths = [];

      try {
        // Check and re-encode every file before uploading any of them.
        const validated = [];
        for (const file of files) {
          const invalid = new Error(
            `${file.originalname}: Only valid JPG and PNG images are allowed.`
          );
          const detected = detectDescriptionImageType(file.buffer);

          if (!detected) throw invalid;

          // Upload a fresh copy made from the pixels only, never the original bytes.
          let buffer;
          try {
            buffer = await reencodeImage(file.buffer, detected.extension);
          } catch {
            throw invalid; // right signature, but not a readable image
          }

          validated.push({ buffer, detected });
        }

        for (const { buffer, detected } of validated) {
          const path =
            `${club.id}/${crypto.randomUUID()}.${detected.extension}`;

          const { error } = await supabase.storage
            .from(DRAFT_BUCKET)
            .upload(path, buffer, {
              contentType: detected.mime,
              upsert: false,
            });

          if (error) throw error;

          uploadedPaths.push(path);
        }

        return res.status(201).json({
          message: 'Images uploaded successfully.',
          paths: uploadedPaths,
        });
      } catch (error) {
        if (uploadedPaths.length > 0) {
          await supabase.storage
            .from(DRAFT_BUCKET)
            .remove(uploadedPaths);
        }

        return res.status(400).json({
          error: error.message || 'Image upload failed.',
        });
      }
    });
  } catch (error) {
    return res.status(500).json({
      error: 'Could not upload images.',
    });
  }
});


// Students only ever see the published version of a club's info (see MH8),
// so drafts are never selected here.
const PUBLIC_FIELDS = `
  id,
  name,
  description:published_description,
  images:published_images,
  application_url,
  application_status,
  status_reason,
  logo_url
`;

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Escape LIKE wildcards so a search for "100%" matches the literal text.
function likePattern(keyword) {
  return `%${keyword.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
}

// SH6: logos in Supabase Storage bucket
const LOGO_BUCKET = 'club-logos';
const MIME_TYPES = { png: 'image/png', jpg: 'image/jpeg' };

// Turn a logo's public URL back into its path inside the bucket (needed to delete it).
// Returns null for anything that isn't one of our Storage URLs.
function logoPathFromUrl(url) {
  const marker = `/storage/v1/object/public/${LOGO_BUCKET}/`;
  const i = url ? url.indexOf(marker) : -1;
  return i === -1 ? null : url.slice(i + marker.length);
}

// MH3: GET /api/clubs?q=keyword
// Returns clubs whose name or published description contains the keyword
// (case-insensitive). With no keyword, returns every club.
router.get('/', async (req, res) => {
  const keyword = typeof req.query.q === 'string' ? req.query.q.trim() : '';

  let clubs;
  if (!keyword) {
    const { data, error } = await supabase.from('clubs').select(PUBLIC_FIELDS);

    if (error) return res.status(500).json({ error: error.message });
    clubs = data;
  } else {
    // Two simple queries instead of one .or() filter, so user input never
    // has to be escaped into PostgREST filter syntax.
    const pattern = likePattern(keyword);
    const [byName, byDescription] = await Promise.all([
      supabase.from('clubs').select(PUBLIC_FIELDS).ilike('name', pattern),
      supabase
        .from('clubs')
        .select(PUBLIC_FIELDS)
        .ilike('published_description', pattern),
    ]);
    const error = byName.error || byDescription.error;
    if (error) return res.status(500).json({ error: error.message });

    const byId = new Map();
    for (const club of [...byName.data, ...byDescription.data]) {
      byId.set(club.id, club);
    }
    clubs = [...byId.values()];
  }

  // NH1: narrows the keyword results to clubs of the categories if any categories selected
  const categoryIds = parseCategoryIds(req.query.categories);
  if (categoryIds.length === 0) { //If no categories selected, return soley based on compare
      clubs.sort((a, b) => a.name.localeCompare(b.name));
      return res.json(clubs);
  }
  if (clubs.length === 0) return res.json([]);

  const clubIds = clubs.map(c => c.id);
  const [tags, saves] = await Promise.all([
    supabase
      .from('club_categories')
      .select('club_id, category_id')
      .in('category_id', categoryIds)
      .in('club_id', clubIds),
    supabase.from('saved_clubs').select('club_id').in('club_id', clubIds)
  ]);
  const error = tags.error || saves.error;
  if (error) return res.status(500).json({ error: error.message });

  const categoryIdsByClub = new Map();
  for (const {club_id, category_id } of tags.data) {
    categoryIdsByClub.set(club_id, [...(categoryIdsByClub.get(club_id) ?? []), category_id ]);
  }
  const saveCounts = new Map();
  for (const { club_id } of saves.data) {
    saveCounts.set(club_id, (saveCounts.get(club_id) ?? 0) + 1);
  }

    res.json(rankClubs(clubs, categoryIds, categoryIdsByClub, saveCounts));
});

// Saved clubs: only student accounts can save clubs. Runs after requireAuth.
async function requireStudent(req, res, next) {
  try {
    if (await isClubAccount(req.user.id)) {
      return res.status(403).json({ error: 'Only student accounts can save clubs.' });
    }
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
  next();
}

// Saved clubs: GET /api/clubs/saved
// Returns the logged-in student's saved clubs, most recently saved first.
// Must stay above GET /:id, or Express would treat "saved" as a club id.
router.get('/saved', requireAuth, requireStudent, async (req, res) => {
  const { data, error } = await supabase
    .from('saved_clubs')
    .select(`created_at, club:clubs(${PUBLIC_FIELDS})`)
    .eq('user_id', req.user.id)
    .order('created_at', { ascending: false });

  if (error) return res.status(500).json({ error: error.message });
  res.json(data.map((row) => row.club).filter(Boolean));
});

// Saved clubs: POST /api/clubs/:id/save
// Saves a club for the logged-in student. Saving twice is not an error.
router.post('/:id/save', requireAuth, requireStudent, async (req, res) => {
  const { id } = req.params;
  if (!UUID_RE.test(id)) {
    return res.status(404).json({ error: 'Club not found' });
  }

  const { data: club, error: clubError } = await supabase
    .from('clubs')
    .select('id')
    .eq('id', id)
    .maybeSingle();
  if (clubError) return res.status(500).json({ error: clubError.message });
  if (!club) return res.status(404).json({ error: 'Club not found' });

  const { error } = await supabase
    .from('saved_clubs')
    .insert({ user_id: req.user.id, club_id: id });
  // 23505 = unique violation: the club was already saved, which is fine.
  if (error && error.code !== '23505') {
    return res.status(500).json({ error: error.message });
  }

  res.status(201).json({ saved: true });
});

// Saved clubs: DELETE /api/clubs/:id/save
// Removes a club from the logged-in student's saved list.
router.delete('/:id/save', requireAuth, requireStudent, async (req, res) => {
  const { id } = req.params;
  if (!UUID_RE.test(id)) {
    return res.status(404).json({ error: 'Club not found' });
  }

  const { error } = await supabase
    .from('saved_clubs')
    .delete()
    .eq('user_id', req.user.id)
    .eq('club_id', id);
  if (error) return res.status(500).json({ error: error.message });

  res.json({ saved: false });
});

// NH1: PUT /api/clubs/:id/categories  { categoryIds: [..] }
// Replaces the club's categories. Only the club's own account can do this.
router.put('/:id/categories', requireAuth, async (req, res) => {
  const { id } = req.params;
  if (!UUID_RE.test(id)) return res.status(404).json({ error: 'Club not found' });

  const { value: ids, error: validationError } = validateClubCategories(req.body);
  if (validationError) return res.status(400).json({ error: validationError });

  const { data: club, error: clubError } = await supabase
    .from('clubs')
    .select('owner_id')
    .eq('id', id)
    .maybeSingle();
  if (clubError) return res.status(500).json({ error: clubError.message });
  if (!club) return res.status(404).json({ error: 'Club not found' });
  if (club.owner_id !== req.user.id) {
    return res.status(403).json({ error: 'You can only edit your own club.' });
  }

  const { error: deleteError } = await supabase
    .from('club_categories')
    .delete()
    .eq('club_id', id);
  if (deleteError) return res.status(500).json({ error: deleteError.message });

  if (ids.length > 0) {
    const { error: insertError } = await supabase
      .from('club_categories')
      .insert(ids.map((category_id) => ({ club_id: id, category_id })));
    if (insertError) {
      //23503 is a foreign key violation AKA one of the ids isn't a real category
      if (insertError.code === '23503') {
        return res.status(400).json({ error: 'Unknown category.' });
      }
      return res.status(500).json({ error: insertError.message });
    }
  }
  res.json({ categoryIds: ids });
});

// MH4: GET /api/clubs/:id
// Returns one club's public page info.
router.get('/:id', async (req, res) => {
  const { id } = req.params;
  if (!UUID_RE.test(id)) {
    return res.status(404).json({ error: 'Club not found' });
  }

  const { data, error } = await supabase
    .from('clubs')
    .select(`${PUBLIC_FIELDS}, links:club_links(id, type, url), categories(id, name)`) //SH7 links + NH1 categories
    .eq('id', id)
    .order('created_at', { referencedTable: 'club_links' })
    .maybeSingle();

  if (error) return res.status(500).json({ error: error.message });
  if (!data) return res.status(404).json({ error: 'Club not found' });
  res.json(data);
});

// SH7: POST /api/clubs/:id/links
// Club accounts use to add a website or social media link.
router.post('/:id/links', requireAuth, async (req, res) => {
  const { id } = req.params;
  if (!UUID_RE.test(id)) {
    return res.status(404).json({ error: 'Club not found' });
  }

  // Only the account that owns this club may add links to it.
  const { data: club, error: clubError } = await supabase
    .from('clubs')
    .select('id, owner_id')
    .eq('id', id)
    .maybeSingle();
  if (clubError) return res.status(500).json({ error: clubError.message });
  if (!club) return res.status(404).json({ error: 'Club not found' });
  if (club.owner_id !== req.user.id) {
    return res.status(403).json({ error: 'You can only add links to your own club.' });
  }

  // Invalid link: send the reason back and save nothing.
  const { type, url } = req.body ?? {};
  const result = validateLink(type, url);
  if (result.error) {
    return res.status(400).json({ error: result.error });
  }

  const { data: link, error: insertError } = await supabase
    .from('club_links')
    .insert({ club_id: id, type, url: result.url })
    .select('id, type, url')
    .single();
  if (insertError) {
    // 23505 = Postgres "unique violation" (the same link was already added)
    if (insertError.code === '23505') {
      return res.status(409).json({ error: 'That link is already on your club page.' });
    }
    return res.status(500).json({ error: insertError.message });
  }

  res.status(201).json(link);
});

// SH6: upload logo
router.post('/:id/logo', requireAuth, async (req, res) => {
  const { id } = req.params;

  // Ownership check, similar to SH7
  const { data: club, error: clubError } = await supabase
    .from('clubs')
    .select('id, owner_id, logo_url')
    .eq('id', id)
    .maybeSingle();
  if (clubError) return res.status(500).json({ error: clubError.message });
  if (!club) return res.status(404).json({ error: 'Club not found.' });
  if (club.owner_id !== req.user.id) {
    return res.status(403).json({ error: 'You can only change you club\'s logo.' });
  }

  // Read and valdiate file
  const uploadError = await parseLogo(req, res);
  const type = req.file && detectImageType(req.file.buffer);
  if (uploadError || !type) {
    return res.status(400).json({ error: 'Invalid file type or size.' });
  }
  let logoBuffer;
  try {
    logoBuffer = await squareLogo(req.file.buffer, type);
  } catch {
    return res.status(400).json({ error: 'Invalid file type or size. '});
  }

  // Upload path in storage under random name
  const filepath = `${id}/${crypto.randomUUID()}.${type}`;
  const { error: storageError } = await supabase.storage
    .from(LOGO_BUCKET)
    .upload(filepath, logoBuffer, {contentType: MIME_TYPES[type] });
  if (storageError) return res.status(500).json({ error: storageError.message });
  const { data: {publicUrl: logoUrl } } = supabase.storage
    .from(LOGO_BUCKET)
    .getPublicUrl(filepath);
  
    // Point club logo to new file
    const { error: updateError } = await supabase.from('clubs').update({ logo_url: logoUrl }).eq('id', id);
    if (updateError) {
      await supabase.storage.from(LOGO_BUCKET).remove([filepath]);
      return res.status(500).json({ error: updateError.message });
    }

    // Delete prev logo
    const oldPath = logoPathFromUrl(club.logo_url);
    if (oldPath) {
      const { error: removeError } = await supabase.storage.from(LOGO_BUCKET).remove([oldPath]);
      if (removeError) console.error('Could not delete old logo:', removeError.message);
    }

  res.status(200).json({ logo_url: logoUrl });
});

// MH9: PUT /api/clubs/:id/application
// Club accounts set their application link, status, and explanation.
router.put('/:id/application', requireAuth, async (req, res) => {
  const { id } = req.params;
  if (!UUID_RE.test(id)) {
    return res.status(404).json({ error: 'Club not found' });
  }
 
  // Check the input before touching the database.
  const result = validateApplication(req.body ?? {});
  if (result.error) {
    return res.status(400).json({ error: result.error });
  }
 
  // Only the account that owns this club may change its settings.
  const { data: club, error: clubError } = await supabase
    .from('clubs')
    .select('id, owner_id')
    .eq('id', id)
    .maybeSingle();
  if (clubError) {
    return res.status(500).json({ error: clubError.message });
  }

  if (!club) {
    return res.status(404).json({ error: 'Club not found' });
  }

  if (club.owner_id !== req.user.id) {
    return res.status(403).json({ error: 'You can only edit your own club.' });
  }
 
  // Return only public fields.
  const { data: updated, error: updateError } = await supabase
    .from('clubs')
    .update(result.value)
    .eq('id', id)
    .select(PUBLIC_FIELDS)
    .single();
  if (updateError) return res.status(500).json({ error: updateError.message });
 
  res.json(updated);
});

// Instead of modules.export = router since we are already using imports in index.js, let's keep it consistent
export default router;
