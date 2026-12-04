
const API_URL =
  import.meta.env.VITE_API_URL ?? 'http://localhost:4000';

async function request(path, token, options = {}) {
  if (!token) {
    throw new Error('Please log in to your club account.');
  }

  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      ...options.headers,
    },
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.error || 'Request failed.');
  }

  return data;
}

export function getClubDescription(token) {
  return request('/api/clubs/description', token);
}

export function saveClubDraft(token, description, images) {
  return request('/api/clubs/description/draft', token, {
    method: 'PUT',
    body: JSON.stringify({ description, images }),
  });
}

export function publishClubDescription(token) {
  return request('/api/clubs/description/publish', token, {
    method: 'POST',
  });
}

export async function uploadClubImages(token, images) {
  if (!token) {
    throw new Error('Please log in to your club account.');
  }

  const formData = new FormData();

  for (const image of images) {
    formData.append('images', image);
  }

  const response = await fetch(
    `${API_URL}/api/clubs/description/images`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
      },
      body: formData,
    }
  );

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.error || 'Image upload failed.');
  }

  return data.paths;
}

export function getDraftImagePreviews(token) {
  return request('/api/clubs/description/images', token);
}
