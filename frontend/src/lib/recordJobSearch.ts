'use client';

import { candidateApi } from './candidateApi';

/** Record only aggregate search activity; never persist the raw keyword or query string. */
export async function recordJobSearch(form: HTMLFormElement): Promise<string> {
  const parameters = new URLSearchParams();
  for (const [key, value] of new FormData(form).entries()) {
    if (typeof value === 'string' && value.trim()) parameters.set(key, value.trim());
  }
  const action = new URL(form.action, window.location.origin);
  action.search = parameters.toString();
  const hasKeyword = Boolean(parameters.get('q')?.trim());

  try {
    await Promise.race([
      candidateApi.post('/impact/search-activity', { hasKeyword }),
      new Promise((resolve) => window.setTimeout(resolve, 500)),
    ]);
  } catch {
    // Search remains available to guests and if analytics logging is unavailable.
  }
  return `${action.pathname}${action.search}`;
}
