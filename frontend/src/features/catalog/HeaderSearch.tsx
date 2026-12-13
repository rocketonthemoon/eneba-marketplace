import { useEffect, useId, useRef, useState, type FocusEvent, type FormEvent, type KeyboardEvent } from 'react';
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

function nextActiveIndex(current: number, key: string, count: number): number {
  if (count <= 0) return -1;
  if (key === 'ArrowDown') return (current + 1) % count;
  return current <= 0 ? count - 1 : current - 1;
}

/** Header search (US-2.2): debounced autocomplete; Enter opens the store results. */
export function HeaderSearch() {
  const navigate = useNavigate();
  const { t } = useI18n();
  const listboxId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const [focused, setFocused] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [held, setHeld] = useState<Held>({ q: '', suggestions: [] });
  const trimmed = query.trim();

  useEffect(() => {
    setActiveIndex(-1);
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
  const showList = focused && suggestions.length > 0;

  const openSuggestion = (slug: string) => {
    setFocused(false);
    setActiveIndex(-1);
    navigate(`/product/${encodeURIComponent(slug)}`);
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const picked = showList ? suggestions[activeIndex] : undefined;
    if (picked) {
      openSuggestion(picked.slug);
      return;
    }
    setFocused(false);
    setActiveIndex(-1);
    navigate(trimmed ? `/store?q=${encodeURIComponent(trimmed)}` : '/store');
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      setFocused(false);
      setActiveIndex(-1);
      return;
    }
    if (!showList) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => nextActiveIndex(prev, e.key, suggestions.length));
    }
  };

  const handleBlur = (e: FocusEvent<HTMLFormElement>) => {
    const next = e.relatedTarget as Node | null;
    if (next && e.currentTarget.contains(next)) return;
    setFocused(false);
    setActiveIndex(-1);
  };

  return (
    <form role="search" onSubmit={submit} onBlur={handleBlur} style={{ position: 'relative', flex: 1, maxWidth: 550, minWidth: 0 }}>
      <div className={`eneba-search-box ${focused ? 'eneba-search-box--focused' : ''}`} style={{ width: '100%' }}>
        <SearchIcon size={20} style={{ color: 'var(--color-text)' }} />
        <input
          ref={inputRef}
          value={query}
          maxLength={MAX_QUERY}
          role="combobox"
          aria-label={t('search.label')}
          aria-expanded={showList}
          aria-controls={listboxId}
          aria-autocomplete="list"
          aria-activedescendant={showList && activeIndex >= 0 ? `${listboxId}-opt-${activeIndex}` : undefined}
          onFocus={() => setFocused(true)}
          onKeyDown={handleKeyDown}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t('search.placeholder')}
          style={{ flex: 1, minWidth: 0, background: 'transparent', border: 'none', color: 'var(--color-text)', fontFamily: 'var(--font-sans)', fontSize: 'var(--fs-16)', fontWeight: 600 }}
        />
        {query && (
          <button
            type="button"
            aria-label={t('search.clear')}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              setQuery('');
              inputRef.current?.focus();
            }}
            style={{
              background: 'transparent',
              border: 'none',
              color: 'var(--color-text-secondary)',
              fontSize: 16,
              minWidth: 28,
              minHeight: 28,
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            ✕
          </button>
        )}
      </div>

      {showList && (
        <div
          id={listboxId}
          role="listbox"
          data-testid="suggestions"
          style={{ position: 'absolute', top: 59, left: 0, right: 0, backgroundColor: 'var(--color-bg-card)', border: '1px solid var(--color-yellow)', boxShadow: 'var(--shadow-dropdown)', zIndex: 60, display: 'flex', flexDirection: 'column' }}
        >
          {suggestions.map((s, idx) => {
            const highlighted = idx === activeIndex;
            return (
              <button
                key={s.slug}
                id={`${listboxId}-opt-${idx}`}
                type="button"
                role="option"
                aria-selected={highlighted}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => openSuggestion(s.slug)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 12,
                  padding: '10px 14px',
                  backgroundColor: highlighted ? 'var(--color-bg-selected)' : 'transparent',
                  border: 'none',
                  borderBottom: '1px solid var(--color-border-subtle)',
                  color: 'var(--color-text)',
                  textAlign: 'left',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                  <img src={s.coverUrl} alt="" loading="lazy" style={{ width: 32, height: 42, objectFit: 'cover' }} />
                  <span style={{ fontSize: 13, fontWeight: 800, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{s.title}</span>
                </div>
                <span style={{ fontSize: 14, fontWeight: 800, color: 'var(--color-yellow)', flexShrink: 0 }}>{formatCents(s.priceCents)}</span>
              </button>
            );
          })}
          <button type="submit" onMouseDown={(e) => e.preventDefault()} style={{ padding: '10px 14px', backgroundColor: 'var(--color-bg-section-alt)', border: 'none', color: 'var(--color-yellow)', fontSize: 12, fontWeight: 800, textAlign: 'center' }}>
            {t('search.seeAll', { query: trimmed })}
          </button>
        </div>
      )}
    </form>
  );
}
