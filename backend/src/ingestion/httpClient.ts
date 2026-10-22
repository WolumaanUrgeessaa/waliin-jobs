import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import { env } from '../config/env.js';
import { logger } from '../lib/logger.js';

export class HttpSafetyError extends Error {
  constructor(
    message: string,
    public readonly code: string,
  ) {
    super(message);
    this.name = 'HttpSafetyError';
  }
}

export class TransientHttpError extends Error {
  constructor(
    message: string,
    public readonly retryAfterMs?: number,
  ) {
    super(message);
    this.name = 'TransientHttpError';
  }
}

const RETRIABLE_SAFETY_CODES = new Set(['TIMEOUT']);

const BLOCKED_HOSTNAMES = new Set(['localhost', 'metadata.google.internal', 'instance-data']);

function ipv4InCidr(ip: string, base: number, bits: number): boolean {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((p) => Number.isNaN(p))) return false;
  const o0 = parts[0] ?? 0;
  const o1 = parts[1] ?? 0;
  const o2 = parts[2] ?? 0;
  const o3 = parts[3] ?? 0;
  const value = ((o0 << 24) >>> 0) + (o1 << 16) + (o2 << 8) + o3;
  const mask = bits === 0 ? 0 : (0xffffffff << (32 - bits)) >>> 0;
  return (value & mask) === (base & mask);
}

export function isPrivateIpv4(ip: string): boolean {
  return (
    ipv4InCidr(ip, 0x00000000, 8) || // 0.0.0.0/8
    ipv4InCidr(ip, 0x0a000000, 8) || // 10.0.0.0/8
    ipv4InCidr(ip, 0x7f000000, 8) || // 127.0.0.0/8
    ipv4InCidr(ip, 0x64400000, 10) || // 100.64.0.0/10 (CGNAT)
    ipv4InCidr(ip, 0xa9fe0000, 16) || // 169.254.0.0/16 (link-local / cloud metadata)
    ipv4InCidr(ip, 0xac100000, 12) || // 172.16.0.0/12
    ipv4InCidr(ip, 0xc0a80000, 16) // 192.168.0.0/16
  );
}

export function isPrivateIpv6(ip: string): boolean {
  const normalized = ip.toLowerCase();
  if (normalized === '::1' || normalized === '::') return true;
  if (normalized.startsWith('fc') || normalized.startsWith('fd')) return true; // fc00::/7
  if (normalized.startsWith('fe8') || normalized.startsWith('fe9') || normalized.startsWith('fea') || normalized.startsWith('feb')) {
    return true; // fe80::/10
  }
  // IPv4-mapped (::ffff:x.x.x.x)
  const mapped = normalized.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  if (mapped?.[1]) {
    return isPrivateIpv4(mapped[1]);
  }
  return false;
}

export function isPrivateAddress(ip: string): boolean {
  const version = isIP(ip);
  if (version === 4) return isPrivateIpv4(ip);
  if (version === 6) return isPrivateIpv6(ip);
  return true; // unparseable → treat as unsafe
}

async function assertUrlIsSafe(rawUrl: string): Promise<URL> {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    throw new HttpSafetyError('Invalid URL', 'INVALID_URL');
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new HttpSafetyError('Only http/https URLs are allowed', 'BAD_PROTOCOL');
  }
  const hostname = url.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (BLOCKED_HOSTNAMES.has(hostname) || hostname.endsWith('.local') || hostname.endsWith('.internal')) {
    throw new HttpSafetyError('Hostname is not allowed', 'BLOCKED_HOST');
  }
  if (isIP(hostname)) {
    if (isPrivateAddress(hostname)) {
      throw new HttpSafetyError('Address is in a private range', 'PRIVATE_ADDRESS');
    }
    return url;
  }
  let addresses: Array<{ address: string }>;
  try {
    addresses = await lookup(hostname, { all: true });
  } catch {
    throw new HttpSafetyError('DNS resolution failed', 'DNS_FAILURE');
  }
  if (addresses.length === 0) {
    throw new HttpSafetyError('DNS resolution returned no addresses', 'DNS_FAILURE');
  }
  for (const entry of addresses) {
    if (isPrivateAddress(entry.address)) {
      throw new HttpSafetyError('Hostname resolves to a private address', 'PRIVATE_ADDRESS');
    }
  }
  return url;
}

const hostLocks = new Map<string, Promise<void>>();
const hostLastRequest = new Map<string, number>();

async function acquireHostSlot(hostname: string, minIntervalMs: number): Promise<void> {
  const previous = hostLocks.get(hostname) ?? Promise.resolve();
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  hostLocks.set(
    hostname,
    previous.then(() => gate),
  );
  await previous;
  const last = hostLastRequest.get(hostname) ?? 0;
  const wait = minIntervalMs - (Date.now() - last);
  if (wait > 0) {
    await new Promise((r) => setTimeout(r, wait));
  }
  hostLastRequest.set(hostname, Date.now());
  release();
}

