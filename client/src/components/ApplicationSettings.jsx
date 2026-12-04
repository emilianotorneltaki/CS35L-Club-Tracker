import { useState } from 'react';
import { updateApplication } from '../api/clubs.js';
import { useAuth } from '../auth/AuthContext.js';
import '../styles/components/apply.css';

const MAX_REASON_LENGTH = 100;

// MH9: owner-only form to set the application link, status, and explanation.
// The server does the real validation; this form just shows its error message.
export default function ApplicationSettings({ club, onSaved }) {
    const { token } = useAuth();
    const [url, setUrl] = useState(club.application_url ?? '');
    const [status, setStatus] = useState(club.application_status ?? 'not_accepting');
    const [reason, setReason] = useState(club.status_reason ?? '');
    const [error, setError] = useState('');
    const [saved, setSaved] = useState(false);
    const [saving, setSaving] = useState(false);

    async function handleSubmit(e) {
        e.preventDefault();
        setError('');
        setSaved(false);
        setSaving(true);
        try {
            const updated = await updateApplication(
                club.id,
                { application_status: status, application_url: url, status_reason: reason },
                token,
            );
            onSaved(updated);
            setSaved(true);
        } catch (err) {
            // Status stays unchanged on the server; keep the form as typed so they can fix it.
            setError(err.message);
        } finally {
            setSaving(false);
        }
    }

    return (
        <form className="application-settings" onSubmit={handleSubmit}>
            <h3>Recruiting settings</h3>
            <label>
                Application link
                <input
                    className="input"
                    type="text"
                    value={url}
                    placeholder="https://forms.gle/..."
                    onChange={(e) => setUrl(e.target.value)}
                />
            </label>
            <label>
                Status
                <select className="select" value={status} onChange={(e) => setStatus(e.target.value)}>
                    <option value="accepting">Accepting applicants</option>
                    <option value="not_accepting">Not accepting</option>
                </select>
            </label>
            {status === 'not_accepting' && (
                <label>
                    Explanation shown to students (optional)
                    <input
                        className="input"
                        type="text"
                        value={reason}
                        maxLength={MAX_REASON_LENGTH}
                        placeholder="e.g. Applications reopen in spring"
                        onChange={(e) => setReason(e.target.value)}
                    />
                    <small>
                        {reason.length}/{MAX_REASON_LENGTH}
                    </small>
                </label>
            )}
            {error && (
                <p className="error" role="alert">
                    {error}
                </p>
            )}
            {saved && <p className="status">Saved.</p>}
            <button type="submit" className="btn btn--primary" disabled={saving}>
                {saving ? 'Saving…' : 'Save'}
            </button>
        </form>
    );
}