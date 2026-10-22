import { EmploymentType, ExperienceLevel, PermissionStatus, ReviewStatus, SourceType } from '../generated/prisma/client.js';
import { loadEnv } from '../config/env.js';
import { hashPassword } from '../lib/password.js';
import { logger } from '../lib/logger.js';
import { prisma } from '../lib/prisma.js';
import { contentHash } from '../utils/hash.js';
import { slugWithSuffix } from '../utils/slug.js';

const CATEGORIES: Array<{ name: string; slug: string; sortOrder: number }> = [
  { name: 'Software & IT', slug: 'software-it', sortOrder: 10 },
  { name: 'Finance & Accounting', slug: 'finance-accounting', sortOrder: 20 },
  { name: 'Health & Medicine', slug: 'health-medicine', sortOrder: 30 },
  { name: 'Engineering', slug: 'engineering', sortOrder: 40 },
  { name: 'Sales & Marketing', slug: 'sales-marketing', sortOrder: 50 },
  { name: 'Education & Training', slug: 'education-training', sortOrder: 60 },
  { name: 'Logistics & Supply Chain', slug: 'logistics-supply-chain', sortOrder: 70 },
  { name: 'NGO & Development', slug: 'ngo-development', sortOrder: 80 },
  { name: 'Customer Service', slug: 'customer-service', sortOrder: 90 },
  { name: 'Agriculture', slug: 'agriculture', sortOrder: 100 },
  { name: 'Government & Public Sector', slug: 'government-public-sector', sortOrder: 110 },
  { name: 'Human Resources', slug: 'human-resources', sortOrder: 120 },
];

const REGIONS: Array<{ name: string; slug: string }> = [
  { name: 'Addis Ababa', slug: 'addis-ababa' },
  { name: 'Oromia', slug: 'oromia' },
  { name: 'Amhara', slug: 'amhara' },
  { name: 'Sidama', slug: 'sidama' },
  { name: 'Tigray', slug: 'tigray' },
  { name: 'Dire Dawa', slug: 'dire-dawa' },
  { name: 'Central Ethiopia', slug: 'central-ethiopia' },
];

const CITIES: Array<{ name: string; slug: string; regionSlug: string }> = [
  { name: 'Addis Ababa', slug: 'addis-ababa-city', regionSlug: 'addis-ababa' },
  { name: 'Bahir Dar', slug: 'bahir-dar', regionSlug: 'amhara' },
  { name: 'Gondar', slug: 'gondar', regionSlug: 'amhara' },
  { name: 'Hawassa', slug: 'hawassa', regionSlug: 'sidama' },
  { name: 'Adama', slug: 'adama', regionSlug: 'oromia' },
  { name: 'Jimma', slug: 'jimma', regionSlug: 'oromia' },
  { name: 'Mekelle', slug: 'mekelle', regionSlug: 'tigray' },
  { name: 'Dire Dawa', slug: 'dire-dawa-city', regionSlug: 'dire-dawa' },
];

interface DemoJobInput {
  sourceExternalId: string;
  title: string;
  employerName: string;
  categorySlug: string;
  regionSlug: string;
  citySlug: string;
  locationText: string;
  employmentType: EmploymentType;
  experienceLevel: ExperienceLevel;
  daysAgoPosted: number;
  deadlineInDays: number | null;
  description: string;
}

