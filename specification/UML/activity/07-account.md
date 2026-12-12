# Activity Diagrams — Buyer Account & Settings

**Why this matters:** The account is small in the MVP (profile and language), but it accepts free text from users, so it needs validation and XSS-safe handling.

**Sources:** [06-account.md](../../userstories/06-account.md) · [edge-cases.md §7](../../edge-cases.md)

---

## 1. Account overview (US-6.1)

```mermaid
flowchart TD
    start([Buyer opens /account])
    me[GET /api/account]
    show[Show Google avatar, full name, username,<br/>read-only email, account creation date]
    links([Links to /settings and /orders])

    start --> me --> show --> links

    classDef buyer fill:#dbeafe,stroke:#1d4ed8,color:#0f172a
    class start,me,show,links buyer
```

---

## 2. Edit profile (US-6.2)

```mermaid
flowchart TD
    start([Buyer edits full_name / username<br/>on /settings?tab=details])
    save[PATCH /api/account]
    sanitize[Sanitize input server-side<br/>no HTML / script tags]
    unique{UPDATE users hits the unique<br/>index on lower username?}
    taken([409 USERNAME_TAKEN →<br/>inline 'Username already taken'])
    update[Row updated]
    toast([Success toast])

    start --> save --> sanitize --> unique
    unique -- Yes, constraint error --> taken
    unique -- No --> update --> toast

    classDef buyer fill:#dbeafe,stroke:#1d4ed8,color:#0f172a
    classDef api fill:#dcfce7,stroke:#15803d,color:#0f172a
    classDef err fill:#fee2e2,stroke:#b91c1c,color:#0f172a
    class start,save,toast buyer
    class sanitize,unique,update api
    class taken err
```

> Email is shown but not editable — it comes from Google. Uniqueness is enforced by the database, not a separate check, so two buyers saving the same name at once can't both win.

---

## 3. Change language (US-6.3)

```mermaid
flowchart TD
    start([Buyer picks English or Lithuanian<br/>in header or /settings])
    ui[Swap the URL prefix /en ↔ /lt<br/>UI strings switch, no page reload]
    signed{Signed in?}
    save[PATCH /api/account language]
    persist[UPDATE users.language]
    failed([Save failed: the page keeps the language,<br/>a toast says it wasn't saved])
    local([Kept in this browser only])
    done([Preference persists across sessions and devices])

    start --> ui --> signed
    signed -- yes --> save --> persist --> done
    save -- error --> failed
    signed -- no --> local

    classDef buyer fill:#dbeafe,stroke:#1d4ed8,color:#0f172a
    classDef api fill:#dcfce7,stroke:#15803d,color:#0f172a
    class start,ui,signed,save,local,done,failed buyer
    class persist api
```

> The API returns **error codes** (e.g. `OUT_OF_STOCK`), never sentences. The frontend maps each code to an English or Lithuanian string (edge case 7.2). Region (Lithuania) and currency (EUR) stay locked.
