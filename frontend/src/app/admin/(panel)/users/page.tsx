'use client';

import { useCallback, useEffect, useState } from 'react';
import { adminApi } from '@/lib/adminApi';

interface AdminUser {
  id: string;
  name: string | null;
  email: string;
  role: 'ADMIN' | 'EDITOR';
  isActive: boolean;
  lastLoginAt: string | null;
}

export default function AdminUsersPage() {
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({ email: '', name: '', role: 'EDITOR', password: '' });
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(() => {
    adminApi
      .get<{ data: AdminUser[] }>('/api/v1/admin/users')
      .then((r) => {
        setUsers(r.data);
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
      await adminApi.post('/api/v1/admin/users', {
        email: form.email,
        name: form.name || null,
        role: form.role,
        password: form.password,
      });
      setForm({ email: '', name: '', role: 'EDITOR', password: '' });
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Create failed');
    }
  }

  async function patch(user: AdminUser, body: Record<string, unknown>) {
    setBusyId(user.id);
    try {
      await adminApi.patch(`/api/v1/admin/users/${user.id}`, body);
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Update failed');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-bold text-slate-900">Admin users</h1>
      {error ? (
        <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      ) : null}
      <form onSubmit={(e) => void create(e)} className="grid max-w-2xl gap-3 rounded-lg border border-slate-200 bg-white p-4 sm:grid-cols-2">
        <h2 className="text-sm font-semibold text-slate-800 sm:col-span-2">Add user</h2>
        <input
          required
          type="email"
          placeholder="Email"
          value={form.email}
          onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
          className="rounded-md border border-slate-300 px-2 py-1.5 text-sm"
        />
        <input
          placeholder="Name (optional)"
          value={form.name}
          onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
          className="rounded-md border border-slate-300 px-2 py-1.5 text-sm"
        />
        <select
          value={form.role}
          onChange={(e) => setForm((f) => ({ ...f, role: e.target.value }))}
          className="rounded-md border border-slate-300 px-2 py-1.5 text-sm"
        >
          <option value="EDITOR">EDITOR</option>
          <option value="ADMIN">ADMIN</option>
        </select>
        <input
          required
          type="password"
          minLength={12}
          placeholder="Password (min 12 chars)"
          value={form.password}
          onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
          className="rounded-md border border-slate-300 px-2 py-1.5 text-sm"
        />
        <button type="submit" className="rounded-md bg-brand px-3 py-1.5 text-sm font-semibold text-white hover:bg-brand/90 sm:col-span-2">
          Create user
        </button>
      </form>
      <table className="w-full text-left text-sm">
        <thead className="text-xs uppercase text-muted">
          <tr>
            <th className="py-2 pr-3">Email</th>
            <th className="py-2 pr-3">Name</th>
            <th className="py-2 pr-3">Role</th>
            <th className="py-2 pr-3">Last login (UTC)</th>
            <th className="py-2">Active</th>
          </tr>
        </thead>
        <tbody>
          {users.map((u) => (
            <tr key={u.id} className="border-t border-slate-100">
              <td className="py-2 pr-3">{u.email}</td>
              <td className="py-2 pr-3">{u.name ?? '—'}</td>
              <td className="py-2 pr-3">
                <select
                  value={u.role}
                  disabled={busyId === u.id}
                  onChange={(e) => void patch(u, { role: e.target.value })}
                  className="rounded-md border border-slate-300 px-1.5 py-1 text-xs"
                >
                  <option value="EDITOR">EDITOR</option>
                  <option value="ADMIN">ADMIN</option>
                </select>
              </td>
              <td className="py-2 pr-3 text-muted">{u.lastLoginAt ? u.lastLoginAt.slice(0, 16).replace('T', ' ') : '—'}</td>
              <td className="py-2">
                <button
                  type="button"
                  disabled={busyId === u.id}
                  onClick={() => void patch(u, { isActive: !u.isActive })}
                  className={`rounded px-2 py-1 text-xs font-semibold ${u.isActive ? 'bg-green-100 text-green-800' : 'bg-slate-100 text-slate-600'}`}
                >
                  {u.isActive ? 'Active' : 'Disabled'}
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
