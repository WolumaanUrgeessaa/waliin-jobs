'use client';

import {
  useCallback, useEffect, useState, type FormEvent,
} from 'react';
import {
  Settings, Globe, Palette, Mail, Shield, Briefcase, Server, Search, RotateCcw, Send,
} from 'lucide-react';
import { adminApi } from '@/lib/adminApi';
import { toast } from '@/lib/toast';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Textarea } from '@/components/ui/Textarea';
import { FormField } from '@/components/ui/FormField';
import { Spinner } from '@/components/ui/Spinner';

/* ─── Types ─────────────────────────────────────────────────────────── */

type SettingsCategory = 'general' | 'appearance' | 'email' | 'security' | 'jobs' | 'system';

interface GeneralSettings {
  platformName: string; siteDescription: string; supportEmail: string;
  supportPhone: string; websiteUrl: string; socialTwitter: string;
  socialFacebook: string; socialLinkedIn: string; defaultLanguage: string;
  timezone: string; currency: string;
}
interface AppearanceSettings {
  primaryColor: string; accentColor: string; defaultTheme: 'light' | 'dark' | 'system';
  fontFamily: string; contentMaxWidth: number; borderRadius: number;
  animationsEnabled: boolean; backToTopVisible: boolean; breadcrumbsVisible: boolean;
}
interface EmailSettings {
  senderName: string; senderEmail: string; notificationsEnabled: boolean;
  applicationStatusNotifications: boolean; interviewNotifications: boolean;
  reminderNotifications: boolean;
}
interface SecuritySettings {
  publicRegistration: boolean; emailVerificationRequired: boolean;
  accountApprovalRequired: boolean; passwordMinLength: number;
  sessionTimeoutMinutes: number; loginAttemptLimit: number;
}
interface JobsSettings {
  defaultApplicationMode: 'DIRECT' | 'EXTERNAL' | 'BOTH'; defaultExpirationDays: number;
  defaultRequiresCv: boolean; defaultRequiresApplicationLetter: boolean; maxUploadSizeMb: number;
}
interface SystemSettings {
  maintenanceMode: boolean; maintenanceMessage: string;
  platformAnnouncement: string; announcementVisible: boolean;
}
interface EnvStatus {
  ai: { enabled: boolean; provider: string; model: string; dailyLimit: number; fallbackEnabled: boolean; fallbackProvider: string; geminiKeyConfigured: boolean; groqKeyConfigured: boolean };
  email: { enabled: boolean; resendKeyConfigured: boolean; emailFromConfigured: boolean };
  telegram: { enabled: boolean; mode: string; tokenConfigured: boolean };
  oauth: { google: boolean; linkedin: boolean; facebook: boolean };
  jobCollection: { enabled: boolean };
}
interface AllSettings {
  settings: { general: GeneralSettings; appearance: AppearanceSettings; email: EmailSettings; security: SecuritySettings; jobs: JobsSettings; system: SystemSettings };
  env: EnvStatus;
  defaults: Record<string, object>;
}

/* ─── Tabs ───────────────────────────────────────────────────────────── */

const TABS: { id: SettingsCategory; label: string; Icon: typeof Globe }[] = [
  { id: 'general',    label: 'General',    Icon: Globe     },
  { id: 'appearance', label: 'Appearance', Icon: Palette   },
  { id: 'email',      label: 'Email',      Icon: Mail      },
  { id: 'security',   label: 'Security',   Icon: Shield    },
  { id: 'jobs',       label: 'Jobs',       Icon: Briefcase },
  { id: 'system',     label: 'System',     Icon: Server    },
];

/* ─── Helpers ────────────────────────────────────────────────────────── */

