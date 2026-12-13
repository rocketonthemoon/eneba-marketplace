# PR B Plan — Frontend Security, Concurrency, Reliability & Infra Hardening

**Branch:** `fix/frontend-security-flows`

## Scope (Option 2 — All Verified High + Medium Findings)
- **Frontend checkout & session state isolation:**
  - Add synchronous in-flight guard (`submittingRef`) + `AbortController` + unmount abort in `CheckoutPage.tsx` and `signal?: AbortSignal` in `checkout/api.ts`.
  - Key `<Outlet key={state.user.id} />` in `RequireAuth.tsx` so switching users never retains stale page state.
  - Clear checkout `sessionStorage` (`eneba_checkout_key_v1`, `eneba_checkout_order_v1`) via `clearCheckoutSession()` in `AuthProvider.tsx` on `signOut` and `endSession`.
  - Reset `cleared.current` per order route `:id` in `ConfirmationPage.tsx`.
- **Frontend pagination, race conditions & multi-tab consistency:**
  - Fix `KeysLibraryPage.tsx` so pages of non-completed orders with `hasMore: true` keep showing `Load more` instead of a dead-end empty state, properly track `more: 'idle' | 'loading' | 'error'`, guard `.then`/`.catch` against aborted controllers, and recover cleanly across `retry()`.
  - Fix `useProductList.ts` `loadMore` missing `AbortController` + `attempt` staleness check on `retry()`.
  - Add sequence tokens to `WishlistProvider.tsx` (`toggle`) and `useChangeLanguage.ts` so rapid toggles / language switches never let out-of-order responses overwrite newer state.
  - Sync `CartProvider.tsx` across tabs via `window` `storage` event listener.
  - Neutralise CSV formula injection (`=`, `+`, `-`, `@`, `\t`, `\r`) in `deferred/WalletPage.tsx`.
  - Guard `/\` protocol-relative paths in `shared/i18n/router.tsx`, `routing.ts`, and `LangGate.tsx` (`AddLang`).
- **Infra, headers & deploy workflow hardening:**
  - Validate `RENDER_DEPLOY_HOOK_API` and `RENDER_DEPLOY_HOOK_WEB` start with `https://` in `.github/workflows/deploy.yml`.
  - Add `Permissions-Policy` and `X-Frame-Options` headers in `frontend/security-headers.conf` and `render.yaml` (`render.yaml` stays static-site compatible on Render).
  - Add `server_tokens off;` in `frontend/nginx.conf`.
  - Add `cap_drop: ["ALL"]` and `security_opt: ["no-new-privileges:true"]` on Compose `backend` and `frontend` services in `compose.yaml`.

## Verification Plan
- `npm run lint`, `npm run build` (`tsc && vite build`), `npm run e2e:typecheck`
- CodeScene `code_health_review` + `pre_commit_code_health_safeguard`
- `Spec Compliance Reviewer` subagent
- Live browser check / screenshots for any changed UI states per `CLAUDE.md §7`
- All GitHub Actions CI checks pass on PR before squash-merge
