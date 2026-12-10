'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faPlus, faUserPen, faKey, faUserSlash, faUserCheck,
} from '@fortawesome/free-solid-svg-icons';
import { adminApi }       from '@/lib/adminApi';
import { toast }          from '@/lib/toast';
import { Button }         from '@/components/ui/Button';
import { Input }          from '@/components/ui/Input';
import { Select }         from '@/components/ui/Select';
import { FormField }      from '@/components/ui/FormField';
import { Badge }          from '@/components/ui/Badge';
import { ConfirmDialog }  from '@/components/ui/ConfirmDialog';
import { Spinner }        from '@/components/ui/Spinner';

interface AdminUser {
  id:          string;
  name:        string | null;
  email:       string;
  role:        'ADMIN' | 'EDITOR' | 'CANDIDATE' | 'EMPLOYER';
  isActive:    boolean;
  emailVerificationRequired: boolean;
  emailVerifiedAt: string | null;
  lastLoginAt: string | null;
  createdAt:   string;
}

/* ─── Generic modal shell ─────────────────────────────────────────────── */
function Modal({ title, onClose, children }: {
  title: string; onClose: () => void; children: React.ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const first = ref.current?.querySelector<HTMLElement>('input, select, button');
    first?.focus();
  }, []);

  useEffect(() => {
    function onKey(e: KeyboardEvent) { if (e.key === 'Escape') onClose(); }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-[300] flex items-center justify-center bg-black/50 p-4"
      aria-hidden="true"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="w-full max-w-md rounded-2xl border border-line bg-bg shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-line px-6 py-4">
          <h2 className="text-base font-bold text-ink">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-muted hover:bg-surface hover:text-ink"
          >
            ✕
          </button>
        </div>
        <div className="px-6 py-5">{children}</div>
      </div>
    </div>
  );
}

/* ─── Add user modal ──────────────────────────────────────────────────── */
function AddUserModal({ onClose, onCreated, minimumPasswordLength }: { onClose: () => void; onCreated: () => void; minimumPasswordLength: number }) {
  const [form,   setForm]   = useState({ email: '', name: '', role: 'EDITOR', password: '' });
  const [saving, setSaving] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await adminApi.post('/api/v1/admin/users', {
        email:    form.email,
        name:     form.name || null,
        role:     form.role,
        password: form.password,
      });
      toast.success('User created');
      onCreated();
      onClose();
    } catch (err) {
      toast.error('Create failed', err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal title="Add admin user" onClose={onClose}>
      <form onSubmit={(e) => void submit(e)} className="space-y-4">
        <FormField label="Email" htmlFor="add-email" required>
          <Input id="add-email" type="email" required value={form.email}
            onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
            autoComplete="off" />
        </FormField>
        <FormField label="Full name" htmlFor="add-name">
          <Input id="add-name" value={form.name}
            onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
            autoComplete="name" />
        </FormField>
        <FormField label="Role" htmlFor="add-role" required>
          <Select id="add-role" value={form.role}
            onChange={(e) => setForm((f) => ({ ...f, role: e.target.value }))}>
            <option value="EDITOR">Editor</option>
            <option value="ADMIN">Admin</option>
          </Select>
        </FormField>
        <FormField label="Password" htmlFor="add-pwd" required hint={`Minimum ${minimumPasswordLength} characters`}>
          <Input id="add-pwd" type="password" required minLength={minimumPasswordLength} value={form.password}
            onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
            autoComplete="new-password" />
        </FormField>
        <div className="flex justify-end gap-3 pt-2">
          <Button type="button" variant="secondary" size="sm" onClick={onClose}>Cancel</Button>
          <Button type="submit" size="sm" loading={saving}>Create user</Button>
        </div>
      </form>
    </Modal>
  );
}

/* ─── Edit user modal ─────────────────────────────────────────────────── */
function EditUserModal({ user, onClose, onSaved }: {
  user: AdminUser; onClose: () => void; onSaved: () => void;
}) {
  const [name,   setName]   = useState(user.name ?? '');
  const [role,   setRole]   = useState<'ADMIN' | 'EDITOR'>(user.role === 'ADMIN' ? 'ADMIN' : 'EDITOR');
  const [saving, setSaving] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await adminApi.patch(`/api/v1/admin/users/${user.id}`, {
        name: name.trim() || null,
        role,
      });
      toast.success('User updated');
      onSaved();
      onClose();
    } catch (err) {
      toast.error('Update failed', err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal title="Edit user" onClose={onClose}>
      <div className="mb-4 flex items-center gap-3 rounded-lg bg-surface p-3">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand text-sm font-bold text-white">
          {(user.name ?? user.email)[0]?.toUpperCase()}
        </div>
        <div>
          <p className="text-sm font-medium text-ink">{user.email}</p>
          <p className="text-xs text-muted">Last login: {user.lastLoginAt ? user.lastLoginAt.slice(0, 16).replace('T', ' ') : 'Never'}</p>
        </div>
      </div>
      <form onSubmit={(e) => void submit(e)} className="space-y-4">
        <FormField label="Full name" htmlFor="edit-name">
          <Input id="edit-name" value={name}
            onChange={(e) => setName(e.target.value)}
            autoComplete="name" />
        </FormField>
        <FormField label="Role" htmlFor="edit-role" required>
          <Select id="edit-role" value={role}
            onChange={(e) => setRole(e.target.value as 'ADMIN' | 'EDITOR')}>
            <option value="EDITOR">Editor</option>
            <option value="ADMIN">Admin</option>
          </Select>
        </FormField>
        <div className="flex justify-end gap-3 pt-2">
          <Button type="button" variant="secondary" size="sm" onClick={onClose}>Cancel</Button>
          <Button type="submit" size="sm" loading={saving}>Save changes</Button>
        </div>
      </form>
    </Modal>
  );
}

