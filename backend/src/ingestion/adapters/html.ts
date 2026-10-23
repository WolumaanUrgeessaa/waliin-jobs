import { load } from 'cheerio';
import type { CheerioAPI } from 'cheerio';
import { XMLParser } from 'fast-xml-parser';
import { z } from 'zod';
import type { AdapterTestResult, RawListing, SafeHttpClient, SourceAdapter } from '../types.js';
import { normalizeListing } from '../normalize.js';

const selectorSpecSchema = z.object({
  selector: z.string().min(1).max(500),
  attr: z.string().max(100).optional(),
  html: z.boolean().optional(),
  self: z.boolean().optional(),
  regex: z.string().max(500).optional(),
  prefix: z.string().max(200).optional(),
  suffix: z.string().max(200).optional(),
});

const urlPatternSchema = z.string().max(500).optional();

const discoverySchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('sitemap'),
    url: z.string().url().optional(),
    urlPattern: urlPatternSchema,
    maxUrls: z.number().int().min(1).max(500).default(200),
  }),
  z.object({
    type: z.literal('sitemapIndex'),
    url: z.string().url().optional(),
    childPattern: z.string().max(500).optional(),
    urlPattern: urlPatternSchema,
    maxUrls: z.number().int().min(1).max(500).default(200),
  }),
  z.object({
    type: z.literal('listing'),
    url: z.string().url().optional(),
    maxPages: z.number().int().min(1).max(50).default(10),
    item: z.string().min(1).max(500),
    link: z.string().min(1).max(500),
    linkAttr: z.string().max(100).default('href'),
    next: z.string().max(500).optional(),
    urlPattern: urlPatternSchema,
    maxUrls: z.number().int().min(1).max(500).default(200),
  }),
]);

const detailSchema = z.object({
  source: z.enum(['page', 'listingItem']).default('page'),
  selectors: z.object({
    title: selectorSpecSchema,
    employer: selectorSpecSchema.optional(),
    description: selectorSpecSchema.optional(),
    location: selectorSpecSchema.optional(),
    region: selectorSpecSchema.optional(),
    city: selectorSpecSchema.optional(),
    employmentType: selectorSpecSchema.optional(),
    experienceLevel: selectorSpecSchema.optional(),
    salaryMin: selectorSpecSchema.optional(),
    salaryMax: selectorSpecSchema.optional(),
    salaryCurrency: selectorSpecSchema.optional(),
    postedAt: selectorSpecSchema.optional(),
    deadlineAt: selectorSpecSchema.optional(),
    applyUrl: selectorSpecSchema.optional(),
    externalId: selectorSpecSchema.optional(),
    language: selectorSpecSchema.optional(),
  }),
});

export const htmlConfigSchema = z.object({
  discovery: discoverySchema,
  detail: detailSchema,
});

export type HtmlConfig = z.infer<typeof htmlConfigSchema>;
type Discovery = z.infer<typeof discoverySchema>;
type DetailSelectors = z.infer<typeof detailSchema>['selectors'];
type SelectorSpec = z.infer<typeof selectorSpecSchema>;

const MAX_INDEX_CHILDREN = 20;

function compileRegex(source: string): RegExp {
  try {
    return new RegExp(source);
  } catch {
    throw new Error(`Invalid regex in selector config: ${source}`);
  }
}

function collapseWhitespace(value: string): string {
  return value.replace(/\s+/g, ' ').trim();
}

interface CheerioLike {
  length: number;
  first(): CheerioLike;
  attr(name: string): string | undefined;
  text(): string;
  html(): string | null;
  is(selector: string): boolean;
}

interface Scope {
  find: (selector: string) => CheerioLike;
  self?: CheerioLike;
}

function docScope($: CheerioAPI): Scope {
  return { find: (selector) => $.root().find(selector) };
}

function extract(scope: Scope, spec: SelectorSpec): string | null {
  const node = spec.self
    ? scope.self && scope.self.is(spec.selector)
      ? scope.self
      : null
    : scope.find(spec.selector).first();
  if (!node || node.length === 0) return null;
  let value: string | null;
  if (spec.attr) {
    value = node.attr(spec.attr) ?? null;
  } else if (spec.html) {
    value = node.html();
  } else {
    value = node.text();
  }
  if (value === null || value === undefined) return null;
  value = collapseWhitespace(value);
  if (spec.regex) {
    const match = compileRegex(spec.regex).exec(value);
    value = match ? (match[1] ?? match[0]).trim() : null;
    if (value === null) return null;
  }
  if (spec.prefix) value = `${spec.prefix}${value}`;
  if (spec.suffix) value = `${value}${spec.suffix}`;
  value = value.trim();
  return value.length > 0 ? value : null;
}

function parseXml(body: string): Record<string, unknown> {
  return new XMLParser({ ignoreAttributes: false, attributeNamePrefix: '@_' }).parse(body) as Record<
    string,
    unknown
  >;
}

