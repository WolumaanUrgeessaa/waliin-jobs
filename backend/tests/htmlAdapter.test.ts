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

describe('HTML adapter nextData config validation', () => {
  const validConfig = {
    discovery: {
      type: 'nextData' as const,
      url: 'https://board.test/jobs',
      itemPath: 'props.pageProps.jobs.data',
      urlTemplate: 'https://board.test/job/{slug}',
    },
    detail: {
      source: 'nextDataItem' as const,
      fields: { title: { path: 'title' } },
    },
  };

  it('accepts a valid nextData config and applies defaults', () => {
    const parsed = htmlAdapter.validateConfig(validConfig) as {
      discovery: { pageParam: string; startPage: number; maxPages: number; maxUrls: number };
    };
    expect(parsed.discovery.pageParam).toBe('page');
    expect(parsed.discovery.startPage).toBe(1);
    expect(parsed.discovery.maxPages).toBe(10);
    expect(parsed.discovery.maxUrls).toBe(200);
  });

  it('rejects nextDataItem detail source with non-nextData discovery', () => {
    expect(() =>
      htmlAdapter.validateConfig({
        discovery: { type: 'sitemap' },
        detail: { source: 'nextDataItem', fields: { title: { path: 'title' } } },
      }),
    ).toThrow(/nextDataItem/);
  });

  it('rejects nextData discovery with a selector-based detail source', () => {
    expect(() =>
      htmlAdapter.validateConfig({
        discovery: {
          type: 'nextData',
          url: 'https://board.test/jobs',
          itemPath: 'props.pageProps.jobs.data',
          urlTemplate: 'https://board.test/job/{slug}',
        },
        detail: { selectors: { title: { selector: 'h1' } } },
      }),
    ).toThrow(/nextData/);
  });

  it('rejects a urlTemplate without a placeholder', () => {
    expect(() =>
      htmlAdapter.validateConfig({
        ...validConfig,
        discovery: { ...validConfig.discovery, urlTemplate: 'https://board.test/job/static' },
      }),
    ).toThrow(/\{placeholder\}/);
  });

  it('rejects nextDataItem without fields.title', () => {
    expect(() =>
      htmlAdapter.validateConfig({
        ...validConfig,
        detail: { source: 'nextDataItem', fields: { employer: { path: 'company.name' } } },
      }),
    ).toThrow(/fields\.title/);
  });

  it('rejects page detail source without selectors', () => {
    expect(() =>
      htmlAdapter.validateConfig({
        discovery: { type: 'sitemap' },
        detail: { source: 'page' },
      }),
    ).toThrow(/selectors/);
  });
});

