'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Button } from '@/components/ui/Button';
import { Badge, type BadgeVariant } from '@/components/ui/Badge';
import { FormField } from '@/components/ui/FormField';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Spinner } from '@/components/ui/Spinner';
import { employerApi } from '@/lib/employerApi';

interface EmployerOrganization {
  id: string;
  name: string;
  role: 'OWNER' | 'RECRUITER';
}

interface EmployerUser {
  id: string;
  name: string | null;
  email: string;
}

interface EmployerJob {
  id: string;
  slug: string;
  title: string;
  region: string | null;
  city: string | null;
  status: string;
  reviewStatus: string;
  applicationMode: 'DIRECT' | 'EXTERNAL' | 'BOTH';
  createdAt: string;
  postedAt: string | null;
  deadlineAt: string | null;
}

interface JobForm {
  title: string;
  descriptionText: string;
  locationText: string;
  region: string;
  city: string;
  employmentType: string;
  experienceLevel: string;
  salaryMin: string;
  salaryMax: string;
  salaryCurrency: string;
  deadlineAt: string;
  applicationMode: 'DIRECT' | 'EXTERNAL' | 'BOTH';
  applyUrl: string;
  applicationEmail: string;
  applicationInstructions: string;
  requiresCv: boolean;
  requiresApplicationLetter: boolean;
}

const EMPTY_FORM: JobForm = {
  title: '', descriptionText: '', locationText: '', region: '', city: '',
  employmentType: 'FULL_TIME', experienceLevel: 'NOT_SPECIFIED',
  salaryMin: '', salaryMax: '', salaryCurrency: 'ETB', deadlineAt: '',
  applicationMode: 'DIRECT', applyUrl: '', applicationEmail: '',
  applicationInstructions: '', requiresCv: false, requiresApplicationLetter: false,
};

const REVIEW_VARIANT: Record<string, BadgeVariant> = {
  PENDING: 'warning', APPROVED: 'success', REJECTED: 'danger', FLAGGED: 'info',
};

function formatDate(value: string | null): string {
  if (!value) return '—';
  return new Intl.DateTimeFormat(undefined, { year: 'numeric', month: 'short', day: 'numeric' }).format(new Date(value));
}