export interface SafeFetchOptions {
  method?: 'GET' | 'HEAD';
  headers?: Record<string, string>;
  timeoutMs?: number;
  maxBytes?: number;
  maxRedirects?: number;
  retries?: number;
  minIntervalMs?: number;
  /** Test-only escape hatch; never set in production code paths. */
  allowPrivateHosts?: boolean;
}

const USER_AGENT = 'WaliinJobs/1.0 (+https://waliinjobs.example; job aggregator; contact ops@waliinjobs.example)';

export async function safeFetch(
  rawUrl: string,
  options: SafeFetchOptions = {},
): Promise<{ statusCode: number; body: string; finalUrl: string }> {
  const timeoutMs = options.timeoutMs ?? env.REQUEST_TIMEOUT_MS;
  const maxBytes = options.maxBytes ?? env.MAX_SOURCE_RESPONSE_BYTES;
  const maxRedirects = options.maxRedirects ?? 3;
  const retries = options.retries ?? 2;
  const minIntervalMs = options.minIntervalMs ?? 500;

  let attempt = 0;
  let lastError: unknown = null;

  while (attempt <= retries) {
    try {
      return await fetchOnce(rawUrl, options, { timeoutMs, maxBytes, maxRedirects, minIntervalMs });
    } catch (err) {
      lastError = err;
      const permanent =
        err instanceof HttpSafetyError && !RETRIABLE_SAFETY_CODES.has(err.code);
      if (permanent || attempt === retries) break;
      const retryAfterMs = err instanceof TransientHttpError ? err.retryAfterMs ?? 0 : 0;
      const backoff = Math.min(Math.max(500 * 2 ** attempt, retryAfterMs), 5000);
      logger.warn({ url: rawUrl.slice(0, 300), attempt, backoffMs: backoff }, 'safeFetch retrying after error');
      await new Promise((r) => setTimeout(r, backoff));
      attempt += 1;
    }
  }
  throw lastError instanceof Error ? lastError : new Error('safeFetch failed');
}

async function fetchOnce(
  rawUrl: string,
  options: SafeFetchOptions,
  limits: { timeoutMs: number; maxBytes: number; maxRedirects: number; minIntervalMs: number },
): Promise<{ statusCode: number; body: string; finalUrl: string }> {
  let currentUrl = rawUrl;
  for (let redirectCount = 0; redirectCount <= limits.maxRedirects; redirectCount += 1) {
    const url = options.allowPrivateHosts ? new URL(currentUrl) : await assertUrlIsSafe(currentUrl);
    if (options.allowPrivateHosts && (url.protocol !== 'http:' && url.protocol !== 'https:')) {
      throw new HttpSafetyError('Only http/https URLs are allowed', 'BAD_PROTOCOL');
    }
    await acquireHostSlot(url.hostname, limits.minIntervalMs);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), limits.timeoutMs);
    let response: Response;
    try {
      response = await fetch(url, {
        method: options.method ?? 'GET',
        headers: { 'user-agent': USER_AGENT, ...options.headers },
        redirect: 'manual',
        signal: controller.signal,
      });
    } catch (err) {
      clearTimeout(timer);
      if (err instanceof Error && err.name === 'AbortError') {
        throw new HttpSafetyError(`Request timed out after ${limits.timeoutMs}ms`, 'TIMEOUT');
      }
      throw err instanceof Error ? err : new Error('Network request failed');
    }
    clearTimeout(timer);

    if ([301, 302, 303, 307, 308].includes(response.status)) {
      const location = response.headers.get('location');
      if (!location) {
        throw new HttpSafetyError('Redirect without location header', 'BAD_REDIRECT');
      }
      currentUrl = new URL(location, url).toString();
      continue;
    }

    if (response.status === 429 || response.status >= 500) {
      await response.body?.cancel().catch(() => undefined);
      const retryAfterHeader = response.headers.get('retry-after');
      const retryAfterSec = retryAfterHeader ? Number(retryAfterHeader) : Number.NaN;
      throw new TransientHttpError(
        `HTTP ${response.status}`,
        Number.isFinite(retryAfterSec) ? Math.min(retryAfterSec * 1000, 5000) : undefined,
      );
    }

    const declaredLength = Number(response.headers.get('content-length') ?? '0');
    if (declaredLength > limits.maxBytes) {
      throw new HttpSafetyError(`Response exceeds size cap of ${limits.maxBytes} bytes`, 'RESPONSE_TOO_LARGE');
    }
    const body = await readBodyCapped(response, limits.maxBytes);
    return { statusCode: response.status, body, finalUrl: currentUrl };
  }
  throw new HttpSafetyError(`Too many redirects (max ${limits.maxRedirects})`, 'TOO_MANY_REDIRECTS');
}

async function readBodyCapped(response: Response, maxBytes: number): Promise<string> {
  if (!response.body) {
    return '';
  }
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let received = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      received += value.byteLength;
      if (received > maxBytes) {
        await reader.cancel().catch(() => undefined);
        throw new HttpSafetyError(`Response exceeds size cap of ${maxBytes} bytes`, 'RESPONSE_TOO_LARGE');
      }
      chunks.push(value);
    }
  }
  const merged = new Uint8Array(received);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(merged);
}
