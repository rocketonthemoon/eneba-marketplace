# Payment Provider — Selection Guide & Terms of Service

> Digital game-key marketplaces face unique payment challenges. This doc explains **why most providers reject us**, which ones don't, and how to pass their underwriting.

---

## 1. Why Most Providers Ban Key Marketplaces

Before evaluating providers, you need to understand four blockers that eliminate most options upfront.

- **Unauthorized reselling.** Visa/Mastercard rules prohibit selling game keys without a direct publisher contract or authorized wholesaler invoice. Retail arbitrage (buying cheap keys and reselling) = instant ban.
- **Multi-vendor compliance.** Collecting money on behalf of third-party sellers (`Merchant` role) triggers EU PSD2 rules — marketplace escrow, seller KYC/KYB, and DAC7 tax reporting. Single-vendor providers don't support this.
- **High chargebacks.** Digital keys have no physical delivery proof. "Friendly fraud" and stolen-card testing push chargeback rates above the 0.9% threshold, leading to 120-day fund freezes or account termination.
- **Wallet regulations.** Our buyer store credit (`credit_ledger`) must stay **closed-loop** — no withdrawals, no transfers. Otherwise we'd need an EU Electronic Money Institution license.

---

## 2. Providers That Won't Work (Hard Rejections)

Don't waste time evaluating these — they're ruled out for concrete reasons.

| Provider | Why It's Out |
| :--- | :--- |
| **Lemon Squeezy** | Shutting down permanently on March 31, 2027. New sign-ups already closed. |
| **Paddle / Polar.sh / Creem** | Single-entity Merchant-of-Record models. They explicitly ban third-party key reselling and multi-vendor marketplaces. |
| **Stripe Connect** | High suspension risk on digital keys without formal publisher distribution proof. 120-day rolling reserve likely. |
| **Cardinity (LT)** | Same risk profile as Stripe for digital goods. |
| **kevin. (LT)** | Onboarding restricted by Bank of Lithuania — can't get approved. |

> **Stripe Test Mode** is fine for local dev/staging — just don't plan to go live with it.

---

## 3. Viable Providers

These providers either explicitly support digital goods or have terms compatible with our model. "Free Tier" here means **€0 monthly fee / pay-per-transaction** — no provider processes transactions for free.

| Provider | Monthly Cost | Transaction Fees | Game Key Fit | Best Use |
| :--- | :--- | :--- | :--- | :--- |
| **Paysera** (LT) | €0 (checkout plugin) ~€5/mo business account | 0% on LT bank transfers; ~1.3% + €0.15 on cards | **High** — if sourcing is legitimate and onboarding passes | **Primary LT/EUR rail for launch** |
| **PayOp** | €0 | ~2.4%+ on cards; ~$20 chargeback fee; rolling reserve | **High** — explicitly underwrites gaming and digital goods | **Day-1 cards + Paysafecard** |
| **Montonio** (Baltics) | From €11.99/mo | €0.20/bank transaction | **Moderate–High** — strict AML screening; has ComplyPay for multi-vendor | **Baltic alternative** |
| **Solidgate** | Custom (minimum monthly fee) | Custom | **High** — built for high-volume digital goods with 3DS cascading | **Scaling card processing** |
| **Xsolla** | €0 (5% revenue share + payment fees) | Included in rev-share | **Strict** — only authorized publisher/developer keys (no gray market) | **Official publisher deals only** |
| **PayPro Global / FastSpring** | €0 (pay-per-txn) | Per-transaction; ~$400 minimum payout (PayPro) | **Strict** — authorized software distribution only | **Official B2C storefront** |
| **Nuvei / Adyen / Checkout.com** | Enterprise contracts with minimums | Custom | **Strict** — requires enterprise volume + wholesale contracts | **Post-scale only** |

---

## 4. Recommended Stack

### For development and staging

Use a generic `PaymentProvider` Go interface (`backend/internal/payment/`) with two adapters:

| Adapter | Used for |
| :--- | :--- |
| **`StripeTest`** | The MVP's real redirect + webhook flow (Stripe Test mode) |
| **`Mock`** | Automated tests and local development without network access |

Select one with `PAYMENT_PROVIDER` ([operations.md](./operations.md)).

#### The dev mock payment page

**Why:** with the `Mock` adapter there is no hosted payment page, so a buyer could not finish a purchase in the browser during local development.

| | |
|:--|:--|
| Where | `GET /api/dev/mock-checkout/{sessionId}`. The mock checkout URL points here (`FRONTEND_ORIGIN/api/dev/mock-checkout/{sessionId}`) |
| When | Only with `PAYMENT_PROVIDER=mock`, which config refuses in production. With `stripe` the routes don't exist |
| Who | Signed in, and the session must belong to one of the caller's orders. Otherwise `404 ORDER_NOT_FOUND` |
| **Pay** (`POST …/pay`) | Marks the mock session paid, sends the signed `checkout.session.completed` event through our own webhook handler (in-process, same signature check), then `303` to `/orders/:id/confirmation`. A session that is no longer open just redirects |
| **Cancel** (`POST …/cancel`) | `303` to `/orders/:id/confirmation?cancelled=1`. The order stays `PENDING` until the sweeper expires it, as with a real provider |

The page is plain HTML with two forms and no script. It shows the order number and the total.

**Example:** the buyer clicks "Pay now", lands on `/api/dev/mock-checkout/cs_mock_1`, clicks **Pay €39.98**, and the confirmation page shows "Payment successful".

Order columns use provider-neutral names (`provider`, `provider_checkout_id`, `provider_payment_id`), so switching providers needs no schema change.

### For a real launch (after the MVP, Lithuania / EUR)

- **Primary:** **Paysera Open Banking (PIS)** — Lithuanian bank transfers (Swedbank, SEB, Luminor, Revolut) cost almost nothing and eliminate card chargebacks entirely.
- **Optional cards:** **PayOp** — high-risk friendly, accepts digital key stores, no enterprise minimums.
- **If selling only official publisher keys:** **Xsolla** or **PayPro Global** handle global tax as MoR with €0 monthly fee.

```mermaid
flowchart LR
    Buyer -->|"LT bank transfer (€0 fee)"| Paysera
    Buyer -->|"Card / Paysafecard"| PayOp
    Paysera -->|"Webhook (HMAC)"| GoAPI["Go Backend"]
    PayOp -->|"Webhook (HMAC)"| GoAPI
    GoAPI -->|"Fulfill order"| DB["PostgreSQL"]
```

---

## 5. Five Rules to Pass Provider Underwriting

Providers will audit your platform before approving you. Here's what they check and what to have ready.

1. **Seller KYC + invoice proof.** `Admin` approves merchants only after verifying company registration and wholesale invoices. No invoice = no listing.

2. **EU withdrawal waiver.** Buyers must check a box waiving the 14-day EU refund right **before** we decrypt and reveal a key. Store `waiver_accepted_at` on the order.

3. **Mandatory 3DS2 on every card payment.** This shifts stolen-card chargeback liability to the card issuer instead of us.

4. **14-day seller escrow.** Credit `merchant_ledger` as `SALE_PENDING` and hold funds for 14 days before SEPA payout. This absorbs disputes and clawbacks.

5. **Legal pages on the storefront.** Publish Terms of Service, Refund/Dispute policy, Company info, and Lithuanian VAT (PVM) details in the footer — providers check for these before approving your application.
