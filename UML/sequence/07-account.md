# Sequence Diagrams — Buyer Account & Settings

**Why this matters:** Shows that both the profile edit and the language switch go through one endpoint, `PATCH /api/account`, and where validation happens.

**Sources:** [06-account.md](../../specification/userstories/06-account.md) · [edge-cases.md §7](../../specification/edge-cases.md)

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
    SPA->>API: PATCH /api/account { full_name, username }
    API->>API: Sanitize (strip HTML / script)
    API->>DB: Server-side uniqueness check on username
    alt Username taken
        DB-->>API: Another user has it
        API-->>SPA: Error response with an error code (not a message)
        SPA-->>Buyer: Inline "Username already taken"
    else Available
        API->>DB: UPDATE users SET full_name, username WHERE id = $auth_user_id
        API-->>SPA: 200 updated profile
        SPA-->>Buyer: Success toast
    end
```

> The specs don't name the HTTP status or error code for a taken username — only the inline message the buyer sees. Pick one when the endpoint is built.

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
    SPA->>SPA: Swap UI strings (no reload)
    SPA->>API: PATCH /api/account { language: Lithuanian }
    API->>DB: UPDATE users SET language
    API-->>SPA: 200
    Note over SPA,API: Error responses carry codes only, SPA translates them
```
