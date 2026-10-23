import { describe, expect, it } from 'vitest';
import { htmlAdapter } from '../src/ingestion/adapters/html.js';
import { getAdapter } from '../src/ingestion/adapters/index.js';
import type { RawListing, SafeHttpClient } from '../src/ingestion/types.js';

function at(listings: RawListing[], index: number): RawListing {
  const item = listings[index];
  if (!item) throw new Error(`Missing listing at index ${index} (got ${listings.length})`);
  return item;
}

function stubClient(responses: Record<string, { statusCode: number; body: string }>): SafeHttpClient {
  return {
    get: async (url: string) => {
      const entry = responses[url];
      if (!entry) throw new Error(`Unexpected URL in stub client: ${url}`);
      return { ...entry, finalUrl: url };
    },
  };
}

const JOB1_URL = 'https://board.test/job/123-senior-nodejs-engineer';
const JOB2_URL = 'https://board.test/job/456-frontend-developer';

const sitemapXml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>${JOB1_URL}</loc></url>
  <url><loc>${JOB2_URL}</loc></url>
  <url><loc>https://board.test/category/it-software</loc></url>
</urlset>`;

const detail1 = `<!doctype html><html><body>
  <div class="job-header" data-job-id="123">
    <h1 class="job-title"> Senior   NodeJS Engineer </h1>
    <span class="company-name">Acme Ethiopia</span>
    <span class="job-location">Addis Ababa</span>
    <span class="job-type">Full Time</span>
    <time class="posted-date" datetime="2026-10-01T10:00:00Z">Oct 1</time>
    <span class="deadline">Deadline: 2026-11-15</span>
    <span class="salary">ETB 5000 - 8000</span>
  </div>
  <div class="job-description"><p>We build <strong>payments</strong> systems.</p></div>
  <a class="apply-btn" href="https://board.test/apply/123">Apply</a>
</body></html>`;

const detail2 = `<!doctype html><html><body>
  <div class="job-header" data-job-id="456">
    <h1 class="job-title">Frontend Developer</h1>
    <span class="company-name">Buna Tech</span>
    <span class="job-location">Remote</span>
    <span class="job-type">Contract</span>
    <time class="posted-date" datetime="2026-10-05T08:00:00Z">Oct 5</time>
  </div>
  <div class="job-description"><p>React dashboards.</p></div>
  <a class="apply-btn" href="https://board.test/apply/456">Apply</a>
