import { useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { MessageKey } from '@/shared/i18n/en';
import { useI18n } from '@/shared/i18n/i18n';
import { isLang, LANGS } from '@/shared/i18n/translate';
import { useChangeLanguage } from '@/shared/i18n/useChangeLanguage';
import { useSession, type User } from '@/shared/session/session';
import { useApp } from '@/shared/state/AppContext';
import { PortalLayout } from '@/shared/layout/PortalLayout';
import { MaintenanceZone } from '@/shared/ui/MaintenanceZone';
import { LockIcon } from '@/shared/ui/EnebaIcons';
import { AccountError, AccountLoading, portalMuted } from './AccountStatus';
import { saveAccount } from './api';
import { changedFields, formFromUser, saveErrors, usernameInput, type ProfileErrors, type ProfileForm } from './profile';
import { useAccount } from './useAccount';

const SETTINGS_TABS = [
  { id: 'details', label: 'settings.tab.details' },
  { id: 'linked', label: 'settings.tab.linked' },
  { id: 'security', label: 'settings.tab.security' },
  { id: 'notifications', label: 'settings.tab.notifications' },
] as const satisfies readonly { id: string; label: MessageKey }[];

type SettingsTab = (typeof SETTINGS_TABS)[number]['id'];

/** The `?tab=` value when it names a known tab, else the first tab. */
function tabFrom(params: URLSearchParams): SettingsTab {
  const raw = params.get('tab');
  return SETTINGS_TABS.find((t) => t.id === raw)?.id ?? 'details';
}

const card = { padding: 24, maxWidth: 680 } as const;
const heading = { fontSize: 18, fontWeight: 800, color: 'var(--color-portal-text)', margin: 0 } as const;
const fieldLabel = { display: 'flex', flexDirection: 'column', gap: 6, fontSize: 12, fontWeight: 700, color: 'var(--color-portal-text)' } as const;
const errorText = { fontSize: 12, fontWeight: 600, color: '#DC2626' } as const;

function inputStyle(invalid: boolean) {
  return { height: 40, padding: '0 10px', border: `1px solid ${invalid ? '#DC2626' : 'var(--color-portal-border)'}` } as const;
}

/** /settings (US-6.2). Only My Details is in the MVP; the other tabs are view-only. */
export function SettingsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const tab = tabFrom(searchParams);
  const { t } = useI18n();

  return (
    <PortalLayout breadcrumb={t('portal.settings')}>
      <h1 className="eneba-portal-h1" style={{ marginBottom: 14 }}>{t('portal.settings')}</h1>
      <div role="tablist" style={{ display: 'flex', gap: 8, marginBottom: 20, flexWrap: 'wrap' }}>
        {SETTINGS_TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            onClick={() => setSearchParams({ tab: item.id })}
            style={{
              height: 38,
              padding: '0 16px',
              border: '1px solid var(--color-portal-border)',
              backgroundColor: tab === item.id ? '#4618AC' : '#fff',
              color: tab === item.id ? '#fff' : 'var(--color-portal-text)',
              fontSize: 13,
              fontWeight: 800,
            }}
          >
            {t(item.label)}
          </button>
        ))}
      </div>

      {tab === 'details' && <DetailsTab />}
      {tab === 'linked' && <LinkedAccountsTab />}
      {tab === 'security' && <SecurityTab />}
      {tab === 'notifications' && <NotificationsTab />}
    </PortalLayout>
  );
}

function DetailsTab() {
  const { account, retry, setUser } = useAccount();
  if (account.kind === 'loading') return <AccountLoading />;
  if (account.kind === 'error') return <AccountError onRetry={retry} />;
  // Keyed by the saved user, so the form starts again from what the server returned.
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <DetailsForm key={`${account.user.fullName}|${account.user.username}`} user={account.user} onSaved={setUser} />
      <LanguageCard />
    </div>
  );
}

/** The language (US-6.3): it switches at once and is saved on the account, apart from the details form. */
function LanguageCard() {
  const { lang, t } = useI18n();
  const changeLanguage = useChangeLanguage();
  return (
    <div className="eneba-portal-card" style={{ ...card, display: 'flex', flexDirection: 'column', gap: 10 }}>
      <label style={fieldLabel}>
        {t('settings.language')}
        <select
          name="language"
          value={lang}
          onChange={(e) => {
            if (isLang(e.target.value)) void changeLanguage(e.target.value);
          }}
          style={{ ...inputStyle(false), maxWidth: 240, backgroundColor: '#fff', color: 'var(--color-portal-text)' }}
        >
          {LANGS.map((code) => (
            <option key={code} value={code}>
              {t(code === 'lt' ? 'language.lt' : 'language.en')}
            </option>
          ))}
        </select>
      </label>
      <span style={portalMuted}>{t('settings.languageHint')}</span>
    </div>
  );
}

