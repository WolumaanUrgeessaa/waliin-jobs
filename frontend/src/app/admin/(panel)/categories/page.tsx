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

  const load = useCallback(() => {
    adminApi
      .get<{ data: AdminCategory[] }>('/api/v1/admin/taxonomy/categories')
      .then((r) => {
        setCategories(r.data);
        setError(null);
      })
      .catch((err: unknown) => setError(err instanceof Error ? err.message : 'Failed to load'));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    try {
      await adminApi.post('/api/v1/admin/taxonomy/categories', { name, sortOrder: Number(sortOrder) });
      setName('');
      setSortOrder('0');
      load();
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
      <h1 className="text-xl font-bold text-slate-900">Categories</h1>
      {error ? <p className="text-sm text-red-700">{error}</p> : null}
      <form onSubmit={(e) => void create(e)} className="flex max-w-lg items-end gap-3">
        <div className="flex-1">
          <label htmlFor="cat-name" className="block text-xs font-medium text-muted">
            New category name
          </label>
          <input
            id="cat-name"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="mt-1 w-full rounded-md border border-slate-300 px-2 py-1.5 text-sm"
          />
        </div>
        <div className="w-24">
          <label htmlFor="cat-sort" className="block text-xs font-medium text-muted">
            Sort
          </label>
          <input
            id="cat-sort"
            type="number"
            value={sortOrder}
            onChange={(e) => setSortOrder(e.target.value)}
            className="mt-1 w-full rounded-md border border-slate-300 px-2 py-1.5 text-sm"
          />
        </div>
        <button type="submit" className="rounded-md bg-brand px-3 py-1.5 text-sm font-semibold text-white hover:bg-brand/90">
          Add
        </button>
      </form>
      <table className="w-full text-left text-sm">
        <thead className="text-xs uppercase text-muted">
          <tr>
            <th className="py-2 pr-3">Name</th>
            <th className="py-2 pr-3">Slug</th>
            <th className="py-2 pr-3">Jobs</th>
            <th className="py-2 pr-3">Sort</th>
            <th className="py-2">Active</th>
          </tr>
        </thead>
        <tbody>
          {categories.map((cat) => (
            <tr key={cat.id} className="border-t border-slate-100">
              <td className="py-2 pr-3 font-medium">{cat.name}</td>
              <td className="py-2 pr-3 text-muted">{cat.slug}</td>
              <td className="py-2 pr-3">{cat._count.jobs}</td>
              <td className="py-2 pr-3">{cat.sortOrder}</td>
              <td className="py-2">
                <button
                  type="button"
                  disabled={busyId === cat.id}
                  onClick={() => void toggle(cat)}
                  className={`rounded px-2 py-1 text-xs font-semibold ${cat.isActive ? 'bg-green-100 text-green-800' : 'bg-slate-100 text-slate-600'}`}
                >
                  {cat.isActive ? 'Active' : 'Inactive'}
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
