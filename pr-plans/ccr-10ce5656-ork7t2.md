# PR #<number> — Roadmap PR 5, part 1: keyvault (encrypt and hash keys)

**Branch:** `ccr-10ce5656-ork7t2` · **Changelog:** [pr-<number>.html](../changelogs/pr-<number>.html)

## What
Roadmap PR 5 is split in two to keep each review small:
1. **This PR: keyvault and its secrets.**
2. Next: the R2 client and `cmd/seed`.

This PR adds:

- **`internal/keyvault`** (standard library only):
  - `Encrypt(code, keyID, productID)` returns `[1-byte version][12-byte random nonce][AES-256-GCM ciphertext + tag]`. The additional authenticated data (AAD) is `keyID ‖ productID` (ER column notes).
  - `Decrypt` reads the version byte and picks the matching secret. It uses the previous secret for the previous version. A tampered ciphertext, one moved to another key or product, or an unknown version all fail with one error that never echoes data.
  - `Hash(code)` is HMAC-SHA256 with the separate hash secret, so the same code always gives the same hash.
- **`platform/config`** (edge case 6.3: fail fast). These secrets become required:
  - `KEY_ENCRYPTION_SECRET` (base64, 32 bytes).
  - `KEY_ENCRYPTION_VERSION` (1–255).
  - `KEY_HASH_SECRET` (base64, 32 bytes, must differ from the encryption secret).

  `KEY_ENCRYPTION_SECRET_PREVIOUS` is optional. When set, it decrypts version `KEY_ENCRYPTION_VERSION − 1`, so it needs version ≥ 2. No error ever includes a secret.
- `.env.example` gets clearly fake dev secrets. `render.yaml` gets the variables as `sync: false`, and the runbook says how to generate them.
- Specs: `operations.md` §1 says the previous secret's version is the current one minus 1 (the rotation steps already say "the next version number").

## Why
Keys must be encrypted at rest before the first one is stored. The format can't change later without rewriting every key (US-7.3, ER notes, edge case 6.3).

## Choices (made by Claude; the user asked to proceed without waiting)
| Question | Decision |
|:--|:--|
| Split PR 5 | Yes: keyvault now; R2 + seed next |
| Previous secret's version | Current − 1, from the rotation steps in operations.md §1, so no extra variable |
| Re-encryption job | Not built (operations.md: "not in the MVP") |
| Hash input | The exact code as given; no normalisation is in the spec |

## Steps
- [ ] Tests first: round trip, tamper, moved to another key or product, old version with the previous secret, unknown version, the same code gives the same hash, config rules
- [ ] Code, config, env files, specs
- [ ] Checks, reviews, push, PR, changelog, watch, merge

## Approval
- 2026-12-11: standing approval ("Dont wait for me continue prs one by one then commit watch and merge").
- 2026-12-11: added during the work (Claude, within the standing approval). Production refuses key secrets that are one repeated byte, so `.env.example`'s public fake values can't reach production. `operations.md` §1 says so.
