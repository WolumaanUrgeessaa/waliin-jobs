'use client';

import Link from 'next/link';
import { Suspense } from 'react';
import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { candidateApi, CandidateApiError } from '@/lib/candidateApi';
import { CvStructuredEditor } from '@/components/career/CvStructuredEditor';

type CandidateProfile = {
  headline: string | null;
  summary: string | null;
  currentTitle: string | null;
  location: string | null;
  yearsExperience: number | null;
  availability: string | null;
  portfolioUrl: string | null;
  portfolioSlug: string | null;
  portfolioVisible: boolean;
  linkedinUrl: string | null;
  websiteUrl: string | null;
  externalAiConsent: boolean;
  recruiterDiscoverable: boolean;
  completeness: number;
  missingInformation?: string[];
  user?: { name: string | null; email: string };
  careerInterests: Array<{ id: string; name: string; type: string; value: string | null }>;
  workExperiences: Array<{ id: string; employer: string; title: string; description: string | null }>;
  educations: Array<{ id: string; institution: string; qualification: string | null; fieldOfStudy: string | null }>;
  skills: Array<{ id: string; name: string; level: string | null }>;
  certifications: Array<{ id: string; name: string; issuer: string | null }>;
  projects: Array<{ id: string; name: string; description: string | null }>;
  achievements: Array<{ id: string; title: string; description: string | null }>;
  languages: Array<{ id: string; name: string; level: string | null }>;
};

type CvDocument = { id: string; name: string; template: string; status: string; content: Record<string, unknown> | null; jobId?: string | null; updatedAt: string };
type LetterDocument = { id: string; title: string; content: string; status: string; applicationId?: string | null; job: { title: string; employerName: string | null } | null; updatedAt: string };
type EditableDocument = { id: string; kind: 'cv' | 'letter'; title: string; content: string };
type LetterStyle = 'formal' | 'warm' | 'concise';
type JobMatchResult = { score: number; scoreBreakdown: { skills: number; experience: number; education: number }; method: string; strengths: string[]; gaps: string[]; missingTerms: string[]; relevantInterests: string[]; recommendations: string[]; evidence: { skills: Array<{ skill: string; matchedTerms: string[] }>; experience: Array<{ title: string; employer: string; matchedTerms: string[] }>; education: Array<{ qualification: string; matchedTerms: string[] }>; certifications: Array<{ certification: string; matchedTerms: string[] }>; projects: Array<{ project: string; matchedTerms: string[] }>; achievements: Array<{ achievement: string; matchedTerms: string[] }>; languages: Array<{ language: string; level: string | null; matchedTerms: string[] }>; experienceLevel: { vacancyLevel: string; candidateYearsExperience: number | null; minimumReferenceYears: number | null; assessment: 'not_enough_data' | 'below_reference' | 'meets_reference' }; qualificationMentions: Array<{ mention: string; kind: string; matchedProfileItems: string[]; status: 'matched' | 'not_found' }>; vacancyTitleTerms: { matched: string[]; missing: string[] }; descriptionTerms: { matched: string[]; missing: string[] } } };
type JobRecommendation = { job: { id: string; slug: string; title: string; employerName: string | null; locationText: string | null; experienceLevel: string; postedAt: string | null; deadlineAt: string | null; employmentType: string; categoryName: string | null }; match: JobMatchResult };
type CvAtsAnalysis = { jobTitle: string; score: number; matchedTerms: string[]; missingTerms: string[]; keywordsConsidered: number; keywordGroups: { title: { matched: string[]; missing: string[]; considered: number }; description: { matched: string[]; missing: string[]; considered: number } }; quality: { score: number; checks: Array<{ label: string; status: 'good' | 'review' | 'missing'; detail: string }>; sectionCounts: { skills: number; experience: number; education: number; certifications: number; projects: number }; duplicateSkills: string[]; note: string }; missingSections: string[]; recommendations: string[]; method: string };

const emptyProfile: CandidateProfile = {
  headline: '', summary: '', currentTitle: '', location: '', yearsExperience: null, availability: '',
  portfolioUrl: '', portfolioSlug: '', portfolioVisible: false, linkedinUrl: '', websiteUrl: '', externalAiConsent: false, recruiterDiscoverable: false, completeness: 0,
  careerInterests: [], workExperiences: [], educations: [], skills: [], certifications: [], projects: [], achievements: [], languages: [],
};


































export default function CareerWorkspacePage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-5xl px-4 py-10 text-sm text-muted">Loading career workspace…</div>}>
      <CareerWorkspaceContent />
    </Suspense>
  );
}

