# UML — Activity & Sequence Diagrams

**Why this folder exists:** The specs describe each flow in words and tables. These diagrams show the same flows visually so anyone on the team can follow a request end to end — and spot a missing branch before it becomes a bug.

- **Activity diagrams** answer *"what are all the paths, and which decision leads where?"*
- **Sequence diagrams** answer *"who talks to whom, and in what order?"*

All diagrams are [Mermaid](https://mermaid.js.org/) code blocks, so they render directly on GitHub.

> **Source of truth:** [`specification/`](../specification/). These diagrams are derived from it. If a diagram and a spec disagree, the spec wins — fix the diagram.

---

## Scope

Diagrams cover **only the MVP buying flow** defined in [scope.md](../specification/scope.md) and the [user stories](../specification/userstories/README.md): sign in → browse → buy → reveal key, plus buyer account and infrastructure.

| In these diagrams | Not drawn (deferred in scope.md) |
|:--|:--|
| Google sign-in, sessions, guarded routes | MFA, multi-provider linking, login history |
| Catalog browse / search / filter / sort / paginate | Merchant offers, multi-seller pricing |
| Wishlist | Price-drop alerts |
| Cart, checkout, payment webhook, sweeper | Wallet, cashback, gift-card redemption, velocity limits, self-dealing check |
| Key reveal | Disputes, support tickets, chargebacks |
| Profile & language | Avatar upload and R2 presigned uploads (edge cases 8.3, 8.4), security settings |
| Health checks, rate limit, cold start, seed, CI | Merchant portal, admin console, payouts, nightly backup |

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

Drawing every branch surfaced a few places where the specs are silent or disagree. The diagrams make the choice noted below. **Confirm or correct these in `specification/`.**

| # | Where | Issue | What the diagrams do |
|:--|:--|:--|:--|
| 1 | Checkout: provider call vs `COMMIT` | `event-sourcing.md §3` draws `COMMIT` **before** creating the payment session. `edge-cases.md 5.12` and US-4.3 say a provider timeout rolls back and the keys are never reserved, which only works if the call happens **inside** the transaction. | Follow `edge-cases.md`: provider call inside the transaction. **Open risks:** a webhook that arrives before `COMMIT` can't find the order yet, and a failed `COMMIT` after the provider session exists leaves an orphan session. |
| 2 | Checkout: price check | US-4.3 says the backend *ignores* client-sent prices. `edge-cases.md 4.5` says return `409 PRICE_CHANGED` if the DB price differs from *what the frontend sent* — so the client must send something to compare. | Show the `409 PRICE_CHANGED` branch. `total_cents` is always computed from DB prices. The request payload format is left open. |
| 3 | Sweeper and order status | The sweeper releases keys, but no spec says it moves the **order** to `EXPIRED`. US-4.5 and US-4.6 still expect abandoned orders to show as "Expired". | Only the failure webhook is drawn moving an order to `EXPIRED`. How an abandoned order gets there is left open. Orders never leave `EXPIRED`. |
| 4 | Confirmation page endpoint | US-4.6 says the frontend "checks the order status", but no single-order endpoint is listed (only `GET /api/orders`). | Shown as a generic "check order status" call. |
| 5 | Status codes | No status code is given for: idempotent checkout replay, a taken username, sign-out, or wishlist delete. | No code drawn. Only the behavior is shown. |
| 6 | Late webhook, partial replacement | `edge-cases.md 5.5` covers "replacements available" and "none available", but not "some available". | Treated as all-or-nothing: if not enough keys, the order becomes `NEEDS_FULFILLMENT`. |
| 7 | Key ↔ order item link | Reveal is per order item (US-5.2), but `digital_keys` has only `reserved_order_id`, with no `order_item_id`. An item with quantity above 1 maps to several keys. | Drawn as "the key for the order item". Decide on the link column. |
| 8 | Username uniqueness | US-6.2 and edge 7.1 require unique usernames, but the schema marks only `email` as unique. | Drawn as a server-side uniqueness check. Add `UNIQUE (username)` to the schema? |
| 9 | Unnamed endpoints | No route is named for starting Google OAuth, or for refreshing cart prices by product ID. | Labeled "path / endpoint not specified". |
