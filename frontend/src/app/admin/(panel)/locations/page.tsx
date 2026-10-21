'use client';

import { useCallback, useEffect, useState } from 'react';
import { adminApi } from '@/lib/adminApi';

interface AdminLocation {
  id: string;
  name: string;
  slug: string;
  region: string;
  isActive: boolean;
  _count: { jobs: number; children: number };
}

export default function AdminLocationsPage() {
  const [locations, setLocations] = useState<AdminLocation[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({ name: '', region: '' });
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(() => {
    adminApi
      .get<{ data: AdminLocation[] }>('/api/v1/admin/taxonomy/locations')
      .then((r) => {
        setLocations(r.data);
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
      await adminApi.post('/api/v1/admin/taxonomy/locations', form);
      setForm({ name: '', region: '' });
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Create failed');
    }
  }

  async function toggle(loc: AdminLocation) {
    setBusyId(loc.id);
    try {
      await adminApi.patch(`/api/v1/admin/taxonomy/locations/${loc.id}`, { isActive: !loc.isActive });
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Update failed');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-bold text-slate-900">Locations</h1>
      {error ? <p className="text-sm text-red-700">{error}</p> : null}
      <form onSubmit={(e) => void create(e)} className="flex max-w-lg items-end gap-3">
        <div className="flex-1">
          <label htmlFor="loc-name" className="block text-xs font-medium text-muted">
            Name
          </label>
          <input
            id="loc-name"
            required
            value={form.name}
            onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
            className="mt-1 w-full rounded-md border border-slate-300 px-2 py-1.5 text-sm"
          />
        </div>
        <div className="flex-1">
          <label htmlFor="loc-region" className="block text-xs font-medium text-muted">
            Region
          </label>
          <input
            id="loc-region"
            required
            value={form.region}
            onChange={(e) => setForm((f) => ({ ...f, region: e.target.value }))}
            className="mt-1 w-full rounded-md border border-slate-300 px-2 py-1.5 text-sm"
          />
        </div>
        <button type="submit" className="rounded-md bg-brand px-3 py-1.5 text-sm font-semibold text-white hover:bg-brand/90">
          Add
        </button>
      </form>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="text-xs uppercase text-muted">
            <tr>
              <th className="py-2 pr-3">Name</th>
              <th className="py-2 pr-3">Slug</th>
              <th className="py-2 pr-3">Region</th>
              <th className="py-2 pr-3">Jobs</th>
              <th className="py-2">Active</th>
            </tr>
          </thead>
          <tbody>
            {locations.map((loc) => (
              <tr key={loc.id} className="border-t border-slate-100">
                <td className="py-2 pr-3 font-medium">{loc.name}</td>
                <td className="py-2 pr-3 text-muted">{loc.slug}</td>
                <td className="py-2 pr-3">{loc.region}</td>
                <td className="py-2 pr-3">{loc._count.jobs}</td>
                <td className="py-2">
                  <button
                    type="button"
                    disabled={busyId === loc.id}
                    onClick={() => void toggle(loc)}
                    className={`rounded px-2 py-1 text-xs font-semibold ${loc.isActive ? 'bg-green-100 text-green-800' : 'bg-slate-100 text-slate-600'}`}
                  >
                    {loc.isActive ? 'Active' : 'Inactive'}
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