/* ─── Reset password modal ────────────────────────────────────────────── */
function ResetPasswordModal({ user, onClose, minimumPasswordLength }: { user: AdminUser; onClose: () => void; minimumPasswordLength: number }) {
  const [newPwd,   setNewPwd]   = useState('');
  const [confirm,  setConfirm]  = useState('');
  const [saving,   setSaving]   = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (newPwd !== confirm) { toast.error('Passwords do not match'); return; }
    setSaving(true);
    try {
      await adminApi.patch(`/api/v1/admin/users/${user.id}`, { password: newPwd });
      toast.success(`Password reset for ${user.email}`);
      onClose();
    } catch (err) {
      toast.error('Reset failed', err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal title="Reset password" onClose={onClose}>
      <p className="mb-4 text-sm text-muted">
        Set a new password for <span className="font-semibold text-ink">{user.email}</span>.
      </p>
      <form onSubmit={(e) => void submit(e)} className="space-y-4">
        <FormField label="New password" htmlFor="reset-pwd" hint={`Minimum ${minimumPasswordLength} characters`} required>
          <Input id="reset-pwd" type="password" required minLength={minimumPasswordLength} value={newPwd}
            onChange={(e) => setNewPwd(e.target.value)} autoComplete="new-password" />
        </FormField>
        <FormField label="Confirm password" htmlFor="reset-confirm" required>
          <Input id="reset-confirm" type="password" required minLength={minimumPasswordLength} value={confirm}
            onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" />
        </FormField>
        <div className="flex justify-end gap-3 pt-2">
          <Button type="button" variant="secondary" size="sm" onClick={onClose}>Cancel</Button>
          <Button type="submit" size="sm" loading={saving}>Reset password</Button>
        </div>
      </form>
    </Modal>
  );
}

/* ─── Main page ───────────────────────────────────────────────────────── */
type ModalState =
  | { kind: 'add' }
  | { kind: 'edit';  user: AdminUser }
  | { kind: 'reset'; user: AdminUser }
  | { kind: 'toggle'; user: AdminUser }
  | null;

export default function AdminUsersPage() {
  const [users,   setUsers]   = useState<AdminUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [modal,   setModal]   = useState<ModalState>(null);
  const [toggling,setToggling]= useState<string | null>(null);
  const [minimumPasswordLength, setMinimumPasswordLength] = useState(12);

  const load = useCallback(() => {
    setLoading(true);
    Promise.allSettled([
      adminApi.get<{ data: AdminUser[] }>('/api/v1/admin/users'),
      adminApi.get<{ data: { settings: { security: { passwordMinLength: number } } } }>('/api/v1/admin/settings'),
    ])
      .then(([usersResult, settingsResult]) => {
        if (usersResult.status === 'rejected') throw usersResult.reason;
        setUsers(usersResult.value.data);
        if (settingsResult.status === 'fulfilled') {
          setMinimumPasswordLength(settingsResult.value.data.settings.security.passwordMinLength);
        }
        setLoading(false);
      })
      .catch((err: unknown) => {
        toast.error('Failed to load users', err instanceof Error ? err.message : undefined);
        setLoading(false);
      });
  }, []);

  useEffect(() => {
    const timeoutId = window.setTimeout(() => { void load(); }, 0);
    return () => window.clearTimeout(timeoutId);
  }, [load]);

  async function toggleActive(user: AdminUser) {
    setToggling(user.id);
    setModal(null);
    try {
      await adminApi.patch(`/api/v1/admin/users/${user.id}`, { isActive: !user.isActive });
      toast.success(user.role === 'CANDIDATE' && !user.isActive ? 'Candidate account approved' : `User ${user.isActive ? 'disabled' : 'enabled'}`);
      load();
    } catch (err) {
      toast.error('Update failed', err instanceof Error ? err.message : undefined);
    } finally {
      setToggling(null);
    }
  }

  return (
    <div className="space-y-6">
      {/* Page heading */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-ink">User accounts</h1>
          <p className="mt-0.5 text-sm text-muted">Manage administrator/editor accounts and approve candidate registrations.</p>
        </div>
        <Button
          size="sm"
          leftIcon={<FontAwesomeIcon icon={faPlus} className="h-3.5 w-3.5" />}
          onClick={() => setModal({ kind: 'add' })}
        >
          Add user
        </Button>
      </div>

      {/* Users table */}
      {loading ? (
        <div className="flex items-center gap-2 text-sm text-muted py-8">
          <Spinner size="sm" label="" /> Loading users…
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-line">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-line bg-surface text-xs uppercase text-muted">
                <th className="px-4 py-3">User</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Last login</th>
                <th className="px-4 py-3">Actions</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id} className="border-b border-line last:border-0 hover:bg-surface/50">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-light text-xs font-bold text-brand">
                        {(u.name ?? u.email)[0]?.toUpperCase()}
                      </div>
                      <div>
                        <p className="font-medium text-ink">{u.name ?? <span className="text-muted italic">No name</span>}</p>
                        <p className="text-xs text-muted">{u.email}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                        <Badge variant={u.role === 'ADMIN' ? 'brand' : 'muted'}>{u.role === 'CANDIDATE' ? 'Candidate' : u.role === 'EMPLOYER' ? 'Employer' : u.role}</Badge>
                  </td>
                  <td className="px-4 py-3">
                    <Badge variant={u.isActive ? 'success' : 'danger'}>
                      {u.isActive ? 'Active' : 'Inactive'}
                    </Badge>
                    {u.role === 'CANDIDATE' && u.emailVerificationRequired && !u.emailVerifiedAt ? (
                      <p className="mt-1 text-xs text-warning">Email not verified</p>
                    ) : null}
                  </td>
                  <td className="px-4 py-3 text-xs text-muted">
                    {u.lastLoginAt ? u.lastLoginAt.slice(0, 16).replace('T', ' ') : 'Never'}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-1">
                      {/* Staff role editing is not available for candidate accounts. */}
                      {u.role === 'ADMIN' || u.role === 'EDITOR' ? <button
                        type="button"
                        title="Edit user"
                        onClick={() => setModal({ kind: 'edit', user: u })}
                        className="flex h-7 w-7 items-center justify-center rounded-md text-muted hover:bg-surface hover:text-brand"
                      >
                        <FontAwesomeIcon icon={faUserPen} className="h-3.5 w-3.5" />
                      </button> : null}
                      {/* Reset password */}
                      <button
                        type="button"
                        title="Reset password"
                        onClick={() => setModal({ kind: 'reset', user: u })}
                        className="flex h-7 w-7 items-center justify-center rounded-md text-muted hover:bg-surface hover:text-warning"
                      >
                        <FontAwesomeIcon icon={faKey} className="h-3.5 w-3.5" />
                      </button>
                      {/* Enable / Disable */}
                      <button
                        type="button"
                        title={u.isActive ? 'Disable user' : 'Enable user'}
                        disabled={toggling === u.id}
                        onClick={() => setModal({ kind: 'toggle', user: u })}
                        className={`flex h-7 w-7 items-center justify-center rounded-md text-muted disabled:opacity-40 ${u.isActive ? 'hover:bg-danger-light hover:text-danger' : 'hover:bg-success-light hover:text-success'}`}
                      >
                        <FontAwesomeIcon
                          icon={u.isActive ? faUserSlash : faUserCheck}
                          className="h-3.5 w-3.5"
                        />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {users.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-sm text-muted">
                    No user accounts found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Modals */}
      {modal?.kind === 'add' && (
        <AddUserModal onClose={() => setModal(null)} onCreated={load} minimumPasswordLength={minimumPasswordLength} />
      )}
      {modal?.kind === 'edit' && (
        <EditUserModal user={modal.user} onClose={() => setModal(null)} onSaved={load} />
      )}
      {modal?.kind === 'reset' && (
        <ResetPasswordModal user={modal.user} onClose={() => setModal(null)} minimumPasswordLength={minimumPasswordLength} />
      )}
      <ConfirmDialog
        open={modal?.kind === 'toggle'}
        title={modal?.kind === 'toggle'
          ? `${modal.user.role === 'CANDIDATE' && !modal.user.isActive ? 'Approve' : modal.user.isActive ? 'Disable' : 'Enable'} ${modal.user.email}?`
          : ''}
        description={modal?.kind === 'toggle' && modal.user.isActive
          ? 'The user will no longer be able to sign in.'
          : modal?.kind === 'toggle' && modal.user.role === 'CANDIDATE' && modal.user.emailVerificationRequired && !modal.user.emailVerifiedAt
            ? 'This enables the account, but the candidate must still verify their email before signing in.'
            : 'The user will be able to sign in again.'}
        confirmLabel={modal?.kind === 'toggle'
          ? (modal.user.role === 'CANDIDATE' && !modal.user.isActive ? 'Approve account' : modal.user.isActive ? 'Disable' : 'Enable')
          : 'Confirm'}
        variant={modal?.kind === 'toggle' && modal.user.isActive ? 'danger' : 'primary'}
        onConfirm={() => modal?.kind === 'toggle' ? void toggleActive(modal.user) : undefined}
        onCancel={() => setModal(null)}
      />
    </div>
  );
}
