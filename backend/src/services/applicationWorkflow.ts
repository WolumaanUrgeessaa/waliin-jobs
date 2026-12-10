import type { ApplicationStatus } from '../generated/prisma/client.js';

const allowedTransitions: Record<ApplicationStatus, readonly ApplicationStatus[]> = {
  DRAFT: ['SUBMITTED', 'WITHDRAWN'],
  SUBMITTED: ['UNDER_REVIEW', 'SHORTLISTED', 'ASSESSMENT', 'INTERVIEW_SCHEDULED', 'OFFERED', 'REJECTED', 'WITHDRAWN'],
  UNDER_REVIEW: ['SHORTLISTED', 'ASSESSMENT', 'INTERVIEW_SCHEDULED', 'OFFERED', 'REJECTED', 'WITHDRAWN'],
  SHORTLISTED: ['ASSESSMENT', 'INTERVIEW_SCHEDULED', 'OFFERED', 'REJECTED', 'WITHDRAWN'],
  ASSESSMENT: ['INTERVIEW_SCHEDULED', 'INTERVIEW_COMPLETED', 'OFFERED', 'REJECTED', 'WITHDRAWN'],
  INTERVIEW_SCHEDULED: ['INTERVIEW_COMPLETED', 'OFFERED', 'REJECTED', 'WITHDRAWN'],
  INTERVIEW_COMPLETED: ['INTERVIEW_SCHEDULED', 'OFFERED', 'REJECTED', 'WITHDRAWN'],
  OFFERED: ['HIRED', 'REJECTED', 'WITHDRAWN'],
  HIRED: [],
  REJECTED: [],
  WITHDRAWN: [],
};

export function canTransitionApplicationStatus(previous: ApplicationStatus, next: ApplicationStatus): boolean {
  return allowedTransitions[previous].includes(next);
}

/** Candidate-reported external status changes are monotonic; withdrawal remains available from either open state. */
export function canCandidateUpdateExternalStatus(previous: ApplicationStatus, next: ApplicationStatus): boolean {
  return (previous === 'SUBMITTED' && next === 'UNDER_REVIEW')
    || (['SUBMITTED', 'UNDER_REVIEW'].includes(previous) && next === 'WITHDRAWN');
}

export const NO_RESPONSE_DAYS = 30;

/** No Response is a derived reminder condition, never an employer decision or application status. */
export function isApplicationNoResponse(status: ApplicationStatus, submittedAt: Date | null, now = new Date()): boolean {
  if (!submittedAt || !['SUBMITTED', 'UNDER_REVIEW'].includes(status)) return false;
  return submittedAt.getTime() <= now.getTime() - NO_RESPONSE_DAYS * 24 * 60 * 60 * 1000;
}
