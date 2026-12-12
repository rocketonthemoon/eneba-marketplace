import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from '@/shared/i18n/router';
import { useI18n } from '@/shared/i18n/i18n';
import { formatCents } from '@/shared/money/money';
import { SearchIcon } from '@/shared/ui/EnebaIcons';
import { autocomplete, type Suggestion } from './api';
import { MAX_QUERY } from './storeQuery';

const DEBOUNCE_MS = 250;
const MIN_CHARS = 2;

interface Held {
  q: string;
  suggestions: Suggestion[];
}

/** Header search (US-2.2): debounced autocomplete; Enter opens the store results. */
export function HeaderSearch() {
  const navigate = useNavigate();
  const { t } = useI18n();
  const [query, setQuery] = useState('');
  const [focused, setFocused] = useState(false);
  const [held, setHeld] = useState<Held>({ q: '', suggestions: [] });
  const trimmed = query.trim();

  useEffect(() => {
    if (trimmed.length < MIN_CHARS) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      autocomplete(trimmed, controller.signal)
        .then((suggestions) => setHeld({ q: trimmed, suggestions }))
        .catch(() => {
          // A failed suggestion list is not worth an error: Enter still searches.
          if (!controller.signal.aborted) setHeld({ q: trimmed, suggestions: [] });
        });
    }, DEBOUNCE_MS);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [trimmed]);

  // Only suggestions for what is typed now; stale ones are never shown.
  const suggestions = held.q === trimmed && trimmed.length >= MIN_CHARS ? held.suggestions : [];

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setFocused(false);
    navigate(trimmed ? `/store?q=${encodeURIComponent(trimmed)}` : '/store');
  };

  return (
    <form role="search" onSubmit={submit} style={{ position: 'relative', flex: 1, maxWidth: 550 }}>
      <div className={`eneba-search-box ${focused ? 'eneba-search-box--focused' : ''}`} style={{ width: '100%' }}>
        <SearchIcon size={20} style={{ color: 'var(--color-text)' }} />
        <input
          value={query}
          maxLength={MAX_QUERY}
          aria-label={t('search.label')}
          onFocus={() => setFocused(true)}
          onBlur={() => window.setTimeout(() => setFocused(false), 180)}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t('search.placeholder')}
          style={{ flex: 1, background: 'transparent', border: 'none', outline: 'none', color: 'var(--color-text)', fontFamily: 'var(--font-sans)', fontSize: 'var(--fs-16)', fontWeight: 600 }}
        />
        {query && (
          <button type="button" aria-label={t('search.clear')} onClick={() => setQuery('')} style={{ background: 'transparent', border: 'none', color: 'var(--color-text-muted)', fontSize: 16 }}>
            ✕
          </button>
        )}
      </div>

      {focused && suggestions.length > 0 && (
        <div
          data-testid="suggestions"
          style={{ position: 'absolute', top: 59, left: 0, right: 0, backgroundColor: 'var(--color-bg-card)', border: '1px solid var(--color-yellow)', boxShadow: 'var(--shadow-dropdown)', zIndex: 60, display: 'flex', flexDirection: 'column' }}
        >
          {suggestions.map((s) => (
            <button
              key={s.slug}
              type="button"
              onMouseDown={() => {
                setFocused(false);
                navigate(`/product/${encodeURIComponent(s.slug)}`);
              }}
              style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: '10px 14px', backgroundColor: 'transparent', border: 'none', borderBottom: '1px solid var(--color-border-subtle)', color: 'var(--color-text)', textAlign: 'left' }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                <img src={s.coverUrl} alt="" loading="lazy" style={{ width: 32, height: 42, objectFit: 'cover' }} />
                <span style={{ fontSize: 13, fontWeight: 800, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{s.title}</span>
              </div>
              <span style={{ fontSize: 14, fontWeight: 800, color: 'var(--color-yellow)', flexShrink: 0 }}>{formatCents(s.priceCents)}</span>
            </button>
          ))}
          <button type="submit" style={{ padding: '10px 14px', backgroundColor: 'var(--color-bg-section-alt)', border: 'none', color: 'var(--color-yellow)', fontSize: 12, fontWeight: 800, textAlign: 'center' }}>
            See all results for “{trimmed}” →
          </button>
        </div>
      )}
    </form>
  );
}
