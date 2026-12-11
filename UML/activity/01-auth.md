# Activity Diagrams — Authentication

**Why this matters:** Every protected feature (wishlist, cart, orders, key reveal) depends on knowing who the buyer is. These diagrams show every path a sign-in, sign-out, or session check can take, including the failure paths.

**Sources:** [01-auth.md](../../specification/userstories/01-auth.md) · [edge-cases.md §1](../../specification/edge-cases.md) · [event-sourcing.md §1](../../specification/event-sourcing.md)

> **How to read these:** rounded boxes = start/end, rectangles = actions, diamonds = decisions. Colors show *who* does the step (see the [legend](../README.md#legend)).

---

## 1. Sign in with Google (US-1.1)

```mermaid
flowchart TD
    start([Buyer clicks 'Sign in with Google'])
    redirect[Backend OAuth start route sets state cookie, 5 min TTL<br/>and redirects to Google consent screen]
    consent{Buyer grants consent?}
    oauthCb[Google redirects to<br/>/api/auth/google/callback]
    cbErr{Callback returned an error<br/>or network failed?}
    failed[Redirect to /login?error=oauth_failed<br/>show friendly message]
    state{state param matches<br/>state cookie?}
    retry[Redirect to /login?error=try_again]
    lookup[Look up oauth_accounts by<br/>provider + provider_user_id]
    exists{Account exists?}
    create[Create users row<br/>role=USER, country=Lithuania, currency=EUR]
    link[Create oauth_accounts row<br/>linking Google sub to user]
    emailChanged{Google email changed?}
    updEmail[Update users.email]
    session[Create sessions row in Postgres]
    token{Same-site domain?}
    cookie[Set HttpOnly session cookie]
    bearer[Issue Bearer token<br/>*.onrender.com fallback]
    back[Redirect to the page the buyer<br/>originally tried to visit]
    done([Buyer is signed in])
    stop1([Buyer stays signed out])

    start --> redirect --> consent
    consent -- No --> oauthCb
    consent -- Yes --> oauthCb
    oauthCb --> cbErr
    cbErr -- Yes / consent denied --> failed --> stop1
    cbErr -- No --> state
    state -- No --> retry --> stop1
    state -- Yes --> lookup --> exists
    exists -- No, first sign-in --> create --> link --> session
    exists -- Yes, returning user --> emailChanged
    emailChanged -- Yes --> updEmail --> session
    emailChanged -- No --> session
    session --> token
    token -- Yes, custom domain --> cookie --> back
    token -- No --> bearer --> back
    back --> done

    classDef buyer fill:#dbeafe,stroke:#1d4ed8,color:#0f172a
    classDef api fill:#dcfce7,stroke:#15803d,color:#0f172a
    classDef ext fill:#fef3c7,stroke:#b45309,color:#0f172a
    classDef err fill:#fee2e2,stroke:#b91c1c,color:#0f172a
    class start,consent buyer
    class redirect,cbErr,state,lookup,exists,create,link,emailChanged,updEmail,session,token,cookie,bearer,back api
    class oauthCb ext
    class failed,retry err
```

**Notes**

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
    valid{Session valid?<br/>not expired, session_version matches,<br/>user not banned}
    load[Load profile into app state]
    anon[Show signed-out UI<br/>no error flash]
    route{Is the route protected?<br/>/wishlist, /cart, /orders, /account,<br/>/settings, key reveal}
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
