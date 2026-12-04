import { useState } from 'react';
import { linkLabel } from '../linkTypes.js';
import { splitLinks } from '../lib/clubPageState.js';
import AddLinkForm from './AddLinkForm.jsx';
import '../styles/components/club-links.css';

// SH4: students always see a Website and a Social media entry. 
// Missing links show an error instead of going anywhere.
export default function ClubLinks({ club, isOwner, onLinkAdded }) {
    const { website, socials } = splitLinks(club.links ?? []);
    const [missing, setMissing] = useState('');

    return (
        <section className="club-links">
            <h2>Links</h2>
            <ul className="linklist">
                <li>
                    {website ? (
                        <a href={website.url} target="_blank" rel="noopener noreferrer">
                            Website
                        </a>
                    ) : (
                        <button type="button" className="link-btn" onClick={() => setMissing('website')}>
                            Website
                        </button>
                    )}
                </li>
                {socials.length > 0 ? (
                    socials.map((link) => (
                        <li key={link.id}>
                            <a href={link.url} target="_blank" rel="noopener noreferrer">
                                {linkLabel(link.type)}
                            </a>
                        </li>
                    ))
                ) : (
                    <li>
                        <button type="button" className="link-btn" onClick={() => setMissing('social media')}>
                            Social media
                        </button>
                    </li>
                )}
            </ul>
            {missing && (
                <p className="error" role="alert">
                    This club hasn’t added a {missing} link yet.
                </p>
            )}
            {isOwner && <AddLinkForm clubId={club.id} onAdded={onLinkAdded} />}
        </section>
    );
}