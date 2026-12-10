'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Input }  from '@/components/ui/Input';
import { Textarea } from '@/components/ui/Textarea';

export type ProfileField = [string, string, ('text' | 'textarea' | 'date' | 'number' | 'url')?];

interface ProfileSectionProps {
  title:    string;
  section:  string;
  fields:   ProfileField[];
  items:    Array<{ id: string; label: string } & Record<string, unknown>>;
  onAdd:    (section: string, value: Record<string, string | null>) => Promise<void>;
  onRemove: (id: string) => void;
  onEdit?:  (item: Record<string, unknown>) => Promise<void> | void;
}

export function ProfileSection({
  title, section, fields, items, onAdd, onRemove, onEdit,
}: ProfileSectionProps) {
  const [editingId,      setEditingId]      = useState<string | null>(null);
  const [pendingDeleteId,setPendingDeleteId]= useState<string | null>(null);
  const [draft,          setDraft]          = useState<Record<string, string>>({});
  const [saving,         setSaving]         = useState(false);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form     = e.currentTarget;
    const formData = Object.fromEntries(new FormData(form).entries()) as Record<string, string>;
    const data: Record<string, string | null> = { ...formData };
    for (const [name] of fields) {
      if (name !== fields[0][0] && !data[name]?.trim()) data[name] = null;
    }
    setSaving(true);
    try {
      await onAdd(section, data);
      form.reset();
    } finally {
      setSaving(false);
    }
  }

  async function submitEdit(e: React.FormEvent<HTMLFormElement>, item: Record<string, unknown>) {
    e.preventDefault();
    if (!onEdit) return;
    const data = Object.fromEntries(new FormData(e.currentTarget).entries()) as Record<string, string>;
    for (const [name, , type] of fields) {
      if (type === 'date' && !data[name]) data[name] = '';
    }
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
    return (
      <div key={name} className="flex flex-col gap-1">
        <span className="text-xs font-medium text-muted">{label}</span>
        {type === 'textarea' ? (
          <Textarea
            {...common}
            value={value}
            onChange={value === undefined ? undefined : (e) => setDraft((d) => ({ ...d, [name]: e.target.value }))}
            rows={3}
            maxLength={4000}
          />
        ) : (
          <Input
            {...common}
            type={type ?? 'text'}
            value={value}
            onChange={value === undefined ? undefined : (e) => setDraft((d) => ({ ...d, [name]: e.target.value }))}
            maxLength={type === 'date' || type === 'number' ? undefined : 500}
            min={type === 'number' ? 0 : undefined}
          />
        )}
      </div>
    );
  }

  return (
    <section className="mt-8 border-t border-line pt-6">
      <h2 className="font-display text-base font-bold text-ink">{title}</h2>

      {items.length > 0 ? (
        <ul className="mt-2 space-y-2">
          {items.map((item) => (
            <li key={item.id} className="border-b border-line py-3 text-sm">
              {editingId === item.id ? (
                <form onSubmit={(e) => void submitEdit(e, item)} className="grid gap-3 sm:grid-cols-2">
                  {fields.map(([name, label, type]) => {
                    const raw      = item[name];
                    const rawValue = raw instanceof Date ? raw.toISOString() : typeof raw === 'string' || typeof raw === 'number' ? String(raw) : '';
                    const value    = draft[name] ?? (type === 'date' ? rawValue.slice(0, 10) : rawValue);
                    return renderField([name, label, type], value);
                  })}
                  <div className="flex gap-2 sm:col-span-2">
                    <Button size="sm" loading={saving}>Save changes</Button>
                    <Button size="sm" variant="secondary" type="button" onClick={() => setEditingId(null)}>Cancel</Button>
                  </div>
                </form>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="font-medium text-ink">{item.label}</span>
                  <div className="flex items-center gap-3">
                    {onEdit && (
                      <button type="button" onClick={() => { setDraft({}); setEditingId(item.id); }} className="text-xs font-semibold text-brand hover:underline">
                        Edit
                      </button>
                    )}
                    {pendingDeleteId === item.id ? (
                      <>
                        <span className="text-xs text-muted">Remove this item?</span>
                        <button type="button" onClick={() => { onRemove(item.id); setPendingDeleteId(null); }} className="text-xs font-semibold text-danger hover:underline">Confirm</button>
                        <button type="button" onClick={() => setPendingDeleteId(null)} className="text-xs text-muted hover:underline">Cancel</button>
                      </>
                    ) : (
                      <button type="button" onClick={() => setPendingDeleteId(item.id)} className="text-xs font-semibold text-danger hover:underline">Remove</button>
                    )}
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-2 text-sm text-muted">No {title.toLowerCase()} added yet.</p>
      )}

      {/* Add form */}
      <form onSubmit={(e) => void submit(e)} className="mt-3 grid gap-3 sm:grid-cols-2">
        {fields.map((field) => renderField(field))}
        <Button size="sm" variant="outline" loading={saving} className="self-end">
          Add {title.toLowerCase()}
        </Button>
      </form>
    </section>
  );
}