function CareerWorkspaceContent() {
  const searchParams = useSearchParams();
  const [profile, setProfile] = useState<CandidateProfile>(emptyProfile);
  const [cvs, setCvs] = useState<CvDocument[]>([]);
  const [letters, setLetters] = useState<LetterDocument[]>([]);
  const [jobId, setJobId] = useState('');
  const [applicationId, setApplicationId] = useState('');
  const [letterStyle, setLetterStyle] = useState<LetterStyle>('formal');
  const [cvTemplate, setCvTemplate] = useState<'classic' | 'modern' | 'compact'>('classic');
  const [documentBusy, setDocumentBusy] = useState(false);
  const [aiBusy, setAiBusy] = useState(false);
  const [matchBusy, setMatchBusy] = useState(false);
  const [matchResult, setMatchResult] = useState<JobMatchResult | null>(null);
  const [recommendations, setRecommendations] = useState<JobRecommendation[]>([]);
  const [recommendationsBusy, setRecommendationsBusy] = useState(false);
  const [atsAnalysis, setAtsAnalysis] = useState<CvAtsAnalysis | null>(null);
  const [atsBusyId, setAtsBusyId] = useState<string | null>(null);
  const [assistantPrompt, setAssistantPrompt] = useState('');
  const [assistantOutput, setAssistantOutput] = useState('');
  const [activeDocument, setActiveDocument] = useState<EditableDocument | null>(null);
  const [cvSuggestionTarget, setCvSuggestionTarget] = useState('summary');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editingPreference, setEditingPreference] = useState<string | null>(null);
  const [preferenceDraft, setPreferenceDraft] = useState({ name: '', value: '' });
  const [pendingRemoval, setPendingRemoval] = useState<{ path: string; id: string } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [profileResponse, cvResponse, letterResponse] = await Promise.all([
        candidateApi.get<{ data: CandidateProfile }>('/profile/'),
        candidateApi.get<{ data: CvDocument[] }>('/profile/cvs'),
        candidateApi.get<{ data: LetterDocument[] }>('/profile/letters'),
      ]);
      setProfile({ ...emptyProfile, ...profileResponse.data });
      setCvs(cvResponse.data);
      setLetters(letterResponse.data);
      setJobId(searchParams.get('jobId') ?? '');
      setApplicationId(searchParams.get('applicationId') ?? '');
    } catch (reason) {
      setError(reason instanceof CandidateApiError && reason.status === 401
        ? 'Sign in with a candidate account to access your career workspace.'
        : reason instanceof Error ? reason.message : 'Unable to load your profile.');
    } finally {
      setLoading(false);
    }
  }, [searchParams]);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  function update<K extends keyof CandidateProfile>(field: K, value: CandidateProfile[K]) {
    setProfile((current) => ({ ...current, [field]: value }));
  }

  async function copyPortfolioLink() {
    if (!profile.portfolioSlug) return;
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/portfolio/${profile.portfolioSlug}`);
      setMessage('Portfolio link copied.');
      setError('');
    } catch {
      setError('Could not copy the link. You can select and copy it from the preview.');
    }
  }

  async function saveProfile(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError('');
    setMessage('');
    try {
      const { data } = await candidateApi.patch<{ data: CandidateProfile }>('/profile/', {
        headline: profile.headline,
        summary: profile.summary,
        currentTitle: profile.currentTitle,
        yearsExperience: profile.yearsExperience,
        availability: profile.availability,
        portfolioUrl: profile.portfolioUrl,
        portfolioSlug: profile.portfolioSlug || undefined,
        portfolioVisible: profile.portfolioVisible,
        linkedinUrl: profile.linkedinUrl,
        websiteUrl: profile.websiteUrl,
        externalAiConsent: profile.externalAiConsent,
        recruiterDiscoverable: profile.recruiterDiscoverable,
        name: profile.user?.name ?? undefined,
      });
      setProfile((current) => ({ ...current, ...data }));
      setMessage('Profile saved.');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Profile could not be saved.');
    } finally {
      setSaving(false);
    }
  }

  async function addItem(section: string, value: Record<string, string | null>) {
    setError('');
    try {
      await candidateApi.post(`/profile/sections/${section}`, value);
      await load();
      setMessage(`${section[0].toUpperCase()}${section.slice(1)} added.`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not add profile item.');
    }
  }

  async function addPreference(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    try {
      await candidateApi.post('/profile/preferences', {
        name: data.get('name'), type: data.get('type'), value: data.get('value') || undefined,
      });
      form.reset();
      await load();
      setMessage('Career interest added.');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not add career interest.');
    }
  }

  async function savePreference(event: React.FormEvent<HTMLFormElement>, id: string) {
    event.preventDefault();
    setError('');
    setMessage('');
    try {
      await candidateApi.patch(`/profile/preferences/${id}`, { name: preferenceDraft.name.trim(), value: preferenceDraft.value.trim() || null });
      await load();
      setEditingPreference(null);
      setMessage('Career interest updated.');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not update career interest.');
    }
  }

  async function removeItem(path: string, id: string) {
    setError('');
    setMessage('');
    try {
      await candidateApi.delete(`/profile/${path}/${id}`);
      await load();
      setPendingRemoval(null);
      setMessage('Saved item removed.');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not remove item.');
    }
  }

  async function editSectionItem(section: string, item: Record<string, unknown>, fields: string[]) {
    setError('');
    setMessage('');
    try {
      const updated = Object.fromEntries(fields.map((field) => [field, item[field] === '' ? null : item[field]]));
      await candidateApi.patch(`/profile/sections/${section}/${String(item.id)}`, updated);
      await load();
      setMessage('Profile item updated.');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not update profile item.');
    }
  }
  async function generateCv() {
    setDocumentBusy(true);
    setError('');
    try {
      const response = await candidateApi.post<{ data: CvDocument }>('/profile/cvs/generate', {
        name: jobId.trim() ? 'Vacancy-tailored CV' : 'My CV',
        template: cvTemplate,
        jobId: jobId.trim() || undefined,
      });
      setCvs((existing) => [response.data, ...existing]);
      setActiveDocument({ id: response.data.id, kind: 'cv', title: response.data.name, content: JSON.stringify(response.data.content, null, 2) });
      setMessage('CV version created from your saved profile.');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'CV generation failed.');
    } finally {
      setDocumentBusy(false);
    }
  }

  async function generateLetter() {
    setDocumentBusy(true);
    setError('');
    try {
      const response = await candidateApi.post<{ data: LetterDocument }>('/profile/letters/generate', { jobId: jobId.trim() || undefined, applicationId: applicationId || undefined, style: letterStyle });
      setLetters((existing) => [response.data, ...existing]);
      setActiveDocument({ id: response.data.id, kind: 'letter', title: response.data.title, content: response.data.content });
      setMessage('Application letter drafted from verified profile information. Review it before use.');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Letter generation failed.');
    } finally {
      setDocumentBusy(false);
    }
  }

  async function regenerateActiveLetter() {
    if (!activeDocument || activeDocument.kind !== 'letter') return;
    setDocumentBusy(true);
    setError('');
    try {
      const response = await candidateApi.post<{ data: LetterDocument }>(`/profile/letters/${activeDocument.id}/regenerate`, { style: letterStyle });
      setLetters((current) => current.map((letter) => letter.id === response.data.id ? response.data : letter));
      setActiveDocument({ id: response.data.id, kind: 'letter', title: response.data.title, content: response.data.content });
      setMessage('Letter regenerated and saved. Review it before use.');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Letter could not be regenerated.');
    } finally {
      setDocumentBusy(false);
    }
  }

  async function saveActiveDocument() {
    if (!activeDocument) return;
    setDocumentBusy(true);
    setError('');
    try {
      if (activeDocument.kind === 'cv') {
        const content = JSON.parse(activeDocument.content) as Record<string, unknown>;
        await candidateApi.patch(`/profile/cvs/${activeDocument.id}`, { content });
      } else {
        await candidateApi.patch(`/profile/letters/${activeDocument.id}`, { content: activeDocument.content });
      }
      await load();
      setMessage('Document saved.');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Document could not be saved.');
    } finally {
      setDocumentBusy(false);
    }
  }

  async function deleteDocument(kind: EditableDocument['kind'], id: string) {
    setDocumentBusy(true);
    setError('');
    setMessage('');
    try {
      await candidateApi.delete(`/profile/${kind === 'cv' ? 'cvs' : 'letters'}/${id}`);
      if (kind === 'cv') setCvs((current) => current.filter((item) => item.id !== id));
      else setLetters((current) => current.filter((item) => item.id !== id));
      if (activeDocument?.id === id) setActiveDocument(null);
      setMessage('Document version deleted.');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Document could not be deleted.');
    } finally {
      setDocumentBusy(false);
    }
  }

  async function suggestActiveDocument(target = 'summary') {
    if (!activeDocument) return;
    setAiBusy(true);
    setError('');
    setMessage('');
    try {
      if (activeDocument.kind === 'letter') {
        const { data } = await candidateApi.post<{ data: { output?: string; message: string } }>(`/profile/letters/${activeDocument.id}/ai-suggestion`);
        if (!data.output) throw new Error(data.message);
        setActiveDocument((current) => current ? { ...current, content: data.output! } : current);
      } else {
        const content = JSON.parse(activeDocument.content) as { candidate?: { summary?: string | null }; experience?: Array<{ title?: string; description?: string | null }> };
        const isSummary = target === 'summary';
        const experienceIndex = isSummary ? -1 : Number(target);
        const experience = !isSummary ? content.experience?.[experienceIndex] : undefined;
        const text = isSummary ? content.candidate?.summary?.trim() : experience?.description?.trim();
        if (!text) throw new Error(isSummary ? 'Add and save a verified professional summary before requesting a CV suggestion.' : 'Add a factual description to the selected work experience before requesting a suggestion.');
        const { data } = await candidateApi.post<{ data: { output?: string; message: string } }>(`/profile/cvs/${activeDocument.id}/ai-suggestion`, { section: isSummary ? 'summary' : 'experience', text });
        if (!data.output) throw new Error(data.message);
        if (isSummary) content.candidate = { ...content.candidate, summary: data.output };
        else content.experience![experienceIndex] = { ...experience, description: data.output };
        setActiveDocument((current) => current ? { ...current, content: JSON.stringify(content, null, 2) } : current);
      }
      setMessage('AI suggestion added to this draft. Review every claim before saving or using it.');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'AI suggestion could not be generated.');
    } finally {
      setAiBusy(false);
    }
  }

  async function analyzeCv(item: EditableDocument) {
    setAtsBusyId(item.id);
    setAtsAnalysis(null);
    setError('');
    try {
      const { data } = await candidateApi.post<{ data: CvAtsAnalysis }>(`/profile/cvs/${item.id}/ats-analysis`, { jobId: jobId.trim() || undefined });
      setAtsAnalysis(data);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'CV analysis could not be completed.');
    } finally {
      setAtsBusyId(null);
    }
  }

  async function askAssistant(event: React.FormEvent) {
    event.preventDefault();
    setAiBusy(true);
    setError('');
    setAssistantOutput('');
    try {
      const response = await candidateApi.post<{ data: { ok: boolean; message: string; output?: string } }>('/profile/assistant', {
        prompt: assistantPrompt, mode: 'career',
      });
      setAssistantOutput(response.data.output ?? response.data.message);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Assistant request failed.');
    } finally {
      setAiBusy(false);
    }
  }

  async function matchJob() {
    if (!jobId.trim()) return;
    setMatchBusy(true);
    setError('');
    setMatchResult(null);
    try {
      const { data } = await candidateApi.get<{ data: JobMatchResult }>(`/profile/jobs/${encodeURIComponent(jobId.trim())}/match`);
      setMatchResult(data);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Job matching could not be completed.');
    } finally {
      setMatchBusy(false);
    }
  }

  async function loadRecommendations() {
    setRecommendationsBusy(true);
    setError('');
    try {
      const { data } = await candidateApi.get<{ data: JobRecommendation[] }>('/profile/jobs/recommendations');
      setRecommendations(data);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Relevant vacancies could not be loaded.');
    } finally {
      setRecommendationsBusy(false);
    }
  }

  const portfolioShareUrl = profile.portfolioSlug
    ? `${typeof window === 'undefined' ? 'http://localhost:3000' : window.location.origin}/portfolio/${profile.portfolioSlug}`
    : '';

  if (loading) return <div className="mx-auto max-w-5xl px-4 py-10 text-sm text-muted">Loading career workspace…</div>;

  return (
    <div className="mx-auto max-w-5xl px-4 py-8">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-5">
        <div>
          <Link href="/jobs" className="text-sm font-semibold text-brand hover:underline">← Browse vacancies</Link>
          <h1 className="mt-3 text-2xl font-bold text-ink">Career workspace</h1>
          <p className="mt-1 text-sm text-muted">Your saved profile, documents, and career interests.</p>
        </div>
        <div className="min-w-44">
          <div className="flex justify-between text-xs"><span>Profile completeness</span><strong>{profile.completeness}%</strong></div>
          <div className="mt-2 h-2 overflow-hidden rounded bg-slate-100"><div className="h-full bg-brand" style={{ width: `${profile.completeness}%` }} /></div>
          {profile.missingInformation?.length ? <p className="mt-2 text-xs text-muted">Next: {profile.missingInformation.slice(0, 3).join(', ')}</p> : null}
        </div>
      </header>

      <nav aria-label="Career workspace sections" className="sticky top-0 z-10 mt-4 flex gap-2 overflow-x-auto border-b border-line bg-white py-2 text-sm">
        {[['profile', 'Profile'], ['portfolio', 'Portfolio'], ['interests', 'Career interests'], ['cv-builder', 'CV builder'], ['application-letters', 'Application letters'], ['job-matching', 'Job matching']].map(([id, label]) => <a key={id} href={`#${id}`} className="shrink-0 rounded px-3 py-2 font-semibold text-brand hover:bg-surface">{label}</a>)}
        <Link href="/career/applications" className="shrink-0 rounded px-3 py-2 font-semibold text-brand hover:bg-surface">My applications</Link>
        <Link href="/career/analytics" className="shrink-0 rounded px-3 py-2 font-semibold text-brand hover:bg-surface">Application insights</Link>
        <Link href="/career/notifications" className="shrink-0 rounded px-3 py-2 font-semibold text-brand hover:bg-surface">Notifications</Link>
        <Link href="/career/premium" className="shrink-0 rounded px-3 py-2 font-semibold text-brand hover:bg-surface">Premium career hub</Link>
        <Link href="/career/interview-coach" className="shrink-0 rounded px-3 py-2 font-semibold text-brand hover:bg-surface">AI Interview Coach</Link>
        <Link href="/career/visibility" className="shrink-0 rounded px-3 py-2 font-semibold text-brand hover:bg-surface">Profile visibility</Link>
        <Link href="/career/roadmap" className="shrink-0 rounded px-3 py-2 font-semibold text-brand hover:bg-surface">Skill gap & career roadmap</Link>
        <Link href="/career/outcomes" className="shrink-0 rounded px-3 py-2 font-semibold text-brand hover:bg-surface">Employment outcomes</Link>
      </nav>

      <section className="mt-7 border-b border-line pb-6" aria-labelledby="personal-information-heading">
        <h2 id="personal-information-heading" className="text-lg font-bold text-ink">Personal information</h2>
        <p className="mt-1 text-sm text-muted">Account identity used for your saved career documents.</p>
        <div className="mt-3 grid gap-3 sm:grid-cols-2"><label className="text-xs font-medium text-muted">Name<input required maxLength={150} value={profile.user?.name ?? ''} onChange={(event) => setProfile((current) => ({ ...current, user: { name: event.target.value, email: current.user?.email ?? '' } }))} className="mt-1 w-full rounded-md border border-line px-3 py-2 text-sm text-ink" /></label><div><span className="text-xs font-medium text-muted">Account email</span><p className="mt-1 break-all text-sm text-ink">{profile.user?.email || 'Unavailable'}</p></div></div>
        <button type="submit" form="profile" disabled={saving} className="mt-3 rounded-md border border-brand px-3 py-2 text-sm font-semibold text-brand disabled:opacity-50">{saving ? 'Saving…' : 'Save personal information'}</button>
      </section>

      {error ? <p role="alert" className="mt-4 rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p> : null}
      {message ? <p role="status" className="mt-4 rounded-md bg-green-50 px-3 py-2 text-sm text-green-700">{message}</p> : null}

      <form id="profile" onSubmit={(event) => void saveProfile(event)} className="mt-7 space-y-8">
        <section>
          <h2 className="text-lg font-bold text-ink">Professional profile</h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <Field label="Professional headline" value={profile.headline ?? ''} onChange={(value) => update('headline', value)} />
            <Field label="Current title" value={profile.currentTitle ?? ''} onChange={(value) => update('currentTitle', value)} />
            <Field label="Location" value={profile.location ?? ''} onChange={(value) => update('location', value)} />
            <Field label="Years of experience" type="number" value={String(profile.yearsExperience ?? '')} onChange={(value) => update('yearsExperience', value ? Number(value) : null)} />
            <Field label="Availability" value={profile.availability ?? ''} onChange={(value) => update('availability', value)} />
            <Field label="Portfolio URL" type="url" value={profile.portfolioUrl ?? ''} onChange={(value) => update('portfolioUrl', value)} />
            <Field label="LinkedIn URL" type="url" value={profile.linkedinUrl ?? ''} onChange={(value) => update('linkedinUrl', value)} />
            <Field label="Website URL" type="url" value={profile.websiteUrl ?? ''} onChange={(value) => update('websiteUrl', value)} />
            <label className="sm:col-span-2 text-sm font-medium text-ink">Professional summary<textarea value={profile.summary ?? ''} onChange={(event) => update('summary', event.target.value)} rows={4} maxLength={2000} className="mt-1 w-full rounded-md border border-line px-3 py-2 text-sm" /></label>
          </div>
          <section aria-labelledby="visibility-heading" className="mt-5 rounded-xl border border-line bg-surface p-4">
            <h3 id="visibility-heading" className="font-semibold text-ink">Recruiter visibility</h3>
            <p className="mt-1 text-xs text-muted">Your profile is private by default. If you opt in, recruiters can find your active profile and see your professional summary, skills, selected career interests, work history, education, certifications, projects, location, and portfolio link. Your email, phone, CVs, application history, and AI data stay private. You can turn discovery off at any time.</p>
            <label className="mt-3 flex items-start gap-2 text-sm text-ink"><input type="checkbox" checked={profile.recruiterDiscoverable} onChange={(event) => update('recruiterDiscoverable', event.target.checked)} className="mt-1" /><span>Include my active profile in the opt-in recruiter directory</span></label>
            <div className="mt-3 flex flex-wrap gap-4 text-sm font-semibold"><Link href="/career/visibility" className="text-brand hover:underline">View visibility analytics</Link><Link href="/candidates" className="text-brand hover:underline">Browse opt-in candidate directory</Link></div>
          </section>
          <section id="portfolio" aria-labelledby="portfolio-heading" className="mt-5 rounded-xl border border-line bg-surface p-4">
            <h3 id="portfolio-heading" className="font-semibold text-ink">Shareable professional portfolio</h3>
            <p className="mt-1 text-xs text-muted">Publish a public page with your biography, work history, skills, work samples, education, certifications, achievements, and languages. It is private until you turn it on, separately from recruiter directory discovery. Contact details, CVs, applications, and AI activity are never shown.</p>
            <label className="mt-3 block text-xs font-medium text-muted">Portfolio URL slug<div className="mt-1 flex items-center rounded-md border border-line bg-bg px-3 text-sm text-muted"><span className="shrink-0">{typeof window === 'undefined' ? 'waliinjobs.com' : window.location.host}/portfolio/</span><input aria-label="Portfolio URL slug" maxLength={48} pattern="[a-z0-9]+(-[a-z0-9]+)*" value={profile.portfolioSlug ?? ''} onChange={(event) => update('portfolioSlug', event.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''))} placeholder="your-name" className="min-w-0 flex-1 bg-transparent py-2 text-ink outline-none" /></div></label>
            <label className="mt-3 flex items-start gap-2 text-sm text-ink"><input type="checkbox" checked={profile.portfolioVisible} onChange={(event) => update('portfolioVisible', event.target.checked)} className="mt-1" /><span>Publish my portfolio so anyone with the link can view it</span></label>
            {profile.portfolioSlug ? <div className="mt-3 flex flex-wrap items-center gap-3 text-sm"><a href={`/portfolio/${encodeURIComponent(profile.portfolioSlug)}`} target="_blank" rel="noopener noreferrer" className="break-all font-semibold text-brand hover:underline">{portfolioShareUrl}</a><button type="button" onClick={() => void copyPortfolioLink()} className="rounded-md border border-line px-3 py-1.5 font-semibold text-brand">Copy link</button></div> : null}
          </section>
          <label className="mt-4 flex items-start gap-2 text-sm text-muted"><input type="checkbox" checked={profile.externalAiConsent} onChange={(event) => update('externalAiConsent', event.target.checked)} className="mt-1" /><span>Allow necessary profile details, excluding contact identifiers, to be processed by the configured external AI provider when I request AI assistance.</span></label>
          <button disabled={saving} className="mt-4 rounded-md bg-brand px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{saving ? 'Saving…' : 'Save profile'}</button>
        </section>
      </form>

      <section id="interests" className="mt-10 border-t border-line pt-7">
        <h2 className="text-lg font-bold text-ink">Career interests</h2>
        {profile.careerInterests.length ? <ul className="mt-3 space-y-2">{profile.careerInterests.map((item) => <li key={item.id} className="border-b border-line py-3">
          {editingPreference === item.id ? <form onSubmit={(event) => void savePreference(event, item.id)} className="grid gap-2 sm:grid-cols-[1fr_1fr_auto_auto]">
            <label className="text-xs font-medium text-muted">Interest<input required maxLength={200} value={preferenceDraft.name} onChange={(event) => setPreferenceDraft((current) => ({ ...current, name: event.target.value }))} className="mt-1 w-full rounded-md border border-line px-3 py-2 text-sm text-ink" /></label>
            <label className="text-xs font-medium text-muted">Detail<input maxLength={200} value={preferenceDraft.value} onChange={(event) => setPreferenceDraft((current) => ({ ...current, value: event.target.value }))} className="mt-1 w-full rounded-md border border-line px-3 py-2 text-sm text-ink" /></label>
            <button className="self-end rounded-md bg-brand px-3 py-2 text-sm font-semibold text-white">Save</button>
            <button type="button" onClick={() => setEditingPreference(null)} className="self-end rounded-md border border-line px-3 py-2 text-sm">Cancel</button>
          </form> : <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
            <span className="font-medium text-ink">{item.name}<span className="ml-2 text-xs text-muted">{item.type}</span>{item.value ? <span className="ml-2 text-muted">{item.value}</span> : null}</span>
            <div className="flex items-center gap-3"><button type="button" aria-label={`Edit ${item.name}`} onClick={() => { setEditingPreference(item.id); setPreferenceDraft({ name: item.name, value: item.value ?? '' }); }} className="font-semibold text-brand">Edit</button>
              {pendingRemoval?.id === item.id && pendingRemoval.path === 'preferences' ? <><span className="text-xs text-muted">Remove this item?</span><button type="button" onClick={() => void removeItem('preferences', item.id)} className="font-semibold text-red-700">Confirm</button><button type="button" onClick={() => setPendingRemoval(null)} className="text-muted">Cancel</button></> : <button type="button" aria-label={`Remove ${item.name}`} onClick={() => setPendingRemoval({ path: 'preferences', id: item.id })} className="font-semibold text-red-700">Remove</button>}</div>
          </div>}
        </li>)}</ul> : <p className="mt-3 text-sm text-muted">Add a target role, industry, or development goal to guide job matching.</p>}
        <form onSubmit={(event) => void addPreference(event)} className="mt-4 grid gap-2 sm:grid-cols-[1fr_180px_1fr_auto]">
          <input name="name" required maxLength={200} placeholder="Interest or target role" aria-label="Interest or target role" className="rounded-md border border-line px-3 py-2 text-sm" />
          <select name="type" aria-label="Interest type" className="rounded-md border border-line px-3 py-2 text-sm">{['JOB_TITLE', 'CATEGORY', 'INDUSTRY', 'SKILL', 'DEVELOPMENT', 'GOAL', 'OTHER'].map((type) => <option key={type}>{type}</option>)}</select>
          <input name="value" maxLength={200} placeholder="Optional detail" aria-label="Interest detail" className="rounded-md border border-line px-3 py-2 text-sm" />
          <button className="rounded-md border border-brand px-3 py-2 text-sm font-semibold text-brand">Add</button>
        </form>
      </section>

      <ProfileSection title="Skills" section="skill" fields={[["name", "Skill name"], ["level", "Level"], ["years", "Years used", "number"]]} items={profile.skills.map((item) => ({ ...item, label: `${item.name}${item.level ? ` · ${item.level}` : ''}` }))} onAdd={addItem} onRemove={(id) => removeItem('sections/skill', id)} onEdit={(item) => editSectionItem('skill', item, ['name', 'level', 'years'])} />
      <ProfileSection title="Work experience" section="experience" fields={[["title", "Role title"], ["employer", "Employer"], ["location", "Location"], ["startDate", "Start date", "date"], ["endDate", "End date", "date"], ["description", "Responsibilities", "textarea"]]} items={profile.workExperiences.map((item) => ({ ...item, label: `${item.title} · ${item.employer}` }))} onAdd={addItem} onRemove={(id) => removeItem('sections/experience', id)} onEdit={(item) => editSectionItem('experience', item, ['title', 'employer', 'location', 'startDate', 'endDate', 'description'])} />
        <ProfileSection title="Education" section="education" fields={[["institution", "Institution"], ["qualification", "Qualification"], ["fieldOfStudy", "Field of study"], ["location", "Location"], ["startDate", "Start date", "date"], ["endDate", "End date", "date"], ["details", "Details", "textarea"]]} items={profile.educations.map((item) => ({ ...item, label: `${item.qualification ?? 'Study'} · ${item.institution}` }))} onAdd={addItem} onRemove={(id) => removeItem('sections/education', id)} onEdit={(item) => editSectionItem('education', item, ['institution', 'qualification', 'fieldOfStudy', 'location', 'startDate', 'endDate', 'details'])} />
      <ProfileSection title="Certifications" section="certification" fields={[["name", "Certification"], ["issuer", "Issuer"], ["credentialId", "Credential ID"], ["credentialUrl", "Credential URL", "url"], ["issuedAt", "Date issued", "date"], ["expiresAt", "Expiry date", "date"]]} items={profile.certifications.map((item) => ({ ...item, label: `${item.name}${item.issuer ? ` · ${item.issuer}` : ''}` }))} onAdd={addItem} onRemove={(id) => removeItem('sections/certification', id)} onEdit={(item) => editSectionItem('certification', item, ['name', 'issuer', 'credentialId', 'credentialUrl', 'issuedAt', 'expiresAt'])} />
      <ProfileSection title="Projects" section="project" fields={[["name", "Project name"], ["url", "Project URL", "url"], ["startDate", "Start date", "date"], ["endDate", "End date", "date"], ["description", "Description", "textarea"]]} items={profile.projects.map((item) => ({ ...item, label: item.name }))} onAdd={addItem} onRemove={(id) => removeItem('sections/project', id)} onEdit={(item) => editSectionItem('project', item, ['name', 'url', 'startDate', 'endDate', 'description'])} />
      <ProfileSection title="Achievements" section="achievement" fields={[["title", "Achievement"], ["achievedAt", "Date achieved", "date"], ["description", "Details", "textarea"]]} items={profile.achievements.map((item) => ({ ...item, label: item.title }))} onAdd={addItem} onRemove={(id) => removeItem('sections/achievement', id)} onEdit={(item) => editSectionItem('achievement', item, ['title', 'achievedAt', 'description'])} />
      <ProfileSection title="Languages" section="language" fields={[["name", "Language"], ["level", "Proficiency"]]} items={profile.languages.map((item) => ({ ...item, label: `${item.name}${item.level ? ` · ${item.level}` : ''}` }))} onAdd={addItem} onRemove={(id) => removeItem('sections/language', id)} onEdit={(item) => editSectionItem('language', item, ['name', 'level'])} />

      <section id="cv-builder" className="mt-10 border-t border-line pt-7">
        <h2 className="text-lg font-bold text-ink">CV builder</h2>
        <div className="mt-3 grid gap-2 sm:grid-cols-[1fr_180px_180px_auto]"><input value={jobId} onChange={(event) => setJobId(event.target.value)} placeholder="Optional approved vacancy UUID for tailoring" aria-label="Vacancy ID for CV tailoring" className="min-w-0 rounded-md border border-line px-3 py-2 text-sm" /><select value={cvTemplate} onChange={(event) => setCvTemplate(event.target.value as typeof cvTemplate)} aria-label="CV template" className="rounded-md border border-line px-3 py-2 text-sm"><option value="classic">Classic template</option><option value="modern">Modern template</option><option value="compact">Compact template</option></select><button type="button" disabled={documentBusy} onClick={() => void generateCv()} className="rounded-md bg-brand px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{documentBusy ? 'Working…' : 'Create CV version'}</button></div>
        <DocumentList items={cvs.map((item) => ({ id: item.id, kind: 'cv' as const, title: item.name, status: item.status, subtitle: `${item.template} · Updated ${new Date(item.updatedAt).toLocaleDateString()}`, content: JSON.stringify(item.content, null, 2) }))} onOpen={(item) => setActiveDocument(item)} onDelete={(item) => void deleteDocument(item.kind, item.id)} onExport={(id) => window.open(`${process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:4000'}/api/v1/profile/cvs/${id}/export`, '_blank', 'noopener,noreferrer')} onAnalyze={analyzeCv} analyzingId={atsBusyId} />
        {atsAnalysis ? <div role="status" className="mt-4 rounded-lg border border-line bg-surface p-4 text-sm"><p className="font-semibold text-ink">Keyword coverage for {atsAnalysis.jobTitle}: {atsAnalysis.score}%</p><p className="mt-1 text-xs text-muted">{atsAnalysis.method} Compared {atsAnalysis.keywordsConsidered} distinct vacancy terms.</p><p className="mt-3"><strong>Title terms found:</strong> {atsAnalysis.keywordGroups.title.matched.join(', ') || 'None'}{atsAnalysis.keywordGroups.title.considered ? ` · ${atsAnalysis.keywordGroups.title.missing.length} title term(s) not found` : ''}</p><p className="mt-2"><strong>Description terms found:</strong> {atsAnalysis.keywordGroups.description.matched.join(', ') || 'None'}{atsAnalysis.keywordGroups.description.considered ? ` · ${atsAnalysis.keywordGroups.description.missing.length} description term(s) not found in the displayed set` : ''}</p><p className="mt-4 font-semibold text-ink">CV checklist: {atsAnalysis.quality.score}%</p><ul className="mt-2 grid gap-2 sm:grid-cols-2">{atsAnalysis.quality.checks.map((check) => <li key={check.label} className="rounded border border-line p-2"><span className="font-medium">{check.status === 'good' ? '✓' : check.status === 'missing' ? '○' : 'Review'} {check.label}</span><span className="mt-1 block text-xs text-muted">{check.detail}</span></li>)}</ul>{atsAnalysis.quality.duplicateSkills.length ? <p className="mt-2"><strong>Repeated skills:</strong> {atsAnalysis.quality.duplicateSkills.join(', ')}</p> : null}<p className="mt-2 text-xs text-muted">{atsAnalysis.quality.note}</p>{atsAnalysis.recommendations.length ? <ul className="mt-3 list-disc space-y-1 pl-5">{[...new Set(atsAnalysis.recommendations)].map((item) => <li key={item}>{item}</li>)}</ul> : null}</div> : null}
      </section>

      <section id="application-letters" className="mt-10 border-t border-line pt-7">
        <h2 className="text-lg font-bold text-ink">Application letters</h2>
        <div className="mt-3 flex flex-wrap items-end gap-2"><label className="text-xs font-medium text-muted">Writing style<select value={letterStyle} onChange={(event) => setLetterStyle(event.target.value as LetterStyle)} className="mt-1 block rounded-md border border-line px-3 py-2 text-sm text-ink"><option value="formal">Formal</option><option value="warm">Warm</option><option value="concise">Concise</option></select></label><input value={jobId} onChange={(event) => { setJobId(event.target.value); setApplicationId(''); }} placeholder="Approved vacancy UUID" aria-label="Vacancy ID for letter" className="min-w-64 flex-1 rounded-md border border-line px-3 py-2 text-sm" /><button type="button" disabled={!jobId.trim() || documentBusy} onClick={() => void generateLetter()} className="rounded-md bg-brand px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{documentBusy ? 'Working…' : applicationId ? 'Draft letter for application' : 'Draft application letter'}</button></div>
        <DocumentList items={letters.map((item) => ({ id: item.id, kind: 'letter' as const, title: item.title, status: item.status, subtitle: `${item.job?.title ?? 'Vacancy unavailable'}${item.applicationId ? ' · Linked to application' : ''} · Updated ${new Date(item.updatedAt).toLocaleDateString()}`, content: item.content }))} onOpen={(item) => setActiveDocument(item)} onDelete={(item) => void deleteDocument(item.kind, item.id)} onExport={(id) => { const letter = letters.find((item) => item.id === id); if (letter) { setActiveDocument({ id, kind: 'letter', title: letter.title, content: letter.content }); setTimeout(() => window.print(), 50); } }} />
      </section>

      <section id="job-matching" className="mt-10 border-t border-line pt-7">
        <h2 className="text-lg font-bold text-ink">Job matching</h2>
        <p className="mt-1 text-sm text-muted">Compare saved profile evidence with an approved vacancy. This deterministic comparison is not a hiring decision.</p>
        <div className="mt-3 flex flex-wrap gap-2"><input value={jobId} onChange={(event) => setJobId(event.target.value)} placeholder="Approved vacancy UUID" aria-label="Vacancy ID for job matching" className="min-w-64 flex-1 rounded-md border border-line px-3 py-2 text-sm" /><button type="button" disabled={!jobId.trim() || matchBusy} onClick={() => void matchJob()} className="rounded-md border border-brand px-4 py-2 text-sm font-semibold text-brand disabled:opacity-50">{matchBusy ? 'Comparing…' : 'Compare profile'}</button></div>
        {matchResult ? <div role="status" className="mt-3 border-l-4 border-brand bg-surface p-4 text-sm"><p className="font-semibold text-ink">Profile text match: {matchResult.score}%</p><p className="mt-1 text-xs text-muted">{matchResult.method}</p><dl className="mt-3 grid grid-cols-3 gap-2 text-xs"><div><dt className="text-muted">Skills</dt><dd className="font-semibold">{matchResult.scoreBreakdown.skills}/55</dd></div><div><dt className="text-muted">Work history</dt><dd className="font-semibold">{matchResult.scoreBreakdown.experience}/30</dd></div><div><dt className="text-muted">Education</dt><dd className="font-semibold">{matchResult.scoreBreakdown.education}/15</dd></div></dl><p className="mt-3"><strong>Skill evidence:</strong> {matchResult.evidence.skills.map((item) => item.skill).join(', ') || 'No listed skills matched the title or description terms.'}</p><p className="mt-2"><strong>Experience evidence:</strong> {matchResult.evidence.experience.map((item) => `${item.title} (${item.matchedTerms.join(', ')})`).join('; ') || 'No matching terms found in saved work history.'}</p><p className="mt-2"><strong>Education / credentials:</strong> {[...matchResult.evidence.education.map((item) => item.qualification), ...matchResult.evidence.certifications.map((item) => item.certification)].join('; ') || 'No matching education or certification terms found.'}</p><p className="mt-2"><strong>Projects / achievements:</strong> {[...matchResult.evidence.projects.map((item) => `${item.project} (${item.matchedTerms.join(', ')})`), ...matchResult.evidence.achievements.map((item) => `${item.achievement} (${item.matchedTerms.join(', ')})`)].join('; ') || 'No related saved project or achievement terms found.'}</p><p className="mt-2"><strong>Languages:</strong> {matchResult.evidence.languages.map((item) => item.level ? `${item.language} (${item.level})` : item.language).join(', ') || 'No matching language terms found.'}</p><p className="mt-2"><strong>Experience-level reference:</strong> {matchResult.evidence.experienceLevel.assessment === 'not_enough_data' ? 'Not enough information to compare the listed level.' : `${matchResult.evidence.experienceLevel.vacancyLevel.toLowerCase()} vacancy; ${matchResult.evidence.experienceLevel.candidateYearsExperience} saved year(s) ${matchResult.evidence.experienceLevel.assessment === 'meets_reference' ? 'meet' : 'are below'} a heuristic reference of ${matchResult.evidence.experienceLevel.minimumReferenceYears} year(s). This is guidance, not an eligibility decision.`}</p><p className="mt-2"><strong>Qualifications mentioned:</strong> {matchResult.evidence.qualificationMentions.map((item) => `${item.mention} — ${item.status === 'matched' ? `profile evidence: ${item.matchedProfileItems.join(', ')}` : 'no matching saved education or credential found; review the original requirement'}`).join('; ') || 'No degree, certificate, diploma, or licence terms were identified in the vacancy text.'}</p><p className="mt-2 text-xs text-muted">Qualification matches are keyword evidence only; they do not confirm equivalency or eligibility.</p><p className="mt-2"><strong>Unmatched vacancy terms:</strong> {matchResult.missingTerms.join(', ') || 'None in the terms compared.'}</p>{matchResult.recommendations.length ? <ul className="mt-3 list-disc space-y-1 pl-5">{matchResult.recommendations.map((item) => <li key={item}>{item}</li>)}</ul> : null}</div> : null}
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3"><h3 className="text-base font-bold text-ink">Relevant vacancies</h3><button type="button" disabled={recommendationsBusy} onClick={() => void loadRecommendations()} className="rounded-md border border-brand px-4 py-2 text-sm font-semibold text-brand disabled:opacity-50">{recommendationsBusy ? 'Finding matches…' : 'Find matching jobs'}</button></div>
        {recommendations.length ? <ul className="mt-3 space-y-3">{recommendations.map(({ job, match }) => <li key={job.id} className="rounded-lg border border-line p-4"><div className="flex flex-wrap items-start justify-between gap-2"><div><Link href={`/jobs/${job.slug}`} className="font-semibold text-brand hover:underline">{job.title}</Link><p className="text-xs text-muted">{job.employerName ?? 'Employer not specified'}{job.locationText ? ` · ${job.locationText}` : ''}{job.categoryName ? ` · ${job.categoryName}` : ''}</p></div><span className="rounded-full bg-brand-light px-2.5 py-1 text-xs font-semibold text-brand">{match.score}% match</span></div><p className="mt-2 text-xs text-muted">{match.strengths.slice(0, 2).join(' ') || 'Review the vacancy details against your saved profile.'}</p>{match.gaps.length ? <p className="mt-1 text-xs text-muted"><strong>Review:</strong> {match.gaps.slice(0, 2).join(' ')}</p> : null}</li>)}</ul> : recommendationsBusy ? null : <p className="mt-2 text-sm text-muted">No matching vacancies found yet. Add verified profile details or try again when more vacancies are available.</p>}
        <h3 className="mt-7 text-base font-bold text-ink">Career assistant</h3>
        <p className="mt-1 text-xs text-muted">External AI processing is off until you enable consent in your profile.</p>
        <form onSubmit={(event) => void askAssistant(event)} className="mt-3 space-y-2"><textarea required value={assistantPrompt} onChange={(event) => setAssistantPrompt(event.target.value)} maxLength={2500} rows={3} className="w-full rounded-md border border-line px-3 py-2 text-sm" placeholder="Ask about your profile, career direction, or a skill gap…" /><button disabled={aiBusy} className="rounded-md border border-brand px-4 py-2 text-sm font-semibold text-brand disabled:opacity-50">{aiBusy ? 'Requesting…' : 'Ask assistant'}</button></form>
        {assistantOutput ? <pre className="mt-3 whitespace-pre-wrap rounded-md bg-surface p-4 text-sm text-ink">{assistantOutput}</pre> : null}
      </section>

      {activeDocument ? <DocumentEditor document={activeDocument} saving={documentBusy} aiBusy={aiBusy} letterStyle={letterStyle} onLetterStyleChange={setLetterStyle} cvSuggestionTarget={cvSuggestionTarget} onCvSuggestionTargetChange={setCvSuggestionTarget} onChange={setActiveDocument} onSave={() => void saveActiveDocument()} onSuggest={() => void suggestActiveDocument(cvSuggestionTarget)} onRegenerate={() => void regenerateActiveLetter()} onPrint={() => activeDocument.kind === 'cv' ? window.open(`${process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:4000'}/api/v1/profile/cvs/${activeDocument.id}/export`, '_blank', 'noopener,noreferrer') : window.print()} onClose={() => setActiveDocument(null)} /> : null}
    </div>
  );
}

