export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:4000';

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export async function apiGet<T>(path: string, revalidate = 60): Promise<T> {
  const res = await fetch(`${API_BASE_URL}/api/v1${path}`, {
    next: { revalidate },
  });
  if (!res.ok) {
    throw new ApiError(res.status, `API request failed with status ${res.status}`);
  }
  return (await res.json()) as T;
}

export type JobsQueryInput = Record<string, string | number | undefined | null>;

export function buildJobsQueryString(params: JobsQueryInput): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === '') continue;
    search.set(key, String(value));
  }
  const qs = search.toString();
  return qs ? `?${qs}` : '';
}
