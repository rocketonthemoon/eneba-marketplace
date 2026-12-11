# UML — Activity & Sequence Diagrams

**Why this folder exists:** The specs describe each flow in words and tables. These diagrams show the same flows visually so anyone on the team can follow a request end to end — and spot a missing branch before it becomes a bug.

- **Activity diagrams** answer *"what are all the paths, and which decision leads where?"*
- **Sequence diagrams** answer *"who talks to whom, and in what order?"*

All diagrams are [Mermaid](https://mermaid.js.org/) code blocks, so they render directly on GitHub.

> **Source of truth:** [`specification/`](../). These diagrams are derived from it. If a diagram and a spec disagree, the spec wins — fix the diagram.

---

## Scope

Diagrams cover **only the MVP buying flow** defined in [scope.md](../scope.md) and the [user stories](../userstories/README.md): sign in → browse → buy → reveal key, plus buyer account and infrastructure.

| In these diagrams | Not drawn (deferred in scope.md) |
|:--|:--|
| Google sign-in, sessions, guarded routes | MFA, multi-provider linking, login history |
| Catalog browse / search / filter / sort / paginate | Merchant offers, multi-seller pricing |
| Wishlist | Price-drop alerts |
| Cart, checkout, payment webhook, sweeper | Wallet, cashback, gift-card redemption, velocity limits, self-dealing check |
| Key reveal | Disputes, support tickets, chargebacks |
| Profile & language | Avatar upload and R2 presigned uploads (edge cases 8.3, 8.4), security settings |
| Health checks, rate limit, cold start, seed, CI | Merchant portal, admin console, payouts, nightly backup (stretch goal) |

---

## Index

| # | Area | Activity | Sequence | User stories |
|:--|:--|:--|:--|:--|
| 1 | Authentication | [activity/01-auth.md](./activity/01-auth.md) | [sequence/01-auth.md](./sequence/01-auth.md) | US-1.1 – 1.4 |
| 2 | Catalog & search | [activity/02-catalog.md](./activity/02-catalog.md) | [sequence/02-catalog.md](./sequence/02-catalog.md) | US-2.1 – 2.6 |
| 3 | Wishlist | [activity/03-wishlist.md](./activity/03-wishlist.md) | [sequence/03-wishlist.md](./sequence/03-wishlist.md) | US-3.1 – 3.3 |
| 4 | Cart & checkout | [activity/04-cart-checkout.md](./activity/04-cart-checkout.md) | [sequence/04-cart-checkout.md](./sequence/04-cart-checkout.md) | US-4.1 – 4.3 |
| 5 | Payment, fulfillment & expiry | [activity/05-payment-fulfillment.md](./activity/05-payment-fulfillment.md) | [sequence/05-payment-fulfillment.md](./sequence/05-payment-fulfillment.md) | US-4.4 – 4.6 |
| 6 | Orders & key reveal | [activity/06-key-reveal.md](./activity/06-key-reveal.md) | [sequence/06-key-reveal.md](./sequence/06-key-reveal.md) | US-5.1 – 5.3 |
| 7 | Account & settings | [activity/07-account.md](./activity/07-account.md) | [sequence/07-account.md](./sequence/07-account.md) | US-6.1 – 6.3 |
| 8 | Infrastructure | [activity/08-infrastructure.md](./activity/08-infrastructure.md) | [sequence/08-infrastructure.md](./sequence/08-infrastructure.md) | US-7.1 – 7.5 |

---

## Legend

Activity diagram node colors show **who performs the step**:

```mermaid
flowchart LR
    b[Buyer / React SPA]:::buyer
    a[Go API / PostgreSQL]:::api
    e[External: Google, payment provider]:::ext
    x[Error / rejection]:::err

    classDef buyer fill:#dbeafe,stroke:#1d4ed8,color:#0f172a
    classDef api fill:#dcfce7,stroke:#15803d,color:#0f172a
    classDef ext fill:#fef3c7,stroke:#b45309,color:#0f172a
    classDef err fill:#fee2e2,stroke:#b91c1c,color:#0f172a
```

| Shape | Meaning |
|:--|:--|
| Rounded box `([ ])` | Start or end of a flow |
| Rectangle `[ ]` | An action |
| Diamond `{ }` | A decision |

---

## Spec gaps & conflicts found while drawing

Drawing every branch surfaced places where the specs were silent or disagreed. All of them are now settled in the specs, and the diagrams follow the decisions.

| # | Gap | Resolved in |
|:--|:--|:--|
| 1 | Checkout: provider call inside or after `COMMIT` | **After.** Two transactions with a compensating step — [orders.md §1](../orders.md) |
| 2 | Checkout: what the client sends for the price check | Each line sends `unitPriceCents` for comparison only — [orders.md §1](../orders.md) |
| 3 | Sweeper never moved orders to `EXPIRED` | The sweeper expires `PENDING` orders and releases keys in one transaction — [orders.md §4](../orders.md) |
| 4 | No single-order endpoint for the confirmation page | `GET /api/orders/:id` — [api-conventions.md §1](../api-conventions.md) |
| 5 | Missing status codes (replay, username taken, sign-out, wishlist delete) | [api-conventions.md §1–2](../api-conventions.md) |
| 6 | Late webhook with only some replacement keys | All-or-nothing → `NEEDS_FULFILLMENT` — [orders.md §4](../orders.md) |
| 7 | No key ↔ order item link | `digital_keys.order_item_id`; reveal returns `codes[]` — [orders.md §7](../orders.md) |
| 8 | Username uniqueness not in the schema | `UNIQUE (lower(username))` — [ER/database-schema.md §2](../ER/database-schema.md) |
| 9 | Unnamed endpoints (OAuth start, cart price refresh) | `GET /api/auth/google`; `GET /api/products?ids=…` — [api-conventions.md §1](../api-conventions.md), [search.md](../search.md) |
| 10 | Webhook status guard, unknown events, idempotency-key rotation, re-reveal source, `NEEDS_FULFILLMENT` page, cancel return URL | [orders.md §3–7](../orders.md) |
| 11 | Session/CSRF policy, 401 handling for visitors who never signed in | [api-conventions.md §3–6](../api-conventions.md) |

New gaps go in this table with a link to where they are resolved.