function Field({ label, value, onChange, type = 'text' }: { label: string; value: string; onChange: (value: string) => void; type?: string }) {
  const id = label.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  return <label htmlFor={id} className="text-sm font-medium text-ink">{label}<input id={id} type={type} value={value} onChange={(event) => onChange(event.target.value)} className="mt-1 w-full rounded-md border border-line px-3 py-2 text-sm" /></label>;
}

type ProfileField = [string, string, ('text' | 'textarea' | 'date' | 'number' | 'url')?];

function ProfileSection({ title, section, fields, items, onAdd, onRemove, onEdit }: { title: string; section: string; fields: ProfileField[]; items: Array<{ id: string; label: string } & Record<string, unknown>>; onAdd: (section: string, value: Record<string, string | null>) => Promise<void>; onRemove: (id: string) => void; onEdit?: (item: Record<string, unknown>) => Promise<void> | void }) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = Object.fromEntries(new FormData(form).entries()) as Record<string, string>;
    const data: Record<string, string | null> = { ...formData };
    for (const [name] of fields) if (name !== fields[0][0] && !data[name]?.trim()) data[name] = null;
    setSaving(true);
    try {
      await onAdd(section, data);
      form.reset();
    } finally {
      setSaving(false);
    }
  }

  async function submitEdit(event: React.FormEvent<HTMLFormElement>, item: Record<string, unknown>) {
    event.preventDefault();
    if (!onEdit) return;
    const data = Object.fromEntries(new FormData(event.currentTarget).entries()) as Record<string, string>;
    for (const [name, , type] of fields) if (type === 'date' && !data[name]) data[name] = '';
    setSaving(true);
    try {
      await onEdit({ ...item, ...data });
      setEditingId(null);
    } finally {
      setSaving(false);
    }
  }

  function renderField([name, label, type]: ProfileField, value?: string) {
    const common = { name, required: name === fields[0][0], 'aria-label': label };
    return <label key={name} className="text-xs font-medium text-muted">{label}
      {type === 'textarea' ? <textarea {...common} value={value} onChange={value === undefined ? undefined : (event) => setDraft((current) => ({ ...current, [name]: event.target.value }))} rows={3} maxLength={4000} className="mt-1 w-full rounded-md border border-line px-3 py-2 text-sm text-ink" /> : <input {...common} type={type ?? 'text'} value={value} onChange={value === undefined ? undefined : (event) => setDraft((current) => ({ ...current, [name]: event.target.value }))} maxLength={type === 'date' || type === 'number' ? undefined : 500} min={type === 'number' ? 0 : undefined} className="mt-1 w-full rounded-md border border-line px-3 py-2 text-sm text-ink" />}
    </label>;
  }

  return <section className="mt-8 border-t border-line pt-6"><h2 className="text-base font-bold text-ink">{title}</h2>
    {items.length ? <ul className="mt-2 space-y-2">{items.map((item) => <li key={item.id} className="border-b border-line py-3 text-sm">
      {editingId === item.id ? <form onSubmit={(event) => void submitEdit(event, item)} className="grid gap-3 sm:grid-cols-2">{fields.map(([name, label, type]) => {
        const raw = item[name];
        const rawValue = raw instanceof Date ? raw.toISOString() : typeof raw === 'string' || typeof raw === 'number' ? String(raw) : '';
        const value = draft[name] ?? (type === 'date' ? rawValue.slice(0, 10) : rawValue);
        return renderField([name, label, type], value);
      })}<div className="flex gap-2 sm:col-span-2"><button disabled={saving} className="rounded-md bg-brand px-3 py-2 text-sm font-semibold text-white disabled:opacity-50">{saving ? 'Saving…' : 'Save changes'}</button><button type="button" onClick={() => setEditingId(null)} className="rounded-md border border-line px-3 py-2 text-sm">Cancel</button></div></form> : <div className="flex flex-wrap items-center justify-between gap-3"><span className="font-medium text-ink">{item.label}</span><div className="flex items-center gap-3">{onEdit ? <button type="button" onClick={() => { setDraft({}); setEditingId(item.id); }} className="text-xs font-semibold text-brand">Edit</button> : null}{pendingDeleteId === item.id ? <><span className="text-xs text-muted">Remove this item?</span><button type="button" onClick={() => { onRemove(item.id); setPendingDeleteId(null); }} className="text-xs font-semibold text-red-700">Confirm</button><button type="button" onClick={() => setPendingDeleteId(null)} className="text-xs text-muted">Cancel</button></> : <button type="button" onClick={() => setPendingDeleteId(item.id)} className="text-xs font-semibold text-red-700">Remove</button>}</div></div>}
    </li>)}</ul> : <p className="mt-2 text-sm text-muted">No {title.toLowerCase()} added yet.</p>}
    <form onSubmit={(event) => void submit(event)} className="mt-3 grid gap-3 sm:grid-cols-2">{fields.map((field) => renderField(field))}<button disabled={saving} className="self-end rounded-md border border-brand px-3 py-2 text-sm font-semibold text-brand disabled:opacity-50">{saving ? 'Saving…' : `Add ${title.toLowerCase()}`}</button></form>
  </section>;
}

