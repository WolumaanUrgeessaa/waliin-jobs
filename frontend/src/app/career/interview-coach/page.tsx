'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { CandidateApiError, candidateApi } from '@/lib/candidateApi';
import { Spinner } from '@/components/ui/Spinner';

type PracticeType = 'technical' | 'behavioral' | 'situational';
type Vacancy = { id: string; title: string; experienceLevel: string; category: { name: string } | null };
type PracticeQuestion = { question: string; type: PracticeType; focus: string; answerStructure: string[]; evaluationCriteria: string[]; sampleAnswerOutline: string[] };
type Feedback = { score: number; summary: string; strengths: string[]; improvements: string[]; suggestedStructure: string[]; followUpQuestion: string };
type ExperienceLevel = 'entry' | 'intermediate' | 'advanced';

const types: Array<{ id: PracticeType; label: string }> = [
  { id: 'behavioral', label: 'Behavioral' },
  { id: 'situational', label: 'Situational' },
  { id: 'technical', label: 'Technical' },
];

export default function InterviewCoachPage() {
  const [vacancies, setVacancies] = useState<Vacancy[]>([]);
  const [jobId, setJobId] = useState('');
  const [jobTitle, setJobTitle] = useState('');
  const [category, setCategory] = useState('');
  const [experienceLevel, setExperienceLevel] = useState<ExperienceLevel>('intermediate');
  const [selectedTypes, setSelectedTypes] = useState<PracticeType[]>(['behavioral', 'situational']);
  const [count, setCount] = useState(5);
  const [questions, setQuestions] = useState<PracticeQuestion[]>([]);
  const [index, setIndex] = useState(0);
  const [answer, setAnswer] = useState('');
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [premiumRequired, setPremiumRequired] = useState(false);
  const [consentRequired, setConsentRequired] = useState(false);
  const [finished, setFinished] = useState(false);

  useEffect(() => {
    let active = true;
    candidateApi.get<{ data: Vacancy[] }>('/profile/interview-coach/jobs')
      .then(({ data }) => { if (active) setVacancies(data); })
      .catch(() => {})
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const selectedJob = vacancies.find((job) => job.id === jobId);
  const effectiveTitle = selectedJob?.title ?? jobTitle.trim();

  function selectJob(value: string) {
    setJobId(value);
    const job = vacancies.find((item) => item.id === value);
    if (job) {
      setJobTitle(job.title);
      setCategory(job.category?.name ?? '');
      if (job.experienceLevel === 'ENTRY') setExperienceLevel('entry');
      else if (job.experienceLevel === 'SENIOR' || job.experienceLevel === 'EXECUTIVE') setExperienceLevel('advanced');
      else setExperienceLevel('intermediate');
    }
  }

  function toggleType(type: PracticeType) {
    setSelectedTypes((current) => current.includes(type)
      ? current.filter((item) => item !== type)
      : [...current, type]);
  }

  async function startPractice() {
    setBusy(true); setError(''); setPremiumRequired(false); setConsentRequired(false); setFeedback(null); setFinished(false);
    try {
      const response = await candidateApi.post<{ data: { ok: boolean; questions?: PracticeQuestion[]; message: string } }>('/profile/interview-coach/questions', {
        ...(jobId ? { jobId } : { jobTitle: effectiveTitle, category: category || undefined }),
        experienceLevel, questionTypes: selectedTypes, count,
      });
      if (!response.data.ok || !response.data.questions?.length) throw new Error(response.data.message || 'Could not generate practice questions.');
      setQuestions(response.data.questions); setIndex(0); setAnswer(''); setFeedback(null);
    } catch (reason) {
      setPremiumRequired(reason instanceof CandidateApiError && reason.status === 403 && reason.code === 'PREMIUM_FEATURE_REQUIRED');
      setConsentRequired(reason instanceof CandidateApiError && reason.code === 'AI_CONSENT_REQUIRED');
      setError(reason instanceof Error ? reason.message : 'Could not start a practice session.');
    } finally { setBusy(false); }
  }

  async function evaluateAnswer() {
    const current = questions[index];
    if (!current) return;
    setBusy(true); setError('');
    try {
      const response = await candidateApi.post<{ data: { ok: boolean; feedback?: Feedback; message: string } }>('/profile/interview-coach/evaluate', {
        question: current.question, type: current.type, answer, jobTitle: effectiveTitle,
        experienceLevel, evaluationCriteria: current.evaluationCriteria,
      });
      if (!response.data.ok || !response.data.feedback) throw new Error(response.data.message || 'Feedback could not be generated.');
      setFeedback(response.data.feedback);
    } catch (reason) {
      setConsentRequired(reason instanceof CandidateApiError && reason.code === 'AI_CONSENT_REQUIRED');
      setError(reason instanceof Error ? reason.message : 'Answer evaluation failed.');
    } finally { setBusy(false); }
  }

  function nextQuestion() {
    if (index + 1 >= questions.length) { setFinished(true); setFeedback(null); return; }
    setIndex((current) => current + 1); setAnswer(''); setFeedback(null); setError('');
  }

  if (loading) return <main className="mx-auto flex max-w-4xl justify-center px-4 py-16"><Spinner size="lg" label="Preparing interview coach…" /></main>;
  const current = questions[index];

  return (
    <main className="mx-auto max-w-4xl px-4 py-8">
      <header className="border-b border-line pb-5">
        <Link href="/career" className="text-sm font-semibold text-brand hover:underline">← Career workspace</Link>
        <h1 className="mt-3 text-2xl font-bold text-ink">AI Interview Coach</h1>
        <p className="mt-1 max-w-2xl text-sm text-muted">Practice vacancy-specific technical, behavioral, and situational questions. Get structured coaching for each answer; scores are practice guidance, not hiring predictions.</p>
      </header>

      {error ? <div role="alert" className="mt-5 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">{error}{premiumRequired ? <div><Link href="/career/premium" className="mt-2 inline-block font-semibold underline">View Premium access</Link></div> : null}{consentRequired ? <div><Link href="/career" className="mt-2 inline-block font-semibold underline">Enable AI processing in your career profile</Link></div> : null}</div> : null}

      {!questions.length || finished ? <section className="mt-6 rounded-2xl border border-line bg-bg p-5 sm:p-6">
        {finished ? <div role="status" className="mb-5 rounded-xl bg-surface p-4"><h2 className="font-semibold text-ink">Practice session complete</h2><p className="mt-1 text-sm text-muted">You reviewed {questions.length} answers. Your responses are not saved after you leave this page.</p></div> : null}
        <h2 className="text-lg font-bold text-ink">Set up a practice session</h2>
        <p className="mt-1 text-sm text-muted">Choose an approved vacancy or prepare for a role by title and category.</p>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <label className="text-sm font-medium text-ink sm:col-span-2">Approved vacancy
            <select value={jobId} onChange={(event) => selectJob(event.target.value)} className="mt-1 w-full rounded-lg border border-line bg-bg px-3 py-2">
              <option value="">Use a job title instead</option>
              {vacancies.map((job) => <option key={job.id} value={job.id}>{job.title}{job.category?.name ? ` · ${job.category.name}` : ''}</option>)}
            </select>
          </label>
          {!jobId ? <>
            <label className="text-sm font-medium text-ink">Job title<input required value={jobTitle} onChange={(event) => setJobTitle(event.target.value)} maxLength={200} placeholder="e.g. Product Designer" className="mt-1 w-full rounded-lg border border-line px-3 py-2" /></label>
            <label className="text-sm font-medium text-ink">Job category<input value={category} onChange={(event) => setCategory(event.target.value)} maxLength={120} placeholder="e.g. Design" className="mt-1 w-full rounded-lg border border-line px-3 py-2" /></label>
          </> : null}
          <label className="text-sm font-medium text-ink">Experience level<select value={experienceLevel} onChange={(event) => setExperienceLevel(event.target.value as ExperienceLevel)} className="mt-1 w-full rounded-lg border border-line bg-bg px-3 py-2"><option value="entry">Entry level</option><option value="intermediate">Intermediate</option><option value="advanced">Advanced / senior</option></select></label>
          <label className="text-sm font-medium text-ink">Questions<select value={count} onChange={(event) => setCount(Number(event.target.value))} className="mt-1 w-full rounded-lg border border-line bg-bg px-3 py-2">{[3, 5, 8].map((value) => <option key={value} value={value}>{value} questions</option>)}</select></label>
        </div>
        <fieldset className="mt-4"><legend className="text-sm font-medium text-ink">Question types</legend><div className="mt-2 flex flex-wrap gap-3">{types.map((type) => <label key={type.id} className="inline-flex items-center gap-2 rounded-lg border border-line px-3 py-2 text-sm"><input type="checkbox" checked={selectedTypes.includes(type.id)} onChange={() => toggleType(type.id)} />{type.label}</label>)}</div></fieldset>
        <button type="button" disabled={busy || !effectiveTitle || selectedTypes.length === 0} onClick={() => void startPractice()} className="mt-5 rounded-lg bg-brand px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{busy ? 'Preparing questions…' : 'Start practice session'}</button>
        <p className="mt-3 text-xs text-muted">AI processing uses your saved career profile details only when you have enabled external AI processing. Vacancy descriptions and your answers are sent to the configured AI provider for this request and are not saved as interview sessions.</p>
      </section> : <>
        <div className="mt-5 flex items-center justify-between text-sm"><span className="font-semibold text-ink">Question {index + 1} of {questions.length}</span><button type="button" onClick={() => { setQuestions([]); setFinished(false); setFeedback(null); setAnswer(''); }} className="text-brand hover:underline">End session</button></div>
        <div className="mt-3 h-2 overflow-hidden rounded-full bg-surface"><div className="h-full rounded-full bg-brand transition-all" style={{ width: `${((index + 1) / questions.length) * 100}%` }} /></div>
        <article className="mt-4 rounded-2xl border border-line bg-bg p-5 sm:p-6"><div className="flex flex-wrap gap-2 text-xs"><span className="rounded-full bg-surface px-2.5 py-1 font-semibold capitalize text-ink">{current.type}</span><span className="rounded-full bg-surface px-2.5 py-1 text-muted">{current.focus}</span></div><h2 className="mt-4 text-xl font-semibold leading-relaxed text-ink">{current.question}</h2>
          <div className="mt-4 rounded-lg bg-surface p-4"><h3 className="text-sm font-semibold text-ink">Answer structure</h3><ol className="mt-2 list-decimal space-y-1 pl-5 text-sm text-muted">{current.answerStructure.map((item, itemIndex) => <li key={`${itemIndex}-${item}`}>{item}</li>)}</ol>{current.type === 'behavioral' ? <p className="mt-2 text-xs text-muted">STAR can help: situation, task, action, result. Use a true example from your experience.</p> : null}</div>
          {!feedback ? <><label className="mt-5 block text-sm font-medium text-ink">Your practice answer<textarea value={answer} onChange={(event) => setAnswer(event.target.value)} maxLength={4000} rows={8} placeholder="Write a specific answer using a real example. Avoid including sensitive personal details." className="mt-1 w-full rounded-lg border border-line bg-bg px-3 py-2" /><span className="mt-1 block text-right text-xs text-muted">{answer.length}/4000</span></label><button type="button" disabled={busy || answer.trim().length < 20} onClick={() => void evaluateAnswer()} className="mt-4 rounded-lg bg-brand px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{busy ? 'Reviewing answer…' : 'Get feedback'}</button></> : <section role="status" className="mt-5 rounded-xl border border-line bg-surface p-4"><div className="flex flex-wrap items-start justify-between gap-2"><h3 className="font-semibold text-ink">Practice feedback</h3><span className="rounded-full bg-bg px-3 py-1 text-sm font-bold text-ink">{feedback.score}/5</span></div><p className="mt-2 text-sm text-muted">{feedback.summary}</p><div className="mt-4 grid gap-4 sm:grid-cols-2"><div><h4 className="text-sm font-semibold text-ink">What worked</h4><ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-muted">{feedback.strengths.map((item, itemIndex) => <li key={`${itemIndex}-${item}`}>{item}</li>)}</ul></div><div><h4 className="text-sm font-semibold text-ink">Try improving</h4><ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-muted">{feedback.improvements.map((item, itemIndex) => <li key={`${itemIndex}-${item}`}>{item}</li>)}</ul></div></div><div className="mt-4"><h4 className="text-sm font-semibold text-ink">Suggested structure</h4><ol className="mt-1 list-decimal space-y-1 pl-5 text-sm text-muted">{feedback.suggestedStructure.map((item, itemIndex) => <li key={`${itemIndex}-${item}`}>{item}</li>)}</ol></div><p className="mt-4 text-sm"><strong>Follow-up practice:</strong> {feedback.followUpQuestion}</p><p className="mt-3 text-xs text-muted">The score measures this practice answer against the rubric. It is not an assessment of employability or a hiring decision.</p><button type="button" onClick={nextQuestion} className="mt-4 rounded-lg bg-brand px-4 py-2.5 text-sm font-semibold text-white">{index + 1 === questions.length ? 'Finish session' : 'Continue to next question'}</button></section>}
        </article>
      </>}
    </main>
  );
}
