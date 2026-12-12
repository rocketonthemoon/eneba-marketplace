# User Stories — Buyer Account & Settings

Stories covering profile management and preferences.

---

## US-6.1: View my account overview

**As a** signed-in buyer,
**I want to** see my account overview page,
**so that** I can see my profile information at a glance.

### Acceptance Criteria

- [ ] The `/account` page loads `GET /api/account` and shows: avatar (`avatar_url` from Google), full name, username (or "Set a username" if empty), email (read-only, from Google), and account creation date.
- [ ] A link to `/settings` is visible for editing details.
- [ ] A link to `/orders` is visible for quick access to purchase history.

**Note:** the page also keeps the prototype's wallet balance card. The wallet is out of the MVP, so the card is view-only behind `MaintenanceZone` ([project-structure.md §4](../project-structure.md)).

---

## US-6.2: Edit my profile

**As a** signed-in buyer,
**I want to** update my display name and username,
**so that** my profile reflects what I want others to see.

### Acceptance Criteria

- [ ] The `/settings?tab=details` page shows editable fields for full name and username, sent as `fullName` and `username` ([api-contracts.md](../api-contracts.md)).
- [ ] Changes are saved via `PATCH /api/account` and confirmed with a success toast.
- [ ] `username` must be unique, ignoring case (`UNIQUE (lower(username))`). If taken → `409 USERNAME_TAKEN` and the inline error "Username already taken".
- [ ] Input is sanitized server-side to prevent XSS (no HTML tags allowed in name fields).
- [ ] `email` is displayed but not editable (it comes from Google).

---

## US-6.3: Change my interface language

**As a** buyer who prefers Lithuanian,
**I want to** switch the interface language to Lithuanian,
**so that** I can navigate the site in my native language.

### Acceptance Criteria

- [ ] A language selector is accessible from the header or `/settings`.
- [ ] Options: English, Lithuanian.
- [ ] Selecting a language calls `PATCH /api/account` with `{ "language": "lt" }` (or `"en"`) to persist `users.language`.
- [ ] The UI updates immediately without a full page reload.
- [ ] The preference persists across sessions (stored in the database, not just a cookie).
- [ ] API error codes (not messages) are returned — the frontend maps codes to localized strings.

### The language is in the URL

**Why:** a link someone shares opens in the language they saw, and search engines can tell the two versions apart.

- Every page lives under `/en/…` or `/lt/…`. Example: `/lt/store?type=game` is the store in Lithuanian.
- Switching language swaps the prefix in place (`/en/cart` → `/lt/cart`), with no reload, then saves the choice with `PATCH /api/account` when signed in.
- A path with no prefix (an old bookmark, the Google sign-in return, the payment page's return) gets one: the account's language if signed in, else the last language used in this browser, else English.
- Signed out, the choice is kept in this browser only. After sign-in, a page without a prefix opens in the account's language.
- If saving to the account fails, the page keeps the new language and a toast says it wasn't saved to the account.
- An unknown prefix is not a language: `/fr/store` becomes `/en/fr/store`, which shows the home page like any unknown path.
- Product titles, descriptions and activation steps are catalog data in one language and are not translated. If that is needed later, the scalable path is a translation table per product and language with an English fallback (a schema change).

| URL | Shows |
|:--|:--|
| `/en/orders` | Orders in English |
| `/lt/orders` | Orders in Lithuanian |
| `/orders` | Redirects to `/en/orders` or `/lt/orders` as above |
