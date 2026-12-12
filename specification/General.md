# General Overview & Constraints

This document defines the foundational technology choices and hard constraints for the Eneba Marketplace. Every other spec builds on these decisions — read this first.

---

## Why These Choices Matter

We're building a digital goods marketplace on **free-tier infrastructure** for an internship MVP. Every technology pick balances cost (zero), simplicity, and the ability to scale later without a full rewrite.

---

## Tech Stack

| Layer | Technology | Why This Choice |
| :--- | :--- | :--- |
| **Frontend** | React + TypeScript (Vite SPA) | Fast dev cycle, type safety, deployed as a static site on Render Free |
| **Backend** | Go | Low memory footprint fits Render's 512 MB free tier; compiles to a single binary |
| **Auth** | `golang.org/x/oauth2` (Google sign-in) | Small official library with built-in PKCE; no custom password storage. Chosen over `goth`, which has no PKCE, nonce or `email_verified` check for Google ([api-conventions.md §4](./api-conventions.md)) |
| **Database** | PostgreSQL (Render Free) | Reliable, supports row-level locking for atomic key reservation |
| **Caching** | Deferred (`go-redis` later) | Not needed at MVP traffic levels — query Postgres directly |
| **Storage** | Cloudflare R2 (Free Tier) | 10 GB free, zero egress fees — ideal for product images and backups |
| **Payments** | Stripe Test mode (MVP) | Real checkout flow for demos without production regulatory hurdles |

> **Note on payments:** Production use requires a provider that permits digital key reselling (see [Payment-provider.md](./Payment-provider.md)). Stripe Test is for development only.

---

## App Roles

There are three roles. Every new sign-in starts as a **User** — no exceptions.

- **User (Buyer)** — Browses, purchases, and reveals digital keys.
- **Merchant (Seller)** — Lists offers and uploads keys. Requires Admin approval after KYC review. *(Deferred — not in the MVP.)*
- **Admin (Operator)** — Manages the catalog, approves merchants, resolves disputes. Created only via database seeds — never through the public API. *(Deferred — not in the MVP.)*

---

## Hard Constraints

These rules apply everywhere in the codebase:

- **Single region:** Lithuania only.
- **Single currency:** EUR, stored as **integer cents** (`int64`). Never use floats for money.
- **Two UI languages:** English and Lithuanian.
- **No secrets in code:** All keys, tokens, and connection strings live in environment variables.

---

## Open TODOs

- [ ] Define a caching strategy (when traffic justifies `go-redis`)
- [x] Set up CI pipeline (GitHub Actions) — see [ci.md](./ci.md)
- [x] Create `AGENTS.md` for autonomous coding guidelines
- [x] Finalize atomic payment & idempotency strategy — see [orders.md](./orders.md)
