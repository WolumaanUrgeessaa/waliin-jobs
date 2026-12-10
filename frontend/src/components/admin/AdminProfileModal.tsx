'use client';

import { useEffect, useRef, useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faXmark } from '@fortawesome/free-solid-svg-icons';
import { Button }    from '@/components/ui/Button';
import { Input }     from '@/components/ui/Input';
import { FormField } from '@/components/ui/FormField';
import { Avatar }    from '@/components/ui/Avatar';
import { adminApi }  from '@/lib/adminApi';
import { toast }     from '@/lib/toast';

interface AdminProfileModalProps {
  user: { name: string | null; email: string; role: string; photoUrl?: string | null };
  onClose:       () => void;
  onNameUpdated: (name: string) => void;
}

export function AdminProfileModal({ user, onClose, onNameUpdated }: AdminProfileModalProps) {
  const [name,            setName]            = useState(user.name ?? '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword,     setNewPassword]     = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingName,      setSavingName]      = useState(false);
  const [savingPwd,       setSavingPwd]       = useState(false);
  const [photoUrl,        setPhotoUrl]        = useState(user.photoUrl ?? null);

  const firstInputRef = useRef<HTMLInputElement>(null);
  const panelRef      = useRef<HTMLDivElement>(null);

  /* Focus first input on open */
  useEffect(() => { firstInputRef.current?.focus(); }, []);

  /* Escape closes */
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const handlePhotoUpdate = async (file: File) => {
    try {
      const formData = new FormData();
      formData.append('photo', file);
      const response = await adminApi.put<{ photoUrl: string }>(
        '/api/v1/admin/auth/me/photo',
        formData,
      );
      setPhotoUrl(response.photoUrl);
      toast.success('Profile photo updated');
    } catch (err) {
      toast.error('Could not update photo', err instanceof Error ? err.message : undefined);
      throw err;
    }
  };

  async function saveName(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    setSavingName(true);
    try {
      const { user: updated } = await adminApi.patch<{ user: { name: string | null } }>(
        '/api/v1/admin/auth/me',
        { name: name.trim() },
      );
      onNameUpdated(updated.name ?? name.trim());
      toast.success('Name updated');
    } catch (err) {
      toast.error('Could not update name', err instanceof Error ? err.message : undefined);
    } finally {
      setSavingName(false);
    }
  }

  async function savePassword(e: React.FormEvent) {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      toast.error('Passwords do not match');
      return;
    }
    if (newPassword.length < 12) {
      toast.error('New password must be at least 12 characters');
      return;
    }
    setSavingPwd(true);
    try {
      await adminApi.patch('/api/v1/admin/auth/me', {
        currentPassword,
        newPassword,
      });
      toast.success('Password changed');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err) {
      toast.error('Could not change password', err instanceof Error ? err.message : undefined);
    } finally {
      setSavingPwd(false);
    }
  }

  return (
    /* Backdrop */
    <div
      className="fixed inset-0 z-[300] flex items-center justify-center bg-black/50 p-4"
      aria-hidden="true"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      {/* Panel */}
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label="Edit profile"
        className="w-full max-w-md rounded-2xl border border-line bg-bg shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-line px-6 py-4">
          <h2 className="text-base font-bold text-ink">My profile</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-muted hover:bg-surface hover:text-ink"
          >
            <FontAwesomeIcon icon={faXmark} className="h-4 w-4" />
          </button>
        </div>

        <div className="px-6 py-5 space-y-6">
          {/* Avatar + identity */}
          <div className="flex items-center gap-4">
            <Avatar
              src={photoUrl}
              name={user.name}
              email={user.email}
              size="xl"
              editable
              onPhotoUpdate={handlePhotoUpdate}
            />
            <div>
              <p className="font-semibold text-ink">{user.name ?? '(no name set)'}</p>
              <p className="text-sm text-muted">{user.email}</p>
              <span className="mt-1 inline-block rounded-full bg-brand-light px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-brand">
                {user.role}
              </span>
            </div>
          </div>

          {/* Edit name */}
          <form onSubmit={(e) => void saveName(e)} className="space-y-3">
            <h3 className="text-sm font-semibold text-ink">Display name</h3>
            <FormField label="Name" htmlFor="profile-name">
              <Input
                ref={firstInputRef}
                id="profile-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={200}
                required
                autoComplete="name"
              />
            </FormField>
            <Button type="submit" size="sm" loading={savingName}>Save name</Button>
          </form>

          <hr className="border-line" />

          {/* Change password */}
          <form onSubmit={(e) => void savePassword(e)} className="space-y-3">
            <h3 className="text-sm font-semibold text-ink">Change password</h3>
            <FormField label="Current password" htmlFor="current-pwd">
              <Input
                id="current-pwd"
                type="password"
                autoComplete="current-password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                required
              />
            </FormField>
            <FormField label="New password" htmlFor="new-pwd" hint="Minimum 12 characters">
              <Input
                id="new-pwd"
                type="password"
                autoComplete="new-password"
                minLength={12}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                required
              />
            </FormField>
            <FormField label="Confirm new password" htmlFor="confirm-pwd">
              <Input
                id="confirm-pwd"
                type="password"
                autoComplete="new-password"
                minLength={12}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
              />
            </FormField>
            <Button type="submit" size="sm" variant="secondary" loading={savingPwd}>
              Change password
            </Button>
          </form>
        </div>
      </div>
    </div>
  );
}
