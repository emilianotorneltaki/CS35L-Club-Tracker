import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

// Loads e2e/.env.test, the credentials for the TEST Supabase project.
// The tests create and delete accounts, so they must never point at the
// shared development project the team works in.

const here = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(here, '..', '..');
const TEST_ENV_FILE = path.join(ROOT, 'e2e', '.env.test');
const DEV_ENV_FILE = path.join(ROOT, 'server', '.env');

export const SERVER_PORT = 4000;
export const CLIENT_PORT = 5173;
export const CLIENT_URL = `http://localhost:${CLIENT_PORT}`;
export const API_URL = `http://localhost:${SERVER_PORT}/api`;

// Every account the tests create has an email starting with this, so leftovers
// from a crashed run can always be found and deleted.
export const TEST_EMAIL_PREFIX = 'e2e-';

function readEnvFile(file) {
  return fs.existsSync(file) ? dotenv.parse(fs.readFileSync(file)) : {};
}

export function loadTestEnv() {
  const env = { ...readEnvFile(TEST_ENV_FILE), ...pick(process.env) };
  const missing = ['SUPABASE_URL', 'SUPABASE_SERVICE_KEY'].filter((key) => !env[key]);
  if (missing.length) {
    throw new Error(
      `Missing ${missing.join(', ')} for the end-to-end tests.\n` +
        `Copy e2e/.env.test.example to e2e/.env.test and fill in your TEST Supabase project.`,
    );
  }

  // Safety check: refuse to run against the team's development database.
  const devUrl = readEnvFile(DEV_ENV_FILE).SUPABASE_URL;
  if (devUrl && devUrl === env.SUPABASE_URL && env.E2E_ALLOW_SHARED_DB !== 'true') {
    throw new Error(
      'e2e/.env.test points at the same Supabase project as server/.env.\n' +
        'The tests create and delete accounts, so use a separate test project.\n' +
        'If you really mean to run against the shared project, set E2E_ALLOW_SHARED_DB=true.',
    );
  }
  return env;
}

// Lets CI pass the credentials as real environment variables instead of a file.
function pick(source) {
  const keys = ['SUPABASE_URL', 'SUPABASE_SERVICE_KEY', 'E2E_ALLOW_SHARED_DB'];
  return Object.fromEntries(keys.filter((k) => source[k]).map((k) => [k, source[k]]));
}
