import { z } from 'zod';
import type { RawListing, SafeHttpClient, SourceAdapter, AdapterTestResult } from '../types.js';
import { normalizeListing } from '../normalize.js';

const apiConfigSchema = z.object({
  listingsPath: z.string().max(200).default(''),
  pagination: z
    .object({
      pageParam: z.string().max(100).default('page'),
      startPage: z.number().int().min(1).default(1),
      maxPages: z.number().int().min(1).max(50).default(1),
      pageSizeParam: z.string().max(100).default('pageSize'),
      pageSize: z.number().int().min(1).max(200).default(100),
    })
    .prefault({}),
  fields: z
    .object({
      id: z.string().max(100).default('id'),
      url: z.string().max(100).default('url'),
      applyUrl: z.string().max(100).optional(),
      title: z.string().max(100).default('title'),
      employer: z.string().max(100).optional(),
      descriptionHtml: z.string().max(100).optional(),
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

export type ApiAdapterConfig = z.infer<typeof apiConfigSchema>;

function pick(record: Record<string, unknown>, path: string | undefined): unknown {
  if (!path) return undefined;
  return path.split('.').reduce<unknown>((acc, key) => {
    if (acc && typeof acc === 'object') return (acc as Record<string, unknown>)[key];
    return undefined;
  }, record);
}

export function mapRawListing(raw: Record<string, unknown>, config: ApiAdapterConfig): RawListing {
  const f = config.fields;
  const asString = (v: unknown): string | null => (typeof v === 'string' ? v : v == null ? null : String(v));
  return {
    externalId: asString(pick(raw, f.id)),
    url: asString(pick(raw, f.url)),
    applyUrl: asString(pick(raw, f.applyUrl)),
    title: asString(pick(raw, f.title)),
    employer: asString(pick(raw, f.employer)),
    descriptionHtml: asString(pick(raw, f.descriptionHtml)),
    descriptionText: asString(pick(raw, f.descriptionText)),
    location: asString(pick(raw, f.location)),
    region: asString(pick(raw, f.region)),
    city: asString(pick(raw, f.city)),
    employmentType: asString(pick(raw, f.employmentType)),
    experienceLevel: asString(pick(raw, f.experienceLevel)),
    salaryMin: pick(raw, f.salaryMin) as number | string | null | undefined,
    salaryMax: pick(raw, f.salaryMax) as number | string | null | undefined,
    salaryCurrency: asString(pick(raw, f.salaryCurrency)),
    postedAt: pick(raw, f.postedAt) as string | number | Date | null | undefined,
    deadlineAt: pick(raw, f.deadlineAt) as string | number | Date | null | undefined,
    language: asString(pick(raw, f.language)),
  };
}

export const apiAdapter: SourceAdapter = {
  sourceType: 'API',

  validateConfig(config: unknown): ApiAdapterConfig {
    return apiConfigSchema.parse(config ?? {});
  },

  async testConnection(baseUrl: string, config: unknown, client: SafeHttpClient): Promise<AdapterTestResult> {
    apiConfigSchema.parse(config ?? {});
    const response = await client.get(baseUrl);
    return {
      ok: response.statusCode >= 200 && response.statusCode < 300,
      message: `HTTP ${response.statusCode}`,
      details: { statusCode: response.statusCode, bytes: response.body.length },
    };
  },

  async fetchListings(baseUrl: string, config: unknown, client: SafeHttpClient): Promise<RawListing[]> {
    const parsed = apiConfigSchema.parse(config ?? {});
    const rawListings: RawListing[] = [];
    const base = new URL(baseUrl);
    for (let page = parsed.pagination.startPage; page < parsed.pagination.startPage + parsed.pagination.maxPages; page += 1) {
      const pageUrl = new URL(base.toString());
      pageUrl.searchParams.set(parsed.pagination.pageParam, String(page));
      pageUrl.searchParams.set(parsed.pagination.pageSizeParam, String(parsed.pagination.pageSize));
      const response = await client.get(pageUrl.toString());
      if (response.statusCode < 200 || response.statusCode >= 300) {
        throw new Error(`Source API returned HTTP ${response.statusCode}`);
      }
      let json: unknown;
      try {
        json = JSON.parse(response.body);
      } catch {
        throw new Error('Source API returned invalid JSON');
      }
      const container = parsed.listingsPath
        ? (pick(json as Record<string, unknown>, parsed.listingsPath) ?? [])
        : json;
      if (!Array.isArray(container)) {
        throw new Error('Source API listings path did not resolve to an array');
      }
      if (container.length === 0) break;
      for (const item of container) {
        if (item && typeof item === 'object') {
          rawListings.push(mapRawListing(item as Record<string, unknown>, parsed));
        }
      }
    }
    return rawListings;
  },

  normalize(raw: RawListing) {
    return normalizeListing(raw);
  },
};