</body></html>`;

const detailSelectors = {
  title: { selector: 'h1.job-title' },
  employer: { selector: '.company-name' },
  description: { selector: '.job-description', html: true },
  location: { selector: '.job-location' },
  employmentType: { selector: '.job-type' },
  postedAt: { selector: 'time.posted-date', attr: 'datetime' },
  deadlineAt: { selector: '.deadline', regex: '(\\d{4}-\\d{2}-\\d{2})' },
  salaryMin: { selector: '.salary', regex: '(\\d+)' },
  salaryMax: { selector: '.salary', regex: '-\\s*(\\d+)' },
  salaryCurrency: { selector: '.salary', regex: '^(\\w+)' },
  applyUrl: { selector: 'a.apply-btn', attr: 'href' },
  externalId: { selector: 'div.job-header', attr: 'data-job-id' },
};

const sitemapConfig = {
  discovery: { type: 'sitemap' as const, urlPattern: '/job/' },
  detail: { selectors: detailSelectors },
};

describe('HTML adapter registration and config', () => {
  it('is registered for source type HTML', () => {
    expect(getAdapter('HTML')).toBe(htmlAdapter);
  });

  it('applies schema defaults', () => {
    const parsed = htmlAdapter.validateConfig(sitemapConfig) as {
      discovery: { maxUrls: number };
      detail: { source: string };
    };
    expect(parsed.discovery.maxUrls).toBe(200);
    expect(parsed.detail.source).toBe('page');
  });

  it('rejects an empty config', () => {
    expect(() => htmlAdapter.validateConfig({})).toThrow();
  });

  it('rejects listingItem detail source with sitemap discovery', () => {
    expect(() =>
      htmlAdapter.validateConfig({
        discovery: { type: 'sitemap' },
        detail: { source: 'listingItem', selectors: { title: { selector: 'h1' } } },
      }),
    ).toThrow(/listingItem/);
  });
});

describe('HTML adapter sitemap discovery', () => {
  const client = stubClient({
    'https://board.test/sitemap.xml': { statusCode: 200, body: sitemapXml },
    [JOB1_URL]: { statusCode: 200, body: detail1 },
    [JOB2_URL]: { statusCode: 200, body: detail2 },
  });

  it('fetches detail pages for matching URLs only', async () => {
    const listings = await htmlAdapter.fetchListings('https://board.test/sitemap.xml', sitemapConfig, client);
    expect(listings).toHaveLength(2);
    expect(at(listings, 0).url).toBe(JOB1_URL);
    expect(at(listings, 0).title).toBe('Senior NodeJS Engineer');
    expect(at(listings, 0).employer).toBe('Acme Ethiopia');
    expect(at(listings, 0).employmentType).toBe('Full Time');
    expect(at(listings, 0).externalId).toBe('123');
    expect(at(listings, 0).applyUrl).toBe('https://board.test/apply/123');
    expect(at(listings, 0).postedAt).toBe('2026-10-01T10:00:00Z');
    expect(at(listings, 0).deadlineAt).toBe('2026-11-15');
    expect(at(listings, 0).salaryMin).toBe('5000');
    expect(at(listings, 0).salaryMax).toBe('8000');
    expect(at(listings, 0).salaryCurrency).toBe('ETB');
    expect(at(listings, 0).descriptionHtml).toContain('<p>');
    expect(at(listings, 1).title).toBe('Frontend Developer');
  });

  it('honours maxUrls cap', async () => {
    const listings = await htmlAdapter.fetchListings(
      'https://board.test/sitemap.xml',
      { ...sitemapConfig, discovery: { ...sitemapConfig.discovery, maxUrls: 1 } },
      client,
    );
    expect(listings).toHaveLength(1);
  });

  it('errors when given a sitemap index URL', async () => {
    const indexClient = stubClient({
      'https://board.test/sitemap.xml': { statusCode: 200, body: '<sitemapindex></sitemapindex>' },
    });
    await expect(
      htmlAdapter.fetchListings('https://board.test/sitemap.xml', sitemapConfig, indexClient),
    ).rejects.toThrow(/sitemapIndex/);
  });

  it('reports discovery via testConnection', async () => {
    const result = await htmlAdapter.testConnection('https://board.test/sitemap.xml', sitemapConfig, client);
    expect(result.ok).toBe(true);
    expect(result.message).toContain('2 job URL(s)');
  });

  it('returns ok:false when discovery fails', async () => {
    const result = await htmlAdapter.testConnection(
      'https://board.test/sitemap.xml',
      sitemapConfig,
      stubClient({}),
    );
    expect(result.ok).toBe(false);
    expect(result.message).toContain('Unexpected URL');
  });
});

describe('HTML adapter sitemap index discovery', () => {
  const indexXml = `<?xml version="1.0" encoding="UTF-8"?>
<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <sitemap><loc>https://reporter.test/job-sitemap1.xml</loc></sitemap>
  <sitemap><loc>https://reporter.test/other-sitemap.xml</loc></sitemap>
