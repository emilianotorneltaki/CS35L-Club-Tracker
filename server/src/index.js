import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import authRoutes from './routes/auth.js';
import clubsRouter from './routes/clubs.js';
import clubContentRouter from './routes/clubContent.js';
import notificationsRouter from './routes/notifications.js';
import { supabase } from './services/supabase.js';
import categoriesRouter from './routes/categories.js';

const app = express();
const PORT = process.env.PORT || 4000;

app.use(cors());
app.use(express.json());
app.use('/api/auth', authRoutes);
app.use('/api/clubs', clubsRouter);
app.use('/api/clubs', clubContentRouter);
app.use('/api/categories', categoriesRouter);
app.use('/api/notifications', notificationsRouter);

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok' });
});

app.get('/api/health/db', async (req, res) => {
  const { error } = await supabase.auth.admin.listUsers({ page: 1, perPage: 1 });
  if (error) {
    return res.status(500).json({ status: 'error', message: error.message });
  }
  res.json({ status: 'ok' });
});

app.listen(PORT, () => console.log(`Server listening on port ${PORT}`));
