import { Link } from '@/shared/i18n/router';
import { useApp } from '../state/AppContext';
import { useI18n } from '../i18n/i18n';
import { EnebaMark } from '../ui/EnebaIcons';

export function StoreFooterFull() {
  const { setLocaleModalOpen } = useApp();
  const { lang, t } = useI18n();
  const language = t(lang === 'lt' ? 'language.lt' : 'language.en');

  return (
    <footer style={{ width: '100%', display: 'flex', flexDirection: 'column', marginTop: 'auto' }}>
      {/* Payment Methods Strip */}
      <div
        style={{
          width: '100%',
          backgroundColor: 'var(--color-bg-white)',
          padding: '12px 20px',
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '24px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <EnebaMark size={18} />
          <span style={{ fontSize: 13, fontWeight: 800, color: 'var(--color-text-dark)' }}>{t('footer.wallet')}</span>
        </div>
        <span style={{ fontSize: 14, fontWeight: 800, color: '#635BFF' }}>Stripe</span>
        <span style={{ fontSize: 14, fontWeight: 800, color: '#1434CB' }}>VISA</span>
        <span style={{ fontSize: 12, fontWeight: 800, color: '#EB001B' }}>Mastercard</span>
        <span style={{ fontSize: 13, fontWeight: 800, color: '#000' }}>Apple Pay</span>
        <span style={{ fontSize: 13, fontWeight: 800, color: '#000' }}>G Pay</span>
      </div>

      {/* Main Indigo Footer Body — Necessary Working Links Only */}
      <div className="eneba-footer" style={{ paddingLeft: 20, paddingRight: 20 }}>
        <div className="eneba-container" style={{ gap: 'var(--space-12)' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 'var(--space-12)' }}>
            <div style={{ display: 'flex', flexDirection: 'column', minWidth: 150 }}>
              <h2 className="eneba-footer-heading" style={{ marginTop: 0 }}>{t('footer.marketplace')}</h2>
              <Link to="/" className="eneba-footer-link">{t('footer.home')}</Link>
              <Link to="/store" className="eneba-footer-link">{t('footer.allProducts')}</Link>
              <Link to="/store?type=game" className="eneba-footer-link">{t('footer.games')}</Link>
              <Link to="/store?type=giftcard" className="eneba-footer-link">{t('footer.giftCards')}</Link>
              <Link to="/wishlist" className="eneba-footer-link">{t('footer.wishlist')}</Link>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', minWidth: 150 }}>
              <h2 className="eneba-footer-heading" style={{ marginTop: 0 }}>{t('footer.myAccount')}</h2>
              <Link to="/account" className="eneba-footer-link">{t('footer.accountOverview')}</Link>
              <Link to="/wallet" className="eneba-footer-link">{t('footer.walletCashback')}</Link>
              <Link to="/orders" className="eneba-footer-link">{t('portal.orders')}</Link>
              <Link to="/keys" className="eneba-footer-link">{t('portal.keys')}</Link>
              <Link to="/enebium" className="eneba-footer-link">{t('footer.enebium')}</Link>
              <Link to="/settings" className="eneba-footer-link">{t('footer.settings2fa')}</Link>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', minWidth: 150 }}>
              <h2 className="eneba-footer-heading" style={{ marginTop: 0 }}>{t('footer.checkoutAccess')}</h2>
              <Link to="/cart" className="eneba-footer-link">{t('footer.cart')}</Link>
              <Link to="/checkout" className="eneba-footer-link">{t('footer.checkout')}</Link>
              <Link to="/login" className="eneba-footer-link">{t('footer.signIn')}</Link>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'flex-start', alignItems: 'flex-start', gap: 12 }}>
              <h2 className="eneba-footer-heading" style={{ marginTop: 0, marginBottom: 0 }}>{t('footer.regionCurrency')}</h2>
              <button
                type="button"
                onClick={() => setLocaleModalOpen(true)}
                style={{
                  height: 40,
                  padding: '0 16px',
                  border: '1px solid #fff',
                  backgroundColor: 'transparent',
                  color: '#fff',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 8,
                  fontSize: 12,
                  fontWeight: 800,
                }}
              >
                <img src="/assets/0d979506.svg" alt="" aria-hidden="true" style={{ width: 16, height: 12, borderRadius: 999, objectFit: 'cover' }} />
                <span>{t('footer.locale', { language })}</span>
              </button>
            </div>
          </div>

          <div style={{ borderTop: '1px solid var(--color-border-subtle)', paddingTop: 16, fontSize: 11, color: 'var(--color-text-muted)', lineHeight: '17px' }}>
            {t('footer.copyright', { year: new Date().getFullYear() })}
          </div>
        </div>
      </div>
    </footer>
  );
}
