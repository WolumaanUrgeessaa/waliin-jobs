import { XMLParser } from 'fast-xml-parser';
import { z } from 'zod';
import type { AdapterTestResult, RawListing, SafeHttpClient, SourceAdapter } from '../types.js';
import { normalizeListing } from '../normalize.js';

const rssConfigSchema = z.object({
  maxItems: z.number().int().min(1).max(1000).default(200),
});

type XmlNode = Record<string, unknown> | undefined;

function asArray(value: unknown): unknown[] {
  if (value === undefined || value === null) return [];
  return Array.isArray(value) ? value : [value];
}

function text(node: XmlNode, key: string): string | null {
  if (!node) return null;
  const value = node[key];
  if (typeof value === 'string') return value;
  if (value && typeof value === 'object') {
    const inner = value as Record<string, unknown>;
    if (typeof inner['#text'] === 'string') return inner['#text'];
    if (typeof inner['@_href'] === 'string') return inner['@_href'];
  }
  return null;
}

function toRawItem(item: XmlNode): RawListing {
  const link = text(item, 'link') ?? text(item, 'guid');
  const rawDescription = text(item, 'description') ?? text(item, 'content:encoded') ?? text(item, 'summary');
  return {
    externalId: text(item, 'guid') ?? link,
    url: link,
    title: text(item, 'title'),
    descriptionHtml: rawDescription,
    postedAt: text(item, 'pubDate') ?? text(item, 'published') ?? text(item, 'updated'),
  };
}

export const rssAdapter: SourceAdapter = {
  sourceType: 'RSS',

  validateConfig(config: unknown): z.infer<typeof rssConfigSchema> {
    return rssConfigSchema.parse(config ?? {});
  },

  async testConnection(baseUrl: string, config: unknown, client: SafeHttpClient): Promise<AdapterTestResult> {
    rssConfigSchema.parse(config ?? {});
    const response = await client.get(baseUrl);
    const looksLikeFeed = /<(rss|feed|atom)\b/i.test(response.body.slice(0, 2000));
    return {
      ok: response.statusCode >= 200 && response.statusCode < 300 && looksLikeFeed,
      message: looksLikeFeed ? `HTTP ${response.statusCode}, feed detected` : `HTTP ${response.statusCode}, no feed root element found`,
      details: { statusCode: response.statusCode },
    };
  },

  async fetchListings(baseUrl: string, config: unknown, client: SafeHttpClient): Promise<RawListing[]> {
    const parsed = rssConfigSchema.parse(config ?? {});
    const response = await client.get(baseUrl);
    if (response.statusCode < 200 || response.statusCode >= 300) {
      throw new Error(`Feed returned HTTP ${response.statusCode}`);
    }
    const parser = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: '@_' });
    let doc: Record<string, unknown>;
    try {
      doc = parser.parse(response.body) as Record<string, unknown>;
    } catch {
      throw new Error('Feed is not valid XML');
    }
    if (!doc.rss && !doc.feed) {
      throw new Error('Response is not valid RSS/Atom XML');
    }
    const rssChannel = doc.rss as XmlNode;
    const rssItems = rssChannel ? ((rssChannel.channel as XmlNode)?.item as unknown) : undefined;
    const feedRoot = doc.feed as XmlNode;
    const atomEntries = feedRoot?.entry;
    const items = [...asArray(rssItems), ...asArray(atomEntries)].slice(0, parsed.maxItems);
    return items.map((item) => toRawItem(item as XmlNode));
  },

  normalize(raw: RawListing) {
    return normalizeListing(raw);
  },
};
