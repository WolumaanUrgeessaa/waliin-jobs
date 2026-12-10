import type { JobData } from './careerDocuments.js';

type JobMatch = ReturnType<typeof import('./careerDocuments.js').matchCandidateToJob>;

type RoadmapTarget = Pick<JobData, 'id' | 'title' | 'experienceLevel' | 'category'> & {
  slug: string;
  employerName: string | null;
  locationText: string | null;
  postedAt: Date | null;
};

export function buildCareerRoadmap(input: {
  currentTitle: string | null;
  yearsExperience: number | null;
  target: RoadmapTarget;
  match: JobMatch;
}) {
  const { currentTitle, yearsExperience, target, match } = input;
  const potentialGaps = match.evidence.descriptionTerms.missing.slice(0, 8).map((term) => ({
    term,
    kind: 'vacancy-description term',
    evidence: 'No matching term was found in the saved profile sections compared by the keyword heuristic.',
    reviewPrompt: `Check whether “${term}” is a real requirement in the vacancy and whether you have relevant experience to add.`,
  }));

  const trainingRecommendations = potentialGaps.slice(0, 5).map(({ term }) => ({
    area: term,
    suggestion: `Use a structured learning path or current official documentation for ${term}, then practice it in a small work sample. Choose a level that fits your current experience.`,
  }));

  const certificationRecommendations = potentialGaps.length
    ? [{
      focus: potentialGaps.map(({ term }) => term).slice(0, 3).join(', '),
      suggestion: `Check whether this vacancy or several similar target roles actually require a credential in these areas. If so, compare currently available, recognized options before spending time or money; a credential is not a substitute for demonstrated experience.`,
    }]
    : [];

  const milestones = potentialGaps.slice(0, 3).map(({ term }, index) => ({
    order: index + 1,
    title: `Review and practice ${term}`,
    action: `Verify the vacancy requirement, then complete a relevant practice task or learning activity for ${term}.`,
    evidence: 'Add the skill to your profile only after you can support it with real experience; link a work sample when available.',
  }));

  if (milestones.length === 0) {
    milestones.push({
      order: 1,
      title: 'Strengthen evidence for this target',
      action: 'Review the vacancy against your actual projects and work examples; the current keyword comparison found no unmatched description terms.',
      evidence: 'Clarify your contribution and outcomes in the relevant profile sections or portfolio.',
    });
  }
  milestones.push({
    order: milestones.length + 1,
    title: 'Refresh the comparison',
    action: 'After updating verified experience, skills, projects, or credentials, run the comparison again against this vacancy.',
    evidence: 'Use the updated profile and saved evidence to decide what development step is useful next.',
  });

  return {
    target: {
      id: target.id,
      slug: target.slug,
      title: target.title,
      employerName: target.employerName,
      locationText: target.locationText,
      experienceLevel: target.experienceLevel,
      categoryName: target.category?.name ?? null,
      postedAt: target.postedAt,
      matchScore: match.score,
    },
    currentPosition: { title: currentTitle, yearsExperience },
    progressionPathway: {
      from: currentTitle,
      to: target.title,
      description: currentTitle
        ? `Explore how your current ${currentTitle} experience could connect to ${target.title}. The steps below focus on evidence and learning, not a prescribed job sequence.`
        : `Explore ${target.title} as a possible target. Add your current role to make this pathway more specific.`,
    },
    potentialGaps,
    trainingRecommendations,
    certificationRecommendations,
    milestones,
    methodology: 'Deterministic text comparison with this active approved vacancy. A missing term is only a prompt to review the original requirement; it does not prove a skill deficit, predict hiring, or decide eligibility. Training and credential ideas are general and are not endorsements of a provider.',
  };
}
