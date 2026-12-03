import { prisma } from '../lib/prisma.js';
import type { EmploymentVerificationStatus } from '../generated/prisma/client.js';

export const IMPACT_KPI_DEFINITIONS = {
  registeredCandidates: 'Count of CANDIDATE accounts created by the reporting timestamp.',
  activeJobSeekers: 'Count of active candidate profiles with status ACTIVE.',
  submittedApplications: 'Count of applications with submittedAt set.',
  verifiedHiredCandidates: 'Distinct candidate profiles with at least one EMPLOYER_CONFIRMED or EVIDENCE_VERIFIED employment outcome.',
  verifiedPlacements: 'Count of EMPLOYER_CONFIRMED or EVIDENCE_VERIFIED employment outcome records.',
  selfReportedOutcomes: 'Count of SELF_REPORTED employment outcome records; these are not verified hires.',
  employmentSuccessRate: 'Distinct verified candidates divided by registered candidates; null if the denominator is zero.',
  applicationToHireRate: 'Distinct verified candidates with a linked submitted application divided by candidates with submitted applications; null if denominator is zero.',
} as const;

async function getPublicThreshold(): Promise<number> {
  const setting = await prisma.systemSetting.findUnique({ where: { key: 'impact' }, select: { value: true } });
  const value = setting?.value && typeof setting.value === 'object' && !Array.isArray(setting.value)
    ? (setting.value as Record<string, unknown>).publicMinimumCount
    : undefined;
  return typeof value === 'number' && Number.isInteger(value) && value >= 3 && value <= 100
    ? value
    : 5;
}

export async function getImpactAnalytics() {
  const verified = { verificationStatus: { in: ['EMPLOYER_CONFIRMED', 'EVIDENCE_VERIFIED'] as EmploymentVerificationStatus[] } };
  const [registeredCandidates, activeJobSeekers, submittedApplications, applications, verifiedPlacements, verifiedCandidateRows, linkedVerifiedCandidateRows, selfReportedOutcomes, threshold] = await Promise.all([
    prisma.user.count({ where: { role: 'CANDIDATE' } }),
    prisma.candidateProfile.count({ where: { status: 'ACTIVE', user: { isActive: true } } }),
    prisma.jobApplication.count({ where: { submittedAt: { not: null } } }),
    prisma.jobApplication.groupBy({ by: ['status'], _count: { _all: true } }),
    prisma.employmentOutcome.count({ where: verified }),
    prisma.employmentOutcome.findMany({ where: verified, distinct: ['profileId'], select: { profileId: true } }),
    prisma.employmentOutcome.findMany({ where: { ...verified, applicationId: { not: null }, application: { submittedAt: { not: null } } }, distinct: ['profileId'], select: { profileId: true } }),
    prisma.employmentOutcome.count({ where: { verificationStatus: 'SELF_REPORTED' } }),
    getPublicThreshold(),
  ]);
  const statusCounts = Object.fromEntries(applications.map((row) => [row.status, row._count._all]));
  const verifiedHiredCandidates = verifiedCandidateRows.length;
  const verifiedCandidatesWithTrackedApplications = linkedVerifiedCandidateRows.length;
  const submittedCandidateCount = await prisma.jobApplication.findMany({ where: { submittedAt: { not: null } }, distinct: ['profileId'], select: { profileId: true } }).then((rows) => rows.length);
  const formatRate = (numerator: number, denominator: number) => denominator ? numerator / denominator : null;
  const generatedAt = new Date().toISOString();
  return {
    generatedAt,
    period: { label: 'All time through last update', from: null, to: generatedAt },
    publicMinimumCount: threshold,
    definitions: IMPACT_KPI_DEFINITIONS,
    metrics: {
      registeredCandidates: { value: registeredCandidates >= threshold ? registeredCandidates : null, suppressed: registeredCandidates < threshold },
      activeJobSeekers: { value: activeJobSeekers >= threshold ? activeJobSeekers : null, suppressed: activeJobSeekers < threshold },
      submittedApplications: { value: submittedApplications >= threshold ? submittedApplications : null, suppressed: submittedApplications < threshold },
      verifiedHiredCandidates: { value: verifiedHiredCandidates >= threshold ? verifiedHiredCandidates : null, suppressed: verifiedHiredCandidates < threshold },
      verifiedPlacements: { value: verifiedPlacements >= threshold ? verifiedPlacements : null, suppressed: verifiedPlacements < threshold },
      selfReportedOutcomes: { value: selfReportedOutcomes >= threshold ? selfReportedOutcomes : null, suppressed: selfReportedOutcomes < threshold },
      employmentSuccessRate: verifiedHiredCandidates >= threshold && registeredCandidates >= threshold ? formatRate(verifiedHiredCandidates, registeredCandidates) : null,
      applicationToHireRate: verifiedCandidatesWithTrackedApplications >= threshold && submittedCandidateCount >= threshold ? formatRate(verifiedCandidatesWithTrackedApplications, submittedCandidateCount) : null,
    },
    applicationStatusCounts: statusCounts,
  };
}

export async function getPublicImpactSummary() {
  const report = await getImpactAnalytics();
  return {
    generatedAt: report.generatedAt,
    period: report.period,
    publicMinimumCount: report.publicMinimumCount,
    definitions: report.definitions,
    metrics: report.metrics,
  };
}
