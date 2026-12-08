const base = (import.meta.env.VITE_API_URL || 'http://localhost:8080/api').replace(/\/+$/, '');

const messages = {
  400: 'Check the information you entered.',
  401: 'Your session has ended. Sign in again.',
  403: 'You do not have access to this action.',
  404: 'The requested record could not be found.',
  409: 'This record has changed. Reload and try again.',
  413: 'The selected file is too large.',
  503: 'The service is temporarily unavailable.',
};

export class ApiError extends Error {
  constructor(status, problem) {
    super(problem?.detail || messages[status] || (status ? 'The request could not be completed.' : 'Cannot connect to DilaDrive. Check your connection and try again.'));
    this.status = status;
    this.problem = problem;
  }
}

export function createClient({ token, onUnauthorized } = {}) {
  return async function request(path, { method = 'GET', query, body, binary = false, signal } = {}) {
    const params = new URLSearchParams(Object.entries(query || {}).filter(([, value]) => value != null && value !== ''));
    const headers = new Headers({ Accept: binary ? '*/*' : 'application/json, application/problem+json' });
    if (token) headers.set('Authorization', 'Bearer ' + token);
    const multipart = body instanceof FormData;
    if (body !== undefined && !multipart) headers.set('Content-Type', 'application/json');
    let response;
    try {
      response = await fetch(base + path + (params.size ? '?' + params : ''), {
        method, headers, signal, body: body === undefined || multipart ? body : JSON.stringify(body),
      });
    } catch (error) {
      if (signal?.aborted) throw error;
      throw new ApiError(0);
    }
    if (!response.ok) {
      const problem = await response.json().catch(() => null);
      if (response.status === 401 && !signal?.aborted) onUnauthorized?.();
      throw new ApiError(response.status, problem);
    }
    if (response.status === 204) return null;
    if (binary === 'withHeaders') {
      return { blob: await response.blob(), disposition: response.headers.get('Content-Disposition') };
    }
    return binary ? response.blob() : response.json();
  };
}
