'use client';

import { useCallback, useEffect, useState } from 'react';
import { adminApi } from '@/lib/adminApi';
import { toast } from '@/lib/toast';
import { Button } from '@/components/ui/Button';
import { FormField } from '@/components/ui/FormField';
import { Input } from '@/components/ui/Input';
import { Spinner } from '@/components/ui/Spinner';

type EmployerRole = 'OWNER' | 'RECRUITER';
type OrganizationStatus = 'ACTIVE' | 'SUSPENDED';

interface EmployerMember {
  id: string;
  role: EmployerRole;
  status: 'ACTIVE' | 'SUSPENDED' | 'REVOKED';
  user: { id: string; name: string | null; email: string; isActive: boolean };
}

interface PendingInvitation {
  id: string;
  email: string;
  role: EmployerRole;
  expiresAt: string;
  createdAt: string;
}

interface EmployerOrganization {
  id: string;
  name: string;
  status: OrganizationStatus;
  createdAt: string;
  members: EmployerMember[];
  invitations: PendingInvitation[];
}

interface IssuedInvitation {
  id: string;
  email: string;
  role: EmployerRole;
  expiresAt: string;
  inviteUrl: string;
}

function formatDate(value: string) {
  return new Date(value).toLocaleString();
}

export default function AdminEmployersPage() {
  const [organizations, setOrganizations] = useState<EmployerOrganization[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [name, setName] = useState('');
  const [ownerEmail, setOwnerEmail] = useState('');
  const [inviteOrganizationId, setInviteOrganizationId] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<EmployerRole>('RECRUITER');
  const [issuedInvitation, setIssuedInvitation] = useState<IssuedInvitation | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const response = await adminApi.get<{ data: EmployerOrganization[] }>('/api/v1/admin/employers');
      setOrganizations(response.data);
    } catch (error) {
      toast.error('Could not load employer organizations', error instanceof Error ? error.message : undefined);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => { void load(); }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  async function createOrganization(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    try {
      const response = await adminApi.post<{ data: { organization: EmployerOrganization; invitation: IssuedInvitation } }>(
        '/api/v1/admin/employers',
        { name, ownerEmail },
      );
      setIssuedInvitation(response.data.invitation);
      setName('');
      setOwnerEmail('');
      toast.success('Employer organization created. Copy the owner invitation link below.');
      await load();
    } catch (error) {
      toast.error('Could not create employer organization', error instanceof Error ? error.message : undefined);
    } finally {
      setSaving(false);
    }
  }

  async function inviteMember(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!inviteOrganizationId) return;
    setSaving(true);
    try {
      const response = await adminApi.post<{ data: IssuedInvitation }>(
        `/api/v1/admin/employers/${inviteOrganizationId}/invitations`,
        { email: inviteEmail, role: inviteRole },
      );
      setIssuedInvitation(response.data);
      setInviteEmail('');
      setInviteOrganizationId('');
      toast.success('Invitation link created. Copy and share it securely. No email was sent.');
      await load();
    } catch (error) {
      toast.error('Could not create invitation', error instanceof Error ? error.message : undefined);
    } finally {
      setSaving(false);
    }
  }

  async function setOrganizationStatus(organization: EmployerOrganization) {
    const status: OrganizationStatus = organization.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE';
    setSaving(true);
    try {
      await adminApi.patch(`/api/v1/admin/employers/${organization.id}`, { status });
      toast.success(`Organization ${status === 'ACTIVE' ? 'restored' : 'suspended'}`);
      await load();
    } catch (error) {
      toast.error('Could not update organization', error instanceof Error ? error.message : undefined);
    } finally {
      setSaving(false);
    }
  }

  async function revokeInvitation(organizationId: string, invitationId: string) {
    setSaving(true);
    try {
      await adminApi.post(`/api/v1/admin/employers/${organizationId}/invitations/${invitationId}/revoke`);
      toast.success('Invitation revoked');
      await load();
    } catch (error) {
      toast.error('Could not revoke invitation', error instanceof Error ? error.message : undefined);
    } finally {
      setSaving(false);
    }
  }

  async function setMemberStatus(organizationId: string, member: EmployerMember) {
    const status = member.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE';
    setSaving(true);
    try {
      await adminApi.patch(`/api/v1/admin/employers/${organizationId}/members/${member.id}`, { status });
      toast.success(`Membership ${status === 'ACTIVE' ? 'restored' : 'suspended'}`);
      await load();
    } catch (error) {
      toast.error('Could not update membership', error instanceof Error ? error.message : undefined);
    } finally {
      setSaving(false);
    }
  }

  async function copyInvitationLink() {
    if (!issuedInvitation) return;
    try {
      await navigator.clipboard.writeText(issuedInvitation.inviteUrl);
      toast.success('Invitation link copied');
    } catch {
      toast.error('Clipboard access was unavailable. Select and copy the link manually.');
    }
  }

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-xl font-bold text-ink">Employer organizations</h1>
        <p className="mt-1 text-sm text-muted">Create approved workspaces and manage secure owner/recruiter invitations.</p>
      </header>

      <section className="rounded-xl border border-line bg-bg p-5">
        <h2 className="text-base font-semibold text-ink">Create an employer workspace</h2>
        <p className="mt-1 text-sm text-muted">The first invitation is for an organization owner. Invitation links expire after seven days. No email is sent; share the link only with the invited person.</p>
        <form onSubmit={(event) => void createOrganization(event)} className="mt-4 grid gap-4 md:grid-cols-2">
          <FormField label="Organization name" htmlFor="employer-org-name" required>
            <Input id="employer-org-name" required minLength={2} maxLength={200} value={name} onChange={(event) => setName(event.target.value)} />
          </FormField>
          <FormField label="Owner email" htmlFor="employer-owner-email" required>
            <Input id="employer-owner-email" type="email" required maxLength={254} value={ownerEmail} onChange={(event) => setOwnerEmail(event.target.value)} />
          </FormField>
          <div className="md:col-span-2">
            <Button type="submit" loading={saving}>Create organization and owner invite</Button>
          </div>
        </form>
      </section>

      {issuedInvitation ? (
        <section className="rounded-xl border border-brand/30 bg-brand-light/40 p-5" aria-live="polite">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-semibold text-ink">One-time invitation link</h2>
              <p className="mt-1 text-sm text-muted">For {issuedInvitation.email} ({issuedInvitation.role.toLowerCase()}), expires {formatDate(issuedInvitation.expiresAt)}. The token is stored only as a hash and will not be shown again after leaving this page.</p>
            </div>
            <Button type="button" variant="secondary" size="sm" onClick={() => void copyInvitationLink()}>Copy link</Button>
          </div>
          <Input aria-label="Employer invitation link" readOnly value={issuedInvitation.inviteUrl} className="mt-3 w-full" onFocus={(event) => event.currentTarget.select()} />
        </section>
      ) : null}

      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-base font-semibold text-ink">Workspaces</h2>
          <Button type="button" variant="ghost" size="sm" onClick={() => void load()} disabled={loading}>Refresh</Button>
        </div>
        {loading ? (
          <div className="flex items-center gap-2 py-8 text-sm text-muted"><Spinner size="sm" label="" /> Loading organizations…</div>
        ) : organizations.length ? (
          <div className="space-y-4">
            {organizations.map((organization) => (
              <article key={organization.id} className="rounded-xl border border-line bg-bg p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="font-semibold text-ink">{organization.name}</h3>
                    <p className="mt-1 text-xs text-muted">Created {formatDate(organization.createdAt)} · {organization.members.length} member(s)</p>
                    <span className={`mt-2 inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${organization.status === 'ACTIVE' ? 'bg-success-light text-success' : 'bg-danger-light text-danger'}`}>
                      {organization.status}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button type="button" variant={organization.status === 'ACTIVE' ? 'danger' : 'secondary'} size="sm" disabled={saving} onClick={() => void setOrganizationStatus(organization)}>
                      {organization.status === 'ACTIVE' ? 'Suspend workspace' : 'Restore workspace'}
                    </Button>
                    {organization.status === 'ACTIVE' ? (
                      <Button type="button" variant="secondary" size="sm" disabled={saving} onClick={() => setInviteOrganizationId((current) => current === organization.id ? '' : organization.id)}>
                        {inviteOrganizationId === organization.id ? 'Cancel invite' : 'Invite member'}
                      </Button>
                    ) : null}
                  </div>
                </div>

                {inviteOrganizationId === organization.id ? (
                  <form onSubmit={(event) => void inviteMember(event)} className="mt-4 grid items-end gap-3 border-t border-line pt-4 md:grid-cols-[1fr_180px_auto]">
                    <FormField label="Member email" htmlFor={`invite-email-${organization.id}`} required>
                      <Input id={`invite-email-${organization.id}`} type="email" required value={inviteEmail} onChange={(event) => setInviteEmail(event.target.value)} />
                    </FormField>
                    <label className="block text-sm font-medium text-ink" htmlFor={`invite-role-${organization.id}`}>
                      Workspace role
                      <select id={`invite-role-${organization.id}`} value={inviteRole} onChange={(event) => setInviteRole(event.target.value as EmployerRole)} className="mt-1 block h-10 w-full rounded-lg border border-line bg-bg px-3 text-sm text-ink">
                        <option value="RECRUITER">Recruiter</option>
                        <option value="OWNER">Owner</option>
                      </select>
                    </label>
                    <Button type="submit" loading={saving}>Create invite link</Button>
                  </form>
                ) : null}

                <div className="mt-4 grid gap-5 border-t border-line pt-4 md:grid-cols-2">
                  <div>
                    <h4 className="text-sm font-semibold text-ink">Members</h4>
                    {organization.members.length ? (
                      <ul className="mt-2 space-y-2 text-sm">
                        {organization.members.map((member) => (
                          <li key={member.id} className="flex flex-wrap justify-between gap-2 text-muted">
                            <span>{member.user.name || member.user.email} <span className="text-xs">({member.user.email})</span></span>
                            <span className="flex items-center gap-2 font-medium text-ink">
                              {member.role} · {member.status === 'ACTIVE' && member.user.isActive ? 'Active' : 'Inactive'}
                              {member.status !== 'REVOKED' ? (
                                <Button type="button" variant="ghost" size="sm" disabled={saving} onClick={() => void setMemberStatus(organization.id, member)}>
                                  {member.status === 'ACTIVE' ? 'Suspend' : 'Restore'}
                                </Button>
                              ) : null}
                            </span>
                          </li>
                        ))}
                      </ul>
                    ) : <p className="mt-2 text-sm text-muted">No accepted members yet.</p>}
                  </div>
                  <div>
                    <h4 className="text-sm font-semibold text-ink">Pending invitations</h4>
                    {organization.invitations.length ? (
                      <ul className="mt-2 space-y-2 text-sm">
                        {organization.invitations.map((invitation) => (
                          <li key={invitation.id} className="flex flex-wrap items-center justify-between gap-2 text-muted">
                            <span>{invitation.email} · {invitation.role} · expires {formatDate(invitation.expiresAt)}</span>
                            <Button type="button" variant="ghost" size="sm" disabled={saving} onClick={() => void revokeInvitation(organization.id, invitation.id)}>Revoke</Button>
                          </li>
                        ))}
                      </ul>
                    ) : <p className="mt-2 text-sm text-muted">No pending invitations.</p>}
                  </div>
                </div>
              </article>
            ))}
          </div>
        ) : <p className="rounded-xl border border-dashed border-line p-8 text-center text-sm text-muted">No employer workspaces have been created.</p>}
      </section>
    </div>
  );
}
