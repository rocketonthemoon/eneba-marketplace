# Activity Diagrams — Authentication

**Why this matters:** Every protected feature (wishlist, cart, orders, key reveal) depends on knowing who the buyer is. These diagrams show every path a sign-in, sign-out, or session check can take, including the failure paths.

**Sources:** [01-auth.md](../../userstories/01-auth.md) · [edge-cases.md §1](../../edge-cases.md) · [event-sourcing.md §1](../../event-sourcing.md)

> **How to read these:** rounded boxes = start/end, rectangles = actions, diamonds = decisions. Colors show *who* does the step (see the [legend](../README.md#legend)).

---

## 1. Sign in with Google (US-1.1)

```mermaid
flowchart TD
    start([Buyer clicks 'Sign in with Google'])
    redirect[Backend OAuth start route sets signed, single-use state cookie, 5 min TTL,<br/>PKCE verifier and nonce, then redirects to Google consent screen]
    consent{Buyer grants consent?}
    oauthCb[Google redirects to<br/>/api/auth/google/callback]
    cbErr{Callback returned an error<br/>or network failed?}
    failed[Redirect to /login?error=oauth_failed<br/>show friendly message]
    state{State cookie present, signed,<br/>unexpired and matching?<br/>It is cleared either way}
    token{Code exchange with the PKCE verifier works,<br/>ID token: issuer, audience, expiry,<br/>nonce match, email_verified = true?}
    retry[Redirect to /login?error=try_again]
    lookup[Look up oauth_accounts by<br/>provider + provider_user_id]
    exists{Account exists?}
    emailTaken{Email already belongs<br/>to another user?}
    create[Create users row: role=USER, language=en,<br/>full_name, email, avatar_url from Google<br/>username empty]
    link[Create oauth_accounts row<br/>linking Google sub to user]
    emailChanged{Google email changed?}
    updEmail[Update users.email,<br/>unless another user has it: keep old, log]
    banned{users.banned_at set?}
    suspended[Redirect to /login?error=account_suspended<br/>no session created]
    session[Delete any session the browser already sent,<br/>create a new sessions row: SHA-256 of the id,<br/>30-day sliding expiry, 90-day cap]
    cookie[Set __Host-session cookie<br/>HttpOnly, Secure, SameSite=Lax]
    back[Redirect to the same-origin path the buyer<br/>originally tried to visit, else /]
    done([Buyer is signed in])
    stop1([Buyer stays signed out])

    start --> redirect --> consent
    consent -- No, Google sends an error --> oauthCb
    consent -- Yes --> oauthCb --> state
    state -- No --> retry --> stop1
    state -- Yes --> cbErr
    cbErr -- Yes --> failed --> stop1
    cbErr -- No --> token
    token -- No --> failed
    token -- Yes --> lookup --> exists
    exists -- No, first sign-in --> emailTaken
    emailTaken -- Yes, never merge by email --> failed
    emailTaken -- No --> create --> link --> session
    exists -- Yes, returning user --> emailChanged
    emailChanged -- Yes --> updEmail --> banned
    emailChanged -- No --> banned
    banned -- Yes --> suspended --> stop1
    banned -- No --> session
    session --> cookie --> back --> done

    classDef buyer fill:#dbeafe,stroke:#1d4ed8,color:#0f172a
    classDef api fill:#dcfce7,stroke:#15803d,color:#0f172a
    classDef ext fill:#fef3c7,stroke:#b45309,color:#0f172a
    classDef err fill:#fee2e2,stroke:#b91c1c,color:#0f172a
    class start,consent buyer
    class redirect,cbErr,state,token,lookup,exists,emailTaken,create,link,emailChanged,updEmail,banned,session,cookie,back api
    class oauthCb ext
    class failed,retry,suspended err
```

**Notes**

- Sessions are cookie-only — there is no Bearer-token fallback. The `/api/*` rewrite on Render keeps the cookie same-origin ([api-conventions.md §3](../../api-conventions.md)).
- A banned user (`banned_at` set by hand with SQL in the MVP) never gets a session.
- Accounts are matched on Google's stable `sub` (`provider_user_id`), never on email — this prevents duplicate users when someone changes their Gmail (edge case 1.5).
- If the backend is cold-starting and the callback times out, the buyer just clicks "Sign in" again; the state cookie makes that safe (edge case 1.6).

---

## 2. Sign out (US-1.2)

```mermaid
flowchart TD
    start([Buyer clicks 'Sign out'])
    apiCall[Frontend calls POST /api/auth/logout]
    del[Delete sessions row from Postgres]
    clear[Clear auth cookie]
    home[Redirect to homepage]
    done([Signed out — later API calls return 401])

    start --> apiCall --> del --> clear --> home --> done

    classDef buyer fill:#dbeafe,stroke:#1d4ed8,color:#0f172a
    classDef api fill:#dcfce7,stroke:#15803d,color:#0f172a
    class start,apiCall,home buyer
    class del,clear api
```

Other open tabs find out on their next API call (401) or when they regain focus — see diagram 4.

---

## 3. Session check & guarded routes (US-1.3, US-1.4)

What happens on every page load, and when a buyer opens a protected page.

```mermaid
flowchart TD
    start([Buyer opens or reloads the app])
    me[Frontend calls GET /api/auth/me]
    valid{Session valid?<br/>not expired, session_version matches,<br/>user not banned — expiry slides forward}
    load[Load profile into app state]
    anon[Show signed-out UI<br/>no error flash]
    route{Is the route protected?<br/>/wishlist, /cart, /checkout, /orders,<br/>/orders/:id/confirmation, /account, /settings}
    signedIn{Signed in?}
    remember[Remember the requested URL]
    login[Redirect to /login]
    render([Render the page])

    start --> me --> valid
    valid -- Yes --> load --> route
    valid -- No --> anon --> route
    route -- No: /, /store, /product/:slug --> render
    route -- Yes --> signedIn
    signedIn -- Yes --> render
    signedIn -- No --> remember --> login

    classDef buyer fill:#dbeafe,stroke:#1d4ed8,color:#0f172a
    classDef api fill:#dcfce7,stroke:#15803d,color:#0f172a
    class start,load,anon,route,signedIn,remember,login,render,me buyer
    class valid api
```

---

## 4. Session expires mid-browse (edge cases 1.3, 1.4)

```mermaid
flowchart TD
    start([Any API call])
    resp{Response is 401?}
    ok([Continue normally])
    was{Was the tab signed in?}
    quiet([Keep signed-out UI — no error flash])
    clear[Clear local auth state]
    toast[Show toast:<br/>'Session expired — please sign in again']
    bc[Broadcast logout to other tabs]
    login([Redirect to /login])
    focus([Other tab regains focus])
    poll[Poll GET /api/auth/me]

    start --> resp
    resp -- No --> ok
    resp -- Yes --> was
    was -- No --> quiet
    was -- Yes --> clear --> toast --> bc --> login
    focus --> poll --> resp

    classDef buyer fill:#dbeafe,stroke:#1d4ed8,color:#0f172a
    class start,resp,ok,was,quiet,clear,toast,bc,login,focus,poll buyer
```
