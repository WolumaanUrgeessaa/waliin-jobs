import { z } from 'zod';
import type { AdapterTestResult, RawListing, SafeHttpClient, SourceAdapter } from '../types.js';
import { normalizeListing } from '../normalize.js';

const manualConfigSchema = z.object({
  listings: z.array(z.record(z.string(), z.unknown())).max(500).default([]),
});

/**
 * Manual adapter: listings come from integrationConfig.listings (admin-provided).
 * Fetch does not call the network — manual sources are curated by editors.
 */
export const manualAdapter: SourceAdapter = {
  sourceType: 'MANUAL',

  validateConfig(config: unknown): z.infer<typeof manualConfigSchema> {
    return manualConfigSchema.parse(config ?? {});
  },

  async testConnection(_baseUrl: string, config: unknown, _client: SafeHttpClient): Promise<AdapterTestResult> {
    const parsed = manualConfigSchema.parse(config ?? {});
    return { ok: true, message: `Manual source with ${parsed.listings.length} staged listing(s)` };
  },

  async fetchListings(_baseUrl: string, config: unknown, _client: SafeHttpClient): Promise<RawListing[]> {
    const parsed = manualConfigSchema.parse(config ?? {});
    return parsed.listings.map((item) => item as RawListing);
  },

  normalize(raw: RawListing) {
    return normalizeListing(raw);
  },
};
