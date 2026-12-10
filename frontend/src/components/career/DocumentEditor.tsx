'use client';

import { useEffect, useRef } from 'react';
import { Button } from '@/components/ui/Button';

export interface EditableDocument {
  id:      string;
  kind:    'cv' | 'letter';
  title:   string;
  content: string;
}

interface DocumentEditorProps {
  document:  EditableDocument;
  saving:    boolean;
  aiBusy:    boolean;
  onChange:  (doc: EditableDocument) => void;
  onSave:    () => void;
  onSuggest: () => void;
  onPrint:   () => void;
  onClose:   () => void;
}

export function DocumentEditor({
  document: doc, saving, aiBusy, onChange, onSave, onSuggest, onPrint, onClose,
}: DocumentEditorProps) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLElement>(null);

  /* Focus the close button on open */
  useEffect(() => { closeRef.current?.focus(); }, []);

  /* Focus trap */
  useEffect(() => {
    function handleKey(e: KeyboardEvent) {
      if (e.key === 'Escape') { onClose(); return; }
      if (e.key !== 'Tab' || !panelRef.current) return;
      const focusable = Array.from(
        panelRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), textarea, [tabindex]:not([tabindex="-1"])',
        ),
      );
      if (!focusable.length) return;
      const first = focusable[0];
      const last  = focusable[focusable.length - 1];
      if (e.shiftKey && globalThis.document.activeElement === first) {
        e.preventDefault(); last.focus();
      } else if (!e.shiftKey && globalThis.document.activeElement === last) {
        e.preventDefault(); first.focus();
      }
    }
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-[300] overflow-y-auto bg-black/50 p-4 print:static print:bg-white print:p-0"
      aria-hidden="true"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <section
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={`Edit ${doc.title}`}
        className="mx-auto max-w-3xl bg-bg shadow-xl rounded-xl print:max-w-none print:shadow-none"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-5 py-4 print:hidden">
          <h2 className="font-display text-base font-bold text-ink">{doc.title}</h2>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" loading={saving}  onClick={onSave}>Save</Button>
            <Button size="sm" variant="outline"  loading={aiBusy} onClick={onSuggest}>AI suggestion</Button>
            <Button size="sm" variant="secondary" onClick={onPrint}>Print / PDF</Button>
            <Button size="sm" variant="ghost"     onClick={onClose} ref={closeRef} aria-label="Close document">Close</Button>
          </div>
        </div>

        <p className="px-5 pt-3 text-xs text-muted print:hidden">
          AI suggestions are unverified drafts. Check all claims against your verified profile before saving.
        </p>

        {/* Editor */}
        <textarea
          aria-label="Edit document content"
          value={doc.content}
          onChange={(e) => onChange({ ...doc, content: e.target.value })}
          className="mt-3 min-h-[65vh] w-full resize-y border-0 border-t border-line bg-bg p-5 font-mono text-sm leading-6 text-ink focus:outline-none print:hidden"
          spellCheck={false}
        />

        {/* Print view */}
        <article className="hidden whitespace-pre-wrap p-5 text-sm leading-7 text-ink print:block">
          {doc.content}
        </article>
      </section>

      {/* Print isolation styles */}
      <style>{`@media print { body > * { display: none !important; } body > [role="dialog"] { display: block !important; } }`}</style>
    </div>
  );
}
