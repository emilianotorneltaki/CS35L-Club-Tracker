// MH5 + MH9: what the Apply area should show to a student.
//   'open'   -> enabled Apply button that opens `url` in a new tab
//   'closed' -> disabled Apply button, with the recruiter's `reason` under it (if any)
//   'none'   -> "Applications are not open yet" (the club never added a link)
export function applyState(club) {
    const url = club?.application_url || null;
    if (!url) {
        return { kind: 'none' };
    }
    if (club.application_status === 'accepting') {
        return { kind: 'open', url };
    }
    
    return { kind: 'closed', reason: club.status_reason || null };
}

// SH4: split SH7's links into the club's website and its social media links.
export function splitLinks(links = []) {
    const website = links.find((link) => link.type === 'website') ?? null;
    const socials = links.filter((link) => link.type !== 'website');
    return { website, socials };
}