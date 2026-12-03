import { Prisma } from '../generated/prisma/client.js';
import { prisma } from '../lib/prisma.js';
import type { JobsQuery } from '../schemas/publicApi.js';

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
  sort: JobsQuery['sort'];
}

export interface JobSearchResult {
  data: JobListItem[];
  meta: JobSearchMeta;
}

interface JobRow {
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
  postedAt: Date | null;
  deadlineAt: Date | null;
  lastCheckedAt: Date;
  isDemo: boolean;
  language: string;
  categoryName: string | null;
  categorySlug: string | null;
  sourceId: string;
  sourceName: string;
  sourceAttribution: string | null;
}

const FTS_VECTOR = Prisma.sql`to_tsvector('simple', coalesce("title", '') || ' ' || coalesce("employerName", '') || ' ' || coalesce("descriptionText", ''))`;

function buildFilters(params: JobsQuery): Prisma.Sql {
  const clauses: Prisma.Sql[] = [
    Prisma.sql`"status" = 'ACTIVE'`,
    Prisma.sql`"reviewStatus" = 'APPROVED'`,
  ];

  if (params.q) {
    clauses.push(Prisma.sql`${FTS_VECTOR} @@ plainto_tsquery('simple', ${params.q})`);
  }
  if (params.region) {
    clauses.push(Prisma.sql`"region" ILIKE ${params.region}`);
  }
  if (params.city) {
    clauses.push(Prisma.sql`"city" ILIKE ${params.city}`);
  }
  if (params.category) {
    clauses.push(
      Prisma.sql`"categoryId" = (SELECT id FROM "JobCategory" WHERE slug = ${params.category} AND "isActive" = true)`,
    );
  }
  if (params.employmentType) {
    clauses.push(Prisma.sql`"employmentType" = ${params.employmentType}::"EmploymentType"`);
  }
  if (params.experienceLevel) {
    clauses.push(Prisma.sql`"experienceLevel" = ${params.experienceLevel}::"ExperienceLevel"`);
  }
  if (params.sourceId) {
    clauses.push(Prisma.sql`"sourceId" = ${params.sourceId}::uuid`);
  }
  if (params.postedWithin) {
    clauses.push(Prisma.sql`"postedAt" >= now() - (${params.postedWithin} * interval '1 day')`);
  }
  if (params.deadlineBefore) {
    clauses.push(
      Prisma.sql`"deadlineAt" IS NOT NULL AND "deadlineAt" <= ${params.deadlineBefore}`,
    );
  }

  return Prisma.join(clauses, ' AND ');
}

function buildOrderBy(params: JobsQuery): Prisma.Sql {
  if (params.sort === 'deadline') {
    return Prisma.sql`ORDER BY "deadlineAt" ASC NULLS LAST, "postedAt" DESC NULLS LAST, "id" ASC`;
  }
  if (params.sort === 'relevance' && params.q) {
    return Prisma.sql`ORDER BY ts_rank(${FTS_VECTOR}, plainto_tsquery('simple', ${params.q})) DESC, "postedAt" DESC NULLS LAST, "id" ASC`;
  }
  return Prisma.sql`ORDER BY "postedAt" DESC NULLS LAST, "id" ASC`;
}

function toListItem(row: JobRow): JobListItem {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    employerName: row.employerName,
    locationText: row.locationText,
    region: row.region,
    city: row.city,
    employmentType: row.employmentType,
    experienceLevel: row.experienceLevel,
    salaryMin: row.salaryMin,
    salaryMax: row.salaryMax,
    salaryCurrency: row.salaryCurrency,
    postedAt: row.postedAt?.toISOString() ?? null,
    deadlineAt: row.deadlineAt?.toISOString() ?? null,
    lastCheckedAt: row.lastCheckedAt.toISOString(),
    isDemo: row.isDemo,
    language: row.language,
    categoryName: row.categoryName,
    categorySlug: row.categorySlug,
    sourceId: row.sourceId,
    sourceName: row.sourceName,
    sourceAttribution: row.sourceAttribution,
  };
}

export async function searchJobs(params: JobsQuery): Promise<JobSearchResult> {
  const where = buildFilters(params);
  const orderBy = buildOrderBy(params);
  const offset = (params.page - 1) * params.pageSize;

  const [rows, countRows] = await Promise.all([
    prisma.$queryRaw<JobRow[]>(Prisma.sql`
      SELECT
        j."id", j."slug", j."title", j."employerName", j."locationText", j."region", j."city",
        j."employmentType", j."experienceLevel", j."salaryMin", j."salaryMax", j."salaryCurrency",
        j."postedAt", j."deadlineAt", j."lastCheckedAt", j."isDemo", j."language",
        c."name" AS "categoryName", c."slug" AS "categorySlug",
        s."id" AS "sourceId", s."name" AS "sourceName", s."attributionText" AS "sourceAttribution"
      FROM "Job" j
      LEFT JOIN "JobCategory" c ON c."id" = j."categoryId"
      JOIN "JobSource" s ON s."id" = j."sourceId"
      WHERE ${where}
      ${orderBy}
      LIMIT ${params.pageSize}
      OFFSET ${offset}
    `),
    prisma.$queryRaw<Array<{ total: number }>>(
      Prisma.sql`SELECT count(*)::int AS total FROM "Job" j WHERE ${where}`,
    ),
  ]);

  const total = countRows[0]?.total ?? 0;
  return {
    data: rows.map(toListItem),
    meta: {
      page: params.page,
      pageSize: params.pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / params.pageSize)),
      sort: params.sort,
    },
  };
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

export async function getPublicJob(slugOrId: string): Promise<PublicJobDetail | null> {
  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(slugOrId);

  const job = await prisma.job.findFirst({
    where: {
      AND: [
        {
          OR: [{ slug: slugOrId }, ...(isUuid ? [{ id: slugOrId }] : [])],
        },
        { status: 'ACTIVE', reviewStatus: 'APPROVED' },
      ],
    },
    include: { category: true, source: true },
  });

  if (!job) {
    return null;
  }

  return {
    id: job.id,
    slug: job.slug,
    title: job.title,
    employerName: job.employerName,
    locationText: job.locationText,
    region: job.region,
    city: job.city,
    employmentType: job.employmentType,
    experienceLevel: job.experienceLevel,
    salaryMin: job.salaryMin,
    salaryMax: job.salaryMax,
    salaryCurrency: job.salaryCurrency,
    postedAt: job.postedAt?.toISOString() ?? null,
    deadlineAt: job.deadlineAt?.toISOString() ?? null,
    lastCheckedAt: job.lastCheckedAt.toISOString(),
    isDemo: job.isDemo,
    language: job.language,
    categoryName: job.category?.name ?? null,
    categorySlug: job.category?.slug ?? null,
    sourceId: job.source.id,
    sourceName: job.source.name,
    sourceAttribution: job.source.attributionText,
    descriptionText: job.descriptionText,
    canonicalUrl: job.canonicalUrl,
    applyUrl: job.applyUrl,
    applicationMode: job.applicationMode,
    applicationEmail: job.applicationEmail,
    applicationInstructions: job.applicationInstructions,
    requiresCv: job.requiresCv,
    requiresApplicationLetter: job.requiresApplicationLetter,
    firstSeenAt: job.firstSeenAt.toISOString(),
    lastSeenAt: job.lastSeenAt.toISOString(),
    sourceBaseUrl: job.source.baseUrl,
  };
}
