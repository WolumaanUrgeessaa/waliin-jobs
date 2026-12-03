'use client';

import { useMemo, useState } from 'react';

type RecordValue = Record<string, unknown>;
type Field = { key: string; label: string; type?: 'textarea' | 'date' | 'email' | 'url' };
type Section = { key: string; title: string; fields: Field[]; empty: RecordValue };

const candidateFields: Field[] = [
  { key: 'name', label: 'Full name' }, { key: 'headline', label: 'Professional headline' },
  { key: 'summary', label: 'Professional summary', type: 'textarea' }, { key: 'currentTitle', label: 'Current title' },
  { key: 'location', label: 'Location' }, { key: 'contactEmail', label: 'Contact email', type: 'email' },
  { key: 'portfolioUrl', label: 'Portfolio URL', type: 'url' }, { key: 'linkedinUrl', label: 'LinkedIn URL', type: 'url' },
  { key: 'websiteUrl', label: 'Website URL', type: 'url' },
];

const sections: Section[] = [
  { key: 'skills', title: 'Skills', fields: [{ key: 'name', label: 'Skill' }, { key: 'level', label: 'Level' }, { key: 'years', label: 'Years used' }], empty: { name: '', level: '', years: null } },
  { key: 'experience', title: 'Work experience', fields: [{ key: 'title', label: 'Role' }, { key: 'employer', label: 'Employer' }, { key: 'location', label: 'Location' }, { key: 'startDate', label: 'Start date', type: 'date' }, { key: 'endDate', label: 'End date', type: 'date' }, { key: 'description', label: 'Responsibilities and results', type: 'textarea' }], empty: { title: '', employer: '', location: '', startDate: null, endDate: null, isCurrent: false, description: '' } },
  { key: 'education', title: 'Education', fields: [{ key: 'qualification', label: 'Qualification' }, { key: 'fieldOfStudy', label: 'Field of study' }, { key: 'institution', label: 'Institution' }, { key: 'location', label: 'Location' }, { key: 'startDate', label: 'Start date', type: 'date' }, { key: 'endDate', label: 'End date', type: 'date' }, { key: 'details', label: 'Details', type: 'textarea' }], empty: { qualification: '', fieldOfStudy: '', institution: '', location: '', startDate: null, endDate: null, details: '' } },
  { key: 'certifications', title: 'Certifications', fields: [{ key: 'name', label: 'Certification' }, { key: 'issuer', label: 'Issuer' }, { key: 'credentialId', label: 'Credential ID' }, { key: 'credentialUrl', label: 'Credential URL', type: 'url' }, { key: 'issuedAt', label: 'Date issued', type: 'date' }, { key: 'expiresAt', label: 'Expiry date', type: 'date' }], empty: { name: '', issuer: '', credentialId: '', credentialUrl: '', issuedAt: null, expiresAt: null } },
  { key: 'projects', title: 'Projects', fields: [{ key: 'name', label: 'Project' }, { key: 'url', label: 'Project URL', type: 'url' }, { key: 'startDate', label: 'Start date', type: 'date' }, { key: 'endDate', label: 'End date', type: 'date' }, { key: 'description', label: 'Description', type: 'textarea' }], empty: { name: '', url: '', startDate: null, endDate: null, description: '' } },
  { key: 'achievements', title: 'Achievements', fields: [{ key: 'title', label: 'Achievement' }, { key: 'achievedAt', label: 'Date', type: 'date' }, { key: 'description', label: 'Details', type: 'textarea' }], empty: { title: '', achievedAt: null, description: '' } },
  { key: 'languages', title: 'Languages', fields: [{ key: 'name', label: 'Language' }, { key: 'level', label: 'Proficiency' }], empty: { name: '', level: '' } },
];

function asRecord(value: unknown): RecordValue { return value && typeof value === 'object' && !Array.isArray(value) ? value as RecordValue : {}; }
function fieldValue(value: unknown, type?: Field['type']): string {
  if (value === null || value === undefined) return '';
  const raw = typeof value === 'string' || typeof value === 'number' ? String(value) : '';
  return type === 'date' ? raw.slice(0, 10) : raw;
}

