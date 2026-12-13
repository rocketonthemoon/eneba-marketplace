import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Link, useNavigate } from '@/shared/i18n/router';
import type { MessageKey } from '@/shared/i18n/en';
import { useI18n } from '@/shared/i18n/i18n';
import { pluralForm } from '@/shared/i18n/translate';
import { WishlistHeart } from '@/features/wishlist';
import { ApiError } from '@/shared/api/client';
import { StoreFooterFull } from '@/shared/layout/Footer';
import { StoreHeader } from '@/shared/layout/Header';
import { discountPercent, formatCents } from '@/shared/money/money';
import { useSession } from '@/shared/session/session';
import { useCart } from '@/shared/cart/cart';
import type { ProductDetail } from '@/shared/types';
import { CartIcon, InfoCircleIcon } from '@/shared/ui/EnebaIcons';
import { PageSkeleton } from '@/shared/ui/PageSkeleton';
import { SignInPrompt } from '@/shared/ui/SignInPrompt';
import { getProduct } from './api';
import { genreLabel } from './storeQuery';

type Load = { status: 'loading' } | { status: 'notFound' } | { status: 'error' } | { status: 'ready'; product: ProductDetail };

const TYPE_LABELS: Record<string, MessageKey> = {
  game: 'type.game',
  dlc: 'type.dlc',
  giftcard: 'type.giftcard',
  egift: 'type.egift',
};

function classifyProductError(err: unknown): 'notFound' | 'error' {
  if (err instanceof ApiError) {
    return err.status === 404 || err.status === 400 ? 'notFound' : 'error';
  }
  console.error(err);
  return 'error';
}

function ProductUnavailableSection({ status, onRetry }: { status: 'notFound' | 'error'; onRetry: () => void }) {
  const { lang, t } = useI18n();
  const notFound = status === 'notFound';

  useEffect(() => {
    document.title = t(notFound ? 'title.notFound' : 'title.product');
  }, [notFound, lang, t]);

  return (
    <section className="eneba-section" style={{ paddingTop: 48, paddingBottom: 64 }}>
      <div className="eneba-container">
        <div className="eneba-panel" style={{ alignItems: 'center', textAlign: 'center', padding: 42, gap: 14 }}>
          <h1 style={{ fontSize: 24, fontWeight: 800, margin: 0 }}>
            {t(notFound ? 'product.gone' : 'product.loadFailed')}
          </h1>
          <span style={{ fontSize: 13, color: 'var(--color-text-secondary)' }}>
            {t(notFound ? 'product.goneHint' : 'common.tryLater')}
          </span>
          {notFound ? (
            <Link to="/store" className="eneba-btn-primary" style={{ width: 200, height: 42 }}>
              {t('product.backToStore')}
            </Link>
          ) : (
            <button type="button" className="eneba-btn-primary" style={{ width: 200, height: 42 }} onClick={onRetry}>
              {t('common.tryAgain')}
            </button>
          )}
        </div>
      </div>
    </section>
  );
}

/** /product/:slug (US-2.6). Unknown or deactivated → "no longer available" (edge cases 2.3, 2.5). */
export function ProductDetailPage() {
  const { slug = '' } = useParams();
  const [load, setLoad] = useState<{ slug: string; attempt: number; result: Load }>({ slug, attempt: 0, result: { status: 'loading' } });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    getProduct(slug, controller.signal)
      .then((product) => setLoad({ slug, attempt, result: { status: 'ready', product } }))
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        setLoad({ slug, attempt, result: { status: classifyProductError(err) } });
      });
    return () => controller.abort();
  }, [slug, attempt]);

  // A new slug or retry shows the skeleton until its own answer arrives.
  const result: Load = load.slug === slug && load.attempt === attempt ? load.result : { status: 'loading' };

  if (result.status === 'loading') return <PageSkeleton />;
  return (
    <div className="eneba-page" style={{ minHeight: '100vh' }}>
      <StoreHeader />
      <main id="main-content" tabIndex={-1}>
        {result.status === 'ready' ? (
          <ProductView product={result.product} />
        ) : (
          <ProductUnavailableSection status={result.status} onRetry={() => setAttempt((n) => n + 1)} />
        )}
      </main>
      <StoreFooterFull />
    </div>
  );
}

function Fact({ label, value }: { label: string; value: string | null }) {
  return (
    <div>
      <div style={{ fontSize: 11, color: 'var(--color-text-muted)' }}>{label}</div>
      <strong>{value ?? '—'}</strong>
    </div>
  );
}

