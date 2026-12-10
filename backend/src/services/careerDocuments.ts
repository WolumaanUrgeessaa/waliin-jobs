import type { Prisma } from '../generated/prisma/client.js';

type ProfileData = {
  headline: string | null;
  summary: string | null;
  currentTitle: string | null;
  location: string | null;
  yearsExperience: number | null;
  availability: string | null;
  portfolioUrl: string | null;
  linkedinUrl: string | null;
  websiteUrl: string | null;
  user: { name: string | null; email: string };
  skills: Array<{ name: string; level: string | null; years: number | null }>;
  workExperiences: Array<{ employer: string; title: string; location: string | null; description: string | null; startDate: Date | null; endDate: Date | null; isCurrent: boolean }>;
  educations: Array<{ institution: string; qualification: string | null; fieldOfStudy: string | null; location: string | null; startDate: Date | null; endDate: Date | null; details: string | null }>;
  certifications: Array<{ name: string; issuer: string | null; credentialId: string | null; credentialUrl: string | null; issuedAt: Date | null; expiresAt: Date | null }>;
  projects: Array<{ name: string; description: string | null; url: string | null; startDate: Date | null; endDate: Date | null }>;
  achievements: Array<{ title: string; description: string | null; achievedAt: Date | null }>;
  languages: Array<{ name: string; level: string | null }>;
  careerInterests: Array<{ name: string; type: string }>;
};

export type JobData = {
  id: string;
  title: string;
  employerName: string | null;
  descriptionText: string | null;
  experienceLevel: string;
  category: { name: string } | null;
};

