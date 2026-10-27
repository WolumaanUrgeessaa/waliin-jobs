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
  z.object({
    // Next.js pagination: fetch `<url>?<pageParam>=<N>` pages, read the
    // `#__NEXT_DATA__` JSON blob, walk items at `itemPath` (dot path to an array),
    // and render one job URL per item from `urlTemplate` (e.g. "/job/{slug}").
    type: z.literal('nextData'),
    url: z.string().url().optional(),
    pageParam: z.string().max(100).default('page'),
    startPage: z.number().int().min(0).max(10_000).default(1),
    maxPages: z.number().int().min(1).max(50).default(10),
    itemPath: z.string().min(1).max(500),
    urlTemplate: z.string().min(1).max(500),
    urlPattern: urlPatternSchema,
    maxUrls: z.number().int().min(1).max(500).default(200),
  }),
]);

// Dot-path field extraction for `nextDataItem` detail mode (mirrors the API
// adapter's `pick`): "company.name" style paths into each __NEXT_DATA__ item.
const dataFieldSchema = z.object({
  path: z.string().min(1).max(500),
  regex: z.string().max(500).optional(),
  prefix: z.string().max(200).optional(),
  suffix: z.string().max(200).optional(),
});

const dataFieldsSchema = z.object({
  externalId: dataFieldSchema.optional(),
  title: dataFieldSchema.optional(),
  employer: dataFieldSchema.optional(),
  descriptionHtml: dataFieldSchema.optional(),
  descriptionText: dataFieldSchema.optional(),
  location: dataFieldSchema.optional(),
  region: dataFieldSchema.optional(),
  city: dataFieldSchema.optional(),
  employmentType: dataFieldSchema.optional(),
  experienceLevel: dataFieldSchema.optional(),
  salaryMin: dataFieldSchema.optional(),
  salaryMax: dataFieldSchema.optional(),
  salaryCurrency: dataFieldSchema.optional(),
  postedAt: dataFieldSchema.optional(),
  deadlineAt: dataFieldSchema.optional(),
  applyUrl: dataFieldSchema.optional(),
  language: dataFieldSchema.optional(),
});

const detailSchema = z.object({
  source: z.enum(['page', 'listingItem', 'nextDataItem']).default('page'),
  selectors: z
    .object({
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
    })
    .optional(),
  fields: dataFieldsSchema.optional(),
});

export const htmlConfigSchema = z.object({
  discovery: discoverySchema,
  detail: detailSchema,
});

export type HtmlConfig = z.infer<typeof htmlConfigSchema>;
type Discovery = z.infer<typeof discoverySchema>;
type Detail = z.infer<typeof detailSchema>;
type DetailSelectors = NonNullable<Detail['selectors']>;
type DataFieldSpec = z.infer<typeof dataFieldSchema>;
type DataFields = NonNullable<Detail['fields']>;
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

function pickPath(record: unknown, path: string): unknown {
  return path.split('.').reduce<unknown>((acc, key) => {
    if (acc && typeof acc === 'object') return (acc as Record<string, unknown>)[key];
    return undefined;
  }, record);
}

function parseNextDataScript(body: string): unknown {
  const $ = load(body);
  const raw = $('#__NEXT_DATA__').first().text();
  if (!raw.trim()) {
    throw new Error('Page has no #__NEXT_DATA__ script tag');
  }
  try {
    return JSON.parse(raw);
  } catch {
    throw new Error('#__NEXT_DATA__ content is not valid JSON');
  }
}

function renderUrlTemplate(
  template: string,
  item: Record<string, unknown>,
  base: string,
): string | null {
  let ok = true;
  const rendered = template.replace(/\{([a-zA-Z0-9_.-]+)\}/g, (_match, key: string) => {
    const value = pickPath(item, key);
    if (typeof value === 'string' && value.trim()) return encodeURIComponent(value.trim());
    if (typeof value === 'number') return String(value);
    ok = false;
    return '';
  });
  if (!ok) return null;
  return absolutize(rendered, base);
}

interface NextDataEntry {
  item: Record<string, unknown>;
  url: string;
}

async function walkNextData(
  discovery: Extract<Discovery, { type: 'nextData' }>,
  baseUrl: string,
  client: SafeHttpClient,
  stopWhenFound = false,
): Promise<NextDataEntry[]> {
  const base = discovery.url ?? baseUrl;
  const matches = makeUrlFilter(discovery.urlPattern);
  const collected: NextDataEntry[] = [];
  const seen = new Set<string>();
  const firstPage = discovery.startPage;

  for (let page = firstPage; page < firstPage + discovery.maxPages; page += 1) {
    if (collected.length >= discovery.maxUrls) break;
    if (stopWhenFound && collected.length > 0) break;
    const sep = base.includes('?') ? '&' : '?';
    const pageUrl = `${base}${sep}${encodeURIComponent(discovery.pageParam)}=${page}`;
    const res = await client.get(pageUrl);
    if (res.statusCode < 200 || res.statusCode >= 300) {
      // A failed first page means the config (or the site) is broken; later pages
      // simply end pagination (many sites 404 past the last page).
      if (page === firstPage) throw new Error(`Listing page returned HTTP ${res.statusCode}`);
      break;
    }
    let doc: unknown;
    try {
      doc = parseNextDataScript(res.body);
    } catch (err) {
      if (page === firstPage) throw err;
      break;
    }
    const raw = pickPath(doc, discovery.itemPath);
    if (!Array.isArray(raw) || raw.length === 0) break; // empty page → done
    let added = 0;
    for (const entry of raw) {
      if (collected.length >= discovery.maxUrls) break;
      if (!entry || typeof entry !== 'object') continue;
      const item = entry as Record<string, unknown>;
      const url = renderUrlTemplate(discovery.urlTemplate, item, res.finalUrl);
      if (!url || !matches(url) || seen.has(url)) continue;
      seen.add(url);
      collected.push({ item, url });
      added += 1;
    }
    if (added === 0) break; // no new URLs on this page → done
  }
  return collected;
}

