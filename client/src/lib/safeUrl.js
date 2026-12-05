// XSS hardening: only web links (http: and https:) may become clickable.
// The server already rejects anything else, but this also covers a link that got
// into the database another way (e.g. edited in the Supabase dashboard).
// Returns the link to use as href, or null when it must not be a link at all.
export function safeHref(url) {
    if (typeof url !== 'string') return null;
    let parsed;
    try {
        // No base URL on purpose: with one, "//evil.com" or "/x" would be read as
        // a link on some site instead of being rejected.
        parsed = new URL(url);
    } catch {
        return null;
    }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    // The parsed form is exactly what was checked (spaces, tabs and letter case
    // are already normalized), so that is what goes into href.
    return parsed.href;
}