function locsFromUrlset(doc: Record<string, unknown>): string[] {
  const urlset = doc.urlset as Record<string, unknown> | undefined;
  const urls = urlset?.url;
  const list = Array.isArray(urls) ? urls : urls ? [urls] : [];
  const out: string[] = [];
  for (const entry of list) {
    const loc = (entry as Record<string, unknown>)?.loc;
    if (typeof loc === 'string') out.push(loc);
    else if (loc && typeof loc === 'object') {
      const text = (loc as Record<string, unknown>)['#text'];
      if (typeof text === 'string') out.push(text);
    }
  }
  return out;
}

function childSitemaps(doc: Record<string, unknown>): string[] {
  const index = doc.sitemapindex as Record<string, unknown> | undefined;
  if (!index?.sitemap) return [];
  const list = Array.isArray(index.sitemap) ? index.sitemap : [index.sitemap];
  const out: string[] = [];
  for (const entry of list as unknown[]) {
    const loc = (entry as Record<string, unknown>)?.loc;
    if (typeof loc === 'string') out.push(loc);
  }
  return out;
}

function makeUrlFilter(pattern: string | undefined): (url: string) => boolean {
  if (!pattern) return () => true;
  const re = compileRegex(pattern);
  return (url) => re.test(url);
}

function absolutize(href: string, base: string): string | null {
  try {
    return new URL(href, base).toString();
  } catch {
    return null;
  }
}

async function discoverFromSitemaps(
  discovery: Extract<Discovery, { type: 'sitemap' | 'sitemapIndex' }>,
  baseUrl: string,
  client: SafeHttpClient,
  stopWhenFound = false,
): Promise<string[]> {
  const startUrl = discovery.url ?? baseUrl;
  const matches = makeUrlFilter(discovery.urlPattern);
  const collected: string[] = [];
  const seen = new Set<string>();
  const push = (urls: string[]) => {
    for (const u of urls) {
      if (collected.length >= discovery.maxUrls) return;
      if (seen.has(u) || !matches(u)) continue;
      seen.add(u);
      collected.push(u);
    }
  };

  const res = await client.get(startUrl);
  if (res.statusCode < 200 || res.statusCode >= 300) {
    throw new Error(`Sitemap returned HTTP ${res.statusCode}`);
  }
  const doc = parseXml(res.body);

  if (discovery.type === 'sitemap') {
    if ('sitemapindex' in doc) {
      throw new Error('URL points at a sitemap index; set discovery.type to "sitemapIndex"');
    }
    push(locsFromUrlset(doc));
    return collected;
  }

  if (!('sitemapindex' in doc)) {
    throw new Error('Response is not a sitemap index (missing <sitemapindex> root)');
  }
  const childRe = discovery.childPattern ? compileRegex(discovery.childPattern) : null;
  const children = childSitemaps(doc)
    .filter((c) => (childRe ? childRe.test(c) : true))
    .slice(0, MAX_INDEX_CHILDREN);
  for (const child of children) {
    if (collected.length >= discovery.maxUrls) break;
    const childRes = await client.get(child);
    if (childRes.statusCode < 200 || childRes.statusCode >= 300) continue;
    push(locsFromUrlset(parseXml(childRes.body)));
    if (stopWhenFound && collected.length > 0) break;
  }
  return collected;
}

async function discoverFromListing(
  discovery: Extract<Discovery, { type: 'listing' }>,
  baseUrl: string,
  client: SafeHttpClient,
  stopWhenFound = false,
): Promise<string[]> {
  const startUrl = discovery.url ?? baseUrl;
  const matches = makeUrlFilter(discovery.urlPattern);
  const collected: string[] = [];
  const seen = new Set<string>();
  let nextPageUrl: string | null = startUrl;
  const visitedPages = new Set<string>();
  let page = 0;

  while (
    nextPageUrl &&
    page < discovery.maxPages &&
    collected.length < discovery.maxUrls &&
    !(stopWhenFound && collected.length > 0)
  ) {
    if (visitedPages.has(nextPageUrl)) break;
    visitedPages.add(nextPageUrl);
    page += 1;
    const res = await client.get(nextPageUrl);
    if (res.statusCode < 200 || res.statusCode >= 300) {
      throw new Error(`Listing page returned HTTP ${res.statusCode}`);
    }
    const $ = load(res.body);
    $(discovery.item).each((_i, el) => {
      if (collected.length >= discovery.maxUrls) return;
      const href = $(el).find(discovery.link).first().attr(discovery.linkAttr);
      if (!href) return;
      const abs = absolutize(href, res.finalUrl);
      if (!abs || !matches(abs) || seen.has(abs)) return;
      seen.add(abs);
      collected.push(abs);
    });
    if (discovery.next) {
      const href = $(discovery.next).first().attr('href');
      const abs = href ? absolutize(href, res.finalUrl) : null;
      nextPageUrl = abs;
    } else {
      nextPageUrl = null;
    }
  }
  return collected;
}

