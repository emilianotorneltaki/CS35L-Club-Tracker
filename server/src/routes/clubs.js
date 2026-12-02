import express from 'express';
import crypto from 'node:crypto';
import { supabase } from '../services/supabase.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { validateLink } from '../utils/links.js';
import { parseLogo, detectImageType, squareLogo } from '../middleware/uploadLogo.js';
import { isClubAccount } from '../controllers/auth.js';
import { validateApplication } from '../utils/application.js';

const router = express.Router();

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

  clubs.sort((a, b) => a.name.localeCompare(b.name));
  res.json(clubs);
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

// MH4: GET /api/clubs/:id
// Returns one club's public page info.
router.get('/:id', async (req, res) => {
  const { id } = req.params;
  if (!UUID_RE.test(id)) {
    return res.status(404).json({ error: 'Club not found' });
  }

  const { data, error } = await supabase
    .from('clubs')
    .select(`${PUBLIC_FIELDS}, links:club_links(id, type, url)`) //SH7: pulls the links from the database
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