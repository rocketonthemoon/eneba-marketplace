import { useEffect, useState } from 'react';
import { useApp } from '../../context/AppContext';

export function LocaleModal() {
  const { user, localeModalOpen, setLocaleModalOpen, updateUserProfile, triggerBriefReload } = useApp();
  const [language, setLanguage] = useState<'English' | 'Lithuanian'>(
    user.language === 'Lithuanian' ? 'Lithuanian' : 'English'
  );
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (localeModalOpen) {
      setLanguage(user.language === 'Lithuanian' ? 'Lithuanian' : 'English');
      setSaving(false);
    }
  }, [localeModalOpen, user.language]);

  if (!localeModalOpen) return null;

  const isLt = language === 'Lithuanian';

  const handleSave = () => {
    if (saving) return;
    setSaving(true);
    window.setTimeout(() => {
      updateUserProfile({
        country: 'Lithuania',
        currency: 'EUR',
        language,
      });
      setSaving(false);
      setLocaleModalOpen(false);
      triggerBriefReload();
    }, 450);
  };

  return (
    <div
      onClick={() => !saving && setLocaleModalOpen(false)}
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
        role="dialog"
        aria-label="Region, Language and Currency"
        onClick={(e) => e.stopPropagation()}
        style={{
          width: 440,
          maxWidth: '100%',
          backgroundColor: '#4618AC',
          border: '1px solid rgba(255,255,255,0.14)',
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
          aria-label="Close selector"
          disabled={saving}
          onClick={() => setLocaleModalOpen(false)}
          style={{
            position: 'absolute',
            top: 16,
            right: 16,
            width: 32,
            height: 32,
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
          <h2 style={{ fontSize: 22, fontWeight: 800, margin: 0 }}>
            {isLt ? 'Atnaujink nustatymus' : 'Update your settings'}
          </h2>
          <span style={{ fontSize: 13, color: 'rgba(255,255,255,0.82)', lineHeight: '18px' }}>
            {isLt
              ? 'Nustatyk pageidaujamą regioną, kalbą ir valiutą.'
              : 'Set your preferred region, language and currency.'}
          </span>
        </div>

        {/* Region (Single: Lithuania) */}
        <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 12, fontWeight: 800 }}>
          {isLt ? 'Regionas' : 'Region'}
          <div
            style={{
              height: 44,
              padding: '0 14px',
              backgroundColor: 'rgba(20, 8, 56, 0.52)',
              border: '1px solid rgba(255,255,255,0.28)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              fontSize: 14,
              fontWeight: 600,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <img src="/assets/0d979506.svg" alt="Lithuania" style={{ width: 20, height: 14, borderRadius: 2, objectFit: 'cover' }} />
              <span>{isLt ? 'Lietuva' : 'Lithuania'}</span>
            </div>
            <span style={{ fontSize: 11, color: 'rgba(255,255,255,0.65)' }}>▾</span>
          </div>
        </label>

        {/* Language (English or Lithuanian) */}
        <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 12, fontWeight: 800 }}>
          {isLt ? 'Kalba' : 'Language'}
          <select
            aria-label="Language"
            value={language}
            disabled={saving}
            onChange={(e) => setLanguage(e.target.value === 'Lithuanian' ? 'Lithuanian' : 'English')}
            style={{
              height: 44,
              padding: '0 12px',
              backgroundColor: 'rgba(20, 8, 56, 0.52)',
              border: '1px solid rgba(255,255,255,0.28)',
              color: '#fff',
              fontSize: 14,
              fontWeight: 600,
              outline: 'none',
            }}
          >
            <option value="English" style={{ backgroundColor: '#290e67', color: '#fff' }}>English</option>
            <option value="Lithuanian" style={{ backgroundColor: '#290e67', color: '#fff' }}>Lithuanian</option>
          </select>
        </label>

        {/* Currency (Single: EUR) */}
        <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 12, fontWeight: 800 }}>
          {isLt ? 'Valiuta' : 'Currency'}
          <select
            aria-label="Currency"
            value="EUR"
            disabled
            style={{
              height: 44,
              padding: '0 12px',
              backgroundColor: 'rgba(20, 8, 56, 0.52)',
              border: '1px solid rgba(255,255,255,0.28)',
              color: '#fff',
              fontSize: 14,
              fontWeight: 600,
              outline: 'none',
            }}
          >
            <option value="EUR">{isLt ? 'Euras (€)' : 'Euro (€)'}</option>
          </select>
        </label>

        {/* Bottom Buttons (Cancel + Save with in-button dark spinner while saving) */}
        <div style={{ display: 'flex', justifyContent: 'center', gap: 12, marginTop: 6 }}>
          <button
            type="button"
            disabled={saving}
            onClick={() => setLocaleModalOpen(false)}
            className="eneba-btn-outline"
            style={{ width: 130, height: 42, fontSize: 14 }}
          >
            {isLt ? 'Atšaukti' : 'Cancel'}
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            className="eneba-btn-primary"
            style={{
              width: 140,
              height: 42,
              fontSize: 14,
              gap: 8,
              backgroundColor: saving ? '#c7a742' : 'var(--color-yellow)',
            }}
          >
            {saving && <span className="eneba-spinner eneba-spinner--sm eneba-spinner--dark" />}
            <span>{isLt ? 'Išsaugoti' : 'Save'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
