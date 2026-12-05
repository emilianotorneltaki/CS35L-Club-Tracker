
const API_URL =
  import.meta.env.VITE_API_URL ?? 'http://localhost:4000';

// The login session travels in httpOnly cookies. These calls are cross-origin
// to the API, so the cookies are only sent with credentials: 'include'.
async function request(path, options = {}) {
  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...options.headers,
    },
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.error || 'Request failed.');
  }

  return data;
}

export function getClubDescription() {
  return request('/api/clubs/description');
}

export function saveClubDraft(description, images) {
  return request('/api/clubs/description/draft', {
    method: 'PUT',
    body: JSON.stringify({ description, images }),
  });
}

export function publishClubDescription() {
  return request('/api/clubs/description/publish', {
    method: 'POST',
  });
}

export async function uploadClubImages(images) {
  const formData = new FormData();

  for (const image of images) {
    formData.append('images', image);
  }

  const response = await fetch(
    `${API_URL}/api/clubs/description/images`,
    {
      method: 'POST',
      credentials: 'include',
      body: formData,
    }
  );

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.error || 'Image upload failed.');
  }

  return data.paths;
}

export function getDraftImagePreviews() {
  return request('/api/clubs/description/images');
}