const DEMO_JOBS: DemoJobInput[] = [
  {
    sourceExternalId: 'demo-001',
    title: 'Junior Software Developer',
    employerName: 'Demo Employer (Sample Data)',
    categorySlug: 'software-it',
    regionSlug: 'addis-ababa',
    citySlug: 'addis-ababa-city',
    locationText: 'Addis Ababa, Ethiopia',
    employmentType: EmploymentType.FULL_TIME,
    experienceLevel: ExperienceLevel.ENTRY,
    daysAgoPosted: 2,
    deadlineInDays: 14,
    description:
      'DEMO RECORD — sample data for local development only; not imported from a real source. Build and maintain web features with a small product team.',
  },
  {
    sourceExternalId: 'demo-002',
    title: 'Accountant',
    employerName: 'Demo Employer (Sample Data)',
    categorySlug: 'finance-accounting',
    regionSlug: 'addis-ababa',
    citySlug: 'addis-ababa-city',
    locationText: 'Addis Ababa, Ethiopia',
    employmentType: EmploymentType.FULL_TIME,
    experienceLevel: ExperienceLevel.MID,
    daysAgoPosted: 5,
    deadlineInDays: 10,
    description:
      'DEMO RECORD — sample data for local development only. Manage day-to-day accounting operations and monthly reporting.',
  },
  {
    sourceExternalId: 'demo-003',
    title: 'Registered Nurse',
    employerName: 'Demo Employer (Sample Data)',
    categorySlug: 'health-medicine',
    regionSlug: 'amhara',
    citySlug: 'bahir-dar',
    locationText: 'Bahir Dar, Amhara',
    employmentType: EmploymentType.FULL_TIME,
    experienceLevel: ExperienceLevel.MID,
    daysAgoPosted: 3,
    deadlineInDays: 21,
    description:
      'DEMO RECORD — sample data for local development only. Provide patient care in a regional hospital setting.',
  },
  {
    sourceExternalId: 'demo-004',
    title: 'Civil Engineer (Water Networks)',
    employerName: 'Demo Employer (Sample Data)',
    categorySlug: 'engineering',
    regionSlug: 'sidama',
    citySlug: 'hawassa',
    locationText: 'Hawassa, Sidama',
    employmentType: EmploymentType.CONTRACT,
    experienceLevel: ExperienceLevel.SENIOR,
    daysAgoPosted: 7,
    deadlineInDays: null,
    description:
      'DEMO RECORD — sample data for local development only. Support water infrastructure design and site supervision.',
  },
  {
    sourceExternalId: 'demo-005',
    title: 'Sales Representative',
    employerName: 'Demo Employer (Sample Data)',
    categorySlug: 'sales-marketing',
    regionSlug: 'oromia',
    citySlug: 'adama',
    locationText: 'Adama, Oromia',
    employmentType: EmploymentType.FULL_TIME,
    experienceLevel: ExperienceLevel.ENTRY,
    daysAgoPosted: 9,
    deadlineInDays: 7,
    description:
      'DEMO RECORD — sample data for local development only. Grow retail partnerships in the region.',
  },
  {
    sourceExternalId: 'demo-006',
    title: 'Monitoring & Evaluation Officer',
    employerName: 'Demo Employer (Sample Data)',
    categorySlug: 'ngo-development',
    regionSlug: 'addis-ababa',
    citySlug: 'addis-ababa-city',
    locationText: 'Addis Ababa, Ethiopia',
    employmentType: EmploymentType.FULL_TIME,
    experienceLevel: ExperienceLevel.MID,
    daysAgoPosted: 4,
    deadlineInDays: 18,
    description:
      'DEMO RECORD — sample data for local development only. Track programme indicators and prepare donor reports.',
  },
  {
    sourceExternalId: 'demo-007',
    title: 'Primary School Teacher (Amharic & Mathematics)',
    employerName: 'Demo Employer (Sample Data)',
    categorySlug: 'education-training',
    regionSlug: 'amhara',
    citySlug: 'gondar',
    locationText: 'Gondar, Amhara',
    employmentType: EmploymentType.FULL_TIME,
    experienceLevel: ExperienceLevel.ENTRY,
    daysAgoPosted: 12,
    deadlineInDays: -1,
    description:
      'DEMO RECORD — sample data for local development only. Expired example used to demonstrate deadline handling.',
  },
  {
    sourceExternalId: 'demo-008',
    title: 'Logistics Coordinator',
    employerName: 'Demo Employer (Sample Data)',
    categorySlug: 'logistics-supply-chain',
    regionSlug: 'dire-dawa',
    citySlug: 'dire-dawa-city',
    locationText: 'Dire Dawa',
    employmentType: EmploymentType.FULL_TIME,
    experienceLevel: ExperienceLevel.MID,
    daysAgoPosted: 6,
    deadlineInDays: 12,
    description:
      'DEMO RECORD — sample data for local development only. Coordinate warehouse operations and distribution schedules.',
  },
];

