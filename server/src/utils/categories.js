// NH1: rules for categorical search
// Separated from routes so can be tested w/out server or db

export const MAX_CLUB_CATEGORIES = 3;
export const MAX_RECENT_SEARCHES = 5;

// Parses category IDs. [5,1,5] or "5,1,5" -> [1,5]
export function parseCategoryIds(raw) {
    const base = Array.isArray(raw) ? raw : String(raw ?? '').split(',');
    const parsed = base
        .map( id => Number(String(id)).trim())
        .filter( id => Number.isInteger(n) && n > 0 );
    
    return [...new Set(ids).sort((a,b) => a - b)];
}

//Checks the categories a club picked, returns { value } or { error }.
export function validateClubCategories(body = {}) {
    if (!Array.isArray(body.categoryIds)){
        return { error: 'categoryIds must be a list.'};
    }
    const ids = parseCategoryIds(body.categoryIds);
    if (ids.length !== body.categoryIds.length) {
        return { error: 'invalid or repeated category' };
    }
    if (ids.length > MAX_CLUB_CATEGORIES) {
        return {error: `Pick at most ${MAX_CLUB_CATEGORIES} categories`};
    }
    return {value: ids};
}

// Ranks clubs that have at least one selected category. Most category matches first, then most saved, then by name.
export function rankClubs(clubs, selectedIds, categoryIdsByClub, saveCounts){
    const selected = new Set(selectedIds);
    return clubs
    .map(club =>(
        {club, 
        matches: (categoryIdsByClub.get(club.id) ?? []).filter(id => selected.has(id)).length,
        saves: saveCounts.get(club.id) ?? 0,
    }))
    .filter(r => r.matches > 0)
    .sort(
        (a,b) =>
            b.matches - a.matches ||
            b.saves - a.saves ||
            a.club.name.localeCompare(b.club.name),
    )
    .map(r => r.club);
}