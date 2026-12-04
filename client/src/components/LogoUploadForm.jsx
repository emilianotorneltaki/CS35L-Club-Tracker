import { useState } from "react";
import { uploadClubLogo } from "../api/clubs";
import { useAuth } from '../auth/AuthContext.js';
import '../styles/components/club-owner-tools.css';
import '../styles/components/file-input.css';

const MAX_SIZE = 2 * 1024 * 1024;
const ALLOWED_TYPES = ['image/png', 'image/jpeg'];
const INVALID_MSG = 'Invalid file type or size.';

export default function LogoUploadForm({ clubId, onUploaded }) {
    const { token } = useAuth();
    const [file, setFile] = useState(null);
    const [error, setError] = useState('');
    const [saving, setSaving] = useState(false);


    function handleFileChange(e) {
        const picked = e.target.files[0] ?? null;
        setError('');
        setFile(null);
        if (!picked) return;
        if (!ALLOWED_TYPES.includes(picked.type) || picked.size > MAX_SIZE) {
            setError(INVALID_MSG);
            e.target.value = '';
            return;
        }
        setFile(picked);
    }

    async function handleSubmit(e) {
        e.preventDefault();
        if (!file) return;
        const form = e.currentTarget;
        setError('');
        setSaving(true);
        try {
            const { logo_url } = await uploadClubLogo(clubId, file, token);
            onUploaded(logo_url);
            setFile(null);
            form.reset();
        } catch (err) {
            setError(err.message);
            setFile(null);
            form.reset();
        } finally {
            setSaving(false);
        }
    }

    return (
        <form className="logo-upload-form" onSubmit={ handleSubmit }>
            <label>
                Club logo (JPG or PNG, 2MB max)
                <input type="file" accept="image/png, image/jpeg" onChange={ handleFileChange } />
            </label>
            {error && (
                <p className="error" role="alert">
                    {error}
                </p>
            )}
            <button type="submit" className="btn btn--primary" disabled={!file || saving}>
                {saving ? 'Uploading...' : 'Upload Logo'}
            </button>
        </form>
    );
}