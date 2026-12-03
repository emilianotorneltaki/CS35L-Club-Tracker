// NH1: wrappers around category endpoints
import { api } from '../api.js';

export function getCategories() {
    return api('/categories');
}

export function setClubCategories(clubId, categoryIds, token) {
    return api(`/clubs/${encodeURIComponent(clubId)}/categories`, {
        method: 'PUT',
        body: { categoryIds },
        token,
    });
}