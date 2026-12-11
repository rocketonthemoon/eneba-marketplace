import type { CSSProperties } from 'react';
/* eslint-disable @typescript-eslint/no-explicit-any */

const styles: Record<string, CSSProperties> = {
  row: { display: "flex", alignItems: "center", gap: "var(--space-6)" },
  user: { width: "18px", height: "18px" },
  chevronDown: { width: "14px", height: "14px" },
  settingsMyDetailsLinke: { fontSize: "var(--fs-12)", fontWeight: "600", color: "var(--color-portal-muted)" },
  column: { display: "flex", flexDirection: "column", gap: "var(--space-6)" },
  usernameCard: { padding: "var(--space-12)", gap: "var(--space-8)" },
  row2: { display: "flex", alignItems: "center", justifyContent: "space-between" },
  uSERNAME: { fontSize: "var(--fs-13)", fontWeight: "800", letterSpacing: "0.3px", color: "var(--color-portal-text)" },
  column2: { display: "flex", flexDirection: "column", gap: "var(--space-2)" },
  style: { fontSize: "var(--fs-13)", color: "var(--color-portal-muted)" },
  lINKEDACCOUNTS: { marginTop: "var(--space-4)" },
  portalLinkedAppRow: { padding: "var(--space-8) var(--space-12)", flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: "var(--space-8)" },
  row3: { display: "flex", alignItems: "center", gap: "var(--space-8)", minWidth: "0" },
  f: { width: "32px", height: "32px", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "var(--fs-16)", fontWeight: "800", color: "var(--color-portal-text)", flexShrink: "0" },
  column3: { display: "flex", flexDirection: "column", gap: "var(--space-1)" },
  facebook: { fontSize: "var(--fs-14)", fontWeight: "800", color: "var(--color-portal-text)" },
  linkOneOrMoreSteamAccounts: { fontSize: "var(--fs-12)", color: "var(--color-portal-muted)" },
  moreConvenientWithTheApp: { fontSize: "var(--fs-13)", fontWeight: "800", color: "var(--color-portal-text)" },
  gETITONGooglePlay: { height: "44px", padding: "0 var(--space-10)", backgroundColor: "var(--color-text-black)", color: "var(--color-text)", borderRadius: "var(--radius-md)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "var(--fs-12)", fontWeight: "800", textDecoration: "none" },
  column4: { display: "flex", flexDirection: "column", gap: "var(--space-2)", minWidth: "130px" },
  aboutEneba: { fontSize: "var(--fs-13)", fontWeight: "800", color: "var(--color-portal-text)", marginBottom: "var(--space-2)" },
};

function EnebaPortalTopbar({ userEmail = "user***@gmail.com" }: Record<string, any>) {
  return (
    <header className="eneba-portal-topbar">
      <a href="#store" style={{ display: "flex", alignItems: "center", height: "44px", textDecoration: "none" }}>
        <svg viewBox="0 0 221.97 69" style={{ width: "100px", height: "31px" }}>
          <path fill="#fd5a20" d="M.02 34.72C0 38.71 3.57 39.8 5.33 36.3c2.94-5.87 10.27-8.24 18.69-6.88 7.34 1.19-20.9-16.14-24 5.3z" />
          <path fill="#fdbf45" d="M42.82 14.13a13.79 13.79 0 0 0-5.26-5.72 1.49 1.49 0 0 1 .3-.47 1.8 1.8 0 0 0 .43-1.82 1.52 1.52 0 0 1 .26-1.34 1.72 1.72 0 0 0 .33-1.43 1.49 1.49 0 0 1 .12-.92c.3-.67.69-1.83-.1-2.26-.94-.5-2.17.68-2.65 1.7a1.48 1.48 0 0 1-.75.74 2.58 2.58 0 0 0-1.4 1.52 1.49 1.49 0 0 1-.86.97 2.59 2.59 0 0 0-1.33 1.23 25.7 25.7 0 0 0-14.03 1.78 29.89 29.89 0 0 0-12.75 9.84A26.38 26.38 0 0 0 .02 34.72a5.65 5.65 0 0 1 3-4.01 16.92 16.92 0 0 1 6.27-1.87 43.7 43.7 0 0 1 7.97-.19 64.39 64.39 0 0 1 8.09 1 19.52 19.52 0 0 0 9.2-.27 13.57 13.57 0 0 0 6.2-3.76 11.33 11.33 0 0 0 2.86-5.63 9.33 9.33 0 0 0-.79-5.86z" />
          <path fill="#fa9837" d="M25.35 29.66c10.1 1.92 16.54-3.13 18.07-8.82-7.13 14.87-19.84 4.3-34.78 5-5.05.24-7.99-1.6-2.75-8.88A26.39 26.39 0 0 0 .02 34.72c1.1-7 15.16-6.99 25.33-5.06z" />
          <path fill="#a30011" d="M51.32 6.26c-3.44-2-6.18.54-4.02 3.81 3.6 5.49 1.98 13.01-3.41 19.62-4.7 5.76 24.43-10 7.43-23.43z" />
          <path fill="#f33d96" d="M66.08 33.18c3.64-2.84 3.17-4.46-.5-4.84a29 29 0 0 0-2.3-9.26A26.38 26.38 0 0 0 51.31 6.26a5.64 5.64 0 0 1 1.97 4.6 16.92 16.92 0 0 1-1.52 6.37 43.7 43.7 0 0 1-3.83 7 64.39 64.39 0 0 1-4.93 6.5 19.52 19.52 0 0 0-4.37 8.1 13.57 13.57 0 0 0 .16 7.25 11.33 11.33 0 0 0 3.43 5.3 9.33 9.33 0 0 0 5.48 2.25 14.48 14.48 0 0 0 11.87-5.16 20.46 20.46 0 0 0 2.09-2.8 2.02 2.02 0 0 1 .68-.66c6.37-3.8 7.14-5.9 3.08-6.28 5.66-3.62 5.6-5.47.65-5.55z" />
          <path fill="#e10d66" d="M43.01 30.72c-6.72 7.79-5.57 15.89-1.42 20.06-9.29-13.62 6.23-19.32 13.1-32.6 2.32-4.5 5.38-6.12 9.06 2.07A26.39 26.39 0 0 0 51.32 6.26c5.5 4.47-1.54 16.63-8.3 24.46z" />
          <path fill="#1f9175" d="M50.27 64.85c3.46-2 2.61-5.63-1.3-5.39-6.55.4-12.28-4.74-15.33-12.7C31 39.8 30.17 72.91 50.27 64.84z" />
          <path fill="#7ef4c3" d="M45.3 64.27a16.92 16.92 0 0 1-4.76-4.49 43.7 43.7 0 0 1-4.17-6.8 64.38 64.38 0 0 1-3.19-7.5l-.19-.52c2.17-1.61 2.94-2.89 2.25-3.78-.59-.75-2.24-1.22-5.01-1.37a16.65 16.65 0 0 0-1.9-2.16 13.57 13.57 0 0 0-6.37-3.46 11.33 11.33 0 0 0-6.3.35 9.33 9.33 0 0 0-4.68 3.62 14.24 14.24 0 0 0-1.8 11.65c-1.62 2.23-2.3 3.81-2.08 4.74.25 1.1 1.74 1.3 4.37.63a27.55 27.55 0 0 0 6.82 7.57 29.89 29.89 0 0 0 14.92 6.1 26.38 26.38 0 0 0 17.06-4 5.64 5.64 0 0 1-4.97-.58z" />
          <path fill="#4cd69e" d="M33.18 45.48c-3.41-9.7-11.01-12.74-16.7-11.2 16.44-1.3 13.67 15 21.78 27.57 2.74 4.25 2.63 7.7-6.3 6.83a26.39 26.39 0 0 0 18.31-3.83c-6.6 2.55-13.65-9.6-17.09-19.37z" />
          <path d="M117.65 25.57a14.85 14.85 0 0 1 1.27-1.39 8.4 8.4 0 0 1 1.7-1.25 9.58 9.58 0 0 1 2.24-.9 11.21 11.21 0 0 1 2.93-.35 12.61 12.61 0 0 1 3.24.42 7.36 7.36 0 0 1 2.78 1.39 6.9 6.9 0 0 1 1.92 2.52 9.07 9.07 0 0 1 .72 3.82V46.9h-9.63V32.74a5.22 5.22 0 0 0-.6-2.57 2.45 2.45 0 0 0-2.36-1.08 3.69 3.69 0 0 0-1.66.34 4.22 4.22 0 0 0-1.18.86 3.29 3.29 0 0 0-.72 1.13 4.53 4.53 0 0 0-.28 1.23V46.9h-9.62V22.15h.34a13.3 13.3 0 0 1 8.91 3.42zM192.06 26.29a7.98 7.98 0 0 0-2.04-2.53 9.05 9.05 0 0 0-2.8-1.55 9.43 9.43 0 0 0-3.07-.53 10.22 10.22 0 0 0-4.24.93 11.29 11.29 0 0 0-3.4 2.27v-10.4a2.14 2.14 0 0 0-.57-1.82 13.3 13.3 0 0 0-8.14-2.78h-.91V46.9h.91a13.3 13.3 0 0 0 8.14-2.78l.3-.23a14.11 14.11 0 0 0 1.22 1.34 6.93 6.93 0 0 0 1.53 1.11 8.49 8.49 0 0 0 1.94.75 10.26 10.26 0 0 0 2.52.27 11.78 11.78 0 0 0 3.66-.55 8.85 8.85 0 0 0 2.98-1.62 7.66 7.66 0 0 0 2.01-2.62 8.12 8.12 0 0 0 .74-3.54v-9.25a7.43 7.43 0 0 0-.78-3.5zm-8.84 10.57q0 3.56-2.96 3.56a3.67 3.67 0 0 1-2.75-1.02 3.08 3.08 0 0 1-1-2.17v-5a3.24 3.24 0 0 1 .26-1.22 3.69 3.69 0 0 1 .76-1.16 4.13 4.13 0 0 1 1.25-.88 3.88 3.88 0 0 1 1.66-.35 2.39 2.39 0 0 1 2.13.95 4.87 4.87 0 0 1 .65 2.75zM196.76 26.7a8.01 8.01 0 0 1 2.01-2.7 9.03 9.03 0 0 1 2.98-1.72 10.94 10.94 0 0 1 3.66-.6 10.36 10.36 0 0 1 2.4.26 7.45 7.45 0 0 1 1.9.71 8.97 8.97 0 0 1 1.5 1.04 9.6 9.6 0 0 1 1.23 1.28l.86-.57a13.3 13.3 0 0 1 7.4-2.25h1.27V46.9h-1.27a13.3 13.3 0 0 1-7.4-2.25l-.86-.57a9.78 9.78 0 0 1-3.42 2.36 10.7 10.7 0 0 1-4.3.92 10.24 10.24 0 0 1-3.08-.48 8.81 8.81 0 0 1-2.8-1.46 7.62 7.62 0 0 1-2.04-2.43 7.16 7.16 0 0 1-.78-3.45V30.3a8.43 8.43 0 0 1 .74-3.59zm13.32 13.38a4.14 4.14 0 0 0 1.25-.88 3.68 3.68 0 0 0 .77-1.16 3.24 3.24 0 0 0 .25-1.23v-5.23a3.17 3.17 0 0 0-1.09-2 3.7 3.7 0 0 0-2.66-.96q-2.96 0-2.96 3.57v4.53a4.87 4.87 0 0 0 .65 2.75 2.39 2.39 0 0 0 2.13.95 3.88 3.88 0 0 0 1.66-.34zM163.72 36.17v-5a7.6 7.6 0 0 0-.98-3.77 9.45 9.45 0 0 0-2.7-3.01 13.5 13.5 0 0 0-4.1-1.99 17.43 17.43 0 0 0-5.09-.72 16.65 16.65 0 0 0-5.3.81 13.36 13.36 0 0 0-4.18 2.22 10.43 10.43 0 0 0-2.76 3.31 8.73 8.73 0 0 0-1 4.12v5.78a7.69 7.69 0 0 0 1.17 4.28 9.29 9.29 0 0 0 3.03 2.92 14.48 14.48 0 0 0 4.3 1.69 22.47 22.47 0 0 0 5.02.55 19.7 19.7 0 0 0 5.14-.62 12.74 12.74 0 0 0 3.98-1.78 8.45 8.45 0 0 0 2.56-2.73 6.76 6.76 0 0 0 .45-.94 12.25 12.25 0 0 0-8.06-3.04v.32q0 2.08-3.8 2.08a5.52 5.52 0 0 1-3.14-.71 2.82 2.82 0 0 1-1.02-2.48v-1.3zm-15.7-7.04a3.57 3.57 0 0 1 2.97-1.02 3.68 3.68 0 0 1 2.82.88 3.4 3.4 0 0 1 .79 2.36v.23h-7.36a3.9 3.9 0 0 1 .79-2.45zM105.22 36.17v-5a7.6 7.6 0 0 0-.97-3.77 9.45 9.45 0 0 0-2.7-3.01 13.5 13.5 0 0 0-4.1-1.99 17.43 17.43 0 0 0-5.09-.72 16.65 16.65 0 0 0-5.3.81 13.36 13.36 0 0 0-4.18 2.22 10.43 10.43 0 0 0-2.76 3.31 8.73 8.73 0 0 0-1 4.12v5.78a7.69 7.69 0 0 0 1.16 4.28 9.29 9.29 0 0 0 3.04 2.92 14.48 14.48 0 0 0 4.3 1.69 22.47 22.47 0 0 0 5.02.55 19.7 19.7 0 0 0 5.14-.62 12.74 12.74 0 0 0 3.97-1.78 8.45 8.45 0 0 0 2.57-2.73 6.76 6.76 0 0 0 .45-.94 12.25 12.25 0 0 0-8.06-3.04v.32q0 2.08-3.8 2.08a5.52 5.52 0 0 1-3.14-.71 2.82 2.82 0 0 1-1.02-2.48v-1.3zm-15.68-7.04a3.57 3.57 0 0 1 2.96-1.02 3.68 3.68 0 0 1 2.82.88 3.4 3.4 0 0 1 .79 2.36v.23h-7.36a3.9 3.9 0 0 1 .79-2.45z" fill="#FFF" />
        </svg>
      </a>
      <div style={styles.row}>
        <span style={{ fontSize: "var(--fs-13)", fontWeight: "800", color: "var(--color-text)" }}>{userEmail}</span>
        <div style={{ width: "36px", height: "36px", borderRadius: "var(--radius-pill)", backgroundColor: "var(--color-bg-tile)", border: "2px solid var(--color-cashback)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "var(--fs-12)", fontWeight: "800", color: "var(--color-text)", flexShrink: "0" }}>{"EN"}</div>
      </div>
    </header>
  );
}

function EnebaPortalSettingsSidebar({ navSettings = "", subDetails = "My details", subLinked = "Linked accounts", sub2fa = "Two-factor authentication" }: Record<string, any>) {
  return (
    <aside className="eneba-portal-sidebar">
      <a className="eneba-portal-nav-item" href="#account">
        <div style={styles.row}>
          <svg fill="none" viewBox="0 0 24 24" style={styles.user}>
            <circle cx="12" cy="8" r="4" stroke="currentColor" strokeWidth="1.8" />
            <path d="M4.5 20.5c1.5-3.5 4.3-5 7.5-5s6 1.5 7.5 5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
          <span>{"My account"}</span>
        </div>
        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={styles.chevronDown}>
          <path d="M4 6l4 4 4-4" />
        </svg>
      </a>
      <a className="eneba-portal-nav-item" href="#balance">
        <div style={styles.row}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={styles.user}>
            <path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1" />
            <path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4" />
          </svg>
          <span>{"Balance"}</span>
        </div>
        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={styles.chevronDown}>
          <path d="M4 6l4 4 4-4" />
        </svg>
      </a>
      <a className="eneba-portal-nav-item" href="#orders">
        <div style={styles.row}>
          <svg fill="none" viewBox="0 0 24 24" style={styles.user}>
            <path d="M3 4h2l2.4 10.5a1 1 0 0 0 1 .8h9.6a1 1 0 0 0 1-.8L21 7H6.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
            <circle cx="9.5" cy="19.5" r="1.5" fill="currentColor" />
            <circle cx="17.5" cy="19.5" r="1.5" fill="currentColor" />
          </svg>
          <span>{"Orders"}</span>
        </div>
      </a>
      <a className="eneba-portal-nav-item" href="#library">
        <div style={styles.row}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" style={styles.user}>
            <rect x="2" y="6" width="20" height="12" rx="4" />
            <path d="M6 12h4M8 10v4M15 11h.01M18 13h.01" />
          </svg>
          <span>{"Keys library"}</span>
        </div>
      </a>
      <a className="eneba-portal-nav-item" href="#tickets">
        <div style={styles.row}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" style={styles.user}>
            <path d="M3 14h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a9 9 0 0 1 18 0v7a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3" />
          </svg>
          <span>{"Support tickets"}</span>
        </div>
      </a>
      <a className="eneba-portal-nav-item eneba-portal-nav-item--active" href="#settings">
        {navSettings}
        <div style={styles.row}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={styles.user}>
            <circle cx="12" cy="12" r="3" />
            <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
          </svg>
          <span>{"Settings"}</span>
        </div>
        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={styles.chevronDown}>
          <path d="M4 6l4 4 4-4" />
        </svg>
      </a>
      <div style={{ display: "flex", flexDirection: "column", backgroundColor: "var(--color-portal-sidebar-active)", paddingBottom: "var(--space-4)" }}>
        <a className="eneba-portal-subnav-item eneba-portal-subnav-item--active" href="#my-details">{subDetails}</a>
        <a className="eneba-portal-subnav-item" href="#linked-accounts">{subLinked}</a>
        <a className="eneba-portal-subnav-item" href="#2fa">{sub2fa}</a>
      </div>
    </aside>
  );
}

function EnebaPortalLinkedRow({ providerBadge = "f", providerName = "Facebook", connectBtn = "Connect" }: Record<string, any>) {
  return (
    <div className="eneba-portal-card" style={styles.portalLinkedAppRow}>
      <div style={styles.row3}>
        <div style={styles.f}>{providerBadge}</div>
        <div style={styles.column3}>
          <span style={styles.facebook}>{providerName}</span>
        </div>
      </div>
      <button className="eneba-portal-btn-purple" type="button" style={{ width: "128px", height: "44px" }}>{connectBtn}</button>
    </div>
  );
}

function EnebaPortalFooter() {
  return (
    <footer className="eneba-portal-footer">
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "var(--space-5)", paddingBottom: "var(--space-8)", borderBottom: "1px solid var(--color-portal-border)" }}>
        <span style={styles.moreConvenientWithTheApp}>{"More convenient with the app!"}</span>
        <div style={{ display: "flex", gap: "var(--space-6)", flexWrap: "wrap", justifyContent: "center" }}>
          <a href="#google-play" style={styles.gETITONGooglePlay}>{"GET IT ON Google Play"}</a>
          <a href="#app-store" style={styles.gETITONGooglePlay}>{"Download on the App Store"}</a>
        </div>
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", gap: "var(--space-10)", flexWrap: "wrap" }}>
        <div style={styles.column4}>
          <span style={styles.aboutEneba}>{"About Eneba"}</span>
          <span style={styles.linkOneOrMoreSteamAccounts}>{"About ENEBA"}</span>
          <span style={styles.linkOneOrMoreSteamAccounts}>{"Contact us"}</span>
          <span style={styles.linkOneOrMoreSteamAccounts}>{"Careers"}</span>
          <span style={styles.linkOneOrMoreSteamAccounts}>{"Engineering"}</span>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-2)", minWidth: "110px" }}>
          <span style={styles.aboutEneba}>{"Buy"}</span>
          <span style={styles.linkOneOrMoreSteamAccounts}>{"How to buy"}</span>
          <span style={styles.linkOneOrMoreSteamAccounts}>{"Collections"}</span>
          <span style={styles.linkOneOrMoreSteamAccounts}>{"Discounts"}</span>
        </div>
        <div style={styles.column4}>
          <span style={styles.aboutEneba}>{"Help"}</span>
          <span style={styles.linkOneOrMoreSteamAccounts}>{"FAQ"}</span>
          <span style={styles.linkOneOrMoreSteamAccounts}>{"How to activate game"}</span>
          <span style={styles.linkOneOrMoreSteamAccounts}>{"Create a ticket"}</span>
          <span style={styles.linkOneOrMoreSteamAccounts}>{"Return policy"}</span>
        </div>
        <div style={styles.column4}>
          <span style={styles.aboutEneba}>{"Community"}</span>
          <span style={styles.linkOneOrMoreSteamAccounts}>{"Gaming news"}</span>
          <span style={styles.linkOneOrMoreSteamAccounts}>{"Giveaways"}</span>
          <span style={styles.linkOneOrMoreSteamAccounts}>{"Become affiliate"}</span>
          <span style={styles.linkOneOrMoreSteamAccounts}>{"Snakzy: Play & Earn"}</span>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-2)", minWidth: "120px" }}>
          <span style={styles.aboutEneba}>{"Business"}</span>
          <span style={styles.linkOneOrMoreSteamAccounts}>{"Sell on Eneba"}</span>
          <span style={styles.linkOneOrMoreSteamAccounts}>{"Advertise with us"}</span>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)", minWidth: "120px" }}>
          <span style={styles.moreConvenientWithTheApp}>{"Follow us"}</span>
          <div style={{ display: "flex", gap: "var(--space-4)", fontSize: "var(--fs-13)", fontWeight: "800", color: "var(--color-portal-text)" }}>
            <span>{"f"}</span>
            <span>{"X"}</span>
            <span>{"IG"}</span>
            <span>{"DC"}</span>
            <span>{"RD"}</span>
          </div>
        </div>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-6)", paddingTop: "var(--space-4)" }}>
        <button type="button" style={{ width: "fit-content", height: "44px", padding: "0 var(--space-8)", backgroundColor: "transparent", border: "1px solid var(--color-portal-purple)", color: "var(--color-portal-purple)", display: "flex", alignItems: "center", gap: "var(--space-4)", fontSize: "var(--fs-12)", fontWeight: "800" }}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" style={{ width: "16px", height: "16px" }}>
            <circle cx="12" cy="12" r="10" />
            <line x1="2" y1="12" x2="22" y2="12" />
            <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
          </svg>
          <span>{"Lithuania (English) | EUR"}</span>
        </button>
        <span style={{ fontSize: "var(--fs-11)", lineHeight: "17px", color: "var(--color-portal-muted)" }}>{"Copyright © 2026 Eneba. All Rights Reserved. JSC “Helis play”, Gynėjų st. 4-333, Vilnius, Republic of Lithuania. Terms and Conditions, Privacy notice, Cookie preferences."}</span>
      </div>
    </footer>
  );
}