export default function EmployerWorkspacePage() {
  const router = useRouter();
  const [user, setUser] = useState<EmployerUser | null>(null);
  const [organizations, setOrganizations] = useState<EmployerOrganization[]>([]);
  const [jobsByOrganization, setJobsByOrganization] = useState<Record<string, EmployerJob[]>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [signingOut, setSigningOut] = useState(false);
  const [posting, setPosting] = useState(false);
  const [postTargetId, setPostTargetId] = useState<string | null>(null);
  const [form, setForm] = useState<JobForm>({ ...EMPTY_FORM });

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      void Promise.all([
        employerApi.get<{ user: EmployerUser }>('/api/v1/employer/auth/me'),
        employerApi.get<{ data: EmployerOrganization[] }>('/api/v1/employer/organizations'),
      ]).then(async ([me, result]) => {
        const organizationJobs = await Promise.all(result.data.map(async (organization) => {
          const response = await employerApi.get<{ data: EmployerJob[] }>(
            `/api/v1/employer/organizations/${organization.id}/jobs`,
          );
          return [organization.id, response.data] as const;
        }));
        if (!active) return;
        setUser(me.user);
        setOrganizations(result.data);
        setJobsByOrganization(Object.fromEntries(organizationJobs));
      }).catch((reason: unknown) => {
        if (!active) return;
        if (reason instanceof Error && 'status' in reason && (reason as { status?: number }).status === 401) {
          router.replace('/employer/login');
          return;
        }
        setError(reason instanceof Error ? reason.message : 'Unable to load the employer workspace.');
      }).finally(() => { if (active) setLoading(false); });
    }, 0);
    return () => { active = false; window.clearTimeout(timer); };
  }, [router]);

  function updateForm<K extends keyof JobForm>(key: K, value: JobForm[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  function togglePostForm(organizationId: string) {
    setError('');
    setSuccessMessage('');
    if (postTargetId === organizationId) {
      setPostTargetId(null);
      return;
    }
    setForm({ ...EMPTY_FORM });
    setPostTargetId(organizationId);
  }

  async function submitJob(event: FormEvent<HTMLFormElement>, organizationId: string) {
    event.preventDefault();
    setPosting(true);
    setError('');
    setSuccessMessage('');
    try {
      const salaryMin = form.salaryMin.trim() ? Number(form.salaryMin) : null;
      const salaryMax = form.salaryMax.trim() ? Number(form.salaryMax) : null;
      const deadline = form.deadlineAt ? new Date(`${form.deadlineAt}T23:59:59`) : null;
      const { data } = await employerApi.post<{ data: EmployerJob }>(
        `/api/v1/employer/organizations/${organizationId}/jobs`,
        {
          title: form.title,
          descriptionText: form.descriptionText,
          locationText: form.locationText,
          region: form.region || null,
          city: form.city || null,
          employmentType: form.employmentType,
          experienceLevel: form.experienceLevel,
          salaryMin,
          salaryMax,
          salaryCurrency: salaryMin !== null || salaryMax !== null ? form.salaryCurrency || 'ETB' : null,
          ...(deadline ? { deadlineAt: deadline.toISOString() } : {}),
          applicationMode: form.applicationMode,
          applyUrl: form.applyUrl || null,
          applicationEmail: form.applicationEmail || null,
          applicationInstructions: form.applicationInstructions || null,
          requiresCv: form.requiresCv,
          requiresApplicationLetter: form.requiresApplicationLetter,
        },
      );
      setJobsByOrganization((current) => ({
        ...current,
        [organizationId]: [data, ...(current[organizationId] ?? [])],
      }));
      setPostTargetId(null);
      setForm({ ...EMPTY_FORM });
      setSuccessMessage('Your vacancy was submitted and is awaiting admin review. It is not public until approved.');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to submit the vacancy.');
    } finally {
      setPosting(false);
    }
  }

  async function signOut() {
    setSigningOut(true);
    try {
      await employerApi.post('/api/v1/employer/auth/logout');
      router.replace('/employer/login');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to sign out.');
      setSigningOut(false);
    }
  }

  if (loading) return <main className="flex min-h-[60vh] items-center justify-center"><Spinner size="lg" label="Loading employer workspace…" /></main>;

  return (
    <main className="mx-auto min-h-[60vh] max-w-5xl px-4 py-10 sm:px-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-sm font-semibold uppercase tracking-wide text-brand">Waliin Recruiter Pro</p>
          <h1 className="mt-1 text-2xl font-bold text-ink">Employer workspace</h1>
          <p className="mt-2 text-sm text-muted">Signed in as {user?.name || user?.email}.</p>
        </div>
        <Button variant="secondary" loading={signingOut} onClick={() => void signOut()}>Sign out</Button>
      </div>

      {error ? <p role="alert" className="mt-5 rounded-lg bg-danger-light p-3 text-sm text-danger">{error}</p> : null}
      {successMessage ? <p role="status" className="mt-5 rounded-lg bg-success-light p-3 text-sm text-success-dark">{successMessage}</p> : null}
      <section className="mt-8 rounded-2xl border border-line bg-bg p-6">
        <h2 className="text-lg font-semibold text-ink">Your organizations</h2>
        {organizations.length ? (
          <div className="mt-4 divide-y divide-line">
            {organizations.map((organization) => {
              const jobs = jobsByOrganization[organization.id] ?? [];
              return (
                <article key={organization.id} className="py-5 first:pt-0 last:pb-0">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-3">
                      <h3 className="font-semibold text-ink">{organization.name}</h3>
                      <Badge variant="brand">{organization.role}</Badge>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        href={`/employer/organizations/${organization.id}/applications`}
                        className="inline-flex items-center justify-center rounded-lg border border-brand px-3 py-2 text-sm font-semibold text-brand hover:bg-brand-light"
                      >
                        Applicant pipeline
                      </Link>
                      <Button type="button" size="sm" variant="outline" onClick={() => togglePostForm(organization.id)}>
                        {postTargetId === organization.id ? 'Close form' : 'Post a job'}
                      </Button>
                    </div>
                  </div>

                  {postTargetId === organization.id ? (
                    <form onSubmit={(event) => void submitJob(event, organization.id)} className="mt-5 grid gap-4 rounded-xl border border-line bg-surface p-4 sm:grid-cols-2">
                      <FormField label="Job title" htmlFor={`title-${organization.id}`} required className="sm:col-span-2">
                        <Input id={`title-${organization.id}`} value={form.title} maxLength={300} required onChange={(event) => updateForm('title', event.target.value)} />
                      </FormField>
                      <FormField label="Description" htmlFor={`description-${organization.id}`} hint="Plain text; at least 20 characters." required className="sm:col-span-2">
                        <textarea
                          id={`description-${organization.id}`}
                          value={form.descriptionText}
                          minLength={20}
                          maxLength={50000}
                          required
                          rows={7}
                          onChange={(event) => updateForm('descriptionText', event.target.value)}
                          className="w-full rounded-lg border border-line bg-bg px-3 py-2 text-sm text-ink transition-colors focus:outline-none focus:ring-2 focus:ring-brand"
                        />
                      </FormField>
                      <FormField label="Location" htmlFor={`location-${organization.id}`} required>
                        <Input id={`location-${organization.id}`} value={form.locationText} maxLength={300} required onChange={(event) => updateForm('locationText', event.target.value)} />
                      </FormField>
                      <FormField label="Region" htmlFor={`region-${organization.id}`}>
                        <Input id={`region-${organization.id}`} value={form.region} maxLength={120} onChange={(event) => updateForm('region', event.target.value)} />
                      </FormField>
                      <FormField label="City" htmlFor={`city-${organization.id}`}>
                        <Input id={`city-${organization.id}`} value={form.city} maxLength={120} onChange={(event) => updateForm('city', event.target.value)} />
                      </FormField>
                      <FormField label="Employment type" htmlFor={`employment-${organization.id}`}>
                        <Select id={`employment-${organization.id}`} value={form.employmentType} onChange={(event) => updateForm('employmentType', event.target.value)}>
                          {['FULL_TIME', 'PART_TIME', 'CONTRACT', 'INTERNSHIP', 'TEMPORARY', 'VOLUNTEER', 'UNKNOWN'].map((value) => <option key={value} value={value}>{value.replaceAll('_', ' ')}</option>)}
                        </Select>
                      </FormField>
                      <FormField label="Experience level" htmlFor={`experience-${organization.id}`}>
                        <Select id={`experience-${organization.id}`} value={form.experienceLevel} onChange={(event) => updateForm('experienceLevel', event.target.value)}>
                          {['ENTRY', 'MID', 'SENIOR', 'EXECUTIVE', 'NOT_SPECIFIED'].map((value) => <option key={value} value={value}>{value.replaceAll('_', ' ')}</option>)}
                        </Select>
                      </FormField>
                      <FormField label="Minimum salary (optional)" htmlFor={`salary-min-${organization.id}`}>
                        <Input id={`salary-min-${organization.id}`} type="number" min="0" step="1" value={form.salaryMin} onChange={(event) => updateForm('salaryMin', event.target.value)} />
                      </FormField>
                      <FormField label="Maximum salary (optional)" htmlFor={`salary-max-${organization.id}`}>
                        <Input id={`salary-max-${organization.id}`} type="number" min="0" step="1" value={form.salaryMax} onChange={(event) => updateForm('salaryMax', event.target.value)} />
                      </FormField>
                      <FormField label="Salary currency" htmlFor={`salary-currency-${organization.id}`}>
                        <Input id={`salary-currency-${organization.id}`} maxLength={10} value={form.salaryCurrency} onChange={(event) => updateForm('salaryCurrency', event.target.value)} />
                      </FormField>
                      <FormField label="Application deadline (optional)" htmlFor={`deadline-${organization.id}`}>
                        <Input id={`deadline-${organization.id}`} type="date" value={form.deadlineAt} onChange={(event) => updateForm('deadlineAt', event.target.value)} />
                      </FormField>
                      <FormField label="Application mode" htmlFor={`application-mode-${organization.id}`}>
                        <Select id={`application-mode-${organization.id}`} value={form.applicationMode} onChange={(event) => updateForm('applicationMode', event.target.value as JobForm['applicationMode'])}>
                          <option value="DIRECT">Waliin applications</option>
                          <option value="EXTERNAL">External application</option>
                          <option value="BOTH">Waliin and external applications</option>
                        </Select>
                      </FormField>
                      {form.applicationMode !== 'DIRECT' ? (
                        <FormField label="External application URL" htmlFor={`apply-url-${organization.id}`} required>
                          <Input id={`apply-url-${organization.id}`} type="url" value={form.applyUrl} maxLength={2000} required onChange={(event) => updateForm('applyUrl', event.target.value)} />
                        </FormField>
                      ) : null}
                      <FormField label="Application contact email (optional)" htmlFor={`application-email-${organization.id}`}>
                        <Input id={`application-email-${organization.id}`} type="email" value={form.applicationEmail} maxLength={320} onChange={(event) => updateForm('applicationEmail', event.target.value)} />
                      </FormField>
                      <FormField label="Application instructions (optional)" htmlFor={`instructions-${organization.id}`} className="sm:col-span-2">
                        <textarea
                          id={`instructions-${organization.id}`}
                          value={form.applicationInstructions}
                          maxLength={4000}
                          rows={3}
                          onChange={(event) => updateForm('applicationInstructions', event.target.value)}
                          className="w-full rounded-lg border border-line bg-bg px-3 py-2 text-sm text-ink transition-colors focus:outline-none focus:ring-2 focus:ring-brand"
                        />
                      </FormField>
                      <label className="flex items-center gap-2 text-sm text-muted">
                        <input type="checkbox" checked={form.requiresCv} onChange={(event) => updateForm('requiresCv', event.target.checked)} />
                        Require a CV for Waliin applications
                      </label>
                      <label className="flex items-center gap-2 text-sm text-muted">
                        <input type="checkbox" checked={form.requiresApplicationLetter} onChange={(event) => updateForm('requiresApplicationLetter', event.target.checked)} />
                        Require an application letter
                      </label>
                      <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
                        <Button type="submit" loading={posting}>Submit for admin review</Button>
                        <Button type="button" variant="secondary" disabled={posting} onClick={() => setPostTargetId(null)}>Cancel</Button>
                        <p className="text-xs text-muted">New vacancies stay private until an admin approves them.</p>
                      </div>
                    </form>
                  ) : null}

                  <div className="mt-5">
                    <h4 className="text-sm font-semibold text-ink">Submitted vacancies</h4>
                    {jobs.length ? (
                      <ul className="mt-2 divide-y divide-line rounded-lg border border-line">
                        {jobs.map((job) => (
                          <li key={job.id} className="flex flex-wrap items-center justify-between gap-3 px-3 py-3">
                            <div>
                              <p className="font-medium text-ink">{job.title}</p>
                              <p className="mt-1 text-xs text-muted">
                                {[job.city, job.region].filter(Boolean).join(', ') || 'Location not specified'} · Submitted {formatDate(job.createdAt)} · {job.applicationMode === 'DIRECT' ? 'Waliin applications' : job.applicationMode === 'BOTH' ? 'Waliin + external' : 'External application'}
                              </p>
                            </div>
                            <div className="flex items-center gap-2">
                              <Badge variant={REVIEW_VARIANT[job.reviewStatus] ?? 'muted'}>{job.reviewStatus.replaceAll('_', ' ')}</Badge>
                              <Badge variant="muted">{job.status}</Badge>
                            </div>
                          </li>
                        ))}
                      </ul>
                    ) : <p className="mt-2 text-sm text-muted">No vacancies submitted for this organization yet.</p>}
                  </div>
                </article>
              );
            })}
          </div>
        ) : <p className="mt-3 text-sm text-muted">No active employer organizations are attached to this account.</p>}
      </section>

      <section className="mt-6 rounded-2xl border border-line bg-surface p-6">
        <h2 className="text-lg font-semibold text-ink">Review and visibility</h2>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-muted">
          Submitted vacancies appear in the admin moderation queue. They are not visible to candidates until approved. Existing listings remain unassigned unless an administrator explicitly links them to an organization.
        </p>
      </section>
    </main>
  );
}