function DetailsForm({ user, onSaved }: { user: User; onSaved: (user: User) => void }) {
  const { updateUser } = useSession();
  const { showToast } = useApp();
  const { t } = useI18n();
  const [form, setForm] = useState<ProfileForm>(() => formFromUser(user));
  const [errors, setErrors] = useState<ProfileErrors>({});
  const [saving, setSaving] = useState(false);

  const patch = changedFields(user, form);
  const dirty = Object.keys(patch).length > 0;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!dirty || saving) return;
    setSaving(true);
    setErrors({});
    try {
      const saved = await saveAccount(patch);
      updateUser(saved);
      onSaved(saved);
      showToast(t('settings.saved'));
    } catch (err) {
      setErrors(saveErrors(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate className="eneba-portal-card" style={{ ...card, display: 'flex', flexDirection: 'column', gap: 14 }}>
      <h2 style={heading}>{t('settings.title')}</h2>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 14 }}>
        <label style={fieldLabel}>
          {t('settings.fullName')}
          <input
            name="fullName"
            value={form.fullName}
            maxLength={100}
            autoComplete="name"
            aria-invalid={errors.fullName ? true : undefined}
            onChange={(e) => {
              setForm({ ...form, fullName: e.target.value });
              setErrors((prev) => ({ ...prev, fullName: undefined }));
            }}
            style={inputStyle(Boolean(errors.fullName))}
          />
          {errors.fullName && <span role="alert" style={errorText}>{t(errors.fullName)}</span>}
        </label>
        <label style={fieldLabel}>
          {t('settings.username')}
          <input
            name="username"
            value={form.username}
            maxLength={30}
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            placeholder={t('settings.usernamePlaceholder')}
            aria-invalid={errors.username ? true : undefined}
            onChange={(e) => {
              setForm({ ...form, username: usernameInput(e.target.value) });
              setErrors((prev) => ({ ...prev, username: undefined }));
            }}
            style={inputStyle(Boolean(errors.username))}
          />
          {errors.username && <span role="alert" style={errorText}>{t(errors.username)}</span>}
        </label>
        <label style={fieldLabel}>
          {t('settings.email')}
          <input name="email" value={user.email} readOnly title={t('settings.emailFromGoogle')} style={{ ...inputStyle(false), color: 'var(--color-portal-muted)' }} />
          <span style={portalMuted}>{t('settings.emailHint')}</span>
        </label>
      </div>
      {errors.form && <span role="alert" style={errorText}>{t(errors.form)}</span>}
      <div style={{ marginTop: 6 }}>
        <button type="submit" className="eneba-btn-primary" disabled={!dirty || saving} style={{ width: 'auto', padding: '0 24px', height: 40 }}>
          {t(saving ? 'settings.saving' : 'settings.save')}
        </button>
      </div>
    </form>
  );
}

// The three tabs below are out of the MVP: they stay visible but view-only
// (user's choice; project-structure.md §4), so they hold no state of their own.

const PROVIDERS = ['Google', 'Steam', 'Facebook', 'X-twitter', 'Twitch', 'Discord', 'Apple'];

function LinkedAccountsTab() {
  return (
    <MaintenanceZone>
      <div className="eneba-portal-card" style={card}>
        <h2 style={{ ...heading, marginBottom: 14 }}>Linked Social &amp; Gaming Accounts</h2>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12 }}>
          {PROVIDERS.map((provider) => (
            <div key={provider} style={{ padding: 14, border: '1px solid var(--color-portal-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <div style={{ fontSize: 14, fontWeight: 800, color: 'var(--color-portal-text)' }}>{provider}</div>
                <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--color-portal-muted)' }}>Not linked</div>
              </div>
              <button type="button" style={{ height: 32, padding: '0 12px', border: 'none', backgroundColor: '#4618AC', color: '#fff', fontSize: 12, fontWeight: 800 }}>
                Connect
              </button>
            </div>
          ))}
        </div>
      </div>
    </MaintenanceZone>
  );
}

function SecurityTab() {
  return (
    <MaintenanceZone>
      <div className="eneba-portal-card" style={{ ...card, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <LockIcon size={24} color="#4618AC" />
          <div>
            <h2 style={{ ...heading, fontSize: 16 }}>Two-Factor Authentication (2FA)</h2>
            <div style={portalMuted}>Protect Wallet transfers and digital key reveals with TOTP verification.</div>
          </div>
        </div>
        <button type="button" style={{ height: 36, padding: '0 16px', border: 'none', backgroundColor: '#E5E7EB', color: '#1F2330', fontSize: 12, fontWeight: 800 }}>
          Enable 2FA
        </button>
      </div>
    </MaintenanceZone>
  );
}

const NOTIFICATIONS = [
  { key: 'wishlistDrops', label: 'Wishlist Price Drop Alerts', desc: 'Get notified immediately when any saved product goes on sale.' },
  { key: 'cashbackExpiry', label: 'Cashback & Bonus Reminders', desc: 'Receive warnings 7 days before unclaimed cashback expires.' },
  { key: 'dealsNewsletter', label: 'Weekly Featured Deals Newsletter', desc: 'Curated Steam, PSN, and Xbox weekend promotions.' },
];

function NotificationsTab() {
  return (
    <MaintenanceZone>
      <div className="eneba-portal-card" style={{ ...card, display: 'flex', flexDirection: 'column', gap: 12 }}>
        <h2 style={heading}>Email &amp; Alert Preferences</h2>
        {NOTIFICATIONS.map((pref) => (
          <label key={pref.key} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: 14, border: '1px solid var(--color-portal-border)', gap: 12 }}>
            <div>
              <div style={{ fontSize: 14, fontWeight: 800, color: 'var(--color-portal-text)' }}>{pref.label}</div>
              <div style={portalMuted}>{pref.desc}</div>
            </div>
            <input type="checkbox" readOnly checked={false} style={{ width: 24, height: 24, accentColor: '#4618AC' }} />
          </label>
        ))}
      </div>
    </MaintenanceZone>
  );
}
