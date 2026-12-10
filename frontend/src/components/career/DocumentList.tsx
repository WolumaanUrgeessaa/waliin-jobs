'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import type { EditableDocument } from './DocumentEditor';

interface DocumentItem extends EditableDocument {
  subtitle: string;
  status:   string;
}

interface DocumentListProps {
  items:    DocumentItem[];
  onOpen:   (item: EditableDocument) => void;
  onExport: (id: string) => void;
  onDelete: (item: EditableDocument) => void;
}

export function DocumentList({ items, onOpen, onExport, onDelete }: DocumentListProps) {
  const [pendingDelete, setPendingDelete] = useState<string | null>(null);

  if (!items.length) {
    return <p className="mt-3 text-sm text-muted">No saved documents yet.</p>;
  }

  return (
    <ul className="mt-3 divide-y divide-line rounded-lg border border-line">
      {items.map((item) => (
        <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="min-w-0">
            <p className="break-words text-sm font-semibold text-ink">
              {item.title}
              <span className="ml-2 inline-flex rounded border border-line px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide text-muted">
                {item.status}
              </span>
            </p>
            <p className="text-xs text-muted">{item.subtitle}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" variant="outline" onClick={() => onOpen(item)}>Open</Button>
            <Button size="sm" variant="secondary" onClick={() => onExport(item.id)}>Export</Button>

            {pendingDelete === item.id ? (
              <>
                <span className="text-xs text-muted">Delete version?</span>
                <button
                  type="button"
                  onClick={() => { onDelete(item); setPendingDelete(null); }}
                  className="text-sm font-semibold text-danger hover:underline"
                >Confirm</button>
                <button
                  type="button"
                  onClick={() => setPendingDelete(null)}
                  className="text-sm text-muted hover:underline"
                >Cancel</button>
              </>
            ) : (
              <Button size="sm" variant="ghost" onClick={() => setPendingDelete(item.id)}
                className="text-danger hover:text-danger-dark hover:bg-danger-light">
                Delete
              </Button>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}
