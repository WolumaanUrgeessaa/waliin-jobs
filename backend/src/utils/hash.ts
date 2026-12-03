import { createHash } from 'node:crypto';

export function normalizeText(input: string): string {
  return input.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim();
}

/**
 * Stable content hash over normalized fields (title, employer, location, description).
 * Used to detect repeated updates of the same listing (proposal §7.2).
 */
export function contentHash(parts: Array<string | null | undefined>): string {
  const normalized = parts.map((part) => (part == null ? '' : normalizeText(part)));
  return createHash('sha256').update(normalized.join('|')).digest('hex');
}