function ProductHero({ product }: { product: ProductDetail }) {
  const { lang, t } = useI18n();
  const outOfStock = product.availableCount <= 0;
  const stockLabel = outOfStock
    ? t('card.outOfStock')
    : t(`product.keysAvailable.${pluralForm(lang, product.availableCount)}` as const, { count: product.availableCount });
  const typeKey = TYPE_LABELS[product.productType] ?? 'product.type.digitalKey';

  return (
    <div style={{ display: 'flex', gap: 20, flexWrap: 'wrap' }}>
      <img src={product.coverUrl} alt={product.title} loading="lazy" style={{ width: 210, maxWidth: '100%', height: 290, objectFit: 'cover', flexShrink: 0 }} />
      <div style={{ flex: 1, minWidth: 'min(240px, 100%)', display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
          <span className="eneba-badge-deal">{t(typeKey)}</span>
          <WishlistHeart productId={product.id} title={product.title} layout="detail" />
        </div>
        <h1 style={{ fontSize: 'clamp(22px, 4vw, 26px)', fontWeight: 800, lineHeight: 1.28, margin: 0 }}>{product.title}</h1>
        <span style={{ fontSize: 13, fontWeight: 800, lineHeight: '20px', color: outOfStock ? 'var(--color-danger-bright)' : 'var(--color-lime)' }} data-testid="stock">
          {stockLabel}
        </span>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 12, paddingTop: 8 }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <span style={{ fontSize: 13, fontWeight: 800, color: 'var(--color-teal)' }}>{product.region}</span>
            <span style={{ fontSize: 12, color: 'var(--color-text-secondary)' }}>{t('product.region')}</span>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <span style={{ fontSize: 13, fontWeight: 800 }}>{product.platform}</span>
            <span style={{ fontSize: 12, color: 'var(--color-text-secondary)' }}>{t('product.platform')}</span>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <span style={{ fontSize: 13, fontWeight: 800 }}>{t('product.instant')}</span>
            <span style={{ fontSize: 12, color: 'var(--color-text-secondary)' }}>{t('product.digitalKey')}</span>
          </div>
        </div>
        {product.genres.length > 0 && (
          <div data-testid="genres" style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <span style={{ fontSize: 12, color: 'var(--color-text-secondary)' }}>{t('product.genres')}</span>
            {product.genres.map((g) => (
              <Link
                key={g}
                to={`/store?genre=${encodeURIComponent(g)}`}
                style={{ fontSize: 12, fontWeight: 800, color: '#fff', border: '1px solid var(--color-border-subtle)', padding: '4px 10px', textDecoration: 'none' }}
              >
                {genreLabel(g, t)}
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function ProductDescription({ product }: { product: ProductDetail }) {
  const { t } = useI18n();

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <h2 style={{ fontSize: 22, fontWeight: 800, margin: 0 }}>{t('product.description')}</h2>
      <p style={{ margin: 0, fontSize: 14, lineHeight: '22px', color: 'var(--color-text-secondary)', whiteSpace: 'pre-line' }}>
        {product.description ?? t('product.noDescription')}
      </p>
      <div style={{ display: 'flex', gap: 32, flexWrap: 'wrap', paddingTop: 14, borderTop: '1px solid var(--color-border-subtle)' }}>
        <Fact label={t('product.releaseDate')} value={product.releaseDate} />
        <Fact label={t('product.publisher')} value={product.publisher} />
        <Fact label={t('product.developer')} value={product.developer} />
      </div>
    </div>
  );
}

function ProductActivationSteps({ platform, steps }: { platform: string; steps: string[] }) {
  const { t } = useI18n();
  if (steps.length === 0) return null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <h2 style={{ fontSize: 22, fontWeight: 800, margin: 0 }}>{t('product.activateHeading', { platform })}</h2>
      <ol style={{ margin: 0, padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 10 }}>
        {steps.map((step, i) => (
          <li key={i} style={{ padding: 12, backgroundColor: 'var(--color-bg-section-alt)', border: '1px solid var(--color-border-subtle)', fontSize: 13, color: 'var(--color-text-secondary)' }}>
            <strong style={{ color: 'var(--color-yellow)' }}>{i + 1}.</strong> {step}
          </li>
        ))}
      </ol>
    </div>
  );
}

function ProductPurchaseSidebar({ product, onAdd }: { product: ProductDetail; onAdd: (thenCheckout: boolean) => void }) {
  const { t } = useI18n();
  const outOfStock = product.availableCount <= 0;
  const discount = discountPercent(product.priceCents, product.originalPriceCents);

  return (
    <aside className="eneba-sidebar-col" style={{ width: 350, flexShrink: 0, display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className="eneba-featured-box">
        <div>
          {discount !== null && product.originalPriceCents !== null && (
            <div style={{ display: 'flex', gap: 6, fontSize: 12 }}>
              <span style={{ textDecoration: 'line-through', color: 'var(--color-text-muted)' }}>{formatCents(product.originalPriceCents)}</span>
              <span style={{ color: 'var(--color-lime)', fontWeight: 800 }}>-{discount}%</span>
            </div>
          )}
          <div style={{ fontSize: 30, fontWeight: 800 }} data-testid="price">{formatCents(product.priceCents)}</div>
        </div>
        {outOfStock ? (
          <button type="button" disabled className="eneba-btn-primary" style={{ height: 42 }}>
            {t('card.outOfStock')}
          </button>
        ) : (
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="eneba-btn-primary" style={{ flex: 1, height: 42 }} onClick={() => onAdd(true)}>
              {t('product.buyNow')}
            </button>
            <button
              type="button"
              aria-label={t('card.addToCart')}
              onClick={() => onAdd(false)}
              style={{ width: 46, height: 42, backgroundColor: 'var(--color-bg-card)', border: '1px solid #fff', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
            >
              <CartIcon size={18} />
            </button>
          </div>
        )}
      </div>
      <div className="eneba-panel" style={{ padding: 18 }}>
        <h2 style={{ fontSize: 14, fontWeight: 800, margin: 0 }}>{t('product.safeCheckout')}</h2>
        <span style={{ fontSize: 12, color: 'var(--color-text-secondary)' }}>{t('product.safeCheckoutNote')}</span>
      </div>
    </aside>
  );
}

function ProductView({ product }: { product: ProductDetail }) {
  const navigate = useNavigate();
  const { add: addToCart } = useCart();
  const { state } = useSession();
  const [prompt, setPrompt] = useState(false);
  const { lang, t } = useI18n();

  useEffect(() => {
    document.title = `${product.title} — Eneba`;
  }, [product.title, lang]);

  const add = (thenCheckout: boolean) => {
    if (state.status !== 'signedIn') {
      setPrompt(true);
      return;
    }
    const added = addToCart(product);
    if (thenCheckout && added) navigate('/checkout');
  };

  return (
    <section className="eneba-section" style={{ paddingTop: 24, paddingBottom: 48 }}>
      <div className="eneba-container" style={{ gap: 22 }}>
        <div style={{ display: 'flex', gap: '6px 8px', fontSize: 12, lineHeight: '18px', color: 'var(--color-text-secondary)', flexWrap: 'wrap' }}>
          <Link to="/store" style={{ color: 'var(--color-text-secondary)', textDecoration: 'none' }}>{t('product.store')}</Link>
          <span>›</span>
          <Link to={`/store?platform=${encodeURIComponent(product.platform)}`} style={{ color: 'var(--color-text-secondary)', textDecoration: 'none' }}>{product.platform}</Link>
          <span>›</span>
          <span style={{ color: '#fff', fontWeight: 800 }}>{product.title}</span>
        </div>

        <div style={{ display: 'flex', gap: 24, alignItems: 'flex-start', flexWrap: 'wrap' }}>
          <div style={{ flex: 1, minWidth: 'min(300px, 100%)', display: 'flex', flexDirection: 'column', gap: 22 }}>
            <ProductHero product={product} />

            <div style={{ backgroundColor: 'var(--color-bg-card)', border: '1px solid var(--color-yellow)', padding: '14px 18px', display: 'flex', gap: 12, alignItems: 'center' }}>
              <InfoCircleIcon size={20} style={{ color: 'var(--color-yellow)' }} />
              <span style={{ fontSize: 13, color: 'var(--color-text-secondary)' }}>
                <strong style={{ color: '#fff' }}>{t('product.beforeYouBuy')}</strong> {t('product.activatesOn', { platform: product.platform, region: product.region })}
              </span>
            </div>

            <ProductDescription product={product} />
            <ProductActivationSteps platform={product.platform} steps={product.activationSteps} />
          </div>

          <ProductPurchaseSidebar product={product} onAdd={add} />
        </div>
      </div>
      {prompt && <SignInPrompt title={t('product.signInTitle')} message={t('card.signInMessage')} onClose={() => setPrompt(false)} />}
    </section>
  );
}
