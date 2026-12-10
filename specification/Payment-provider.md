# Payment Provider ToS & Selection Guide — Eneba Marketplace

> **Scope:** Game key & digital goods marketplace (`User`, `Merchant`, `Admin`), locked to **Lithuania / `EUR`**.

---

## 1. Core ToS Blockers (Why Most Providers Ban Key Marketplaces)

1. **Unauthorized Reselling / IP Proof:** Visa/Mastercard and MoRs prohibit selling game/software keys without direct publisher or authorized wholesaler contracts/invoices. Retail arbitrage = **ban**.
2. **Multi-Vendor (`Merchant` Role) Compliance:** Collecting funds for third-party sellers triggers EU **PSD2** (marketplace escrow/payout rules), seller **KYC/KYB**, and **DAC7** tax reporting. Standard single-vendor MoRs forbid multi-vendor marketplaces.
3. **High Chargebacks (`> 0.9%`):** Keys lack physical delivery proof ("friendly fraud" + stolen card testing), causing **120-day fund freezes** or termination.
4. **Closed-Loop Wallets Only:** Buyer store credit (`credit_ledger`) must **never** be withdrawable or transferable, otherwise EU EMI licensing applies.

---

## 2. Hard Rejections (Do Not Use in Production)

- **Lemon Squeezy:** Shutting down permanently on **March 31, 2027** (new sign-ups closed).
- **Paddle / Polar.sh / Creem / Stripe Managed Payments:** Single-entity MoRs; explicitly ban third-party key reselling and multi-vendor marketplaces.
- **Stripe / Stripe Connect & Cardinity (LT):** High suspension/120-day reserve risk on digital keys unless every key has formal publisher distribution proof. *(Use Stripe Test mode **only** for local staging tests).*
- **kevin. (LT):** Onboarding restricted by Bank of Lithuania.

---

## 3. Viable Providers & Free-Tier Breakdown

> **Free Tier Note:** Payment providers make money per transaction—none offer free transaction processing, so **"Free Tier"** here means **€0 monthly subscription / pay-as-you-go** (+ free dev sandbox) vs. fixed monthly fees or minimums.

| Provider | Model | Free / €0 Monthly Tier? | Game Key ToS Fit | Best Role |
| :--- | :--- | :--- | :--- | :--- |
| **Paysera** *(LT)* | EMI + Open Banking (`PIS`) | **Yes (€0/mo Checkout Modern plugin; ~€5/mo LT business account)**. `0%` commission on LT bank payments; cards ~`1.25–1.45% + €0.15`. Free test mode. | **High** if legitimate sourcing + passed onboarding review; multi-vendor needs compliance clearance. | **Primary LT `EUR` Rail (MVP)** |
| **Montonio** *(Baltics)* | Open Banking + Cards | **No free tier** — Starter starts at **€11.99/mo** (+ €0.20/bank txn). Has ComplyPay add-on for EU multi-vendor/DAC7. | **Moderate–High** (strict EU AML/catalog screening). | **LT/Baltic Alternative** |
| **PayOp** | High-Risk PSP + APMs | **Yes (€0/mo subscription; pay-per-txn)**, cards ~`2.4%+`, chargeback fee (~$20), rolling reserve applies. | **High** — explicitly underwrites high-risk gaming, digital goods, Skrill/Paysafecard. | **Day-1 Cards / Paysafecard** |
| **Solidgate** | Digital Card PSP | **No free tier** — custom contracts often carry a **minimum monthly fee**. | **High** — built for high-volume digital goods with 3DS/SCA + cascading, requires clean IP proof. | **Scaling Card Processing** |
| **Xsolla** | Gaming MoR (+ PSP) | **Yes (€0/mo SaaS fee; ~5% rev-share + payment fees)**, minimum payout thresholds apply. | **Strict** — **Model A only** (requires official developer/publisher authorization; bans gray-market P2P). | **Official Publisher Deals** |
| **PayPro Global / FastSpring** | Software MoR | **Yes (€0/mo fixed fee; pay-per-txn)**, minimum payout balance (~$400 on PayPro). | **Strict** — **Model A only** (authorized software/game license distribution). | **Official B2C Storefront** |
| **Nuvei / Emerchantpay / Adyen / Checkout.com** | Enterprise PSP / Acquirer | **No free tier** — custom enterprise contracts, monthly minimums, reserves. | **Strict** — enterprise volume + strict KYC/wholesale contracts required. | **Post-Scale Marketplaces** |

---

## 4. Recommended Stack for Our Architecture

1. **Staging / Dev:** Keep a generic `PaymentProvider` interface in Go (`backend/internal/integration/payment/`) with a `Mock` / `StripeTest` adapter for atomic checkout tests. *(Note: rename `mor_*` columns to `provider_*` in `001_init.sql`.)*
2. **MVP Launch (`Lithuania` / `EUR`):**
   - **Primary (`€0/mo` plugin):** **Paysera Open Banking (PIS)** — Lithuanian bank transfers (`Swedbank`, `SEB`, `Luminor`, `Revolut`) eliminate card chargebacks and cost almost nothing.
   - **Optional Cards / Paysafecard (`€0/mo` base):** **PayOp** (high-risk friendly, accepts digital key stores without enterprise minimums).
   - **Alternative if purely official publisher keys (No 3rd-party sellers):** **Xsolla** or **PayPro Global** (`€0/mo` fixed fee, handles global tax as MoR).

---

## 5. Five Rules to Pass Provider Underwriting

1. **`Merchant` KYC + Invoice Proof:** `Admin` approves sellers (`merchants.kyc_status = 'APPROVED'`) only after checking company registration + wholesale invoices.
2. **EU Withdrawal Waiver:** Require an audited checkbox (`waiver_accepted_at`) waiving the 14-day EU refund right **before** decrypting/revealing a key.
3. **Mandatory 3DS2 / SCA:** Force 3DS on every card payment so stolen-card chargeback liability shifts to the card issuer.
4. **14-Day Seller Escrow:** Credit `merchant_ledger` as `SALE_PENDING` and hold funds for 14 days before SEPA payout to absorb disputes/clawbacks.
5. **Storefront Legal Pages:** Publish real Terms, Refund/Dispute rules, Company info, and Lithuanian VAT (`PVM`) details in the footer before applying.
