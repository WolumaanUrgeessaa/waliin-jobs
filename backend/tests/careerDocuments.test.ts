import { describe, expect, it } from 'vitest';
import { analyzeCvAts, buildApplicationLetter, buildCvSnapshot, matchCandidateToJob } from '../src/services/careerDocuments.js';

const profile = {
  headline: 'Backend developer',
  summary: 'Builds TypeScript APIs.',
  currentTitle: 'Backend Engineer',
  location: 'Addis Ababa',
  yearsExperience: 5,
  availability: null,
  portfolioUrl: null,
  linkedinUrl: null,
  websiteUrl: null,
  user: { name: 'Test Candidate', email: 'candidate@example.test' },
  skills: [{ name: 'TypeScript', level: 'Advanced', years: 5 }],
  workExperiences: [{ employer: 'Example', title: 'Backend Engineer', location: null, description: 'Built TypeScript APIs', startDate: null, endDate: null, isCurrent: true }],
  educations: [{ institution: 'Example University', qualification: 'BSc', fieldOfStudy: 'Computer Science', location: null, startDate: null, endDate: null, details: null }],
  certifications: [],
  projects: [],
  achievements: [],
  languages: [],
  careerInterests: [],
};

const job = {
  id: '00000000-0000-4000-8000-000000000001',
  title: 'TypeScript Developer',
  employerName: 'Example Ltd',
  descriptionText: 'Build and maintain TypeScript APIs for job search.',
  experienceLevel: 'MID',
  category: { name: 'Technology' },
};

describe('career document generation', () => {
  it('creates a transparent deterministic job match', () => {
    const result = matchCandidateToJob(profile, job);
    expect(result.score).toBeGreaterThan(0);
    expect(result.strengths.join(' ')).toContain('TypeScript');
    expect(result.method).toContain('skills contribute up to 55 points');
    expect(result.scoreBreakdown.skills + result.scoreBreakdown.experience + result.scoreBreakdown.education).toBe(result.score);
    expect(result.evidence.skills[0]?.skill).toBe('TypeScript');
    expect(result.evidence.experience[0]?.title).toBe('Backend Engineer');
  });

  it('reports unmatched terms and related education/certification evidence separately', () => {
    const result = matchCandidateToJob({
      ...profile,
      educations: [{ ...profile.educations[0]!, qualification: 'BSc Computer Science' }],
      certifications: [{ name: 'PostgreSQL certificate', issuer: 'Example', credentialId: null, credentialUrl: null, issuedAt: null, expiresAt: null }],
    }, { ...job, title: 'TypeScript PostgreSQL Engineer', descriptionText: 'Build TypeScript APIs with Kubernetes.' });
    expect(result.evidence.vacancyTitleTerms.matched).toContain('typescript');
    expect(result.evidence.certifications[0]?.matchedTerms).toContain('postgresql');
    expect(result.missingTerms).toContain('kubernetes');
    expect(result.recommendations.join(' ')).toContain('truthfully apply');
  });

  it('builds a CV only from saved profile sections', () => {
    const result = buildCvSnapshot(profile, job);
    expect(result.candidate.name).toBe('Test Candidate');
    expect(result.skills).toEqual(profile.skills);
    expect(result.tailoredJob).toMatchObject({ title: job.title });
    expect(result.missingInformation).toContain('Certifications');
  });

  it('returns transparent heuristic CV keyword coverage without inventing applicant evidence', () => {
    const result = analyzeCvAts({
      candidate: { summary: 'TypeScript API developer' },
      skills: [{ name: 'TypeScript' }],
      experience: [{ title: 'Backend Engineer', description: 'Built APIs' }],
      education: [],
    }, job);
    expect(result.score).toBeGreaterThan(0);
    expect(result.matchedTerms).toContain('typescript');
    expect(result.missingSections).toContain('Education');
    expect(result.recommendations.some((item) => item.includes('only those that accurately describe'))).toBe(true);
    expect(result.method).toContain('not an employer ATS result');
  });

  it('matches whole terms and separates vacancy-title terms from description terms', () => {
    const result = analyzeCvAts({ candidate: { headline: 'JavaScript developer' } }, {
      ...job,
      title: 'Java Developer',
      descriptionText: 'Build Java services and maintain APIs.',
    });
    expect(result.keywordGroups.title.missing).toContain('java');
    expect(result.matchedTerms).not.toContain('java');
    expect(result.keywordGroups.description.considered).toBeGreaterThan(0);
  });

  it('returns an explainable CV checklist and flags duplicate skills without inventing metrics', () => {
    const result = analyzeCvAts({
      candidate: { headline: 'Backend developer', summary: 'A concise summary.', contactEmail: 'candidate@example.test' },
      skills: [{ name: 'TypeScript' }, { name: ' typescript ' }],
      experience: [{ title: 'Engineer', description: 'Built and maintained APIs for internal users.' }],
      education: [{ institution: 'Example University' }],
    }, job);
    expect(result.quality.duplicateSkills).toEqual(['typescript']);
    expect(result.quality.checks.find((check) => check.label === 'Experience descriptions')?.status).toBe('good');
    expect(result.quality.note).toContain('only when you can verify them');
    expect(result.quality.score).toBeGreaterThan(0);
  });

  it('drafts a vacancy-specific letter from verified experience only', () => {
    const result = buildApplicationLetter(profile, job);
    expect(result.content).toContain(job.title);
    expect(result.content).toContain('Backend Engineer');
    expect(result.content).toContain('TypeScript');
    expect(result.content).not.toContain('Master');
  });

  it('supports distinct professional writing styles and avoids claiming an attached CV that may not exist', () => {
    const concise = buildApplicationLetter({ ...profile, summary: null, workExperiences: [], skills: [] }, job, 'concise');
    const warm = buildApplicationLetter(profile, job, 'warm');
    expect(concise.content).toContain('Please consider my application');
    expect(warm.content).toContain('I am interested in applying');
    expect(concise.content).not.toContain('attached CV');
    expect(concise.content).toContain('does not show a direct match yet');
  });

  it('identifies missing evidence rather than inventing it', () => {
    const result = buildApplicationLetter({ ...profile, workExperiences: [], skills: [], summary: null }, job);
    expect(result.missingInformation).toHaveLength(3);
    expect(result.content).not.toContain('years of experience');
  });
});