function discoverUrls(
  discovery: Discovery,
  baseUrl: string,
  client: SafeHttpClient,
  stopWhenFound = false,
): Promise<string[]> {
  if (discovery.type === 'listing') return discoverFromListing(discovery, baseUrl, client, stopWhenFound);
  return discoverFromSitemaps(discovery, baseUrl, client, stopWhenFound);
}

function pickFields(scope: Scope, selectors: DetailSelectors): Omit<RawListing, 'url'> {
  const pick = (spec: SelectorSpec | undefined): string | null => (spec ? extract(scope, spec) : null);
  return {
    title: pick(selectors.title),
    employer: pick(selectors.employer),
    descriptionHtml: pick(selectors.description),
    location: pick(selectors.location),
    region: pick(selectors.region),
    city: pick(selectors.city),
    employmentType: pick(selectors.employmentType),
    experienceLevel: pick(selectors.experienceLevel),
    salaryMin: pick(selectors.salaryMin),
    salaryMax: pick(selectors.salaryMax),
    salaryCurrency: pick(selectors.salaryCurrency),
    postedAt: pick(selectors.postedAt),
    deadlineAt: pick(selectors.deadlineAt),
    applyUrl: pick(selectors.applyUrl),
    externalId: pick(selectors.externalId),
    language: pick(selectors.language),
  };
}

function validateHtmlConfig(config: unknown): HtmlConfig {
  const parsed = htmlConfigSchema.parse(config ?? {});
  if (parsed.detail.source === 'listingItem' && parsed.discovery.type !== 'listing') {
    throw new Error('detail.source "listingItem" requires discovery.type "listing"');
  }
  return parsed;
}

async function collectFromListingItems(
  config: HtmlConfig,
  baseUrl: string,
  client: SafeHttpClient,
): Promise<RawListing[]> {
  const discovery = config.discovery;
  if (discovery.type !== 'listing') throw new Error('collectFromListingItems requires listing discovery');
  const matches = makeUrlFilter(discovery.urlPattern);
  const listings: RawListing[] = [];
  let nextPageUrl: string | null = discovery.url ?? baseUrl;
  const visited = new Set<string>();
  let page = 0;

  while (nextPageUrl && page < discovery.maxPages && listings.length < discovery.maxUrls) {
    if (visited.has(nextPageUrl)) break;
    visited.add(nextPageUrl);
    page += 1;
    const res = await client.get(nextPageUrl);
    if (res.statusCode < 200 || res.statusCode >= 300) break;
    const $ = load(res.body);
    $(discovery.item).each((_i, el) => {
      if (listings.length >= discovery.maxUrls) return;
      const item = $(el);
      const href = item.find(discovery.link).first().attr(discovery.linkAttr);
      if (!href) return;
      const abs = absolutize(href, res.finalUrl);
      if (!abs || !matches(abs)) return;
      const fields = pickFields(
        { find: (selector) => item.find(selector), self: item },
        config.detail.selectors,
      );
      listings.push({ ...fields, url: abs });
    });
    if (discovery.next) {
      const href = $(discovery.next).first().attr('href');
      nextPageUrl = href ? absolutize(href, res.finalUrl) : null;
    } else {
      nextPageUrl = null;
    }
  }
  return listings;
}

export const htmlAdapter: SourceAdapter = {
  sourceType: 'HTML',

  validateConfig(config: unknown): HtmlConfig {
    return validateHtmlConfig(config);
  },

  async testConnection(baseUrl: string, config: unknown, client: SafeHttpClient): Promise<AdapterTestResult> {
    const parsed = validateHtmlConfig(config);
    try {
      const urls = await discoverUrls(parsed.discovery, baseUrl, client, true);
      return {
        ok: urls.length > 0,
        message:
          urls.length > 0
            ? `${urls.length} job URL(s) discovered (e.g. ${urls[0]})`
            : 'No job URLs discovered (check urlPattern / item selectors)',
        details: { discovered: urls.length, sample: urls.slice(0, 3) },
      };
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unknown discovery error';
      return { ok: false, message: message.slice(0, 300) };
    }
  },

  async fetchListings(baseUrl: string, config: unknown, client: SafeHttpClient): Promise<RawListing[]> {
    const parsed = validateHtmlConfig(config);

    if (parsed.detail.source === 'listingItem') {
      return collectFromListingItems(parsed, baseUrl, client);
    }

    const urls = await discoverUrls(parsed.discovery, baseUrl, client);
    const listings: RawListing[] = [];
    for (const url of urls) {
      const res = await client.get(url);
      if (res.statusCode < 200 || res.statusCode >= 300) continue;
      const $ = load(res.body);
      const fields = pickFields(docScope($), parsed.detail.selectors);
      listings.push({ ...fields, url });
    }
    return listings;
  },

  normalize(raw: RawListing) {
    return normalizeListing(raw);
  },
};
