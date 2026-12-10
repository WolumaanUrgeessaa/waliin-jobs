'use client';

import { useCallback, useEffect, useState } from 'react';
import { adminApi } from '@/lib/adminApi';

interface AdminCategory {
  id: string;
  name: string;
  slug: string;
  isActive: boolean;
  sortOrder: number;
  _count: { jobs: number; children: number };
}

export default function AdminCategoriesPage() {
  const [categories, setCategories] = useState<AdminCategory[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [sortOrder, setSortOrder] = useState('0');
  const [busyId, setBusyId] = useState<string | null>(null);

  const inputCls = 'mt-1 w-full rounded-md border border-line bg-bg px-2 py-1.5 text-sm text-ink placeholder:text-subtle focus:outline-none focus:ring-2 focus:ring-brand';

  const load = useCallback(() => {
    adminApi
      .get<{ data: AdminCategory[] }>('/api/v1/admin/taxonomy/categories')
      .then((r) => { setCategories(r.data); setError(null); })
      .catch((err: unknown) => setError(err instanceof Error ? err.message : 'Failed to load'));
  }, []);

  useEffect(() => { load(); }, [load]);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    try {
      await adminApi.post('/api/v1/admin/taxonomy/categories', { name, sortOrder: Number(sortOrder) });
      setName(''); setSortOrder('0'); load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Create failed');
    }
  }

  async function toggle(cat: AdminCategory) {
    setBusyId(cat.id);
    try {
      await adminApi.patch(`/api/v1/admin/taxonomy/categories/${cat.id}`, { isActive: !cat.isActive });
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Update failed');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-bold text-ink">Categories</h1>
      {error ? <p className="text-sm text-danger">{error}</p> : null}

      <form onSubmit={(e) => void create(e)} className="flex max-w-lg items-end gap-3">
        <div className="flex-1">
          <label htmlFor="cat-name" className="block text-xs font-medium text-muted">New category name</label>
          <input id="cat-name" required value={name} onChange={(e) => setName(e.target.value)} className={inputCls} />
        </div>
        <div className="w-24">
          <label htmlFor="cat-sort" className="block text-xs font-medium text-muted">Sort</label>
          <input id="cat-sort" type="number" value={sortOrder} onChange={(e) => setSortOrder(e.target.value)} className={inputCls} />
        </div>
        <button type="submit" className="rounded-md bg-brand px-3 py-1.5 text-sm font-semibold text-white hover:bg-brand-dark">
          Add
        </button>
      </form>

      <div className="overflow-x-auto rounded-xl border border-line">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-line bg-surface text-xs uppercase text-muted">
            <tr>
              <th className="px-4 py-3">Name</th>
              <th className="px-4 py-3">Slug</th>
              <th className="px-4 py-3">Jobs</th>
              <th className="px-4 py-3">Sort</th>
              <th className="px-4 py-3">Status</th>
            </tr>
          </thead>
          <tbody>
            {categories.map((cat) => (
              <tr key={cat.id} className="border-b border-line last:border-0 hover:bg-surface/50">
                <td className="px-4 py-2 font-medium text-ink">{cat.name}</td>
                <td className="px-4 py-2 text-muted">{cat.slug}</td>
                <td className="px-4 py-2">{cat._count.jobs}</td>
                <td className="px-4 py-2">{cat.sortOrder}</td>
                <td className="px-4 py-2">
                  <button
                    type="button"
                    disabled={busyId === cat.id}
                    onClick={() => void toggle(cat)}
                    className={`rounded px-2 py-1 text-xs font-semibold disabled:opacity-50 ${
                      cat.isActive
                        ? 'bg-success-light text-success-dark'
                        : 'bg-surface text-muted border border-line'
                    }`}
                  >
                    {cat.isActive ? 'Active' : 'Inactive'}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