function pickDataField(item: Record<string, unknown>, spec: DataFieldSpec | undefined): string | null {
  if (!spec) return null;
  const raw = pickPath(item, spec.path);
  let value: string | null;
  if (typeof raw === 'string') value = raw;
  else if (typeof raw === 'number' || typeof raw === 'boolean') value = String(raw);
  else value = null;
  if (value === null) return null;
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

function mapNextDataItem(item: Record<string, unknown>, fields: DataFields): Omit<RawListing, 'url'> {
  const pick = (spec: DataFieldSpec | undefined) => pickDataField(item, spec);
  return {
    externalId: pick(fields.externalId),
    title: pick(fields.title),
    employer: pick(fields.employer),
    descriptionHtml: pick(fields.descriptionHtml),
    descriptionText: pick(fields.descriptionText),
    location: pick(fields.location),
    region: pick(fields.region),
    city: pick(fields.city),
    employmentType: pick(fields.employmentType),
    experienceLevel: pick(fields.experienceLevel),
    salaryMin: pick(fields.salaryMin),
    salaryMax: pick(fields.salaryMax),
    salaryCurrency: pick(fields.salaryCurrency),
    postedAt: pick(fields.postedAt),
    deadlineAt: pick(fields.deadlineAt),
    applyUrl: pick(fields.applyUrl),
    language: pick(fields.language),
  };
}

function discoverUrls(
  discovery: Discovery,
  baseUrl: string,
  client: SafeHttpClient,
  stopWhenFound = false,
): Promise<string[]> {
  if (discovery.type === 'listing') return discoverFromListing(discovery, baseUrl, client, stopWhenFound);
  if (discovery.type === 'nextData') {
    return walkNextData(discovery, baseUrl, client, stopWhenFound).then((entries) =>
      entries.map((entry) => entry.url),
    );
  }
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

function requireSelectors(detail: Detail): DetailSelectors {
  if (!detail.selectors) {
    throw new Error(`detail.selectors is required for detail.source "${detail.source}"`);
  }
  return detail.selectors;
}

function validateHtmlConfig(config: unknown): HtmlConfig {
  const parsed = htmlConfigSchema.parse(config ?? {});
  if (parsed.detail.source === 'listingItem' && parsed.discovery.type !== 'listing') {
    throw new Error('detail.source "listingItem" requires discovery.type "listing"');
  }
  if (parsed.detail.source === 'nextDataItem' && parsed.discovery.type !== 'nextData') {
    throw new Error('detail.source "nextDataItem" requires discovery.type "nextData"');
  }
  if (parsed.discovery.type === 'nextData') {
    if (parsed.detail.source !== 'nextDataItem') {
      throw new Error('discovery.type "nextData" requires detail.source "nextDataItem"');
    }
    if (!/\{[^{}]+\}/.test(parsed.discovery.urlTemplate)) {
      throw new Error('discovery.urlTemplate for "nextData" must contain at least one {placeholder}');
    }
    if (!parsed.detail.fields?.title) {
      throw new Error('detail.fields.title is required for detail.source "nextDataItem"');
    }
  }
  if ((parsed.detail.source === 'page' || parsed.detail.source === 'listingItem') && !parsed.detail.selectors) {
    throw new Error(`detail.selectors is required for detail.source "${parsed.detail.source}"`);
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
        requireSelectors(config.detail),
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

    if (parsed.detail.source === 'nextDataItem') {
      const discovery = parsed.discovery;
      if (discovery.type !== 'nextData') {
        throw new Error('detail.source "nextDataItem" requires discovery.type "nextData"');
      }
      const fields = parsed.detail.fields;
      if (!fields?.title) {
        throw new Error('detail.fields.title is required for detail.source "nextDataItem"');
      }
      // Items come straight from the listing page payloads — no detail fetches.
      const entries = await walkNextData(discovery, baseUrl, client);
      return entries.map(({ item, url }) => ({ ...mapNextDataItem(item, fields), url }));
    }

    const selectors = requireSelectors(parsed.detail);
    const urls = await discoverUrls(parsed.discovery, baseUrl, client);
    const listings: RawListing[] = [];
    for (const url of urls) {
      const res = await client.get(url);
      if (res.statusCode < 200 || res.statusCode >= 300) continue;
      const $ = load(res.body);
      const fields = pickFields(docScope($), selectors);
      listings.push({ ...fields, url });
    }
    return listings;
  },

  normalize(raw: RawListing) {
    return normalizeListing(raw);
  },
};