export function CvStructuredEditor({ content, onChange }: { content: string; onChange: (content: string) => void }) {
  const [showJson, setShowJson] = useState(false);
  const parsed = useMemo(() => { try { return asRecord(JSON.parse(content)); } catch { return null; } }, [content]);
  if (!parsed) return <div className="mt-4"><p role="alert" className="text-sm text-red-700">This CV snapshot is not valid JSON. Correct it in the advanced editor.</p><textarea aria-label="Repair CV JSON" value={content} onChange={(event) => onChange(event.target.value)} className="mt-2 min-h-[65vh] w-full border border-line p-4 font-mono text-sm leading-6" /></div>;

  const candidate = asRecord(parsed.candidate);
  const update = (next: RecordValue) => onChange(JSON.stringify(next, null, 2));
  const updateCandidate = (key: string, value: string) => update({ ...parsed, candidate: { ...candidate, [key]: value } });
  const updateRow = (section: Section, index: number, key: string, value: string) => {
    const rows = Array.isArray(parsed[section.key]) ? [...parsed[section.key] as unknown[]] : [];
    const row = asRecord(rows[index]);
    rows[index] = { ...row, [key]: section.fields.find((field) => field.key === key)?.type === 'date' && value === '' ? null : value };
    update({ ...parsed, [section.key]: rows });
  };
  const addRow = (section: Section) => update({ ...parsed, [section.key]: [...(Array.isArray(parsed[section.key]) ? parsed[section.key] as unknown[] : []), { ...section.empty }] });
  const removeRow = (section: Section, index: number) => update({ ...parsed, [section.key]: (Array.isArray(parsed[section.key]) ? parsed[section.key] as unknown[] : []).filter((_, rowIndex) => rowIndex !== index) });

  const renderField = (field: Field, value: unknown, onValue: (value: string) => void) => {
    const common = { value: fieldValue(value, field.type), onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => onValue(event.target.value), 'aria-label': field.label, className: 'mt-1 w-full rounded-md border border-line px-3 py-2 text-sm text-ink' };
    return <label key={field.key} className="text-xs font-medium text-muted">{field.label}{field.type === 'textarea' ? <textarea {...common} rows={3} maxLength={4000} /> : <input {...common} type={field.type ?? 'text'} maxLength={field.type === 'date' ? undefined : 500} />}</label>;
  };

  return <div className="mt-4 space-y-5 print:hidden">
    <section className="rounded-md border border-line p-4"><h3 className="text-sm font-semibold text-ink">Candidate details</h3><div className="mt-3 grid gap-3 sm:grid-cols-2">{candidateFields.map((field) => renderField(field, candidate[field.key], (value) => updateCandidate(field.key, value)))}</div></section>
    {sections.map((section) => {
      const rows = Array.isArray(parsed[section.key]) ? parsed[section.key] as unknown[] : [];
      return <section key={section.key} className="rounded-md border border-line p-4"><div className="flex items-center justify-between gap-3"><h3 className="text-sm font-semibold text-ink">{section.title}</h3><button type="button" onClick={() => addRow(section)} className="rounded-md border border-brand px-3 py-1.5 text-xs font-semibold text-brand">Add {section.title.toLowerCase()}</button></div>{rows.length ? <div className="mt-3 space-y-3">{rows.map((item, index) => <fieldset key={index} className="rounded-md bg-surface p-3"><legend className="px-1 text-xs text-muted">{section.title.slice(0, -1)} {index + 1}</legend><div className="grid gap-3 sm:grid-cols-2">{section.fields.map((field) => renderField(field, asRecord(item)[field.key], (value) => updateRow(section, index, field.key, value)))}{section.key === 'experience' ? <label className="flex items-center gap-2 text-xs text-muted sm:col-span-2"><input type="checkbox" checked={Boolean(asRecord(item).isCurrent)} onChange={(event) => { const rowsNow = Array.isArray(parsed[section.key]) ? [...parsed[section.key] as unknown[]] : []; rowsNow[index] = { ...asRecord(rowsNow[index]), isCurrent: event.target.checked }; update({ ...parsed, [section.key]: rowsNow }); }} /> This is my current role</label> : null}</div><button type="button" onClick={() => removeRow(section, index)} className="mt-3 text-xs font-semibold text-red-700">Remove this entry</button></fieldset>)}</div> : <p className="mt-2 text-xs text-muted">No {section.title.toLowerCase()} in this CV.</p>}</section>;
    })}
    <details open={showJson} onToggle={(event) => setShowJson(event.currentTarget.open)} className="rounded-md border border-line p-4"><summary className="cursor-pointer text-sm font-semibold text-ink">Advanced JSON view</summary><p className="mt-2 text-xs text-muted">Use this for snapshot fields not shown above. The structured fields preserve additional saved data.</p><textarea aria-label="Advanced CV JSON" value={content} onChange={(event) => onChange(event.target.value)} className="mt-3 min-h-64 w-full border border-line p-3 font-mono text-xs leading-5" /></details>
  </div>;
}