describe('HTML adapter nextData discovery and nextDataItem detail', () => {
  const jobItem = (slug: string, title: string) => ({
    id: `encrypted-blob-${slug}`,
    slug,
    title,
    date_published: '2026-10-20T08:00:00.000000Z',
    date_expiry: '2026-11-05T23:59:59.000000Z',
    state: 'Addis Ababa',
    description: `<p>${title} role description.</p>`,
    company: { id: 'encrypted-company', name: 'Acme Ethiopia' },
    career_page_link: '',
  });

  function nextPageHtml(items: unknown[]): string {
    return `<!doctype html><html><head><title>Jobs</title></head><body><script id="__NEXT_DATA__" type="application/json">${JSON.stringify(
      { props: { pageProps: { jobs: { data: items } } } },
    )}</script></body></html>`;
  }

  const config = {
    discovery: {
      type: 'nextData' as const,
      url: 'https://board.test/jobs',
      itemPath: 'props.pageProps.jobs.data',
      urlTemplate: 'https://board.test/job/{slug}',
      urlPattern: '/job/',
    },
    detail: {
      source: 'nextDataItem' as const,
      fields: {
        externalId: { path: 'slug' },
        title: { path: 'title' },
        employer: { path: 'company.name' },
        descriptionHtml: { path: 'description' },
        region: { path: 'state' },
        postedAt: { path: 'date_published' },
        deadlineAt: { path: 'date_expiry' },
        applyUrl: { path: 'career_page_link' },
      },
    },
  };

  const page1 = nextPageHtml([jobItem('123-senior-nodejs-engineer', 'Senior NodeJS Engineer'), jobItem('456-frontend-developer', 'Frontend Developer')]);
  const page2 = nextPageHtml([jobItem('789-devops-engineer', 'DevOps Engineer')]);
  const emptyPage = nextPageHtml([]);

  it('paginates, renders URLs from the template, and maps dot-path fields without detail fetches', async () => {
    const client = stubClient({
      'https://board.test/jobs?page=1': { statusCode: 200, body: page1 },
      'https://board.test/jobs?page=2': { statusCode: 200, body: page2 },
      'https://board.test/jobs?page=3': { statusCode: 200, body: emptyPage },
    });
    const listings = await htmlAdapter.fetchListings('https://board.test/jobs', config, client);
    expect(listings.map((l) => l.url)).toEqual([
      'https://board.test/job/123-senior-nodejs-engineer',
      'https://board.test/job/456-frontend-developer',
      'https://board.test/job/789-devops-engineer',
    ]);
    expect(at(listings, 0).externalId).toBe('123-senior-nodejs-engineer');
    expect(at(listings, 0).title).toBe('Senior NodeJS Engineer');
    expect(at(listings, 0).employer).toBe('Acme Ethiopia');
    expect(at(listings, 0).descriptionHtml).toBe('<p>Senior NodeJS Engineer role description.</p>');
    expect(at(listings, 0).region).toBe('Addis Ababa');
    expect(at(listings, 0).postedAt).toBe('2026-10-20T08:00:00.000000Z');
    expect(at(listings, 0).deadlineAt).toBe('2026-11-05T23:59:59.000000Z');
    expect(at(listings, 0).applyUrl).toBeNull(); // empty string → null
    expect(at(listings, 2).title).toBe('DevOps Engineer');
    // Only listing pages were fetched — any detail fetch would throw Unexpected URL.
  });

  it('stops when a page yields no new URLs', async () => {
    const client = stubClient({
      'https://board.test/jobs?page=1': { statusCode: 200, body: page1 },
      'https://board.test/jobs?page=2': { statusCode: 200, body: page1 }, // all duplicates
    });
    const listings = await htmlAdapter.fetchListings('https://board.test/jobs', config, client);
    expect(listings).toHaveLength(2);
  });

  it('honours maxPages and maxUrls caps', async () => {
    const client = stubClient({
      'https://board.test/jobs?page=1': { statusCode: 200, body: page1 },
      'https://board.test/jobs?page=2': { statusCode: 200, body: page2 },
    });
    const byPages = await htmlAdapter.fetchListings(
      'https://board.test/jobs',
      { ...config, discovery: { ...config.discovery, maxPages: 1 } },
      client,
    );
    expect(byPages).toHaveLength(2);
    const byUrls = await htmlAdapter.fetchListings(
      'https://board.test/jobs',
      { ...config, discovery: { ...config.discovery, maxUrls: 1 } },
      client,
    );
    expect(byUrls).toHaveLength(1);
  });

  it('skips items whose rendered URL does not match urlPattern', async () => {
    const client = stubClient({
      'https://board.test/jobs?page=1': {
        statusCode: 200,
        body: nextPageHtml([
          jobItem('123-senior-nodejs-engineer', 'Senior NodeJS Engineer'),
          jobItem('999-company-profile', 'Not A Job'),
        ]),
      },
      'https://board.test/jobs?page=2': { statusCode: 200, body: emptyPage },
    });
    const listings = await htmlAdapter.fetchListings(
      'https://board.test/jobs',
      {
        ...config,
        // Both slugs render under /job-or-page/; only /page/ matches the pattern.
        discovery: {
          ...config.discovery,
          urlTemplate: 'https://board.test/job-or-page/{slug}',
          urlPattern: '/page/',
        },
      },
      client,
    );
    expect(listings.map((l) => l.url)).toEqual([]);
  });

  it('URL-encodes placeholder values into the rendered URL', async () => {
    const client = stubClient({
      'https://board.test/jobs?page=1': {
        statusCode: 200,
        body: nextPageHtml([jobItem('a b/c&d', 'Odd Slug Job')]),
      },
      'https://board.test/jobs?page=2': { statusCode: 200, body: emptyPage },
    });
    const listings = await htmlAdapter.fetchListings(
      'https://board.test/jobs',
      { ...config, discovery: { ...config.discovery, urlPattern: '/job/' } },
      client,
    );
    expect(at(listings, 0).url).toBe('https://board.test/job/a%20b%2Fc%26d');
    expect(at(listings, 0).title).toBe('Odd Slug Job');
  });

  it('applies regex/prefix/suffix and numeric coercion to data fields', async () => {
    const client = stubClient({
      'https://board.test/jobs?page=1': {
        statusCode: 200,
        body: nextPageHtml([
          {
            slug: '123-numeric-id',
            jobId: 133836,
            title: 'Field Officer',
            deadline_raw: '2026-10-26 T21:00 ',
            company: { name: '  Acme  P.L.C  ' },
          },
        ]),
      },
      'https://board.test/jobs?page=2': { statusCode: 200, body: emptyPage },
    });
    const listings = await htmlAdapter.fetchListings(
      'https://board.test/jobs',
      {
        discovery: config.discovery,
        detail: {
          source: 'nextDataItem' as const,
          fields: {
            title: { path: 'title' },
            externalId: { path: 'jobId' }, // numeric → string
            deadlineAt: { path: 'deadline_raw', regex: '([0-9]{4}-[0-9]{2}-[0-9]{2})' },
            employer: { path: 'company.name', prefix: 'Company: ' },
          },
        },
      },
      client,
    );
    expect(at(listings, 0).externalId).toBe('133836');
    expect(at(listings, 0).deadlineAt).toBe('2026-10-26');
    expect(at(listings, 0).employer).toBe('Company: Acme P.L.C');
  });

  it('returns null for data fields whose regex does not match', async () => {
    const client = stubClient({
      'https://board.test/jobs?page=1': {
        statusCode: 200,
        body: nextPageHtml([{ slug: 'x-1', title: 'T', deadline_raw: 'no date here' }]),
      },
      'https://board.test/jobs?page=2': { statusCode: 200, body: emptyPage },
    });
    const listings = await htmlAdapter.fetchListings(
      'https://board.test/jobs',
      {
        discovery: config.discovery,
        detail: {
          source: 'nextDataItem' as const,
          fields: {
            title: { path: 'title' },
            deadlineAt: { path: 'deadline_raw', regex: '([0-9]{4}-[0-9]{2}-[0-9]{2})' },
          },
        },
      },
      client,
    );
    expect(at(listings, 0).deadlineAt).toBeNull();
  });

  it('throws when the first page returns non-2xx', async () => {
    const client = stubClient({
      'https://board.test/jobs?page=1': { statusCode: 503, body: '' },
    });
    await expect(htmlAdapter.fetchListings('https://board.test/jobs', config, client)).rejects.toThrow(
      /HTTP 503/,
    );
  });

  it('stops gracefully when a later page returns non-2xx', async () => {
    const client = stubClient({
      'https://board.test/jobs?page=1': { statusCode: 200, body: page1 },
      'https://board.test/jobs?page=2': { statusCode: 404, body: '' },
    });
    const listings = await htmlAdapter.fetchListings('https://board.test/jobs', config, client);
    expect(listings).toHaveLength(2);
  });

  it('throws when the first page has no __NEXT_DATA__ script', async () => {
    const client = stubClient({
      'https://board.test/jobs?page=1': { statusCode: 200, body: '<html><body>shell</body></html>' },
    });
    await expect(htmlAdapter.fetchListings('https://board.test/jobs', config, client)).rejects.toThrow(
      /__NEXT_DATA__/,
    );
  });

  it('stops when the itemPath is missing or empty', async () => {
    const wrongPath = stubClient({
      'https://board.test/jobs?page=1': {
        statusCode: 200,
        body: '<script id="__NEXT_DATA__" type="application/json">{"props":{"pageProps":{}}}</script>',
      },
    });
    expect(await htmlAdapter.fetchListings('https://board.test/jobs', config, wrongPath)).toHaveLength(0);
    const emptyItems = stubClient({
      'https://board.test/jobs?page=1': { statusCode: 200, body: emptyPage },
    });
    expect(await htmlAdapter.fetchListings('https://board.test/jobs', config, emptyItems)).toHaveLength(0);
  });

  it('respects a custom pageParam and startPage', async () => {
    const client = stubClient({
      'https://board.test/jobs?pnum=0': { statusCode: 200, body: page1 },
      'https://board.test/jobs?pnum=1': { statusCode: 200, body: emptyPage },
    });
    const listings = await htmlAdapter.fetchListings(
      'https://board.test/jobs',
      {
        ...config,
        discovery: { ...config.discovery, pageParam: 'pnum', startPage: 0 },
      },
      client,
    );
    expect(listings).toHaveLength(2);
  });

  it('reports discovered URLs via testConnection (single page)', async () => {
    const client = stubClient({
      'https://board.test/jobs?page=1': { statusCode: 200, body: page1 },
    });
    const result = await htmlAdapter.testConnection('https://board.test/jobs', config, client);
    expect(result.ok).toBe(true);
    expect(result.message).toContain('2 job URL(s)');
    expect(result.details?.sample).toEqual([
      'https://board.test/job/123-senior-nodejs-engineer',
      'https://board.test/job/456-frontend-developer',
    ]);
  });

  it('normalizes nextDataItem listings end-to-end', async () => {
    const client = stubClient({
      'https://board.test/jobs?page=1': { statusCode: 200, body: page1 },
      'https://board.test/jobs?page=2': { statusCode: 200, body: emptyPage },
    });
    const listings = await htmlAdapter.fetchListings('https://board.test/jobs', config, client);
    const normalized = htmlAdapter.normalize(at(listings, 0), { sourceId: 'test-source' });
    expect(normalized).not.toBeNull();
    expect(normalized?.sourceExternalId).toBe('123-senior-nodejs-engineer');
    expect(normalized?.canonicalUrl).toBe('https://board.test/job/123-senior-nodejs-engineer');
    expect(normalized?.employerName).toBe('Acme Ethiopia');
    expect(normalized?.region).toBe('Addis Ababa');
    expect(normalized?.postedAt).toBeInstanceOf(Date);
    expect(normalized?.deadlineAt).toBeInstanceOf(Date);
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
