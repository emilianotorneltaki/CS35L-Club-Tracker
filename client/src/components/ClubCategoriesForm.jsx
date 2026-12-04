import { useEffect, useState } from 'react';
import CategoryChips from './CategoryChips.jsx';
import { getCategories, setClubCategories } from '../api/categories.js';
import { getClub } from '../api/clubs.js';
import { useAuth } from '../auth/AuthContext.js';
import '../styles/components/club-owner-tools.css';
import '../styles/components/content-form.css';

const MAX = 3;

// NH1: a club picks up to 3 categories so students can find it
export default function ClubCategoriesForm({ clubId }) {
    const { token } = useAuth();
    const [categories, setCategories] = useState([]);
    const [selected, setSelected] = useState([]);
    const [status, setStatus] = useState('');
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false); 

    useEffect(() => {
        const controller = new AbortController();
        Promise.all([getCategories(), getClub(clubId, controller.signal)])
            .then(([all, club]) => {
                setCategories(all);
                setSelected((club.categories ?? []).map((c) => c.id));
            })
            .catch((err) => {
                if (err.name !== 'AbortError') setError(err.message);
            });
        return () => controller.abort();
    }, [clubId]);

    function toggle(id) {
        setStatus('');
        setSelected((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));
    }
    
    async function save() {
        setBusy(true);
        setError('');
        setStatus('');
        try {
            await setClubCategories(clubId, selected, token);
            setStatus('Categories saved.');
        } catch (err) {
            setError(err.message);
        } finally {
            setBusy(false);
        }
    }
    
    return (
        <section className="club-categories-form">
            <h2 className="section-heading">Categories</h2>
            <p className="owner-note">
                Pick up to {MAX} so students can find you by category ({selected.length}/{MAX})
            </p>
            <CategoryChips categories={categories} selected={selected} onToggle={toggle} max={MAX} />
            <button type="button" className="btn btn--primary" onClick={save} disabled={busy}>
                {busy ? "Saving..." : "Save categories"}
            </button>
            {status && <p className="success" role="status">{status}</p>}
            {error && <p className="status error">{error}</p>}
        </section>

    );
}