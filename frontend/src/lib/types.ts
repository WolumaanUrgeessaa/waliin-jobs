export interface JobListItem {
  id: string;
  slug: string;
  title: string;
  employerName: string | null;
  locationText: string | null;
  region: string | null;
  city: string | null;
  employmentType: string;
  experienceLevel: string;
  salaryMin: number | null;
  salaryMax: number | null;
  salaryCurrency: string | null;
  postedAt: string | null;
  deadlineAt: string | null;
  lastCheckedAt: string;
  isDemo: boolean;
  language: string;
  categoryName: string | null;
  categorySlug: string | null;
  sourceId: string;
  sourceName: string;
  sourceAttribution: string | null;
}

export interface JobSearchMeta {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  sort: 'newest' | 'deadline' | 'relevance';
}

export interface JobSearchResult {
  data: JobListItem[];
  meta: JobSearchMeta;
}

export interface PublicJobDetail extends JobListItem {
  descriptionText: string | null;
  canonicalUrl: string;
  applyUrl: string | null;
  applicationMode: 'DIRECT' | 'EXTERNAL' | 'BOTH';
  applicationEmail: string | null;
  applicationInstructions: string | null;
  requiresCv: boolean;
  requiresApplicationLetter: boolean;
  firstSeenAt: string;
  lastSeenAt: string;
  sourceBaseUrl: string | null;
}

export interface CategoryItem {
  id: string;
  name: string;
  slug: string;
  parentId: string | null;
  jobCount: number;
}

export interface LocationItem {
  id: string;
  name: string;
  slug: string;
  region: string;
  parentId: string | null;
  jobCount: number;
}

export interface SourcePublic {
  id: string;
  name: string;
  lastSuccessAt: string | null;
  updatedAt: string;
}
