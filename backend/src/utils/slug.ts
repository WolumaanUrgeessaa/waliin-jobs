import { createHash } from 'node:crypto';

const COMBINING_MARKS = /[̀-ͯ]/g;

export function slugify(input: string): string {
  const base = input
    .normalize('NFKD')
    .replace(COMBINING_MARKS, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
  return base || 'item';
}

export function slugWithSuffix(input: string, seed?: string): string {
  const suffix = createHash('sha256').update(seed ?? input).digest('hex').slice(0, 6);
  return `${slugify(input)}-${suffix}`;
}