</sitemapindex>`;
  const jobsXml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>${JOB1_URL}</loc></url>
</urlset>`;

  it('follows only matching child sitemaps', async () => {
    const client = stubClient({
      'https://reporter.test/sitemap_index.xml': { statusCode: 200, body: indexXml },
      'https://reporter.test/job-sitemap1.xml': { statusCode: 200, body: jobsXml },
      [JOB1_URL]: { statusCode: 200, body: detail1 },
    });
    const listings = await htmlAdapter.fetchListings(
      'https://reporter.test/sitemap_index.xml',
      {
        discovery: { type: 'sitemapIndex', childPattern: 'job-sitemap' },
        detail: { selectors: detailSelectors },
      },
      client,
    );
    expect(listings).toHaveLength(1);
    expect(at(listings, 0).title).toBe('Senior NodeJS Engineer');
  });
});

describe('HTML adapter listing discovery', () => {
  const page1 = `<!doctype html><html><body>
    <div class="job-card"><a class="job-link" href="/job/123-senior-nodejs-engineer">A</a></div>
    <div class="job-card"><a class="job-link" href="https://board.test/job/456-frontend-developer">B</a></div>
    <div class="job-card"><a class="job-link" href="/category/it-software">C</a></div>
    <a class="next-page" href="/jobs?page=2">Next</a>
  </body></html>`;
  const page2 = `<!doctype html><html><body>
    <div class="job-card"><a class="job-link" href="/job/789-devops-engineer">D</a></div>
  </body></html>`;

  const config = {
    discovery: {
      type: 'listing' as const,
      url: 'https://board.test/jobs',
      item: 'div.job-card',
      link: 'a.job-link',
      next: 'a.next-page',
      urlPattern: '/job/',
      maxUrls: 100,
    },
    detail: { selectors: detailSelectors },
  };

  it('follows pagination, resolves relative links, filters non-job URLs', async () => {
    const client = stubClient({
      'https://board.test/jobs': { statusCode: 200, body: page1 },
      'https://board.test/jobs?page=2': { statusCode: 200, body: page2 },
      [JOB1_URL]: { statusCode: 200, body: detail1 },
      [JOB2_URL]: { statusCode: 200, body: detail2 },
      'https://board.test/job/789-devops-engineer': { statusCode: 200, body: detail1 },
    });
    const listings = await htmlAdapter.fetchListings('https://board.test/jobs', config, client);
    expect(listings.map((l) => l.url)).toEqual([
      JOB1_URL,
      JOB2_URL,
      'https://board.test/job/789-devops-engineer',
    ]);
    expect(at(listings, 0).title).toBe('Senior NodeJS Engineer');
  });

  it('reports discovered links via testConnection', async () => {
    const client = stubClient({ 'https://board.test/jobs': { statusCode: 200, body: page1 } });
    const result = await htmlAdapter.testConnection('https://board.test/jobs', config, client);
    expect(result.ok).toBe(true);
    expect(result.message).toContain('2 job URL(s)');
  });

  it('returns ok:false when no items match', async () => {
    const client = stubClient({ 'https://board.test/jobs': { statusCode: 200, body: '<div>nothing</div>' } });
    const result = await htmlAdapter.testConnection('https://board.test/jobs', config, client);
    expect(result.ok).toBe(false);
    expect(result.message).toContain('No job URLs');
  });
});

describe('HTML adapter listingItem detail source', () => {
  const listingHtml = `<!doctype html><html><body>
    <div class="job-card" data-job-id="123">
      <a class="job-link" href="/job/123-senior-nodejs-engineer"><span class="card-title">Senior NodeJS Engineer</span></a>
      <span class="card-company">Acme Ethiopia</span>
      <span class="card-location">Addis Ababa</span>
      <span class="card-type">Full Time</span>
    </div>
    <div class="job-card" data-job-id="456">
      <a class="job-link" href="/job/456-frontend-developer"><span class="card-title">Frontend Developer</span></a>
      <span class="card-company">Buna Tech</span>
      <span class="card-location">Remote</span>
      <span class="card-type">Contract</span>
    </div>
  </body></html>`;

  it('extracts fields from listing blocks without fetching detail pages', async () => {
    const client = stubClient({
      'https://board.test/jobs': { statusCode: 200, body: listingHtml },
    });
    const listings = await htmlAdapter.fetchListings(
      'https://board.test/jobs',
      {
        discovery: { type: 'listing', item: 'div.job-card', link: 'a.job-link' },
        detail: {
          source: 'listingItem',
          selectors: {
            title: { selector: '.card-title' },
            employer: { selector: '.card-company' },
            location: { selector: '.card-location' },
            employmentType: { selector: '.card-type' },
            externalId: { selector: 'div.job-card', self: true, attr: 'data-job-id' },
          },
        },
      },
      client,
    );
    expect(listings).toHaveLength(2);
    expect(at(listings, 0).title).toBe('Senior NodeJS Engineer');
    expect(at(listings, 0).url).toBe(JOB1_URL);
    expect(at(listings, 0).externalId).toBe('123');
    expect(at(listings, 1).title).toBe('Frontend Developer');
    expect(at(listings, 1).employmentType).toBe('Contract');
  });
});