const DEMO_SOURCE_NAME = 'Demo Source (Local Seed)';

interface CandidateSourceInput {
  name: string;
  baseUrl: string;
  notes: string;
}

// Proposal §18 candidates — disabled, PENDING_REVIEW, non-resolvable placeholder URLs.
// The real canonical base URL + terms/robots URLs must be recorded during review.
const CANDIDATE_SOURCES: CandidateSourceInput[] = [
  {
    name: 'Ethiojobs (candidate — pending review)',
    baseUrl: 'https://review-pending.invalid/ethiojobs',
    notes:
      'Candidate source per proposal §18. Disabled pending permission review: record canonical base URL, terms URL, robots.txt URL, owner/contact, intended fields; prefer official API/RSS/partnership first. See Docs/Source-Onboarding-Policy.md.',
  },
  {
    name: 'HaHuJobs (candidate — pending review)',
    baseUrl: 'https://review-pending.invalid/hahujobs',
    notes:
      'Candidate source per proposal §18. Disabled pending permission review: record canonical base URL, terms URL, robots.txt URL, owner/contact, intended fields; prefer official API/RSS/partnership first. See Docs/Source-Onboarding-Policy.md.',
  },
  {
    name: 'Ethiopian Reporter Jobs (candidate — pending review)',
    baseUrl: 'https://review-pending.invalid/ethiopian-reporter-jobs',
    notes:
      'Candidate source per proposal §18. Disabled pending permission review: record canonical base URL, terms URL, robots.txt URL, owner/contact, intended fields; prefer official API/RSS/partnership first. See Docs/Source-Onboarding-Policy.md.',
  },
  {
    name: 'Josad (candidate — pending review)',
    baseUrl: 'https://review-pending.invalid/josad',
    notes:
      'Candidate source per proposal §18. Disabled pending permission review: record canonical base URL, terms URL, robots.txt URL, owner/contact, intended fields; prefer official API/RSS/partnership first. See Docs/Source-Onboarding-Policy.md.',
  },
  {
    name: 'Employer career pages (candidate — pending review)',
    baseUrl: 'https://review-pending.invalid/employer-careers',
    notes:
      'Placeholder category per proposal §18. Register each employer career page as its own source with its own permission record; never enable this aggregate entry. See Docs/Source-Onboarding-Policy.md.',
  },
  {
    name: 'NGO recruitment pages (candidate — pending review)',
    baseUrl: 'https://review-pending.invalid/ngo-recruitment',
    notes:
      'Placeholder category per proposal §18. Register each NGO recruitment page as its own source with its own permission record; never enable this aggregate entry. See Docs/Source-Onboarding-Policy.md.',
  },
  {
    name: 'Public-sector vacancy pages (candidate — pending review)',
    baseUrl: 'https://review-pending.invalid/public-sector-vacancies',
    notes:
      'Placeholder category per proposal §18. Register each ministry/agency vacancy page as its own source; public availability does not imply republication rights. See Docs/Source-Onboarding-Policy.md.',
  },
];

