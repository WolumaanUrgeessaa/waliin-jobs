import { prisma } from '../lib/prisma.js';

const statuses = ['DRAFT', 'SUBMITTED', 'UNDER_REVIEW', 'SHORTLISTED', 'ASSESSMENT', 'INTERVIEW_SCHEDULED', 'INTERVIEW_COMPLETED', 'OFFERED', 'HIRED', 'REJECTED', 'WITHDRAWN'] as const;
const responseStatuses = ['UNDER_REVIEW', 'SHORTLISTED', 'ASSESSMENT', 'INTERVIEW_SCHEDULED', 'INTERVIEW_COMPLETED', 'OFFERED', 'HIRED', 'REJECTED'] as const;

const percent = (numerator: number, denominator: number): number | null => denominator === 0 ? null : Math.round((numerator / denominator) * 100);

export async function getPersonalCareerAnalytics(profileId: string, now = new Date()) {
  const startOfToday = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const searchWindowStart = new Date(startOfToday);
  searchWindowStart.setUTCDate(searchWindowStart.getUTCDate() - 29);
  const [applications, interviews, upcomingInterviews, cvCount, letterCount, verifiedPlacements, selfReportedOutcomes, searchActivities] = await Promise.all([
    prisma.jobApplication.findMany({
      where: { profileId },
      select: {
        id: true,
        referenceNumber: true,
        status: true,
        submittedAt: true,
        createdAt: true,
        job: { select: { title: true, employerName: true } },
        statusHistory: {
          select: {
            id: true,
            previousStatus: true,
            newStatus: true,
            createdAt: true,
            actor: { select: { role: true } },
          },
          orderBy: { createdAt: 'desc' },
        },
      },
      orderBy: { updatedAt: 'desc' },
    }),
    prisma.interview.findMany({
      where: { application: { profileId }, status: { not: 'CANCELLED' } },
      select: { id: true, title: true, startsAt: true, timezone: true, type: true, status: true, application: { select: { id: true, referenceNumber: true, job: { select: { title: true } } } } },
      orderBy: { startsAt: 'desc' },
    }),
    prisma.interview.findMany({
      where: { application: { profileId }, startsAt: { gte: now }, status: { in: ['SCHEDULED', 'CONFIRMED', 'RESCHEDULED'] } },
      select: { id: true, title: true, startsAt: true, timezone: true, type: true, status: true, application: { select: { id: true, referenceNumber: true, job: { select: { title: true } } } } },
      orderBy: { startsAt: 'asc' },
      take: 5,
    }),
    prisma.curriculumVitae.count({ where: { profileId } }),
    prisma.applicationLetter.count({ where: { profileId } }),
    prisma.employmentOutcome.count({ where: { profileId, verificationStatus: { in: ['EMPLOYER_CONFIRMED', 'EVIDENCE_VERIFIED'] } } }),
    prisma.employmentOutcome.count({ where: { profileId, verificationStatus: 'SELF_REPORTED' } }),
    prisma.candidateSearchActivity.findMany({
      where: { profileId, activityDate: { gte: searchWindowStart } },
      select: { activityDate: true, searchCount: true, keywordSearchCount: true, lastSearchedAt: true },
      orderBy: { activityDate: 'desc' },
    }),
  ]);

  const statusCounts = Object.fromEntries(statuses.map((status) => [status, applications.filter((application) => application.status === status).length]));
  const submitted = applications.filter((application) => application.submittedAt !== null);
  const submittedIds = new Set(submitted.map((application) => application.id));
  const staffResponseEvents = submitted.flatMap((application) => application.statusHistory
    .filter((event) => event.actor && ['ADMIN', 'EDITOR'].includes(event.actor.role) && responseStatuses.includes(event.newStatus as (typeof responseStatuses)[number]))
    .map((event) => ({ applicationId: application.id, submittedAt: application.submittedAt!, createdAt: event.createdAt })));
  const firstStaffResponseByApplication = new Map<string, Date>();
  for (const event of staffResponseEvents) {
    const previous = firstStaffResponseByApplication.get(event.applicationId);
    if (!previous || event.createdAt < previous) firstStaffResponseByApplication.set(event.applicationId, event.createdAt);
  }
  const interviewApplicationIds = new Set(interviews.map((interview) => interview.application.id));
  const assessedApplicationIds = new Set(applications
    .filter((application) => application.status === 'ASSESSMENT' || application.statusHistory.some((event) => event.newStatus === 'ASSESSMENT'))
    .map((application) => application.id));
  const offeredApplicationIds = new Set(applications
    .filter((application) => ['OFFERED', 'HIRED'].includes(application.status) || application.statusHistory.some((event) => event.newStatus === 'OFFERED'))
    .map((application) => application.id));
  const hiredApplicationIds = new Set(applications.filter((application) => application.status === 'HIRED').map((application) => application.id));
  const responseDays = [...firstStaffResponseByApplication].flatMap(([applicationId, responseAt]) => {
    const application = submitted.find((item) => item.id === applicationId);
    if (!application?.submittedAt) return [];
    return [Math.max(0, (responseAt.getTime() - application.submittedAt.getTime()) / 86_400_000)];
  });
  const averageDaysToRecordedResponse = responseDays.length
    ? Math.round((responseDays.reduce((total, value) => total + value, 0) / responseDays.length) * 10) / 10
    : null;
  const searchesLast30Days = searchActivities.reduce((total, activity) => total + activity.searchCount, 0);
  const keywordSearchesLast30Days = searchActivities.reduce((total, activity) => total + activity.keywordSearchCount, 0);
  const dailySearchActivity = Array.from({ length: 14 }, (_, index) => {
    const date = new Date(startOfToday);
    date.setUTCDate(date.getUTCDate() - (13 - index));
    const activity = searchActivities.find((item) => item.activityDate.getTime() === date.getTime());
    return { date: date.toISOString().slice(0, 10), searches: activity?.searchCount ?? 0 };
  });
  const latestSearchAt = searchActivities.reduce<Date | null>((latest, activity) =>
    !latest || activity.lastSearchedAt > latest ? activity.lastSearchedAt : latest, null);

  const recentStatusChanges = applications.flatMap((application) => application.statusHistory.map((event) => ({
    id: event.id,
    applicationId: application.id,
    referenceNumber: application.referenceNumber,
    jobTitle: application.job.title,
    previousStatus: event.previousStatus,
    status: event.newStatus,
    occurredAt: event.createdAt,
  })))
    .sort((left, right) => right.occurredAt.getTime() - left.occurredAt.getTime())
    .slice(0, 10);

  const olderNoResponseCount = submitted.filter((application) =>
    ['SUBMITTED', 'UNDER_REVIEW'].includes(application.status)
    && application.submittedAt!.getTime() <= now.getTime() - 30 * 86_400_000,
  ).length;
  const recommendations: string[] = [];
  if (submitted.length === 0) recommendations.push('Track a submitted application to start seeing your application progress and response trends.');
  if (searchesLast30Days === 0) recommendations.push('No job searches were recorded in the last 30 days. Search current vacancies and save relevant ones to keep your opportunities fresh.');
  if (submitted.length > 0 && firstStaffResponseByApplication.size === 0) recommendations.push('No recruiter-side status update has been recorded by Waliin Jobs staff yet. Check application details after you hear back so your insights stay current.');
  if (olderNoResponseCount > 0) recommendations.push(`${olderNoResponseCount} open application(s) have had no tracked update for at least 30 days. Consider an appropriate follow-up through the employer’s original contact channel.`);
  if (interviewApplicationIds.size > 0 && offeredApplicationIds.size === 0) recommendations.push('You have interview activity but no offer recorded yet. Add notes after each interview to capture questions and improve your next preparation.');
  if (cvCount === 0) recommendations.push('Create a CV in your career workspace so you can attach the right version to future applications.');
  if (recommendations.length === 0) recommendations.push('Keep application statuses and interview details up to date to make these trends more useful.');

  return {
    generatedAt: now.toISOString(),
    applications: {
      totalTracked: applications.length,
      submitted: submitted.length,
      drafts: statusCounts.DRAFT,
      byStatus: statusCounts,
      trackedNoResponse30Days: olderNoResponseCount,
    },
    responses: {
      staffRecorded: firstStaffResponseByApplication.size,
      ratePercent: percent(firstStaffResponseByApplication.size, submitted.length),
      averageDaysToFirstStaffRecordedUpdate: averageDaysToRecordedResponse,
      definition: 'Counts a submitted application only when an ADMIN or EDITOR recorded a response status in its history. Candidate-entered external tracking statuses are excluded; this is not an employer-verified response metric.',
    },
    conversions: {
      assessmentApplications: [...assessedApplicationIds].filter((id) => submittedIds.has(id)).length,
      interviewApplications: [...interviewApplicationIds].filter((id) => submittedIds.has(id)).length,
      offerApplications: [...offeredApplicationIds].filter((id) => submittedIds.has(id)).length,
      hiredApplications: [...hiredApplicationIds].filter((id) => submittedIds.has(id)).length,
      submittedToInterviewPercent: percent([...interviewApplicationIds].filter((id) => submittedIds.has(id)).length, submitted.length),
      interviewToOfferPercent: percent([...offeredApplicationIds].filter((id) => submittedIds.has(id)).length, [...interviewApplicationIds].filter((id) => submittedIds.has(id)).length),
      submittedToHiredPercent: percent([...hiredApplicationIds].filter((id) => submittedIds.has(id)).length, submitted.length),
    },
    interviews: {
      total: interviews.length,
      upcoming: upcomingInterviews.map((interview) => ({
        id: interview.id,
        title: interview.title,
        startsAt: interview.startsAt,
        timezone: interview.timezone,
        type: interview.type,
        status: interview.status,
        applicationId: interview.application.id,
        referenceNumber: interview.application.referenceNumber,
        jobTitle: interview.application.job.title,
      })),
    },
    searchActivity: {
      searchesLast30Days,
      keywordSearchesLast30Days,
      latestSearchAt,
      dailyLast14Days: dailySearchActivity,
      privacy: 'Only daily search counts and whether a search included a keyword are stored. Raw search text is not stored.',
    },
    documents: { cvs: cvCount, applicationLetters: letterCount },
    outcomes: { verifiedPlacements, selfReported: selfReportedOutcomes },
    recentStatusChanges,
    recommendations,
    methodology: [
      'All application counts are limited to your own candidate profile.',
      'Response rates use staff-recorded status-history events as a tracker proxy, not verified employer communications.',
      'Conversion rates use submitted applications as denominators; a rate is null when its denominator is zero.',
      'Outcome counts distinguish verified placements from self-reported outcomes.',
      'Job-search activity reports candidate-initiated search submissions only; no keyword text is retained.',
    ],
  };
}
