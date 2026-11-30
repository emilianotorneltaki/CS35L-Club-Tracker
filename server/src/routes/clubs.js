import express from 'express';
import { supabase } from '../services/supabase.js';
import { uploadImages } from '../middleware/upload.js';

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


async function getAuthenticatedClub(req, res) {
  const authorization = req.headers.authorization || '';
  const token = authorization.startsWith('Bearer ')
    ? authorization.slice(7)
    : null;

  if (!token) {
    res.status(401).json({ error: 'Login required.' });
    return null;
  }

  const { data: userData, error: authError } =
    await supabase.auth.getUser(token);

  if (authError || !userData.user) {
    res.status(401).json({ error: 'Invalid login session.' });
    return null;
  }

  const { data: club, error: clubError } = await supabase
    .from('clubs')
    .select('*')
    .eq('owner_id', userData.user.id)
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

    res.json({
      message: 'Draft saved successfully.',
      club: data,
    });
  } catch (error) {
    res.status(500).json({ error: 'Could not save draft.' });
  }
});

router.post('/description/publish', async (req, res) => {
  try {
    const club = await getAuthenticatedClub(req, res);
    if (!club) return;

    const { data, error } = await supabase
      .from('clubs')
      .update({
        published_description: club.draft_description,
        published_images: club.draft_images,
      })
      .eq('id', club.id)
      .select('id, published_description, published_images')
      .single();

    if (error) {
      return res.status(500).json({ error: error.message });
    }

    res.json({
      message: 'Description published successfully.',
      club: data,
    });
  } catch (error) {
    res.status(500).json({ error: 'Could not publish description.' });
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

function detectImageType(buffer) {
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
        const validated = files.map((file) => {
          const detected = detectImageType(file.buffer);

          if (!detected || detected.mime !== file.mimetype) {
            throw new Error(
              'Only valid JPG and PNG images are allowed.'
            );
          }

          return { file, detected };
        });

        for (const { file, detected } of validated) {
          const path =
            `${club.id}/${crypto.randomUUID()}.${detected.extension}`;

          const { error } = await supabase.storage
            .from(DRAFT_BUCKET)
            .upload(path, file.buffer, {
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


export default router;
