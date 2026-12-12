# Sequence Diagrams — Buyer Account & Settings

**Why this matters:** Shows that both the profile edit and the language switch go through one endpoint, `PATCH /api/account`, and where validation happens.

**Sources:** [06-account.md](../../userstories/06-account.md) · [api-conventions.md](../../api-conventions.md) · [edge-cases.md §7](../../edge-cases.md)

---

## 1. Edit profile (US-6.2)

```mermaid
sequenceDiagram
    autonumber
    actor Buyer
    participant SPA as React SPA
    participant API as Go API
    participant DB as PostgreSQL

    Buyer->>SPA: Change username to "nightowl", click Save
    SPA->>API: PATCH /api/account { fullName, username }
    API->>API: Sanitize (strip HTML / script)
    API->>DB: UPDATE users SET full_name, username WHERE id = $auth_user_id
    alt Unique index on lower(username) violated
        DB-->>API: Constraint error
        API-->>SPA: 409 { error: { code: USERNAME_TAKEN } }
        SPA-->>Buyer: Inline "Username already taken"
    else Updated
        API-->>SPA: 200 updated profile
        SPA-->>Buyer: Success toast
    end
```

> Uniqueness is case-insensitive and enforced by the database, so a race between two buyers can't create duplicates ([api-conventions.md §2](../../api-conventions.md)).

---

## 2. Change language (US-6.3)

```mermaid
sequenceDiagram
    autonumber
    actor Buyer
    participant SPA as React SPA
    participant API as Go API
    participant DB as PostgreSQL

    Buyer->>SPA: Select "Lietuvių"
    SPA->>SPA: Swap the URL prefix /en → /lt and the UI strings (no reload)
    SPA->>API: PATCH /api/account { language: "lt" }
    API->>DB: UPDATE users SET language
    API-->>SPA: 200
    Note over SPA,API: Error responses carry codes only, SPA translates them
```
