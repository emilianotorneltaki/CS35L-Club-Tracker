import express from 'express';
import { supabase } from '../services/supabase.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { isClubAccount } from '../controllers/auth.js';
import { deadlineDateRange } from '../utils/deadlines.js';

const router = express.Router();

// Notifications are for student accounts only.
async function requireStudent(req, res, next) {
  try {
    if (await isClubAccount(req.user.id)) {
      return res.status(403).json({ error: 'Only student accounts get deadline notifications.' });
    }
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
  next();
}

// A student with no student_settings row has notifications on.
async function deadlineNotificationsEnabled(userId) {
  const { data, error } = await supabase
    .from('student_settings')
    .select('deadline_notifications')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw error;
  return data?.deadline_notifications ?? true;
}

// SH5: GET /api/notifications/settings -> { deadlineNotifications }
router.get('/settings', requireAuth, requireStudent, async (req, res) => {
  try {
    res.json({ deadlineNotifications: await deadlineNotificationsEnabled(req.user.id) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// SH5: PUT /api/notifications/settings with { deadlineNotifications: boolean }
router.put('/settings', requireAuth, requireStudent, async (req, res) => {
  const enabled = req.body?.deadlineNotifications;
  if (typeof enabled !== 'boolean') {
    return res.status(400).json({ error: 'deadlineNotifications must be true or false.' });
  }

  const { error } = await supabase.from('student_settings').upsert({
    user_id: req.user.id,
    deadline_notifications: enabled,
    updated_at: new Date().toISOString(),
  });
  if (error) return res.status(500).json({ error: error.message });

  res.json({ deadlineNotifications: enabled });
});

// SH5: GET /api/notifications/deadlines
// Timeline dates coming up soon for the clubs the logged-in student has saved.
// Returns [{ id, clubId, clubName, name, date }] sorted by date. The client
// narrows these to the ones due within 48 hours of the student's clock.
// Returns [] when the student has turned deadline notifications off.
router.get('/deadlines', requireAuth, requireStudent, async (req, res) => {
  try {
    if (!(await deadlineNotificationsEnabled(req.user.id))) return res.json([]);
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
