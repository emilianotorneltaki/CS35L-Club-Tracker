import express from 'express';
import { supabase } from '../services/supabase.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { isClubAccount } from '../controllers/auth.js';
import { deadlineDateRange } from '../utils/deadlines.js';

const router = express.Router();

// SH5: GET /api/notifications/deadlines
// Timeline dates coming up soon for the clubs the logged-in student has saved.
// Returns [{ id, clubId, clubName, name, date }] sorted by date. The client
// narrows these to the ones due within 48 hours of the student's clock.
router.get('/deadlines', requireAuth, async (req, res) => {
  try {
    if (await isClubAccount(req.user.id)) {
      return res.status(403).json({ error: 'Only student accounts get deadline notifications.' });
    }
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }

  const { data: saved, error: savedError } = await supabase
    .from('saved_clubs')
    .select('club_id')
    .eq('user_id', req.user.id);
  if (savedError) return res.status(500).json({ error: savedError.message });
  if (saved.length === 0) return res.json([]);

  const { from, to } = deadlineDateRange();
  const { data, error } = await supabase
    .from('club_events')
    .select('id, club_id, name, event_date, club:clubs(name)')
    .in('club_id', saved.map((row) => row.club_id))
    .gte('event_date', from)
    .lte('event_date', to)
    .order('event_date', { ascending: true });
  if (error) return res.status(500).json({ error: error.message });

  res.json(
    data.map((event) => ({
      id: event.id,
      clubId: event.club_id,
      clubName: event.club?.name ?? '',
      name: event.name,
      date: event.event_date,
    })),
  );
});

export default router;
