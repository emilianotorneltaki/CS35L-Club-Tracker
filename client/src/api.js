// Small fetch wrapper for the Express API. Throws an Error with the server's message.
// The login session travels in httpOnly cookies, which `credentials: 'include'` sends.
export async function api(path, { method = 'GET', body } = {}) {
  const isForm = body instanceof FormData;
  const res = await fetch(`/api${path}`, {
    method,
    credentials: 'include',
    headers: {
      ...(body && !isForm && { 'Content-Type': 'application/json' }),
    },
    body: isForm ? body : body && JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || 'Something went wrong');
    err.status = res.status;
    err.fields = data.fields; // per-field messages from validation errors, if any
    throw err;
  }
  return data;
}
