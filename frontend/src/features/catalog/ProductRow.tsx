import { useMemo } from 'react';
import { Link } from '@/shared/i18n/router';
import { InfoCircleIcon } from '@/shared/ui/EnebaIcons';
import { ProductCard } from './ProductCard';
import { useProductList } from './useProductList';

const ROW_SIZE = 6;

/** One home-page row: the first six products for an API query, or a skeleton. */
export function ProductRow({ title, query, seeAll, alt }: { title: string; query: string; seeAll: string; alt?: boolean }) {
  const apiQuery = useMemo(() => {
    const p = new URLSearchParams(query);
    p.set('per_page', String(ROW_SIZE));
    return p;
  }, [query]);
  const { state, retry } = useProductList(apiQuery);

  // A row with nothing in it is left out, rather than shown empty.
  if (state.status === 'ready' && state.products.length === 0) return null;

  return (
    <section className={alt ? 'eneba-section eneba-section--alt' : 'eneba-section'} style={alt ? undefined : { paddingTop: 28 }}>
      <div className="eneba-container">
        {state.status === 'loading' ? (
          <>
            <div style={{ marginBottom: 20 }}>
              <div className="eneba-skeleton-bar" />
            </div>
            <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap' }} aria-busy="true">
              {[1, 2, 3, 4, 5, 6].map((i) => (
                <div key={i} className="eneba-skeleton-card" />
              ))}
            </div>
          </>
        ) : (
          <>
            <div className="eneba-section-title-row">
              <h2 className="eneba-section-title" style={{ margin: 0 }}>{title}</h2>
              <InfoCircleIcon size={18} style={{ color: 'var(--color-text-muted)' }} />
            </div>
            {state.status === 'error' ? (
              <div className="eneba-panel" style={{ padding: 28, alignItems: 'flex-start' }}>
                <span style={{ fontSize: 16, fontWeight: 800 }}>We couldn't load these products</span>
                <button type="button" className="eneba-btn-outline" style={{ height: 38, fontSize: 13 }} onClick={retry}>
                  Try again
                </button>
              </div>
            ) : (
              <>
                <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap' }}>
                  {state.products.map((p) => (
                    <ProductCard key={p.id} product={p} />
                  ))}
                </div>
                <div style={{ display: 'flex', justifyContent: 'center', marginTop: 28 }}>
                  <Link to={seeAll} className="eneba-btn-outline">See all</Link>
                </div>
              </>
            )}
          </>
        )}
      </div>
    </section>
  );
}
