import { validateLink } from './links.js';

// MH9: rules for a club's application settings.
// Kept separate from the route so rules can be tested w/o a server or db.

export const APPLICATION_STATUSES = ['accepting', 'not_accepting'];
export const MAX_REASON_LENGTH = 100;

// Takes the req and returns either
// application_status, application_url, status_reason,
// ready to save, or error w/ a message to show the recruiter.
export function validateApplication(body = {}) {
    const status = body.application_status;
    if (!APPLICATION_STATUSES.includes(status)) {
        return { error: 'Status must be "accepting" or "not_accepting".' };
    }

    // The link is optional while closed, but if one is given it must be valid.
    // A recruiter can save the link first and open applications later.
    const rawUrl = String(body.application_url ?? '').trim();
    let url = null;
    if (rawUrl) {
        const result = validateLink('website', rawUrl);
        if (result.error) {
            return { error: result.error };
        }
        url = result.url;
    }
    if (status === 'accepting' && !url) {
        return { error: 'Add a valid application link before accepting applicants.' };
    }

    // The explanation only shows under a disabled Apply button, so it is
    // cleared when applications open.
    const reason = String(body.status_reason ?? '').trim();
    if (reason.length > MAX_REASON_LENGTH) {
        return { error: `Explanation must be ${MAX_REASON_LENGTH} characters or less.` };
    }

    return {
        value: {
            application_status: status,
            application_url: url,
            status_reason: status === 'accepting' ? null : reason || null,
        },
    };
}