function Pencil() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" style={{ width: "18px", height: "18px", color: "var(--color-portal-muted)" }}>
      <path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" />
      <path d="m15 5 4 4" />
    </svg>
  );
}

export function AccountSettingsDesktop1440px() {
  return (
    <div style={{ position: "relative", width: "1440px", height: "fit-content", backgroundColor: "var(--color-portal-bg)", overflow: "hidden", color: "var(--color-portal-text)", display: "flex", flexDirection: "column", fontFamily: "var(--font-sans)" }}>
      <EnebaPortalTopbar />
      <div style={{ width: "100%", display: "flex", alignItems: "stretch", backgroundColor: "var(--color-portal-bg)" }}>
        <div style={{ width: "240px", flexShrink: "0", display: "flex", flexDirection: "column", backgroundColor: "var(--color-portal-sidebar)" }}>
          <EnebaPortalSettingsSidebar />
        </div>
        <div style={{ flex: "1", minWidth: "0", display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
          <main style={{ width: "100%", padding: "var(--space-12) var(--space-16) var(--space-20) var(--space-16)", display: "flex", flexDirection: "column", gap: "var(--space-12)" }}>
            <span style={styles.settingsMyDetailsLinke}>{"Settings • My details • Linked accounts • Two-factor authentication"}</span>
            <div style={{ width: "100%", maxWidth: "1060px", display: "flex", flexDirection: "column", gap: "var(--space-16)" }}>
              <h1 className="eneba-portal-h1">{"MY DETAILS"}</h1>
              <div style={styles.column}>
                <div className="eneba-portal-card" style={styles.usernameCard}>
                  <div style={styles.row2}>
                    <span style={styles.uSERNAME}>{"USERNAME"}</span>
                    <Pencil />
                  </div>
                  <div style={{ display: "flex", alignItems: "flex-start", gap: "var(--space-20)", flexWrap: "wrap" }}>
                    <span style={{ fontSize: "var(--fs-13)", fontWeight: "600", color: "var(--color-portal-muted)", minWidth: "220px" }}>{"enebian_user"}</span>
                    <div style={styles.column2}>
                      <span style={styles.settingsMyDetailsLinke}>{"My profile"}</span>
                      <div style={{ display: "flex", alignItems: "center", gap: "var(--space-4)" }}>
                        <span style={{ fontSize: "var(--fs-13)", fontWeight: "600", color: "var(--color-portal-purple)" }}>{"https://www.eneba.com/en/user/enebian-user"}</span>
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" style={{ width: "16px", height: "16px", color: "var(--color-portal-muted)" }}>
                          <rect x="9" y="9" width="13" height="13" rx="1" />
                          <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                        </svg>
                      </div>
                    </div>
                  </div>
                </div>
                <div className="eneba-portal-card" style={{ padding: "var(--space-12)", gap: "var(--space-6)" }}>
                  <div style={styles.row2}>
                    <span style={styles.uSERNAME}>{"PERSONAL DETAILS"}</span>
                    <Pencil />
                  </div>
                  <span style={styles.style}>{"-"}</span>
                </div>
                <div className="eneba-portal-card" style={styles.usernameCard}>
                  <div style={styles.row2}>
                    <span style={styles.uSERNAME}>{"PURCHASE INVOICE DETAILS"}</span>
                    <Pencil />
                  </div>
                  <div style={{ display: "flex", gap: "var(--space-20)", flexWrap: "wrap" }}>
                    <span style={{ fontSize: "var(--fs-13)", color: "var(--color-portal-muted)", minWidth: "220px" }}>{"-"}</span>
                    <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-2)", minWidth: "140px" }}>
                      <span style={styles.settingsMyDetailsLinke}>{"VAT code"}</span>
                      <span style={styles.style}>{"-"}</span>
                    </div>
                    <div style={styles.column2}>
                      <span style={styles.settingsMyDetailsLinke}>{"Company code"}</span>
                      <span style={styles.style}>{"-"}</span>
                    </div>
                  </div>
                </div>
              </div>
              <h2 className="eneba-portal-h1" style={styles.lINKEDACCOUNTS}>{"LINKED ACCOUNTS"}</h2>
              <div style={styles.column}>
                <EnebaPortalLinkedRow />
                <EnebaPortalLinkedRow providerBadge="𝕏" providerName="X-twitter" />
                <div className="eneba-portal-card" style={{ display: "flex", flexDirection: "column" }}>
                  <div style={{ padding: "var(--space-8) var(--space-12)", display: "flex", alignItems: "center", justifyContent: "space-between", gap: "var(--space-8)", borderBottom: "1px solid var(--color-portal-divider)" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "var(--space-8)" }}>
                      <div style={{ width: "32px", height: "32px", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "var(--fs-16)", fontWeight: "800", color: "var(--color-portal-text)" }}>{"ST"}</div>
                      <div style={styles.column3}>
                        <span style={styles.facebook}>{"Steam"}</span>
                        <span style={styles.linkOneOrMoreSteamAccounts}>{"Link one or more Steam accounts."}</span>
                      </div>
                    </div>
                    <button className="eneba-portal-btn-purple" type="button" style={{ width: "184px", height: "44px" }}>{"+ Add Steam account"}</button>
                  </div>
                  <div style={{ padding: "var(--space-8) var(--space-12)", fontSize: "var(--fs-13)", color: "var(--color-portal-muted)" }}>{"No Steam account has been linked yet."}</div>
                </div>
                <div className="eneba-portal-card" style={styles.portalLinkedAppRow}>
                  <div style={styles.row3}>
                    <div style={styles.f}>{"G"}</div>
                    <div style={styles.column3}>
                      <span style={styles.facebook}>{"Google"}</span>
                    </div>
                  </div>
                  <button className="eneba-portal-btn-purple" type="button" style={{ width: "128px", height: "44px", backgroundColor: "transparent", color: "var(--color-portal-balance)" }}>{"✓ Connected"}</button>
                </div>
                <EnebaPortalLinkedRow providerBadge="TW" providerName="Twitch" />
                <EnebaPortalLinkedRow providerBadge="DC" providerName="Discord" />
                <EnebaPortalLinkedRow providerBadge="AP" providerName="Apple" />
              </div>
              <h2 className="eneba-portal-h1" style={styles.lINKEDACCOUNTS}>{"TWO-FACTOR AUTHENTICATION"}</h2>
              <div className="eneba-portal-card" style={{ padding: "var(--space-16)", gap: "var(--space-8)", maxWidth: "680px" }}>
                <span style={{ fontSize: "var(--fs-15)", fontWeight: "800", letterSpacing: "0.4px", color: "var(--color-portal-text)" }}>{"TWO-FACTOR AUTHENTICATION "}</span>
                <span style={{ fontSize: "var(--fs-13)", lineHeight: "20px", color: "var(--color-portal-muted)" }}>{"Two-factor authentication adds extra protection to your account. After activating, each login requires entering a verification code sent via SMS or directly from a smartphone authenticator app. "}</span>
                <button className="eneba-btn-primary" type="button" style={{ width: "180px", height: "44px", fontSize: "var(--fs-14)" }}>{"Enable"}</button>
              </div>
            </div>
          </main>
          <div style={{ width: "100%", display: "flex", flexDirection: "column" }}>
            <EnebaPortalFooter />
          </div>
        </div>
      </div>
    </div>
  );
}