describe('HTML adapter normalization and errors', () => {
  it('normalizes extracted fields into a NormalizedListing', async () => {
    const client = stubClient({
      'https://board.test/sitemap.xml': { statusCode: 200, body: sitemapXml },
      [JOB1_URL]: { statusCode: 200, body: detail1 },
      [JOB2_URL]: { statusCode: 200, body: detail2 },
    });
    const listings = await htmlAdapter.fetchListings('https://board.test/sitemap.xml', sitemapConfig, client);
    const normalized = htmlAdapter.normalize(at(listings, 0), { sourceId: 'test-source' });
    expect(normalized).not.toBeNull();
    expect(normalized?.title).toBe('Senior NodeJS Engineer');
    expect(normalized?.canonicalUrl).toBe(JOB1_URL);
    expect(normalized?.employmentType).toBe('FULL_TIME');
    expect(normalized?.salaryMin).toBe(5000);
    expect(normalized?.salaryMax).toBe(8000);
    expect(normalized?.salaryCurrency).toBe('ETB');
    expect(normalized?.postedAt).toBeInstanceOf(Date);
    expect(normalized?.descriptionText).toContain('payments');
    expect(normalized?.language).toBe('en');
  });

  it('skips detail pages that do not yield a title', async () => {
    const bare = '<html><body><div class="job-header" data-job-id="0"></div></body></html>';
    const client = stubClient({
      'https://board.test/sitemap.xml': { statusCode: 200, body: sitemapXml },
      [JOB1_URL]: { statusCode: 200, body: bare },
      [JOB2_URL]: { statusCode: 200, body: bare },
    });
    const listings = await htmlAdapter.fetchListings('https://board.test/sitemap.xml', sitemapConfig, client);
    expect(listings).toHaveLength(2);
    expect(htmlAdapter.normalize(at(listings, 0), { sourceId: 'test-source' })).toBeNull();
  });

  it('throws a clear error for an invalid selector regex', async () => {
    const client = stubClient({
      'https://board.test/sitemap.xml': { statusCode: 200, body: sitemapXml },
      [JOB1_URL]: { statusCode: 200, body: detail1 },
    });
    await expect(
      htmlAdapter.fetchListings(
        'https://board.test/sitemap.xml',
        {
          discovery: { type: 'sitemap', urlPattern: '/job/' },
          detail: { selectors: { title: { selector: 'h1', regex: '(' } } },
        },
        client,
      ),
    ).rejects.toThrow(/Invalid regex/);
  });

  it('skips detail pages that return non-2xx', async () => {
    const client = stubClient({
      'https://board.test/sitemap.xml': { statusCode: 200, body: sitemapXml },
      [JOB1_URL]: { statusCode: 404, body: '' },
      [JOB2_URL]: { statusCode: 200, body: detail2 },
    });
    const listings = await htmlAdapter.fetchListings('https://board.test/sitemap.xml', sitemapConfig, client);
    expect(listings).toHaveLength(1);
    expect(at(listings, 0).title).toBe('Frontend Developer');
  });
});