function DocumentList({ items, onOpen, onExport, onDelete, onAnalyze, analyzingId }: { items: Array<EditableDocument & { subtitle: string; status: string }>; onOpen: (item: EditableDocument) => void; onExport: (id: string) => void; onDelete: (item: EditableDocument) => void; onAnalyze?: (item: EditableDocument) => void; analyzingId?: string | null }) {
  const [pendingDelete, setPendingDelete] = useState<string | null>(null);
  if (!items.length) return <p className="mt-3 text-sm text-muted">No saved documents yet.</p>;
  return <ul className="mt-3 divide-y divide-line border-y border-line">{items.map((item) => <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 py-3"><div className="min-w-0"><p className="break-words text-sm font-semibold text-ink">{item.title}<span className="ml-2 inline-flex rounded border border-line px-1.5 py-0.5 text-[10px] font-medium uppercase text-muted">{item.status}</span></p><p className="text-xs text-muted">{item.subtitle}</p></div><div className="flex flex-wrap items-center gap-2"><button type="button" onClick={() => onOpen(item)} className="rounded-md border border-line px-3 py-1.5 text-sm font-semibold text-brand">Open</button>{onAnalyze ? <button type="button" disabled={Boolean(analyzingId)} onClick={() => onAnalyze(item)} className="rounded-md border border-line px-3 py-1.5 text-sm disabled:opacity-50">{analyzingId === item.id ? 'Analyzing…' : 'Analyze vacancy fit'}</button> : null}<button type="button" onClick={() => onExport(item.id)} className="rounded-md border border-line px-3 py-1.5 text-sm">{item.kind === 'cv' ? 'Preview / PDF' : 'Export'}</button>{pendingDelete === item.id ? <><span className="text-xs text-muted">Delete version?</span><button type="button" onClick={() => { onDelete(item); setPendingDelete(null); }} className="text-sm font-semibold text-red-700">Confirm</button><button type="button" onClick={() => setPendingDelete(null)} className="text-sm text-muted">Cancel</button></> : <button type="button" onClick={() => setPendingDelete(item.id)} className="rounded-md border border-line px-3 py-1.5 text-sm text-red-700">Delete</button>}</div></li>)}</ul>;
}

function DocumentEditor({ document, saving, aiBusy, letterStyle, onLetterStyleChange, cvSuggestionTarget, onCvSuggestionTargetChange, onChange, onSave, onSuggest, onRegenerate, onPrint, onClose }: { document: EditableDocument; saving: boolean; aiBusy: boolean; letterStyle: LetterStyle; onLetterStyleChange: (style: LetterStyle) => void; cvSuggestionTarget: string; onCvSuggestionTargetChange: (target: string) => void; onChange: (document: EditableDocument) => void; onSave: () => void; onSuggest: () => void; onRegenerate: () => void; onPrint: () => void; onClose: () => void }) {
  const [confirmRegenerate, setConfirmRegenerate] = useState(false);
  let cvContent: { experience?: Array<{ title?: string }> } = {};
  if (document.kind === 'cv') { try { cvContent = JSON.parse(document.content) as typeof cvContent; } catch { cvContent = {}; } }
  return <div className="fixed inset-0 z-50 overflow-y-auto bg-black/40 p-4 print:static print:bg-white print:p-0"><section className="mx-auto max-w-3xl bg-white p-5 shadow-xl print:max-w-none print:p-0 print:shadow-none"><div className="flex flex-wrap items-center justify-between gap-2 print:hidden"><h2 className="text-lg font-bold">{document.title}</h2><div className="flex flex-wrap gap-2">{document.kind === 'cv' ? <label className="text-xs text-muted">AI section<select aria-label="CV section for AI suggestion" value={cvSuggestionTarget} onChange={(event) => onCvSuggestionTargetChange(event.target.value)} className="ml-2 rounded-md border border-line px-2 py-2 text-sm text-ink"><option value="summary">Professional summary</option>{(cvContent.experience ?? []).map((item, index) => <option key={index} value={String(index)}>Experience: {item.title || `Entry ${index + 1}`}</option>)}</select></label> : null}{document.kind === 'letter' ? <label className="text-xs text-muted">Writing style<select aria-label="Application letter writing style" value={letterStyle} onChange={(event) => onLetterStyleChange(event.target.value as LetterStyle)} className="ml-2 rounded-md border border-line px-2 py-2 text-sm text-ink"><option value="formal">Formal</option><option value="warm">Warm</option><option value="concise">Concise</option></select></label> : null}<button disabled={saving} onClick={onSave} className="rounded-md bg-brand px-3 py-2 text-sm font-semibold text-white disabled:opacity-50">{saving ? 'Saving…' : 'Save'}</button>{document.kind === 'letter' ? (confirmRegenerate ? <div className="flex items-center gap-2"><span className="text-xs text-muted">Replace saved letter with a new draft?</span><button disabled={saving} onClick={() => { setConfirmRegenerate(false); onRegenerate(); }} className="rounded-md border border-red-700 px-3 py-2 text-sm font-semibold text-red-700">Confirm regenerate</button><button onClick={() => setConfirmRegenerate(false)} className="rounded-md border border-line px-3 py-2 text-sm">Cancel</button></div> : <button disabled={saving} onClick={() => setConfirmRegenerate(true)} className="rounded-md border border-line px-3 py-2 text-sm">Regenerate</button>) : null}<button disabled={aiBusy} onClick={onSuggest} className="rounded-md border border-brand px-3 py-2 text-sm font-semibold text-brand disabled:opacity-50">{aiBusy ? 'Requesting…' : 'AI suggestion'}</button><button onClick={onPrint} className="rounded-md border border-line px-3 py-2 text-sm">{document.kind === 'cv' ? 'Preview / PDF' : 'Print / PDF'}</button><button onClick={onClose} aria-label="Close document" className="rounded-md border border-line px-3 py-2 text-sm">Close</button></div></div><p className="mt-3 text-xs text-muted print:hidden">AI suggestions are unverified drafts. Check all claims against your profile before saving.</p>{document.kind === 'cv' ? <><p className="mt-2 text-xs text-muted print:hidden">Preview opens the saved version. Save your edits first to include them.</p><CvStructuredEditor content={document.content} onChange={(content) => onChange({ ...document, content })} /></> : <textarea aria-label="Edit document content" value={document.content} onChange={(event) => onChange({ ...document, content: event.target.value })} className="mt-4 min-h-[65vh] w-full resize-y border border-line p-4 font-mono text-sm leading-6 print:hidden" />}<article className="hidden whitespace-pre-wrap text-sm leading-7 text-ink print:block">{document.content}</article></section><style jsx global>{`@media print { body * { visibility: hidden; } .fixed, .fixed * { visibility: visible; } .fixed { position: absolute; inset: 0; background: white !important; } }`}</style></div>;
}