function SectionTitle({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return <h2 className={`text-base font-bold text-ink border-b border-line pb-2 mb-4 ${className}`}>{children}</h2>;
}

function ToggleRow({ label, description, value, onChange, disabled }: { label: string; description?: string; value: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <div className="flex items-start justify-between gap-4 py-3 border-b border-line last:border-0">
      <div className="flex-1">
        <p className="text-sm font-medium text-ink">{label}</p>
        {description ? <p className="mt-0.5 text-xs text-muted">{description}</p> : null}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={value}
        disabled={disabled}
        onClick={() => onChange(!value)}
        className={[
          'relative inline-flex h-6 w-11 shrink-0 rounded-full border-2 border-transparent transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand',
          'disabled:cursor-not-allowed disabled:opacity-50',
          value ? 'bg-brand' : 'bg-line',
        ].join(' ')}
      >
        <span
          className={[
            'pointer-events-none inline-block h-5 w-5 rounded-full bg-white shadow-sm transition-transform',
            value ? 'translate-x-5' : 'translate-x-0',
          ].join(' ')}
        />
      </button>
    </div>
  );
}

function StatusBadge({ ok, labelTrue, labelFalse }: { ok: boolean; labelTrue: string; labelFalse: string }) {
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ${ok ? 'bg-success-light text-success-dark' : 'bg-danger-light text-danger-dark'}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${ok ? 'bg-success' : 'bg-danger'}`} />
      {ok ? labelTrue : labelFalse}
    </span>
  );
}

/* ─── Main component ─────────────────────────────────────────────────── */

export default function AdminSettingsPage() {
  const [data, setData] = useState<AllSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<SettingsCategory>('general');
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [testEmailTo, setTestEmailTo] = useState('');
  const [sendingTest, setSendingTest] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  // Per-tab draft state (starts as null until data loads)
  const [general, setGeneral] = useState<GeneralSettings | null>(null);
  const [appearance, setAppearance] = useState<AppearanceSettings | null>(null);
  const [email, setEmail] = useState<EmailSettings | null>(null);
  const [security, setSecurity] = useState<SecuritySettings | null>(null);
  const [jobs, setJobs] = useState<JobsSettings | null>(null);
  const [system, setSystem] = useState<SystemSettings | null>(null);

  const loadSettings = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminApi.get<{ data: AllSettings }>('/api/v1/admin/settings');
      setData(res.data);
      setGeneral(res.data.settings.general);
      setAppearance(res.data.settings.appearance);
      setEmail(res.data.settings.email);
      setSecurity(res.data.settings.security);
      setJobs(res.data.settings.jobs);
      setSystem(res.data.settings.system);
    } catch (err) {
      toast.error('Settings could not be loaded', err instanceof Error ? err.message : undefined);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timeoutId = window.setTimeout(() => { void loadSettings(); }, 0);
    return () => window.clearTimeout(timeoutId);
  }, [loadSettings]);

  async function saveTab(category: SettingsCategory, value: object) {
    setSaving(true);
    try {
      const res = await adminApi.patch<{ data: object }>(`/api/v1/admin/settings/${category}`, value);
      toast.success(`${category.charAt(0).toUpperCase() + category.slice(1)} settings saved`);
      // Re-sync local state from server response
      if (category === 'general') setGeneral(res.data as GeneralSettings);
      if (category === 'appearance') setAppearance(res.data as AppearanceSettings);
      if (category === 'email') setEmail(res.data as EmailSettings);
      if (category === 'security') setSecurity(res.data as SecuritySettings);
      if (category === 'jobs') setJobs(res.data as JobsSettings);
      if (category === 'system') setSystem(res.data as SystemSettings);
    } catch (err) {
      toast.error('Settings could not be saved', err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  }

  async function resetTab(category: SettingsCategory) {
    if (!window.confirm(`Reset ${category} settings to defaults? This cannot be undone.`)) return;
    setResetting(true);
    try {
      const res = await adminApi.post<{ data: object }>(`/api/v1/admin/settings/${category}/reset`);
      if (category === 'general') setGeneral(res.data as GeneralSettings);
      if (category === 'appearance') setAppearance(res.data as AppearanceSettings);
      if (category === 'email') setEmail(res.data as EmailSettings);
      if (category === 'security') setSecurity(res.data as SecuritySettings);
      if (category === 'jobs') setJobs(res.data as JobsSettings);
      if (category === 'system') setSystem(res.data as SystemSettings);
      toast.success(`${category} settings reset to defaults`);
    } catch (err) {
      toast.error('Reset failed', err instanceof Error ? err.message : undefined);
    } finally {
      setResetting(false);
    }
  }

  async function sendTestEmail(e: FormEvent) {
    e.preventDefault();
    setSendingTest(true);
    try {
      await adminApi.post('/api/v1/admin/settings/test-email', { to: testEmailTo });
      toast.success('Test email sent', `Check ${testEmailTo} for the test message.`);
    } catch (err) {
      toast.error('Test email failed', err instanceof Error ? err.message : undefined);
    } finally {
      setSendingTest(false);
    }
  }

  /* ── Search filtering ─────────────────────────────────────────────── */
  const q = searchQuery.toLowerCase();
  const tabMatches = (tab: SettingsCategory) => !q || tab.includes(q) || ({
    general: 'name description email phone url social language timezone currency',
    appearance: 'color theme font layout radius animation breadcrumb',
    email: 'email sender notification resend',
    security: 'password session registration login security role',
    jobs: 'application cv letter expiration upload',
    system: 'maintenance announcement mode',
  }[tab] ?? '').includes(q);

  const visibleTabs = TABS.filter((t) => tabMatches(t.id));

  if (loading) {
    return (
      <div className="flex items-center gap-3 py-12 text-sm text-muted">
        <Spinner size="sm" label="" /> Loading settings…
      </div>
    );
  }

  if (!data || !general || !appearance || !email || !security || !jobs || !system) {
    return <p className="text-sm text-danger">Settings could not be loaded.</p>;
  }

  const { env: envStatus } = data;

  /* ─── Tab action bar ─────────────────────────────────────────────── */
  const renderActionBar = (category: SettingsCategory, onSave: () => void) => (
    <div className="mt-8 flex items-center justify-between border-t border-line pt-4">
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={() => void resetTab(category)}
        loading={resetting}
        leftIcon={<RotateCcw size={14} />}
      >
        Reset to defaults
      </Button>
      <Button type="button" size="sm" onClick={onSave} loading={saving}>
        Save changes
      </Button>
    </div>
  );

  return (
    <div className="space-y-6">
      {/* Page header */}
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-bold text-ink">
            <Settings size={20} className="text-brand" />
            Settings
          </h1>
          <p className="mt-1 text-sm text-muted">
            Manage platform-wide configuration. Changes take effect immediately.
          </p>
        </div>
        {/* Search */}
        <div className="relative w-full max-w-xs">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted pointer-events-none" />
          <input
            type="search"
            placeholder="Search settings…"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full rounded-lg border border-line bg-bg py-2 pl-9 pr-3 text-sm text-ink placeholder:text-subtle focus:outline-none focus:ring-2 focus:ring-brand"
          />
        </div>
      </header>

      <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
        {/* Sidebar tabs */}
        <nav
          aria-label="Settings categories"
          className="flex flex-row gap-1 overflow-x-auto rounded-xl border border-line bg-surface p-1 lg:flex-col lg:w-48 lg:shrink-0"
        >
          {visibleTabs.map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              className={[
                'flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium whitespace-nowrap transition-colors',
                activeTab === id
                  ? 'bg-brand text-white shadow-sm'
                  : 'text-muted hover:bg-bg hover:text-ink',
              ].join(' ')}
            >
              <Icon size={15} className="shrink-0" />
              {label}
            </button>
          ))}
        </nav>

        {/* Tab panels */}
        <div className="min-w-0 flex-1 rounded-xl border border-line bg-bg p-6">

          {/* ── GENERAL ──────────────────────────────────────────────── */}
          {activeTab === 'general' && (
            <div>
              <SectionTitle>General settings</SectionTitle>
              <div className="grid gap-4 sm:grid-cols-2">
                <FormField label="Platform name" htmlFor="g-name">
                  <Input id="g-name" value={general.platformName} onChange={(e) => setGeneral({ ...general, platformName: e.target.value })} />
                </FormField>
                <FormField label="Support email" htmlFor="g-email">
                  <Input id="g-email" type="email" value={general.supportEmail} onChange={(e) => setGeneral({ ...general, supportEmail: e.target.value })} />
                </FormField>
                <FormField label="Support phone" htmlFor="g-phone">
                  <Input id="g-phone" value={general.supportPhone} onChange={(e) => setGeneral({ ...general, supportPhone: e.target.value })} />
                </FormField>
                <FormField label="Website URL" htmlFor="g-url">
                  <Input id="g-url" type="url" value={general.websiteUrl} onChange={(e) => setGeneral({ ...general, websiteUrl: e.target.value })} />
                </FormField>
                <FormField label="Default language" htmlFor="g-lang">
                  <select id="g-lang" value={general.defaultLanguage} onChange={(e) => setGeneral({ ...general, defaultLanguage: e.target.value })} className="w-full rounded-lg border border-line bg-bg px-3 py-2 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-brand">
                    <option value="en">English</option>
                    <option value="am">Amharic</option>
                    <option value="om">Oromoo</option>
                    <option value="ti">Tigrinya</option>
                    <option value="so">Somali</option>
                  </select>
                </FormField>
                <FormField label="Timezone" htmlFor="g-tz">
                  <select id="g-tz" value={general.timezone} onChange={(e) => setGeneral({ ...general, timezone: e.target.value })} className="w-full rounded-lg border border-line bg-bg px-3 py-2 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-brand">
                    {['Africa/Addis_Ababa','Africa/Nairobi','Africa/Cairo','Europe/London','UTC'].map((tz) => (
                      <option key={tz} value={tz}>{tz}</option>
                    ))}
                  </select>
                </FormField>
                <FormField label="Currency" htmlFor="g-cur">
                  <select id="g-cur" value={general.currency} onChange={(e) => setGeneral({ ...general, currency: e.target.value })} className="w-full rounded-lg border border-line bg-bg px-3 py-2 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-brand">
                    {['ETB','USD','EUR','GBP','KES','UGX'].map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                </FormField>
              </div>
              <div className="mt-4 grid gap-4 sm:grid-cols-3">
                <FormField label="Twitter / X" htmlFor="g-tw">
                  <Input id="g-tw" placeholder="https://x.com/…" value={general.socialTwitter} onChange={(e) => setGeneral({ ...general, socialTwitter: e.target.value })} />
                </FormField>
                <FormField label="Facebook" htmlFor="g-fb">
                  <Input id="g-fb" placeholder="https://facebook.com/…" value={general.socialFacebook} onChange={(e) => setGeneral({ ...general, socialFacebook: e.target.value })} />
                </FormField>
                <FormField label="LinkedIn" htmlFor="g-li">
                  <Input id="g-li" placeholder="https://linkedin.com/…" value={general.socialLinkedIn} onChange={(e) => setGeneral({ ...general, socialLinkedIn: e.target.value })} />
                </FormField>
              </div>
              <FormField label="Site description" htmlFor="g-desc" className="mt-4">
                <Textarea id="g-desc" rows={3} maxLength={500} value={general.siteDescription} onChange={(e) => setGeneral({ ...general, siteDescription: e.target.value })} />
              </FormField>
              {renderActionBar('general', () => void saveTab('general', general))}
            </div>
          )}

          {/* ── APPEARANCE ───────────────────────────────────────────── */}
          {activeTab === 'appearance' && (
            <div>
              <SectionTitle>Colors &amp; Theme</SectionTitle>
              <div className="grid gap-4 sm:grid-cols-2">
                <FormField label="Primary color" htmlFor="a-primary" hint="Used for buttons, links, and active states.">
                  <div className="flex items-center gap-3">
                    <input type="color" id="a-primary" value={appearance.primaryColor} onChange={(e) => setAppearance({ ...appearance, primaryColor: e.target.value })} className="h-10 w-14 cursor-pointer rounded border border-line bg-bg" />
                    <Input value={appearance.primaryColor} onChange={(e) => setAppearance({ ...appearance, primaryColor: e.target.value })} className="font-mono uppercase" maxLength={7} />
                  </div>
                </FormField>
                <FormField label="Accent color" htmlFor="a-accent" hint="Used for CTAs and highlights.">
                  <div className="flex items-center gap-3">
                    <input type="color" id="a-accent" value={appearance.accentColor} onChange={(e) => setAppearance({ ...appearance, accentColor: e.target.value })} className="h-10 w-14 cursor-pointer rounded border border-line bg-bg" />
                    <Input value={appearance.accentColor} onChange={(e) => setAppearance({ ...appearance, accentColor: e.target.value })} className="font-mono uppercase" maxLength={7} />
                  </div>
                </FormField>
                <FormField label="Default theme" htmlFor="a-theme" hint="Platform-wide default. Users can override with their own preference.">
                  <select id="a-theme" value={appearance.defaultTheme} onChange={(e) => setAppearance({ ...appearance, defaultTheme: e.target.value as 'light' | 'dark' | 'system' })} className="w-full rounded-lg border border-line bg-bg px-3 py-2 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-brand">
                    <option value="system">System (follow OS preference)</option>
                    <option value="light">Light</option>
                    <option value="dark">Dark</option>
                  </select>
                </FormField>
                <FormField label="Font family" htmlFor="a-font">
                  <select id="a-font" value={appearance.fontFamily} onChange={(e) => setAppearance({ ...appearance, fontFamily: e.target.value })} className="w-full rounded-lg border border-line bg-bg px-3 py-2 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-brand">
                    {[
                      ["Baskerville, 'Baskerville Old Face', Georgia, serif", 'Baskerville (current)'],
                      ['Georgia, serif', 'Georgia'],
                      ['Palatino, "Palatino Linotype", serif', 'Palatino'],
                      ['"Times New Roman", Times, serif', 'Times New Roman'],
                      ['Arial, Helvetica, sans-serif', 'Arial'],
                      ['"Helvetica Neue", Helvetica, Arial, sans-serif', 'Helvetica Neue'],
                      ['system-ui, -apple-system, sans-serif', 'System UI'],
                    ].map(([val, label]) => <option key={val} value={val}>{label}</option>)}
                  </select>
                </FormField>
              </div>

              {/* Live preview */}
              <div className="mt-4 rounded-xl border border-line bg-surface p-4">
                <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">Preview</p>
                <div style={{ fontFamily: appearance.fontFamily }}>
                  <p style={{ color: appearance.primaryColor }} className="text-lg font-bold">Waliin Jobs</p>
                  <p className="mt-1 text-sm text-muted">Better Jobs · Brighter Futures</p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <span style={{ backgroundColor: appearance.primaryColor }} className="rounded-full px-3 py-1 text-xs font-semibold text-white">Primary button</span>
                    <span style={{ backgroundColor: appearance.accentColor }} className="rounded-full px-3 py-1 text-xs font-semibold text-white">Accent CTA</span>
                    <span style={{ borderRadius: `${appearance.borderRadius}px` }} className="rounded border border-line px-3 py-1 text-xs font-semibold text-ink">Border radius: {appearance.borderRadius}px</span>
                  </div>
                </div>
              </div>

              <SectionTitle className="mt-6">Layout</SectionTitle>
              <div className="grid gap-4 sm:grid-cols-2">
                <FormField label="Max content width (px)" htmlFor="a-width" hint="Recommended: 1024–1536 px.">
                  <Input id="a-width" type="number" min={640} max={1920} value={String(appearance.contentMaxWidth)} onChange={(e) => setAppearance({ ...appearance, contentMaxWidth: Number(e.target.value) })} />
                </FormField>
                <FormField label="Border radius (px)" htmlFor="a-radius" hint="0 = square corners; 16 = very rounded.">
                  <div className="flex items-center gap-3">
                    <input type="range" min={0} max={32} value={appearance.borderRadius} onChange={(e) => setAppearance({ ...appearance, borderRadius: Number(e.target.value) })} className="flex-1" />
                    <span className="w-10 text-right text-sm tabular-nums text-ink">{appearance.borderRadius}</span>
                  </div>
                </FormField>
              </div>

              <SectionTitle className="mt-6">Interface preferences</SectionTitle>
              <ToggleRow label="Animations enabled" description="Disable to reduce motion platform-wide." value={appearance.animationsEnabled} onChange={(v) => setAppearance({ ...appearance, animationsEnabled: v })} />
              <ToggleRow label="Back-to-top button" description="Show a floating scroll-to-top button on long pages." value={appearance.backToTopVisible} onChange={(v) => setAppearance({ ...appearance, backToTopVisible: v })} />
              <ToggleRow label="Breadcrumbs visible" description="Show breadcrumb navigation on inner pages." value={appearance.breadcrumbsVisible} onChange={(v) => setAppearance({ ...appearance, breadcrumbsVisible: v })} />

              {renderActionBar('appearance', () => void saveTab('appearance', appearance))}
            </div>
          )}

          {/* ── EMAIL ────────────────────────────────────────────────── */}
          {activeTab === 'email' && (
            <div>
              {/* Env status banner */}
              <div className="mb-5 rounded-xl border border-line bg-surface p-4 text-sm">
                <p className="font-semibold text-ink mb-2">Email infrastructure status</p>
                <div className="flex flex-wrap gap-3">
                  <span className="flex items-center gap-2 text-xs text-muted">Email enabled: <StatusBadge ok={envStatus.email.enabled} labelTrue="Yes" labelFalse="No (set EMAIL_ENABLED=true in .env)" /></span>
                  <span className="flex items-center gap-2 text-xs text-muted">Resend API key: <StatusBadge ok={envStatus.email.resendKeyConfigured} labelTrue="Configured" labelFalse="Missing" /></span>
                  <span className="flex items-center gap-2 text-xs text-muted">Sender address: <StatusBadge ok={envStatus.email.emailFromConfigured} labelTrue="Configured" labelFalse="Missing" /></span>
                </div>
                <p className="mt-2 text-xs text-muted">Infrastructure settings (RESEND_API_KEY, EMAIL_FROM, EMAIL_ENABLED) are managed in the server environment file, not here. These settings control notification content and preferences.</p>
              </div>

              <SectionTitle>Sender settings</SectionTitle>
              <div className="grid gap-4 sm:grid-cols-2">
                <FormField label="Sender display name" htmlFor="e-name" hint="Shown as 'From: Name' in email clients.">
                  <Input id="e-name" value={email.senderName} onChange={(e) => setEmail({ ...email, senderName: e.target.value })} />
                </FormField>
                <FormField label="Sender email address" htmlFor="e-from" hint="Must match your verified Resend domain.">
                  <Input id="e-from" type="email" value={email.senderEmail} onChange={(e) => setEmail({ ...email, senderEmail: e.target.value })} />
                </FormField>
              </div>

              <SectionTitle className="mt-6">Notification preferences</SectionTitle>
              <ToggleRow label="Email notifications enabled" description="Master switch for all outbound email notifications." value={email.notificationsEnabled} onChange={(v) => setEmail({ ...email, notificationsEnabled: v })} />
              <ToggleRow label="Application status updates" description="Notify candidates when their application status changes." value={email.applicationStatusNotifications} onChange={(v) => setEmail({ ...email, applicationStatusNotifications: v })} />
              <ToggleRow label="Interview scheduling" description="Notify candidates when an interview is scheduled or updated." value={email.interviewNotifications} onChange={(v) => setEmail({ ...email, interviewNotifications: v })} />
              <ToggleRow label="Follow-up reminders" description="Send email for due reminder alerts." value={email.reminderNotifications} onChange={(v) => setEmail({ ...email, reminderNotifications: v })} />

              <SectionTitle className="mt-6">Test email</SectionTitle>
              <form onSubmit={(e) => void sendTestEmail(e)} className="flex items-end gap-3 max-w-md">
                <FormField label="Send test to" htmlFor="e-test" className="flex-1">
                  <Input id="e-test" type="email" required placeholder="test@example.com" value={testEmailTo} onChange={(e) => setTestEmailTo(e.target.value)} disabled={!envStatus.email.enabled} />
                </FormField>
                <Button type="submit" size="sm" loading={sendingTest} disabled={!envStatus.email.enabled} leftIcon={<Send size={14} />}>
                  Send test
                </Button>
              </form>
              {!envStatus.email.enabled && <p className="mt-2 text-xs text-warning">Email is disabled. Set EMAIL_ENABLED=true in the server environment to send emails.</p>}

              {renderActionBar('email', () => void saveTab('email', email))}
            </div>
          )}

          {/* ── SECURITY ─────────────────────────────────────────────── */}
          {activeTab === 'security' && (
            <div>
              <SectionTitle>Registration &amp; accounts</SectionTitle>
              <ToggleRow label="Public registration" description="Allow new candidates to create accounts on the registration page." value={security.publicRegistration} onChange={(v) => setSecurity({ ...security, publicRegistration: v })} />
              <ToggleRow label="Email verification required" description="Require new candidates to verify their email before accessing the platform." value={security.emailVerificationRequired} onChange={(v) => setSecurity({ ...security, emailVerificationRequired: v })} />
              <ToggleRow label="Account approval required" description="New candidate accounts must be manually approved by an admin before sign-in." value={security.accountApprovalRequired} onChange={(v) => setSecurity({ ...security, accountApprovalRequired: v })} />

              <SectionTitle className="mt-6">Password policy</SectionTitle>
              <div className="grid gap-4 sm:grid-cols-2">
                <FormField label="Minimum password length" htmlFor="s-pwlen" hint="Default: 12. Minimum allowed: 8.">
                  <Input id="s-pwlen" type="number" min={8} max={128} value={String(security.passwordMinLength)} onChange={(e) => setSecurity({ ...security, passwordMinLength: Number(e.target.value) })} />
                </FormField>
                <FormField label="Login attempt limit" htmlFor="s-attempts" hint="Number of failed attempts before temporary lockout.">
                  <Input id="s-attempts" type="number" min={1} max={100} value={String(security.loginAttemptLimit)} onChange={(e) => setSecurity({ ...security, loginAttemptLimit: Number(e.target.value) })} />
                </FormField>
              </div>

              <SectionTitle className="mt-6">Session</SectionTitle>
              <FormField label="Session timeout (minutes)" htmlFor="s-session" hint="How long before an idle session expires. Default: 720 (12 hours)." className="max-w-xs">
                <Input id="s-session" type="number" min={5} max={10080} value={String(security.sessionTimeoutMinutes)} onChange={(e) => setSecurity({ ...security, sessionTimeoutMinutes: Number(e.target.value) })} />
              </FormField>
              <p className="mt-2 text-xs text-muted">Note: Session timeout changes only affect new sessions. Existing sessions use the timeout value from when they were created.</p>

              {renderActionBar('security', () => void saveTab('security', security))}
            </div>
          )}

          {/* ── JOBS ─────────────────────────────────────────────────── */}
          {activeTab === 'jobs' && (
            <div>
              <SectionTitle>Application defaults</SectionTitle>
              <div className="grid gap-4 sm:grid-cols-2">
                <FormField label="Default application mode" htmlFor="j-mode" hint="Applied to newly created or imported vacancies.">
                  <select id="j-mode" value={jobs.defaultApplicationMode} onChange={(e) => setJobs({ ...jobs, defaultApplicationMode: e.target.value as 'DIRECT' | 'EXTERNAL' | 'BOTH' })} className="w-full rounded-lg border border-line bg-bg px-3 py-2 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-brand">
                    <option value="EXTERNAL">External (apply on employer website)</option>
                    <option value="DIRECT">Direct (apply through Waliin Jobs)</option>
                    <option value="BOTH">Both methods available</option>
                  </select>
                </FormField>
                <FormField label="Default expiration (days)" htmlFor="j-exp" hint="Days until a vacancy expires if no explicit deadline is set.">
                  <Input id="j-exp" type="number" min={1} max={365} value={String(jobs.defaultExpirationDays)} onChange={(e) => setJobs({ ...jobs, defaultExpirationDays: Number(e.target.value) })} />
                </FormField>
                <FormField label="Max document upload size (MB)" htmlFor="j-upload">
                  <Input id="j-upload" type="number" min={1} max={50} value={String(jobs.maxUploadSizeMb)} onChange={(e) => setJobs({ ...jobs, maxUploadSizeMb: Number(e.target.value) })} />
                </FormField>
              </div>

              <SectionTitle className="mt-6">Required documents (defaults)</SectionTitle>
              <ToggleRow label="CV required by default" description="New direct-application vacancies require a CV unless overridden per vacancy." value={jobs.defaultRequiresCv} onChange={(v) => setJobs({ ...jobs, defaultRequiresCv: v })} />
              <ToggleRow label="Application letter required by default" description="New direct-application vacancies require an application letter unless overridden." value={jobs.defaultRequiresApplicationLetter} onChange={(v) => setJobs({ ...jobs, defaultRequiresApplicationLetter: v })} />

              <SectionTitle className="mt-6">Integration status</SectionTitle>
              <div className="grid gap-3 sm:grid-cols-2 text-sm">
                <div className="rounded-lg border border-line p-3 flex items-center justify-between">
                  <span className="text-muted">Job collection</span>
                  <StatusBadge ok={envStatus.jobCollection.enabled} labelTrue="Enabled" labelFalse="Disabled" />
                </div>
                <div className="rounded-lg border border-line p-3 flex items-center justify-between">
                  <span className="text-muted">AI assistance</span>
                  <StatusBadge ok={envStatus.ai.enabled} labelTrue={`Enabled (${envStatus.ai.provider})`} labelFalse="Disabled" />
                </div>
                {envStatus.ai.enabled && (
                  <div className="rounded-lg border border-line p-3 sm:col-span-2 text-xs text-muted space-y-1">
                    <p>Model: <span className="font-mono text-ink">{envStatus.ai.model}</span></p>
                    <p>Daily request limit: <span className="font-semibold text-ink">{envStatus.ai.dailyLimit}</span></p>
                    <p>Gemini API key: <StatusBadge ok={envStatus.ai.geminiKeyConfigured} labelTrue="Configured" labelFalse="Missing" /></p>
                    <p>Groq API key: <StatusBadge ok={envStatus.ai.groqKeyConfigured} labelTrue="Configured" labelFalse="Missing" /></p>
                  </div>
                )}
              </div>

              {renderActionBar('jobs', () => void saveTab('jobs', jobs))}
            </div>
          )}

          {/* ── SYSTEM ───────────────────────────────────────────────── */}
          {activeTab === 'system' && (
            <div>
              <SectionTitle>Maintenance mode</SectionTitle>
              <ToggleRow
                label="Enable maintenance mode"
                description="When enabled, displays a maintenance notice to all public visitors. Admin sessions are unaffected."
                value={system.maintenanceMode}
                onChange={(v) => setSystem({ ...system, maintenanceMode: v })}
              />
              {system.maintenanceMode && (
                <div className="mt-2 rounded-lg border border-warning bg-warning-light px-3 py-2 text-xs text-warning-dark">
                  ⚠ Maintenance mode is ON. Public visitors cannot access the platform.
                </div>
              )}
              <FormField label="Maintenance message" htmlFor="sys-maint" className="mt-4" hint="Shown to visitors when maintenance mode is active.">
                <Textarea id="sys-maint" rows={3} maxLength={500} value={system.maintenanceMessage} onChange={(e) => setSystem({ ...system, maintenanceMessage: e.target.value })} />
              </FormField>

              <SectionTitle className="mt-6">Platform announcement</SectionTitle>
              <ToggleRow label="Show announcement banner" description="Display the announcement text at the top of all public pages." value={system.announcementVisible} onChange={(v) => setSystem({ ...system, announcementVisible: v })} />
              <FormField label="Announcement text" htmlFor="sys-announce" className="mt-4" hint="Shown as a banner on the public site when enabled.">
                <Textarea id="sys-announce" rows={2} maxLength={500} value={system.platformAnnouncement} onChange={(e) => setSystem({ ...system, platformAnnouncement: e.target.value })} />
              </FormField>

              <SectionTitle className="mt-6">Integration status overview</SectionTitle>
              <div className="grid gap-3 sm:grid-cols-2">
                {([
                  ['Telegram publishing', envStatus.telegram.enabled, envStatus.telegram.tokenConfigured ? `Mode: ${envStatus.telegram.mode}` : 'No bot token'],
                  ['Google OAuth', envStatus.oauth.google, 'Social login'],
                  ['LinkedIn OAuth', envStatus.oauth.linkedin, 'Social login'],
                  ['Facebook OAuth', envStatus.oauth.facebook, 'Social login'],
                  ['Email (Resend)', envStatus.email.enabled && envStatus.email.resendKeyConfigured, envStatus.email.enabled ? 'Active' : 'Disabled in env'],
                  ['AI assistance', envStatus.ai.enabled, `Provider: ${envStatus.ai.provider}`],
                ] as [string, boolean, string][]).map(([name, ok, detail]) => (
                  <div key={name} className="flex items-center justify-between rounded-lg border border-line p-3">
                    <div>
                      <p className="text-sm font-medium text-ink">{name}</p>
                      <p className="text-xs text-muted">{detail}</p>
                    </div>
                    <StatusBadge ok={ok} labelTrue="Active" labelFalse="Inactive" />
                  </div>
                ))}
              </div>
              <p className="mt-3 text-xs text-muted">Integration credentials (API keys, tokens) are managed in the server environment file. The status above reflects the current environment configuration.</p>

              {renderActionBar('system', () => void saveTab('system', system))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
