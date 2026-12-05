import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import authRoutes from './routes/auth.js';
import clubsRouter from './routes/clubs.js';
import clubContentRouter from './routes/clubContent.js';
import notificationsRouter from './routes/notifications.js';
import categoriesRouter from './routes/categories.js';
import { supabase } from './services/supabase.js';
import { securityHeaders } from './middleware/securityHeaders.js';

// Where app runs. Only this origin may call API with cookies
const CLIENT_URL = process.env.CLIENT_URL || 'http://localhost:5173';

// Builds Express app without starting
const app = express();
app.disable('x-powered-by'); // prevents advertising that app uses Express

app.use(securityHeaders);
app.use(cors({ origin: CLIENT_URL, credentials: true })); // Prevents any site from using our cookies
app.use(express.json());
app.use(cookieParser());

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

export default app;