export async function runSeed(): Promise<void> {
  const env = loadEnv();

  const admin = await prisma.user.upsert({
    where: { email: env.ADMIN_BOOTSTRAP_EMAIL.toLowerCase() },
    update: { isActive: true, role: 'ADMIN' },
    create: {
      email: env.ADMIN_BOOTSTRAP_EMAIL.toLowerCase(),
      name: 'Administrator',
      role: 'ADMIN',
      isActive: true,
      passwordHash: await hashPassword(env.ADMIN_BOOTSTRAP_PASSWORD),
    },
  });

  const source = await prisma.jobSource.upsert({
    where: { name: DEMO_SOURCE_NAME },
    update: {},
    create: {
      name: DEMO_SOURCE_NAME,
      baseUrl: 'https://example.com/jobs',
      sourceType: SourceType.MANUAL,
      permissionStatus: PermissionStatus.PENDING_REVIEW,
      enabled: false,
      scheduleMinutes: env.DEFAULT_SOURCE_INTERVAL_MINUTES,
      notes:
        'Local development demo source created by seed. Not a real integrator; must never be enabled for collection.',
    },
  });

  for (const candidate of CANDIDATE_SOURCES) {
    await prisma.jobSource.upsert({
      where: { name: candidate.name },
      update: {},
      create: {
        name: candidate.name,
        baseUrl: candidate.baseUrl,
        sourceType: SourceType.HTML,
        permissionStatus: PermissionStatus.PENDING_REVIEW,
        enabled: false,
        scheduleMinutes: env.DEFAULT_SOURCE_INTERVAL_MINUTES,
        notes: candidate.notes,
      },
    });
  }

  for (const category of CATEGORIES) {
    await prisma.jobCategory.upsert({
      where: { slug: category.slug },
      update: { name: category.name, sortOrder: category.sortOrder, isActive: true },
      create: {
        name: category.name,
        slug: category.slug,
        sortOrder: category.sortOrder,
        isActive: true,
      },
    });
  }

  for (const region of REGIONS) {
    await prisma.location.upsert({
      where: { slug: region.slug },
      update: { name: region.name, region: region.name, isActive: true },
      create: { name: region.name, slug: region.slug, region: region.name, isActive: true },
    });
  }

  for (const city of CITIES) {
    const parent = await prisma.location.findUnique({ where: { slug: city.regionSlug } });
    await prisma.location.upsert({
      where: { slug: city.slug },
      update: { name: city.name, region: parent?.region ?? city.name, parentId: parent?.id },
      create: {
        name: city.name,
        slug: city.slug,
        region: parent?.region ?? city.name,
        parentId: parent?.id,
        isActive: true,
      },
    });
  }

  const now = new Date();
  let created = 0;
  let updated = 0;

  for (const demo of DEMO_JOBS) {
    const category = await prisma.jobCategory.findUnique({ where: { slug: demo.categorySlug } });
    const city = await prisma.location.findUnique({ where: { slug: demo.citySlug } });
    const region = await prisma.location.findUnique({ where: { slug: demo.regionSlug } });

    const postedAt = new Date(now.getTime() - demo.daysAgoPosted * 24 * 60 * 60 * 1000);
    const deadlineAt =
      demo.deadlineInDays == null
        ? null
        : new Date(now.getTime() + demo.deadlineInDays * 24 * 60 * 60 * 1000);
    const status =
      demo.deadlineInDays != null && demo.deadlineInDays < 0 ? ('EXPIRED' as const) : ('ACTIVE' as const);

    const canonicalUrl = `https://example.com/jobs/${demo.sourceExternalId}`;
    const hash = contentHash([demo.title, demo.employerName, demo.locationText, demo.description]);
    const slug = slugWithSuffix(demo.title, demo.sourceExternalId);

    const data = {
      sourceId: source.id,
      sourceExternalId: demo.sourceExternalId,
      canonicalUrl,
      applyUrl: `${canonicalUrl}/apply`,
      slug,
      title: demo.title,
      employerName: demo.employerName,
      descriptionText: demo.description,
      locationText: demo.locationText,
      region: region?.name ?? null,
      city: city?.name ?? null,
      locationId: city?.id ?? null,
      categoryId: category?.id ?? null,
      employmentType: demo.employmentType,
      experienceLevel: demo.experienceLevel,
      postedAt,
      deadlineAt,
      firstSeenAt: postedAt,
      lastSeenAt: now,
      lastCheckedAt: now,
      status,
      reviewStatus: ReviewStatus.APPROVED,
      contentHash: hash,
      language: 'en',
      isDemo: true,
    };

    const existing = await prisma.job.findUnique({
      where: { sourceId_sourceExternalId: { sourceId: source.id, sourceExternalId: demo.sourceExternalId } },
    });
    if (existing) {
      await prisma.job.update({ where: { id: existing.id }, data });
      updated += 1;
    } else {
      await prisma.job.create({ data });
      created += 1;
    }
  }

  logger.info(
    {
      adminEmail: admin.email,
      sourceId: source.id,
      categories: CATEGORIES.length,
      regions: REGIONS.length,
      cities: CITIES.length,
      jobsCreated: created,
      jobsUpdated: updated,
    },
    'seed completed',
  );
}
