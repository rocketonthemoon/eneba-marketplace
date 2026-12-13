import { useRef, useState } from 'react';
import { useApp } from '../state/AppContext';
import { useDialogFocus } from '../ui/useDialogFocus';
import { useI18n } from './i18n';
import { isLang, LANGS, type Lang } from './translate';
import { useChangeLanguage } from './useChangeLanguage';

/** The header's region, language and currency selector (US-6.3). Region and currency are fixed. */
export function LocaleModal() {
  const { localeModalOpen } = useApp();
  if (!localeModalOpen) return null;
  return <LocaleDialog />;
}

const fieldBoxStyle = {
  height: 44,
  padding: '0 12px',
  backgroundColor: 'rgba(20, 8, 56, 0.52)',
  border: '1px solid var(--color-border-subtle)',
  color: '#fff',
  fontSize: 14,
  fontWeight: 600,
} as const;

function LocaleFields({
  language,
  onLanguageChange,
}: {
  language: Lang;
  onLanguageChange: (next: Lang) => void;
}) {
  const { t } = useI18n();
  return (
    <>
      <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 12, fontWeight: 800 }}>
        {t('locale.region')}
        <div style={{ ...fieldBoxStyle, padding: '0 14px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <img src="/assets/0d979506.svg" alt={t('locale.lithuania')} style={{ width: 20, height: 14, borderRadius: 2, objectFit: 'cover' }} />
            <span>{t('locale.lithuania')}</span>
          </div>
          <span style={{ fontSize: 11, color: 'var(--color-text-secondary)' }}>▾</span>
        </div>
      </label>

      <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 12, fontWeight: 800 }}>
        {t('locale.language')}
        <select
          aria-label={t('locale.language')}
          value={language}
          onChange={(e) => {
            if (isLang(e.target.value)) onLanguageChange(e.target.value);
          }}
          style={fieldBoxStyle}
        >
          {LANGS.map((code) => (
            <option key={code} value={code} style={{ backgroundColor: '#290e67', color: '#fff' }}>
              {t(code === 'lt' ? 'language.lt' : 'language.en')}
            </option>
          ))}
        </select>
      </label>

      <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 12, fontWeight: 800 }}>
        {t('locale.currency')}
        <select aria-label={t('locale.currency')} value="EUR" disabled style={fieldBoxStyle}>
          <option value="EUR">{t('locale.euro')}</option>
        </select>
      </label>
    </>
  );
}

function LocaleDialog() {
  const { setLocaleModalOpen } = useApp();
  const { lang, t } = useI18n();
  const changeLanguage = useChangeLanguage();
  // Mounted fresh on each open, so the choice starts at the current language.
  const [language, setLanguage] = useState<Lang>(lang);
  const dialogRef = useRef<HTMLDivElement>(null);
  const close = () => setLocaleModalOpen(false);
  useDialogFocus({ open: true, containerRef: dialogRef, isModal: true, onClose: close });

  const handleSave = () => {
    close();
    void changeLanguage(language);
  };

  return (
    <div
      onClick={close}
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(15, 5, 41, 0.78)',
        zIndex: 140,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 16,
      }}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={t('header.locale')}
        onClick={(e) => e.stopPropagation()}
        style={{
          width: 440,
          maxWidth: '100%',
          backgroundColor: '#4618AC',
          border: '1px solid var(--color-border-subtle)',
          boxShadow: 'var(--shadow-dropdown)',
          padding: 28,
          color: '#fff',
          display: 'flex',
          flexDirection: 'column',
          gap: 18,
          position: 'relative',
        }}
      >
        <button
          type="button"
          aria-label={t('locale.close')}
          onClick={close}
          style={{
            position: 'absolute',
            top: 12,
            right: 12,
            width: 40,
            height: 40,
            background: 'transparent',
            border: 'none',
            color: '#fff',
            fontSize: 18,
            fontWeight: 700,
          }}
        >
          ✕
        </button>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, paddingRight: 28 }}>
          <h2 style={{ fontSize: 22, fontWeight: 800, margin: 0 }}>{t('locale.title')}</h2>
          <span style={{ fontSize: 13, color: 'rgba(255,255,255,0.82)', lineHeight: '18px' }}>{t('locale.subtitle')}</span>
        </div>

        <LocaleFields language={language} onLanguageChange={setLanguage} />

        <div style={{ display: 'flex', justifyContent: 'center', gap: 12, marginTop: 6 }}>
          <button type="button" onClick={close} className="eneba-btn-outline" style={{ width: 130, height: 42, fontSize: 14 }}>
            {t('locale.cancel')}
          </button>
          <button type="button" onClick={handleSave} className="eneba-btn-primary" style={{ width: 140, height: 42, fontSize: 14 }}>
            {t('locale.save')}
          </button>
        </div>
      </div>
    </div>
  );
}
