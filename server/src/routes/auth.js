import { Router } from 'express';
import { 
    studentSignup, 
    studentLogin, 
    clubLogin, 
    me, 
    createSession, 
    logout,
} from '../controllers/auth.js';
import { requireAuth } from '../middleware/requireAuth.js';

const router = Router();

router.post('/student/signup', studentSignup);
router.post('/student/login', studentLogin);
router.post('/club/login', clubLogin)
router.post('/session', createSession); //email ver -> cookies
router.post('/logout', logout); // no requireAuth: must work with an expired session
router.get('/me', requireAuth, me);

export default router;

