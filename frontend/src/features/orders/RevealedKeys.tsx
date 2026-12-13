import { useEffect, useRef, useState } from 'react';
import { useI18n } from '@/shared/i18n/i18n';
import { groupCode } from './display';
import type { Reveal } from './types';

/** How long the Copy button says "Copied!" (US-5.3). */
const COPIED_MS = 2000;

function selectCodeText(el: HTMLElement | null): void {
  if (!el) return;
  const selection = window.getSelection();
  if (!selection) return;
  const range = document.createRange();
  range.selectNodeContents(el);
  selection.removeAllRanges();
  selection.addRange(range);
}

function KeyCodeRow({ code }: { code: string }) {
  const codeRef = useRef<HTMLSpanElement>(null);
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 10,
        flexWrap: 'wrap',
        border: '1px dashed var(--color-portal-border)',
        backgroundColor: '#F9FAFB',
        padding: '10px 14px',
      }}
    >
      <span
        ref={codeRef}
        data-testid="key-code"
        style={{ fontFamily: 'var(--font-mono, ui-monospace, monospace)', fontSize: 15, fontWeight: 800, letterSpacing: 0.5, color: 'var(--color-portal-text)', wordBreak: 'break-all' }}
      >
        {groupCode(code)}
      </span>
      <CopyButton code={code} onCopyFailed={() => selectCodeText(codeRef.current)} />
    </div>
  );
}

/**
 * The codes of one order line, with a Copy button each and the activation
 * steps alongside (US-5.2, US-5.3, edge case 6.5). The codes live only in
 * this component's props: nothing is stored.
 */
export function RevealedKeys({ reveal }: { reveal: Reveal }) {
  const { t } = useI18n();
  return (
    <div data-testid="revealed-keys" style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 10 }}>
      {reveal.codes.map((code, i) => (
        <KeyCodeRow key={i} code={code} />
      ))}
      {reveal.activationSteps.length > 0 && (
        <div>
          <div style={{ fontSize: 12, fontWeight: 800, color: 'var(--color-portal-text)', marginBottom: 4 }}>{t('orders.howToActivate')}</div>
          <ol style={{ margin: 0, paddingLeft: 20, fontSize: 13, color: 'var(--color-portal-muted)' }}>
            {reveal.activationSteps.map((step, i) => (
              <li key={i}>{step}</li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
}

/** Copies the raw code; says "Copied!" for 2 s (US-5.3). */
function CopyButton({ code, onCopyFailed }: { code: string; onCopyFailed: () => void }) {
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle');
  const { t } = useI18n();
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const copy = async () => {
    let next: 'copied' | 'failed' = 'copied';
    try {
      await navigator.clipboard.writeText(code);
    } catch {
      next = 'failed'; // no clipboard access: select on screen so Ctrl+C works at once
      onCopyFailed();
    }
    setState(next);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setState('idle'), COPIED_MS);
  };

  return (
    <button
      type="button"
      onClick={() => void copy()}
      aria-live="polite"
      style={{ minWidth: 96, height: 36, fontSize: 13, fontWeight: 800, border: 'none', cursor: 'pointer', backgroundColor: state === 'copied' ? '#047857' : '#4618AC', color: '#fff' }}
    >
      {t(state === 'copied' ? 'orders.copied' : state === 'failed' ? 'orders.selectToCopy' : 'orders.copy')}
    </button>
  );
}
