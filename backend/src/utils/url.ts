import { z } from 'zod';

/** True only for absolute http(s) URLs — rejects javascript:, data:, vbscript:, etc. */
export function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

/** Zod schema for any URL field that will be rendered or fetched: http(s) only. */
export function httpUrl(maxChars = 2000) {
  return z
    .url()
    .max(maxChars)
    .refine((value) => isHttpUrl(value), { message: 'Only http:// or https:// URLs are allowed' });
}
