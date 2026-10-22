import { z } from 'zod';
import type { AdapterTestResult, RawListing, SafeHttpClient, SourceAdapter } from '../types.js';
import { normalizeListing } from '../normalize.js';
import { mapRawListing } from './api.js';

const csvConfigSchema = z.object({
  delimiter: z.string().min(1).max(4).default(','),
  hasHeader: z.boolean().default(true),
  fields: z
    .object({
      id: z.string().max(100).optional(),
      url: z.string().max(100).default('url'),
      applyUrl: z.string().max(100).optional(),
      title: z.string().max(100).default('title'),
      employer: z.string().max(100).optional(),
      descriptionText: z.string().max(100).optional(),
      location: z.string().max(100).optional(),
      region: z.string().max(100).optional(),
      city: z.string().max(100).optional(),
      employmentType: z.string().max(100).optional(),
      experienceLevel: z.string().max(100).optional(),
      salaryMin: z.string().max(100).optional(),
      salaryMax: z.string().max(100).optional(),
      salaryCurrency: z.string().max(100).optional(),
      postedAt: z.string().max(100).optional(),
      deadlineAt: z.string().max(100).optional(),
      language: z.string().max(100).optional(),
    })
    .prefault({}),
});

export function parseCsv(input: string, delimiter: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;
  let i = 0;
  const src = input.replace(/^\uFEFF/, '');
  while (i < src.length) {
    const ch = src[i];
    if (inQuotes) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          field += '"';
          i += 2;
          continue;
        }
        inQuotes = false;
        i += 1;
        continue;
      }
      field += ch;
      i += 1;
      continue;
    }
    if (ch === '"') {
      inQuotes = true;
      i += 1;
      continue;
    }
    if (src.startsWith(delimiter, i)) {
      row.push(field);
      field = '';
      i += delimiter.length;
      continue;
    }
    if (ch === '\r') {
      i += 1;
      continue;
    }
    if (ch === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
      i += 1;
      continue;
    }
    field += ch;
    i += 1;
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.some((cell) => cell.trim() !== ''));
}

export const csvAdapter: SourceAdapter = {
  sourceType: 'CSV',

  validateConfig(config: unknown): z.infer<typeof csvConfigSchema> {
    return csvConfigSchema.parse(config ?? {});
  },

  async testConnection(baseUrl: string, config: unknown, client: SafeHttpClient): Promise<AdapterTestResult> {
    csvConfigSchema.parse(config ?? {});
    const response = await client.get(baseUrl);
    const firstLine = response.body.split(/\r?\n/, 1)[0] ?? '';
    return {
      ok: response.statusCode >= 200 && response.statusCode < 300 && firstLine.includes(','),
      message: `HTTP ${response.statusCode}`,
      details: { statusCode: response.statusCode, headerPreview: firstLine.slice(0, 200) },
    };
  },

  async fetchListings(baseUrl: string, config: unknown, client: SafeHttpClient): Promise<RawListing[]> {
    const parsed = csvConfigSchema.parse(config ?? {});
    const response = await client.get(baseUrl);
    if (response.statusCode < 200 || response.statusCode >= 300) {
      throw new Error(`CSV endpoint returned HTTP ${response.statusCode}`);
    }
    const rows = parseCsv(response.body, parsed.delimiter);
    const firstRow = rows[0];
    if (!firstRow) return [];
    const header = parsed.hasHeader ? firstRow : firstRow.map((_, idx) => `col${idx}`);
    const dataRows = parsed.hasHeader ? rows.slice(1) : rows;
    const fieldConfig = {
      id: parsed.fields.id ?? 'id',
      url: parsed.fields.url,
      applyUrl: parsed.fields.applyUrl ?? 'applyUrl',
      title: parsed.fields.title,
      employer: parsed.fields.employer ?? 'employer',
      descriptionHtml: 'descriptionHtml',
      descriptionText: parsed.fields.descriptionText ?? 'descriptionText',
      location: parsed.fields.location ?? 'location',
      region: parsed.fields.region ?? 'region',
      city: parsed.fields.city ?? 'city',
      employmentType: parsed.fields.employmentType ?? 'employmentType',
      experienceLevel: parsed.fields.experienceLevel ?? 'experienceLevel',
      salaryMin: parsed.fields.salaryMin ?? 'salaryMin',
      salaryMax: parsed.fields.salaryMax ?? 'salaryMax',
      salaryCurrency: parsed.fields.salaryCurrency ?? 'salaryCurrency',
      postedAt: parsed.fields.postedAt ?? 'postedAt',
      deadlineAt: parsed.fields.deadlineAt ?? 'deadlineAt',
      language: parsed.fields.language ?? 'language',
    };
    return dataRows.map((cells) => {
      const record: Record<string, unknown> = {};
      header.forEach((name, idx) => {
        record[name.trim()] = cells[idx] ?? '';
      });
      return mapRawListing(record, { listingsPath: '', pagination: { pageParam: 'page', startPage: 1, maxPages: 1, pageSizeParam: 'pageSize', pageSize: 100 }, fields: fieldConfig });
    });
  },

  normalize(raw: RawListing) {
    return normalizeListing(raw);
  },
};
