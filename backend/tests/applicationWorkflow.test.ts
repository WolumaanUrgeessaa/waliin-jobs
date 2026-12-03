import { describe, expect, it } from 'vitest';
import { canCandidateUpdateExternalStatus, canTransitionApplicationStatus, isApplicationNoResponse, NO_RESPONSE_DAYS } from '../src/services/applicationWorkflow.js';

describe('application status transition policy', () => {
  it.each([
    ['DRAFT', 'SUBMITTED'],
    ['SUBMITTED', 'UNDER_REVIEW'],
    ['UNDER_REVIEW', 'SHORTLISTED'],
    ['SHORTLISTED', 'ASSESSMENT'],
    ['ASSESSMENT', 'INTERVIEW_SCHEDULED'],
    ['INTERVIEW_SCHEDULED', 'INTERVIEW_COMPLETED'],
    ['INTERVIEW_COMPLETED', 'OFFERED'],
    ['OFFERED', 'HIRED'],
    ['SUBMITTED', 'WITHDRAWN'],
  ] as const)('allows %s → %s', (previous, next) => {
    expect(canTransitionApplicationStatus(previous, next)).toBe(true);
  });

  it.each([
    ['SUBMITTED', 'HIRED'],
    ['HIRED', 'SUBMITTED'],
    ['REJECTED', 'INTERVIEW_SCHEDULED'],
    ['WITHDRAWN', 'UNDER_REVIEW'],
    ['DRAFT', 'OFFERED'],
  ] as const)('rejects %s → %s', (previous, next) => {
    expect(canTransitionApplicationStatus(previous, next)).toBe(false);
  });
});

describe('candidate external tracking and no-response helpers', () => {
  it.each([
    ['SUBMITTED', 'UNDER_REVIEW', true],
    ['SUBMITTED', 'WITHDRAWN', true],
    ['UNDER_REVIEW', 'WITHDRAWN', true],
    ['UNDER_REVIEW', 'SUBMITTED', false],
    ['WITHDRAWN', 'SUBMITTED', false],
    ['HIRED', 'WITHDRAWN', false],
  ] as const)('candidate tracking %s → %s is %s', (previous, next, expected) => {
    expect(canCandidateUpdateExternalStatus(previous, next)).toBe(expected);
  });

  it('marks only open applications older than the explicit 30-day threshold', () => {
    const now = new Date('2026-11-28T12:00:00.000Z');
    const threshold = new Date(now.getTime() - NO_RESPONSE_DAYS * 24 * 60 * 60 * 1000);
    expect(isApplicationNoResponse('SUBMITTED', threshold, now)).toBe(true);
    expect(isApplicationNoResponse('UNDER_REVIEW', threshold, now)).toBe(true);
    expect(isApplicationNoResponse('REJECTED', threshold, now)).toBe(false);
    expect(isApplicationNoResponse('SUBMITTED', null, now)).toBe(false);
  });
});
