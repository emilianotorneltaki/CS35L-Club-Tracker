import { useState } from 'react';
import { linkLabel } from '../linkTypes.js';
import { splitLinks } from '../lib/clubPageState.js';
import { safeHref } from '../lib/safeUrl.js';
import AddLinkForm from './AddLinkForm.jsx';
import '../styles/components/club-links.css';

// SH4: students always see a Website and a Social media entry.
// Missing links show an error instead of going anywhere.
export default function ClubLinks({ club, isOwner, onLinkAdded }) {
    const { website, socials } = splitLinks(club.links ?? []);
    const [missing, setMissing] = useState('');
    // A link that isn't a web link is treated as missing, so it never becomes clickable.
    const websiteHref = website ? safeHref(website.url) : null;
    const safeSocials = socials
        .map((link) => ({ ...link, href: safeHref(link.url) }))
        .filter((link) => link.href);

    return (
        <section className="club-links">
            <h2>Links</h2>
            <ul className="linklist">
                <li>
                    {websiteHref ? (
                        <a href={websiteHref} target="_blank" rel="noopener noreferrer">
                            Website
                        </a>
                    ) : (
                        <button type="button" className="link-btn" onClick={() => setMissing('website')}>
                            Website
                        </button>
                    )}
                </li>
                {safeSocials.length > 0 ? (
                    safeSocials.map((link) => (
                        <li key={link.id}>
                            <a href={link.href} target="_blank" rel="noopener noreferrer">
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