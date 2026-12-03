//NH1: a student's recent category searches, kept in this browser's localStorage.
//Keyed by user id so different students in a same browser don't share history

export const MAX_RECENT_SEARCHES = 5;

export function addRecentSearch(list, ids) {
    const sorted = [...new Set(ids)].sort((a,b) => a - b);
    const key = sorted.join(',');
    return [sorted, ...list.filter(s => s.join(',') !== key)].slice(0, MAX_RECENT_SEARCHES);
}

function storageKey(userId) {
    return `clubTracker.recentCategorySearches.${userId}`;
}

export function loadRecentSearches(userId) {
    try {
        const parsed = JSON.parse(localStorage.getItem(storageKey(userId)) ?? '[]');
        return Array.isArray(parsed) ? parsed : [];
    } catch {
        return [];
    }
}

export function saveRecentSearch(userId, ids) {
    const next = addRecentSearch(loadRecentSearches(userId), ids);
    try {
        localStorage.setItem(storageKey(userId), JSON.stringify(next));
    } catch {
    //storage blocked or full. Can just ignore as history isn't really a neccesity
    }
    return next;
}