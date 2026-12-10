import { describe, expect, it } from 'vitest';
import { matchCandidateToJob } from '../src/services/careerDocuments.js';
import { buildCareerRoadmap } from '../src/services/careerRoadmap.js';

describe('candidate career roadmap', () => {
  it('turns unmatched vacancy description terms into cautious practice steps', () => {
    const target = {
      id: 'job-1', slug: 'backend-engineer', title: 'Backend Engineer', employerName: 'Example',
      locationText: 'Addis Ababa', experienceLevel: 'MID', postedAt: new Date('2026-12-01T00:00:00Z'),
      category: { name: 'Technology' },
      descriptionText: 'Build APIs with TypeScript, PostgreSQL and AWS cloud deployment.',
    };
    const profile = {
      currentTitle: 'Junior Developer', yearsExperience: 2,
      skills: [{ name: 'TypeScript', level: 'Intermediate', years: 2 }],
      workExperiences: [], educations: [], certifications: [], projects: [], achievements: [], languages: [],
      careerInterests: [], headline: null, summary: null, location: null, availability: null,
      portfolioUrl: null, linkedinUrl: null, websiteUrl: null, user: { name: null, email: 'private@example.test' },
    };
    const match = matchCandidateToJob(profile as never, target);
    const roadmap = buildCareerRoadmap({ currentTitle: profile.currentTitle, yearsExperience: profile.yearsExperience, target, match });

    expect(roadmap.target).toMatchObject({ title: 'Backend Engineer', matchScore: match.score });
    expect(roadmap.progressionPathway.from).toBe('Junior Developer');
    expect(roadmap.potentialGaps.map(({ term }) => term)).toEqual(match.evidence.descriptionTerms.missing.slice(0, 8));
    expect(roadmap.trainingRecommendations).toHaveLength(roadmap.potentialGaps.length);
    expect(roadmap.milestones.some(({ title }) => title === 'Refresh the comparison')).toBe(true);
    expect(roadmap.methodology).toContain('does not prove a skill deficit');
    expect(JSON.stringify(roadmap)).not.toContain('private@example.test');
  });
});
