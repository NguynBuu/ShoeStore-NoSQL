import { ApiError } from './ApiError';

const baseUrl = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:8080/api').replace(/\/+$/, '');

/** Request a JSON endpoint using a path relative to the configured API base URL. */
export async function apiRequest(path, { body, headers, ...options } = {}) {
  const requestHeaders = new Headers(headers);
  requestHeaders.set('Accept', 'application/json');
  if (body !== undefined) requestHeaders.set('Content-Type', 'application/json');

  const response = await fetch(`${baseUrl}/${path.replace(/^\/+/, '')}`, {
    ...options,
    headers: requestHeaders,
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  if (!response.ok) {
    const error = await response.json().catch(() => null);
    throw new ApiError(
      error?.code ?? `HTTP_${response.status}`,
      error?.message ?? `Yêu cầu thất bại (HTTP ${response.status}).`,
      error?.fieldErrors,
    );
  }
  if (response.status === 204) return undefined;
  return response.json();
}