const tokens = (text: string): Set<string> => new Set(text.toLowerCase().match(/[a-z0-9+#]+(?:[.-][a-z0-9+#]+)*/g) ?? []);
const matchStopWords = new Set(['a', 'an', 'and', 'are', 'as', 'at', 'be', 'build', 'building', 'by', 'for', 'from', 'in', 'into', 'is', 'maintain', 'maintaining', 'of', 'on', 'or', 'the', 'to', 'with', 'work', 'working']);

const qualificationKinds = [
  { kind: 'BACHELOR', pattern: /\b(?:bachelor(?:'s)?|b\.?\s?sc\.?|b\.?\s?a\.?|b\.?\s?eng\.?)\b/i, evidence: /\b(?:bachelor|bsc|ba|beng)\b/i },
  { kind: 'MASTER', pattern: /\b(?:master(?:'s)?|m\.?\s?sc\.?|m\.?\s?a\.?|mba)\b/i, evidence: /\b(?:master|msc|ma|mba)\b/i },
  { kind: 'DOCTORATE', pattern: /\b(?:ph\.?\s?d\.?|doctorate|doctoral)\b/i, evidence: /\b(?:phd|doctorate|doctoral)\b/i },
  { kind: 'DIPLOMA', pattern: /\bdiploma\b/i, evidence: /\bdiploma\b/i },
  { kind: 'CERTIFICATE', pattern: /\b(?:certificate|certification|certified)\b/i, evidence: /\b(?:certificate|certification|certified)\b/i },
  { kind: 'LICENSE', pattern: /\b(?:licen[cs]e|licen[cs]ed)\b/i, evidence: /\b(?:licen[cs]e|licen[cs]ed)\b/i },
  { kind: 'DEGREE', pattern: /\bdegree\b/i, evidence: /\b(?:bachelor|bsc|ba|beng|master|msc|ma|mba|phd|doctorate|degree)\b/i },
] as const;

function findQualificationEvidence(description: string, profile: ProfileData) {
  const candidateCredentials = [
    ...profile.educations.map((item) => ({ label: [item.qualification, item.fieldOfStudy, item.details].filter(Boolean).join(' · '), text: [item.qualification, item.fieldOfStudy, item.details].filter(Boolean).join(' ') })),
    ...profile.certifications.map((item) => ({ label: [item.name, item.issuer].filter(Boolean).join(' · '), text: [item.name, item.issuer].filter(Boolean).join(' ') })),
  ];
  const sentences = description.split(/[\\n;.!?]+/).map((sentence) => sentence.trim()).filter(Boolean);
  const evidence: Array<{ mention: string; kind: string; matchedProfileItems: string[]; status: 'matched' | 'not_found' }> = [];
  for (const sentence of sentences) {
    const matches = qualificationKinds.filter(({ pattern, kind }) => pattern.test(sentence) &&
      (kind !== 'DEGREE' || !qualificationKinds.some((item) => item.kind !== 'DEGREE' && item.pattern.test(sentence))));
    for (const { kind, evidence: credentialPattern } of matches) {
      const matchedProfileItems = candidateCredentials
        .filter((credential) => credentialPattern.test(credential.text))
        .map((credential) => credential.label);
      evidence.push({ mention: sentence.slice(0, 180), kind, matchedProfileItems, status: matchedProfileItems.length ? 'matched' : 'not_found' });
    }
  }
  return evidence.filter((item, index, all) => all.findIndex((other) => other.kind === item.kind && other.mention === item.mention) === index);
}

export function matchCandidateToJob(profile: ProfileData, job: JobData) {
  const description = job.descriptionText ?? '';
  const requiredTerms = [...tokens(description)].filter((term) => term.length > 2 && !matchStopWords.has(term));
  const titleTerms = [...tokens(job.title)].filter((term) => term.length > 2 && !matchStopWords.has(term));
  const evidenceTerms = [...new Set([...titleTerms, ...requiredTerms])];
  const candidateSkills = profile.skills.map((skill) => skill.name);
  const normalizedSkills = new Set(candidateSkills.flatMap((skill) => [...tokens(skill)]));
  const matchedSkills = candidateSkills.filter((skill) => {
    const skillTokens = [...tokens(skill)];
    return skillTokens.length > 0 && skillTokens.some((token) => requiredTerms.includes(token));
  });
  const experienceEvidence = profile.workExperiences.map((experience) => {
    const terms = tokens(`${experience.title} ${experience.employer} ${experience.description ?? ''}`);
    return { title: experience.title, employer: experience.employer, matchedTerms: evidenceTerms.filter((term) => terms.has(term)) };
  }).filter((item) => item.matchedTerms.length > 0);
  const experienceRelevant = profile.workExperiences.some((experience) =>
    [...tokens(`${experience.title} ${experience.description ?? ''}`)].some((term) => requiredTerms.includes(term)),
  );
  const educationEvidence = profile.educations.map((education) => {
    const label = [education.qualification, education.fieldOfStudy, education.institution].filter(Boolean).join(' · ');
    const terms = tokens(`${label} ${education.details ?? ''}`);
    return { qualification: label, matchedTerms: evidenceTerms.filter((term) => terms.has(term)) };
  }).filter((item) => item.matchedTerms.length > 0);
  const certificationEvidence = profile.certifications.map((certification) => {
    const label = [certification.name, certification.issuer].filter(Boolean).join(' · ');
    const terms = tokens(label);
    return { certification: label, matchedTerms: evidenceTerms.filter((term) => terms.has(term)) };
  }).filter((item) => item.matchedTerms.length > 0);
  const projectEvidence = profile.projects.map((project) => {
    const terms = tokens(`${project.name} ${project.description ?? ''}`);
    return { project: project.name, matchedTerms: evidenceTerms.filter((term) => terms.has(term)) };
  }).filter((item) => item.matchedTerms.length > 0);
  const achievementEvidence = profile.achievements.map((achievement) => {
    const terms = tokens(`${achievement.title} ${achievement.description ?? ''}`);
    return { achievement: achievement.title, matchedTerms: evidenceTerms.filter((term) => terms.has(term)) };
  }).filter((item) => item.matchedTerms.length > 0);
  const languageEvidence = profile.languages.map((language) => {
    const terms = tokens(`${language.name} ${language.level ?? ''}`);
    return { language: language.name, level: language.level, matchedTerms: evidenceTerms.filter((term) => terms.has(term)) };
  }).filter((item) => item.matchedTerms.length > 0);
  const qualificationEvidence = findQualificationEvidence(description, profile);
  const experienceLevelReference: Record<string, number> = { ENTRY: 0, MID: 3, SENIOR: 8, EXECUTIVE: 10 };
  const minimumReferenceYears = experienceLevelReference[job.experienceLevel];
  const experienceLevelAssessment = minimumReferenceYears === undefined || profile.yearsExperience === null
    ? 'not_enough_data' as const
    : profile.yearsExperience < minimumReferenceYears ? 'below_reference' as const : 'meets_reference' as const;
  const skillEvidence = candidateSkills.map((skill) => ({
    skill,
    matchedTerms: requiredTerms.filter((term) => tokens(skill).has(term)),
  })).filter((item) => item.matchedTerms.length > 0);
  const educationRelevant = profile.educations.length > 0;
  const scoreBreakdown = {
    skills: candidateSkills.length ? Math.round((matchedSkills.length / candidateSkills.length) * 55) : 0,
    experience: experienceRelevant ? 30 : profile.workExperiences.length ? 15 : 0,
    education: educationRelevant ? 15 : 0,
  };
  const score = Math.min(100, Object.values(scoreBreakdown).reduce((sum, value) => sum + value, 0));
  const missingTerms = [...new Set(evidenceTerms)].filter((term) => !normalizedSkills.has(term) &&
    !profile.workExperiences.some((item) => tokens(`${item.title} ${item.description ?? ''}`).has(term)) &&
    !profile.educations.some((item) => tokens(`${item.qualification ?? ''} ${item.fieldOfStudy ?? ''} ${item.details ?? ''}`).has(term)) &&
    !profile.certifications.some((item) => tokens(`${item.name} ${item.issuer ?? ''}`).has(term)) &&
    !profile.projects.some((item) => tokens(`${item.name} ${item.description ?? ''}`).has(term)) &&
    !profile.achievements.some((item) => tokens(`${item.title} ${item.description ?? ''}`).has(term)) &&
    !profile.languages.some((item) => tokens(`${item.name} ${item.level ?? ''}`).has(term))).slice(0, 12);
  const relevantInterests = profile.careerInterests
    .filter((interest) => [...tokens(interest.name)].some((term) => evidenceTerms.includes(term)))
    .map((interest) => interest.name);
  const recommendations = [
    ...(matchedSkills.length ? ['Highlight matched skills where they truthfully describe your experience.'] : ['Review the vacancy skill terms and add only skills you can support with real experience.']),
    ...(projectEvidence.length ? ['A saved project contains related vacancy terms; make your contribution and outcomes clear when relevant.'] : []),
    ...(achievementEvidence.length ? ['A saved achievement contains related vacancy terms; keep the supporting result factual and verifiable.'] : []),
    ...(experienceLevelAssessment === 'below_reference' ? [`The vacancy is marked ${job.experienceLevel.toLowerCase()}; your saved ${profile.yearsExperience} year(s) of experience are below this heuristic reference. Review the full role requirements before deciding whether to apply.`] : []),
    ...(qualificationEvidence.some((item) => item.status === 'not_found') ? ['The vacancy mentions a degree, certificate, diploma, or licence not found in your saved profile. Check the original wording; this comparison cannot determine equivalency or eligibility.'] : []),
    ...(!experienceRelevant ? ['If relevant, describe work or project examples with your role and verifiable evidence.'] : []),
    ...(profile.educations.length === 0 ? ['Add education or equivalent training if it applies to you.'] : educationEvidence.length === 0 ? ['Review whether your education or training is relevant; no direct keyword evidence was found.'] : []),
    ...(missingTerms.length ? ['Review unmatched terms below and include only those that truthfully apply.'] : []),
  ];

  return {
    score,
    scoreBreakdown,
    method: 'Deterministic keyword overlap: skills contribute up to 55 points, work history up to 30 (15 when history exists without a detected overlap), and education up to 15. This is not a hiring decision or guarantee.',
    strengths: [
      ...matchedSkills.map((skill) => `Listed skill matches job text: ${skill}`),
      ...(experienceRelevant ? ['Work history includes terms relevant to the vacancy.'] : []),
      ...(educationRelevant ? ['Education history is available for review.'] : []),
    ],
    evidence: {
      skills: skillEvidence,
      experience: experienceEvidence,
      education: educationEvidence,
      certifications: certificationEvidence,
      projects: projectEvidence,
      achievements: achievementEvidence,
      languages: languageEvidence,
      experienceLevel: {
        vacancyLevel: job.experienceLevel,
        candidateYearsExperience: profile.yearsExperience,
        minimumReferenceYears: minimumReferenceYears ?? null,
        assessment: experienceLevelAssessment,
      },
      qualificationMentions: qualificationEvidence,
      vacancyTitleTerms: { matched: titleTerms.filter((term) => !missingTerms.includes(term)), missing: titleTerms.filter((term) => missingTerms.includes(term)) },
      descriptionTerms: { matched: requiredTerms.filter((term) => !missingTerms.includes(term)), missing: requiredTerms.filter((term) => missingTerms.includes(term)).slice(0, 12) },
    },
    gaps: [
      ...(candidateSkills.length === 0 ? ['Add verified skills to improve this comparison.'] : []),
      ...(!experienceRelevant ? ['No direct work-history term match was found.'] : []),
      ...missingTerms.map((term) => `Vacancy mentions “${term}”; verify whether it is a requirement before treating it as a gap.`),
    ],
    missingTerms,
    relevantInterests,
    recommendations,
  };
}

export function buildCvSnapshot(profile: ProfileData, job?: JobData) {
  const match = job ? matchCandidateToJob(profile, job) : null;
  const prioritize = <T,>(items: T[], relevanceText: (item: T) => string): T[] => {
    if (!job) return items;
    const terms = tokens(`${job.title} ${job.descriptionText ?? ''}`);
    return [...items].sort((a, b) => {
      const score = (item: T) => [...tokens(relevanceText(item))].filter((term) => terms.has(term)).length;
      return score(b) - score(a);
    });
  };

  return {
    generatedAt: new Date().toISOString(),
    tailoredJob: job ? { id: job.id, title: job.title, employerName: job.employerName } : null,
    candidate: {
      name: profile.user.name,
      headline: profile.headline,
      summary: profile.summary,
      currentTitle: profile.currentTitle,
      location: profile.location,
      contactEmail: profile.user.email,
      portfolioUrl: profile.portfolioUrl,
      linkedinUrl: profile.linkedinUrl,
      websiteUrl: profile.websiteUrl,
    },
    skills: prioritize(profile.skills, (item) => item.name),
    experience: prioritize(profile.workExperiences, (item) => `${item.title} ${item.employer} ${item.description ?? ''}`),
    education: profile.educations,
    certifications: profile.certifications,
    projects: prioritize(profile.projects, (item) => `${item.name} ${item.description ?? ''}`),
    achievements: prioritize(profile.achievements, (item) => `${item.title} ${item.description ?? ''}`),
    languages: profile.languages,
    missingInformation: [
      ...(!profile.headline ? ['Professional headline'] : []),
      ...(!profile.summary ? ['Professional summary'] : []),
      ...(!profile.workExperiences.length ? ['Work experience'] : []),
      ...(!profile.educations.length ? ['Education'] : []),
      ...(!profile.skills.length ? ['Skills'] : []),
      ...(!profile.certifications.length ? ['Certifications'] : []),
    ],
    match,
  } satisfies Prisma.InputJsonObject;
}

const atsStopWords = new Set(['about', 'after', 'also', 'and', 'are', 'for', 'from', 'has', 'have', 'into', 'its', 'our', 'the', 'their', 'this', 'that', 'them', 'they', 'with', 'will', 'you', 'your', 'work', 'role', 'job', 'team', 'years', 'year', 'using', 'including', 'required', 'requirements', 'responsibilities', 'experience', 'ability', 'skills']);

function collectText(value: unknown): string {
  if (typeof value === 'string' || typeof value === 'number') return String(value);
  if (Array.isArray(value)) return value.map(collectText).join(' ');
  if (value && typeof value === 'object') return Object.values(value).map(collectText).join(' ');
  return '';
}

/** Heuristic keyword coverage for candidate review; this is not an ATS decision. */
export function analyzeCvAts(content: unknown, job: JobData) {
  const words = (value: string) => value.normalize('NFKC').toLocaleLowerCase().match(/[\p{L}][\p{L}\p{N}+#.-]{1,}/gu) ?? [];
  const cvText = collectText(content).normalize('NFKC').toLocaleLowerCase();
  const cvTerms = new Set(words(cvText));
  const wordMatches = words(`${job.title} ${job.descriptionText ?? ''}`);
  const frequencies = new Map<string, number>();
  for (const word of wordMatches) {
    if (!atsStopWords.has(word)) frequencies.set(word, (frequencies.get(word) ?? 0) + 1);
  }
  const titleTerms = new Set(words(job.title).filter((word) => !atsStopWords.has(word)));
  const keywords = [...frequencies.keys()]
    .sort((left, right) => Number(titleTerms.has(right)) - Number(titleTerms.has(left)) || frequencies.get(right)! - frequencies.get(left)! || left.localeCompare(right))
    .slice(0, 35);
  const matchedTerms = keywords.filter((word) => cvTerms.has(word));
  const missingTerms = keywords.filter((word) => !cvTerms.has(word));
  const descriptionTerms = new Set(words(job.descriptionText ?? '').filter((word) => !atsStopWords.has(word)));
  const matchedTitleTerms = [...titleTerms].filter((word) => cvTerms.has(word));
  const missingTitleTerms = [...titleTerms].filter((word) => !cvTerms.has(word));
  const matchedDescriptionTerms = [...descriptionTerms].filter((word) => cvTerms.has(word));
  const missingDescriptionTerms = [...descriptionTerms].filter((word) => !cvTerms.has(word));
  const json = content && typeof content === 'object' && !Array.isArray(content) ? content as Record<string, unknown> : {};
  const candidate = json.candidate && typeof json.candidate === 'object' ? json.candidate as Record<string, unknown> : {};
  const summaryWords = words(typeof candidate.summary === 'string' ? candidate.summary : '').length;
  const skills = Array.isArray(json.skills) ? json.skills : [];
  const experience = Array.isArray(json.experience) ? json.experience : [];
  const education = Array.isArray(json.education) ? json.education : [];
  const certifications = Array.isArray(json.certifications) ? json.certifications : [];
  const projects = Array.isArray(json.projects) ? json.projects : [];
  const experienceWithDescriptions = experience.filter((item) => {
    const record = item && typeof item === 'object' ? item as Record<string, unknown> : {};
    return typeof record.description === 'string' && record.description.trim().length >= 20;
  }).length;
  const skillNames = skills.map((item) => {
    const record = item && typeof item === 'object' ? item as Record<string, unknown> : {};
    return typeof record.name === 'string' ? record.name.trim().toLocaleLowerCase() : '';
  }).filter(Boolean);
  const duplicateSkills = [...new Set(skillNames.filter((skill, index) => skillNames.indexOf(skill) !== index))];
  const headlinePresent = typeof candidate.headline === 'string' && candidate.headline.trim().length > 0;
  const contactPresent = typeof candidate.contactEmail === 'string' && candidate.contactEmail.trim().length > 0;
  const checks = [
    { label: 'Professional headline', status: headlinePresent ? 'good' as const : 'missing' as const, detail: headlinePresent ? 'A headline is present.' : 'Add a concise, factual role or specialty headline.' },
    { label: 'Professional summary', status: summaryWords >= 35 && summaryWords <= 150 ? 'good' as const : summaryWords > 0 ? 'review' as const : 'missing' as const, detail: summaryWords === 0 ? 'No summary is present.' : `${summaryWords} words; a concise summary around 35–150 words is easier to scan.` },
    { label: 'Skills', status: skillNames.length >= 3 ? 'good' as const : skillNames.length > 0 ? 'review' as const : 'missing' as const, detail: `${skillNames.length} saved skill${skillNames.length === 1 ? '' : 's'} found.` },
    { label: 'Work experience', status: experience.length > 0 ? 'good' as const : 'missing' as const, detail: `${experience.length} role${experience.length === 1 ? '' : 's'} found; ${experienceWithDescriptions} have detailed descriptions.` },
    { label: 'Education', status: education.length > 0 ? 'good' as const : 'missing' as const, detail: education.length ? `${education.length} education record${education.length === 1 ? '' : 's'} found.` : 'No education record is present.' },
    { label: 'Contact email', status: contactPresent ? 'good' as const : 'review' as const, detail: contactPresent ? 'A contact email is present.' : 'Add a professional contact email if you want employers to reach you.' },
    { label: 'Experience descriptions', status: experience.length > 0 && experienceWithDescriptions === experience.length ? 'good' as const : 'review' as const, detail: experience.length ? `${experienceWithDescriptions} of ${experience.length} roles have descriptions of at least 20 characters.` : 'No roles to review; add work history only when it applies.' },
  ];
  const scoreWeights = [10, 20, 20, 20, 10, 10, 10];
  const qualityScore = Math.round(checks.reduce((total, check, index) => total + (check.status === 'good' ? scoreWeights[index]! : check.status === 'review' ? scoreWeights[index]! / 2 : 0), 0));
  const sections = [
    ['Professional summary', summaryWords > 0],
    ['Skills', skills.length > 0],
    ['Work experience', experience.length > 0],
    ['Education', education.length > 0],
  ] as const;
  const missingSections = sections.filter(([, present]) => !present).map(([name]) => name);
  const score = keywords.length ? Math.round((matchedTerms.length / keywords.length) * 100) : 0;
  return {
    jobTitle: job.title,
    score,
    matchedTerms,
    missingTerms: missingTerms.slice(0, 12),
    keywordsConsidered: keywords.length,
    keywordGroups: {
      title: { matched: matchedTitleTerms, missing: missingTitleTerms, considered: titleTerms.size },
      description: { matched: matchedDescriptionTerms.slice(0, 20), missing: missingDescriptionTerms.slice(0, 20), considered: descriptionTerms.size },
    },
    quality: {
      score: qualityScore,
      checks,
      sectionCounts: { skills: skills.length, experience: experience.length, education: education.length, certifications: certifications.length, projects: projects.length },
      duplicateSkills,
      note: 'Heuristic checklist for review, not a quality guarantee or hiring prediction. Add numbers or outcomes only when you can verify them.',
    },
    missingSections,
    recommendations: [
      ...missingSections.map((section) => `Consider adding a factual ${section.toLowerCase()} section.`),
      ...(missingTerms.length ? ['Review the missing vacancy terms and include only those that accurately describe your skills or experience.'] : []),
      ...checks.filter((check) => check.status !== 'good').map((check) => check.detail),
      ...(duplicateSkills.length ? [`Review repeated skills: ${duplicateSkills.join(', ')}.`] : []),
      ...(!job.descriptionText?.trim() ? ['This vacancy has limited description text, so the comparison uses its title only.'] : []),
    ],
    method: 'Heuristic exact-term coverage, title-versus-description comparison, and section checklist. This is not an employer ATS result or a hiring prediction.',
  };
}

export type ApplicationLetterStyle = 'formal' | 'warm' | 'concise';

export function buildApplicationLetter(profile: ProfileData, job: JobData, style: ApplicationLetterStyle = 'formal') {
  const match = matchCandidateToJob(profile, job);
  const relevantExperience = profile.workExperiences.filter((experience) =>
    [...tokens(`${experience.title} ${experience.description ?? ''}`)].some((term) => tokens(job.descriptionText ?? '').has(term)),
  );
  const relevantSkills = profile.skills.filter((skill) =>
    [...tokens(skill.name)].some((term) => tokens(job.descriptionText ?? '').has(term)),
  );
  const missingInformation = [
    ...(!profile.summary ? ['A verified professional summary would allow a more personal introduction.'] : []),
    ...(relevantExperience.length === 0 ? ['No directly relevant work experience was found in the saved profile.'] : []),
    ...(relevantSkills.length === 0 ? ['No saved skills directly match the vacancy wording.'] : []),
    ...(!job.descriptionText ? ['The vacancy has no description, so the draft uses only its title and employer.'] : []),
  ];

  const experienceParagraph = relevantExperience.length
    ? `My experience as ${relevantExperience.map((item) => item.title).join(' and ')} includes ${relevantExperience.map((item) => item.description).filter(Boolean).join('; ') || 'responsibilities recorded in my profile'}.`
    : 'The work history saved in my profile does not show a direct match yet. I would welcome the opportunity to discuss my background in relation to this role.';
  const skillParagraph = relevantSkills.length
    ? `${style === 'concise' ? 'Relevant skills in my profile:' : 'My profile lists these relevant skills:'} ${relevantSkills.map((item) => item.name).join(', ')}.`
    : 'I would welcome a discussion about the skills and experience recorded in my profile.';
  const opening = style === 'concise' ? 'Please consider my application for' : style === 'warm' ? 'I am interested in applying for' : 'I am writing to apply for';
  const summary = profile.summary?.trim();
  const closing = style === 'concise'
    ? 'Thank you for your consideration.'
    : style === 'warm'
      ? 'Thank you for your time. I would be glad to discuss the role further.'
      : 'Thank you for considering my application. I would welcome the opportunity to discuss the role further.';

  const content = [
    `Dear ${job.employerName ? `${job.employerName} Hiring Team` : 'Hiring Team'},`,
    '',
    `${opening} the ${job.title} position${job.employerName ? ` at ${job.employerName}` : ''}.${summary ? ` ${summary}` : ''}`,
    '',
    experienceParagraph,
    '',
    skillParagraph,
    '',
    closing,
    '',
    'Sincerely,',
    profile.user.name ?? '[Your name]',
  ].join('\n');

  return { content, missingInformation, match };
}
