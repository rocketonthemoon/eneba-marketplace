import type { CSSProperties } from 'react';
/* eslint-disable @typescript-eslint/no-explicit-any */

const styles: Record<string, CSSProperties> = {
  wishlist: { width: "24px", height: "24px" },
  heart: { width: "22px", height: "22px" },
  logIn: { color: "var(--color-text)", textDecoration: "none" },
  frame: { fontSize: "var(--fs-13)", color: "var(--color-text-secondary)" },
  productName: { fontSize: "var(--fs-13)", fontWeight: "800", color: "var(--color-text)" },
  image: { width: "100%", height: "100%", objectFit: "cover", display: "block" },
  cashbackPlus: { width: "13px", height: "13px", color: "var(--color-text-dark)", flexShrink: "0" },
  image2: { width: "14px", height: "14px", objectFit: "contain" },
  column: { display: "flex", flexDirection: "column", gap: "6px" },
  column2: { display: "flex", flexDirection: "column", gap: "4px" },
  row: { display: "flex", alignItems: "center", gap: "5px", minHeight: "14px" },
  style: { textDecoration: "line-through" },
  infoCircle: { width: "13px", height: "13px", color: "var(--color-text-muted)", flexShrink: "0" },
  style2: { fontSize: "var(--fs-13)", fontWeight: "800" },
  genreAdventure: { width: "42px", height: "42px" },
  row2: { display: "flex", alignItems: "center", gap: "var(--space-3)" },
  column3: { display: "flex", flexDirection: "column" },
  followUs: { marginBottom: "0" },
  column4: { display: "flex", flexDirection: "column", gap: "var(--space-4)" },
  trustpilot: { fontSize: "var(--fs-14)", fontWeight: "800", color: "var(--color-text)" },
  row3: { width: "24px", height: "24px", backgroundColor: "var(--color-trustpilot)", display: "flex", alignItems: "center", justifyContent: "center" },
  trustpilotStar: { width: "14px", height: "14px", color: "var(--color-text)" },
  youCanUnsubscribeAtAnyTi: { fontSize: "var(--fs-11)", color: "var(--color-text-muted)" },
};

function EnebaHeader({ searchPlaceholder = "Search for games, top-ups and more", locale = "English EU | EUR" }: Record<string, any>) {
  return (
    <header className="eneba-header">
      <div className="eneba-header-top">
        <div style={{ display: "flex", alignItems: "center", gap: "28px" }}>
          <a href="#" style={{ display: "flex", alignItems: "center", width: "155px", height: "48px", flexShrink: "0", textDecoration: "none" }}>
            <svg viewBox="0 0 221.97 69" style={{ width: "155px", height: "48px" }}>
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
          <div className="eneba-search-box">
            <svg fill="none" viewBox="0 0 24 24" style={{ width: "20px", height: "20px", color: "var(--color-text)", flexShrink: "0" }}>
              <circle cx="11" cy="11" r="7" stroke="currentColor" strokeWidth="2" />
              <path d="M16.2 16.2L21 21" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
            <span className="eneba-search-text">{searchPlaceholder}</span>
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: "var(--space-10)", flexShrink: "0" }}>
          <button type="button" style={{ display: "flex", alignItems: "center", gap: "var(--space-4)", color: "var(--color-text)", fontSize: "var(--fs-13)", fontWeight: "600", backgroundColor: "transparent", border: "none", padding: "0" }}>
            <img src="/assets/0d979506.svg" alt="LT" style={{ width: "18px", height: "13px", borderRadius: "var(--radius-pill)", objectFit: "cover" }} />
            <span>{locale}</span>
          </button>
          <a className="eneba-icon-btn" href="#" style={styles.wishlist}>
            <svg fill="none" viewBox="0 0 24 24" style={styles.heart}>
              <path d="M12 20.5s-7.5-4.7-9.2-9.2C1.6 8 3.4 4.5 6.8 4.5c2 0 3.6 1 5.2 2.9 1.6-1.9 3.2-2.9 5.2-2.9 3.4 0 5.2 3.5 4 6.8-1.7 4.5-9.2 9.2-9.2 9.2z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
            </svg>
          </a>
          <button className="eneba-icon-btn" type="button" style={styles.wishlist}>
            <svg fill="none" viewBox="0 0 24 24" style={styles.heart}>
              <path d="M3 4h2l2.4 10.5a1 1 0 0 0 1 .8h9.6a1 1 0 0 0 1-.8L21 7H6.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
              <circle cx="9.5" cy="19.5" r="1.5" fill="currentColor" />
              <circle cx="17.5" cy="19.5" r="1.5" fill="currentColor" />
            </svg>
          </button>
          <div style={{ display: "flex", alignItems: "center", gap: "var(--space-4)", fontSize: "var(--fs-13)", fontWeight: "600", color: "var(--color-text)" }}>
            <svg fill="none" viewBox="0 0 24 24" style={{ width: "20px", height: "20px" }}>
              <circle cx="12" cy="8" r="4" stroke="currentColor" strokeWidth="1.8" />
              <path d="M4.5 20.5c1.5-3.5 4.3-5 7.5-5s6 1.5 7.5 5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
            </svg>
            <a href="#" style={styles.logIn}>{"Log in"}</a>
            <span style={{ color: "var(--color-text-muted)" }}>{"|"}</span>
            <a href="#" style={styles.logIn}>{"Register"}</a>
          </div>
        </div>
      </div>
      <nav className="eneba-nav-bar">
        <div className="eneba-nav-inner">
          <a className="eneba-nav-link" href="#">
            <svg fill="none" viewBox="0 0 24 24" style={{ width: "18px", height: "18px" }}>
              <path d="M4 7h16M4 12h16M4 17h16" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
            <span>{"Categories"}</span>
          </a>
          <a className="eneba-nav-link" href="#">
            <span>{"Cheap Games"}</span>
          </a>
          <a className="eneba-nav-link" href="#">
            <span>{"Software"}</span>
          </a>
          <a className="eneba-nav-link" href="#">
            <span>{"eGift Cards"}</span>
          </a>
          <a className="eneba-nav-link" href="#">
            <span>{"GTA"}</span>
            <span style={{ color: "var(--color-gta-vi)", fontWeight: "800", fontSize: "var(--fs-15)" }}>{"VI"}</span>
          </a>
          <a className="eneba-nav-link" href="#">
            <span>{"Dawn of War IV"}</span>
          </a>
          <a className="eneba-nav-link" href="#">
            <span>{"Giveaway"}</span>
          </a>
          <a className="eneba-nav-link" href="#">
            <span>{"Day 10"}</span>
          </a>
          <a className="eneba-nav-link" href="#">
            <span>{"Surfshark VPN"}</span>
          </a>
          <a className="eneba-nav-link" href="#">
            <span>{"TGA ’26"}</span>
          </a>
        </div>
      </nav>
    </header>
  );
}

function EnebaWishlistFilter({ filterPlaceholder = "Search wishlist" }: Record<string, any>) {
  return (
    <aside style={{ width: "220px", backgroundColor: "var(--color-bg-tile)", padding: "var(--space-8)", display: "flex", flexDirection: "column", gap: "var(--space-6)", flexShrink: "0" }}>
      <span style={styles.productName}>{"Product name"}</span>
      <div style={{ height: "38px", backgroundColor: "var(--color-bg-primary)", border: "1px solid var(--color-border-subtle)", padding: "0 var(--space-5)", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <span style={{ fontSize: "var(--fs-12)", color: "var(--color-text-muted)" }}>{filterPlaceholder}</span>
        <svg fill="none" viewBox="0 0 24 24" style={{ width: "16px", height: "16px", color: "var(--color-text)" }}>
          <circle cx="11" cy="11" r="7" stroke="currentColor" strokeWidth="2" />
          <path d="M16.2 16.2L21 21" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
      </div>
    </aside>
  );
}

function EnebaProductCard({ cashbackBadge = "", platformName = "Windows Store", title = "Minecraft: Java & Bedrock Edition (PC)", region = "GLOBAL", fromLabel = "From", oldPrice = "€29.99", discount = "-49%", price = "€15.27 ", cashbackAmt = "Cashback: €1.68" }: Record<string, any>) {
  return (
    <div className="eneba-card eneba-card--cashback">
      <div className="eneba-card-media">
        <img src="/assets/c46b82d8.png" alt="Game Cover" style={styles.image} />
        <div className="eneba-cashback-pill">
          {cashbackBadge}
          <svg fill="none" viewBox="0 0 16 16" style={styles.cashbackPlus}>
            <circle cx="8" cy="8" r="6.2" stroke="currentColor" strokeWidth="1.4" strokeDasharray="28 5" />
            <path d="M8 5.2v5.6M5.2 8h5.6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          </svg>
          <span>{"CASHBACK"}</span>
        </div>
        <div className="eneba-card-platform">
          <img src="/assets/51622022.png" alt="Platform" style={styles.image2} />
          <span>{platformName}</span>
        </div>
      </div>
      <div className="eneba-card-body">
        <div style={styles.column}>
          <span className="eneba-card-title">{title}</span>
          <span className="eneba-card-region">{region}</span>
        </div>
        <div style={styles.column2}>
          <div style={styles.row}>
            <span className="eneba-card-from">{fromLabel}</span>
            <span className="eneba-card-from" style={styles.style}>{oldPrice}</span>
            <span className="eneba-card-discount">{discount}</span>
          </div>
          <div className="eneba-card-price-row">
            <span className="eneba-card-price">{price}</span>
            <svg fill="none" viewBox="0 0 16 16" style={styles.infoCircle}>
              <circle cx="8" cy="8" r="6.8" stroke="currentColor" strokeWidth="1.2" />
              <path d="M8 7.2v4M8 5h.01" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
            </svg>
          </div>
          <span className="eneba-card-cashback-text">{cashbackAmt}</span>
        </div>
      </div>
    </div>
  );
}

function EnebaPaymentStrip() {
  return (
    <section style={{ width: "1440px", height: "58px", backgroundColor: "var(--color-bg-white)", display: "flex", alignItems: "center" }}>
      <div style={{ width: "1240px", marginLeft: "auto", marginRight: "auto", paddingLeft: "var(--space-10)", paddingRight: "var(--space-10)", display: "flex", alignItems: "center", gap: "var(--space-16)" }}>
        <div style={styles.row2}>
          <svg viewBox="0 0 69 69" style={styles.heart}>
            <path fill="#fd5a20" d="M.02 34.72C0 38.71 3.57 39.8 5.33 36.3c2.94-5.87 10.27-8.24 18.69-6.88 7.34 1.19-20.9-16.14-24 5.3z" />
            <path fill="#fdbf45" d="M42.82 14.13a13.79 13.79 0 0 0-5.26-5.72 1.49 1.49 0 0 1 .3-.47 1.8 1.8 0 0 0 .43-1.82 1.52 1.52 0 0 1 .26-1.34 1.72 1.72 0 0 0 .33-1.43 1.49 1.49 0 0 1 .12-.92c.3-.67.69-1.83-.1-2.26-.94-.5-2.17.68-2.65 1.7a1.48 1.48 0 0 1-.75.74 2.58 2.58 0 0 0-1.4 1.52 1.49 1.49 0 0 1-.86.97 2.59 2.59 0 0 0-1.33 1.23 25.7 25.7 0 0 0-14.03 1.78 29.89 29.89 0 0 0-12.75 9.84A26.38 26.38 0 0 0 .02 34.72a5.65 5.65 0 0 1 3-4.01 16.92 16.92 0 0 1 6.27-1.87 43.7 43.7 0 0 1 7.97-.19 64.39 64.39 0 0 1 8.09 1 19.52 19.52 0 0 0 9.2-.27 13.57 13.57 0 0 0 6.2-3.76 11.33 11.33 0 0 0 2.86-5.63 9.33 9.33 0 0 0-.79-5.86z" />
            <path fill="#fa9837" d="M25.35 29.66c10.1 1.92 16.54-3.13 18.07-8.82-7.13 14.87-19.84 4.3-34.78 5-5.05.24-7.99-1.6-2.75-8.88A26.39 26.39 0 0 0 .02 34.72c1.1-7 15.16-6.99 25.33-5.06z" />
            <path fill="#a30011" d="M51.32 6.26c-3.44-2-6.18.54-4.02 3.81 3.6 5.49 1.98 13.01-3.41 19.62-4.7 5.76 24.43-10 7.43-23.43z" />
            <path fill="#f33d96" d="M66.08 33.18c3.64-2.84 3.17-4.46-.5-4.84a29 29 0 0 0-2.3-9.26A26.38 26.38 0 0 0 51.31 6.26a5.64 5.64 0 0 1 1.97 4.6 16.92 16.92 0 0 1-1.52 6.37 43.7 43.7 0 0 1-3.83 7 64.39 64.39 0 0 1-4.93 6.5 19.52 19.52 0 0 0-4.37 8.1 13.57 13.57 0 0 0 .16 7.25 11.33 11.33 0 0 0 3.43 5.3 9.33 9.33 0 0 0 5.48 2.25 14.48 14.48 0 0 0 11.87-5.16 20.46 20.46 0 0 0 2.09-2.8 2.02 2.02 0 0 1 .68-.66c6.37-3.8 7.14-5.9 3.08-6.28 5.66-3.62 5.6-5.47.65-5.55z" />
            <path fill="#e10d66" d="M43.01 30.72c-6.72 7.79-5.57 15.89-1.42 20.06-9.29-13.62 6.23-19.32 13.1-32.6 2.32-4.5 5.38-6.12 9.06 2.07A26.39 26.39 0 0 0 51.32 6.26c5.5 4.47-1.54 16.63-8.3 24.46z" />
            <path fill="#1f9175" d="M50.27 64.85c3.46-2 2.61-5.63-1.3-5.39-6.55.4-12.28-4.74-15.33-12.7C31 39.8 30.17 72.91 50.27 64.84z" />
            <path fill="#7ef4c3" d="M45.3 64.27a16.92 16.92 0 0 1-4.76-4.49 43.7 43.7 0 0 1-4.17-6.8 64.38 64.38 0 0 1-3.19-7.5l-.19-.52c2.17-1.61 2.94-2.89 2.25-3.78-.59-.75-2.24-1.22-5.01-1.37a16.65 16.65 0 0 0-1.9-2.16 13.57 13.57 0 0 0-6.37-3.46 11.33 11.33 0 0 0-6.3.35 9.33 9.33 0 0 0-4.68 3.62 14.24 14.24 0 0 0-1.8 11.65c-1.62 2.23-2.3 3.81-2.08 4.74.25 1.1 1.74 1.3 4.37.63a27.55 27.55 0 0 0 6.82 7.57 29.89 29.89 0 0 0 14.92 6.1 26.38 26.38 0 0 0 17.06-4 5.64 5.64 0 0 1-4.97-.58z" />
            <path fill="#4cd69e" d="M33.18 45.48c-3.41-9.7-11.01-12.74-16.7-11.2 16.44-1.3 13.67 15 21.78 27.57 2.74 4.25 2.63 7.7-6.3 6.83a26.39 26.39 0 0 0 18.31-3.83c-6.6 2.55-13.65-9.6-17.09-19.37z" />
          </svg>
          <span style={{ fontSize: "var(--fs-13)", fontWeight: "800", color: "var(--color-text-dark)" }}>{"eneba wallet"}</span>
        </div>
        <span style={{ fontSize: "var(--fs-16)", fontWeight: "800", color: "#1a1f71", letterSpacing: "0.5px" }}>{"VISA"}</span>
        <div style={{ display: "flex", alignItems: "center", gap: "var(--space-2)" }}>
          <span style={{ width: "14px", height: "14px", borderRadius: "var(--radius-pill)", backgroundColor: "#eb001b", display: "flex" }} />
          <span style={{ width: "14px", height: "14px", borderRadius: "var(--radius-pill)", backgroundColor: "#f79e1b", display: "flex", marginLeft: "-6px" }} />
          <span style={{ fontSize: "var(--fs-11)", fontWeight: "600", color: "#111827" }}>{"mastercard"}</span>
        </div>
        <span style={{ fontSize: "var(--fs-13)", fontWeight: "800", color: "#111827" }}>{"Apple Pay"}</span>
        <span style={{ fontSize: "var(--fs-13)", fontWeight: "800", color: "#3c4043" }}>{"G Pay"}</span>
        <span style={{ fontSize: "var(--fs-15)", fontWeight: "800", color: "#003087" }}>{"PayPal"}</span>
        <span style={{ fontSize: "var(--fs-12)", fontWeight: "800", color: "#1f2937" }}>{"Crypto"}</span>
      </div>
    </section>
  );
}

function EnebaFooterFull() {
  return (
    <footer className="eneba-footer">
      <div className="eneba-container" style={{ gap: "var(--space-16)" }}>
        <div style={{ display: "flex", justifyContent: "space-between", gap: "var(--space-10)", width: "1200px" }}>
          <div style={styles.column3}>
            <span className="eneba-footer-heading">{"About Eneba"}</span>
            <a className="eneba-footer-link" href="#">{"About us"}</a>
            <a className="eneba-footer-link" href="#">{"Contact us"}</a>
            <a className="eneba-footer-link" href="#">{"Careers"}</a>
            <a className="eneba-footer-link" href="#">{"Eneba Trust & Transparency"}</a>
            <a className="eneba-footer-link" href="#">{"Engineering"}</a>
          </div>
          <div style={styles.column3}>
            <span className="eneba-footer-heading">{"Buy"}</span>
            <a className="eneba-footer-link" href="#">{"How to buy"}</a>
            <a className="eneba-footer-link" href="#">{"Collections"}</a>
            <a className="eneba-footer-link" href="#">{"Loyalty program"}</a>
            <a className="eneba-footer-link" href="#">{"Discounts"}</a>
          </div>
          <div style={styles.column3}>
            <span className="eneba-footer-heading">{"Help"}</span>
            <a className="eneba-footer-link" href="#">{"FAQ"}</a>
            <a className="eneba-footer-link" href="#">{"How to activate game"}</a>
            <a className="eneba-footer-link" href="#">{"Create a ticket"}</a>
            <a className="eneba-footer-link" href="#">{"Return policy"}</a>
            <a className="eneba-footer-link" href="#">{"Content reporting"}</a>
          </div>
          <div style={styles.column3}>
            <span className="eneba-footer-heading">{"Community"}</span>
            <a className="eneba-footer-link" href="#">{"Gaming news"}</a>
            <a className="eneba-footer-link" href="#">{"Giveaways"}</a>
            <a className="eneba-footer-link" href="#">{"Become affiliate"}</a>
            <a className="eneba-footer-link" href="#">{"Snakzy: Play and Earn"}</a>
          </div>
          <div style={styles.column3}>
            <span className="eneba-footer-heading">{"Business"}</span>
            <a className="eneba-footer-link" href="#">{"Sell on Eneba"}</a>
            <a className="eneba-footer-link" href="#">{"Advertise with Us"}</a>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-6)" }}>
            <span className="eneba-footer-heading" style={styles.followUs}>{"Follow us"}</span>
            <div style={{ display: "flex", alignItems: "center", gap: "var(--space-6)", fontSize: "var(--fs-14)", fontWeight: "800", color: "var(--color-text)" }}>
              <span>{"f"}</span>
              <span>{"X"}</span>
              <span>{"IG"}</span>
              <span>{"DC"}</span>
              <span>{"RD"}</span>
            </div>
            <div style={{ backgroundColor: "#d32252", padding: "6px 10px", display: "flex", alignItems: "center", gap: "6px", width: "132px" }}>
              <span style={{ fontSize: "var(--fs-11)", fontWeight: "800", color: "var(--color-text)", lineHeight: "13px" }}>
                <span>{"PC MAG"}</span>
                <br />
                <span>{"EDITOR’S CHOICE"}</span>
              </span>
            </div>
            <div style={{ width: "132px", backgroundColor: "#0b0b0b", border: "1px solid var(--color-border-subtle)", padding: "5px 8px", display: "flex", alignItems: "center", justifyContent: "center", gap: "6px" }}>
              <span style={{ fontSize: "13px", fontWeight: "800", color: "var(--color-lime)", letterSpacing: "0.6px" }}>{"MONSTER"}</span>
              <span style={{ fontSize: "8px", fontWeight: "800", color: "var(--color-text)", letterSpacing: "0.8px" }}>{"ENERGY"}</span>
            </div>
          </div>
          <div style={styles.column4}>
            <span className="eneba-footer-heading" style={styles.followUs}>{"See our reviews on"}</span>
            <div style={styles.row2}>
              <svg viewBox="0 0 24 24" style={{ width: "18px", height: "18px", color: "var(--color-trustpilot)" }}>
                <path fill="currentColor" d="M12 2l2.9 6.6 7.1.7-5.3 4.8 1.5 7L12 17.5 5.8 21.1l1.5-7L2 9.3l7.1-.7z" />
              </svg>
              <span style={styles.trustpilot}>{"Trustpilot"}</span>
            </div>
            <div style={{ display: "flex", gap: "var(--space-1)" }}>
              <div style={styles.row3}>
                <svg viewBox="0 0 24 24" style={styles.trustpilotStar}>
                  <path fill="currentColor" d="M12 2l2.9 6.6 7.1.7-5.3 4.8 1.5 7L12 17.5 5.8 21.1l1.5-7L2 9.3l7.1-.7z" />
                </svg>
              </div>
              <div style={styles.row3}>
                <svg viewBox="0 0 24 24" style={styles.trustpilotStar}>
                  <path fill="currentColor" d="M12 2l2.9 6.6 7.1.7-5.3 4.8 1.5 7L12 17.5 5.8 21.1l1.5-7L2 9.3l7.1-.7z" />
                </svg>
              </div>
              <div style={styles.row3}>
                <svg viewBox="0 0 24 24" style={styles.trustpilotStar}>
                  <path fill="currentColor" d="M12 2l2.9 6.6 7.1.7-5.3 4.8 1.5 7L12 17.5 5.8 21.1l1.5-7L2 9.3l7.1-.7z" />
                </svg>
              </div>
              <div style={styles.row3}>
                <svg viewBox="0 0 24 24" style={styles.trustpilotStar}>
                  <path fill="currentColor" d="M12 2l2.9 6.6 7.1.7-5.3 4.8 1.5 7L12 17.5 5.8 21.1l1.5-7L2 9.3l7.1-.7z" />
                </svg>
              </div>
              <div style={styles.row3}>
                <svg viewBox="0 0 24 24" style={styles.trustpilotStar}>
                  <path fill="currentColor" d="M12 2l2.9 6.6 7.1.7-5.3 4.8 1.5 7L12 17.5 5.8 21.1l1.5-7L2 9.3l7.1-.7z" />
                </svg>
              </div>
            </div>
            <span style={{ fontSize: "var(--fs-11)", color: "var(--color-text-secondary)" }}>{"TrustScore 4.4 · 339,309 reviews"}</span>
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", width: "1200px", paddingTop: "var(--space-8)" }}>
          <div style={styles.column4}>
            <span style={styles.trustpilot}>{"Get personalized game deals"}</span>
            <div style={{ display: "flex", alignItems: "center" }}>
              <div style={{ width: "290px", height: "38px", border: "1px solid var(--color-border-muted)", paddingLeft: "var(--space-6)", paddingRight: "var(--space-6)", display: "flex", alignItems: "center", fontSize: "var(--fs-13)", color: "var(--color-text-muted)" }}>{"Enter your email"}</div>
              <button type="button" style={{ height: "38px", paddingLeft: "var(--space-10)", paddingRight: "var(--space-10)", border: "1px solid var(--color-border-white)", backgroundColor: "transparent", color: "var(--color-text)", fontSize: "var(--fs-13)", fontWeight: "800" }}>{"Subscribe"}</button>
            </div>
            <span style={styles.youCanUnsubscribeAtAnyTi}>{"You can unsubscribe at any time. Visit Privacy notice for more information"}</span>
          </div>
          <div style={{ height: "38px", paddingLeft: "var(--space-8)", paddingRight: "var(--space-8)", border: "1px solid var(--color-border-muted)", display: "flex", alignItems: "center", gap: "var(--space-4)", fontSize: "var(--fs-12)", fontWeight: "600", color: "var(--color-text)" }}>
            <img src="/assets/0d979506.svg" alt="LT" style={{ width: "16px", height: "12px", borderRadius: "var(--radius-pill)", objectFit: "cover" }} />
            <span>{"English EU | EUR"}</span>
          </div>
        </div>
        <div style={{ borderTop: "1px solid var(--color-border-subtle)", paddingTop: "var(--space-10)", display: "flex", alignItems: "center", justifyContent: "space-between", width: "1200px" }}>
          <span style={styles.youCanUnsubscribeAtAnyTi}>{"Copyright © 2026 Eneba. All Rights Reserved. JSC “Helis play”, Gyneju St. 4-333, Vilnius, the Republic of Lithuania Terms and Conditions, Privacy notice, Cookie preferences."}</span>
        </div>
      </div>
    </footer>
  );
}

function Frame() {
  return (
    <div className="eneba-cashback-pill">
      <svg fill="none" viewBox="0 0 16 16" style={styles.cashbackPlus}>
        <circle cx="8" cy="8" r="6.2" stroke="currentColor" strokeWidth="1.4" strokeDasharray="28 5" />
        <path d="M8 5.2v5.6M5.2 8h5.6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      </svg>
      <span>{"CASHBACK"}</span>
    </div>
  );
}

function InfoCircle() {
  return (
    <svg fill="none" viewBox="0 0 16 16" style={styles.infoCircle}>
      <circle cx="8" cy="8" r="6.8" stroke="currentColor" strokeWidth="1.2" />
      <path d="M8 7.2v4M8 5h.01" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}

function Row() {
  return (
    <div style={styles.row}>
      <span className="eneba-card-from">{"From"}</span>
      <span className="eneba-card-from" style={styles.style} />
      <span className="eneba-card-discount" />
    </div>
  );
}

export function WishlistPopulated1440px() {
  return (
    <div style={{ position: "relative", width: "1440px", height: "fit-content", backgroundColor: "var(--color-bg-primary)", overflow: "hidden", color: "var(--color-text)", display: "flex", flexDirection: "column", fontFamily: "var(--font-sans)" }}>
      <EnebaHeader />
      <section style={{ width: "1440px", paddingTop: "var(--space-16)", paddingBottom: "var(--space-20)", backgroundColor: "var(--color-bg-primary)", display: "flex", flexDirection: "column" }}>
        <div className="eneba-container" style={{ gap: "var(--space-12)" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", width: "1200px" }}>
            <h1 style={{ fontSize: "var(--fs-26)", fontWeight: "800", color: "var(--color-text)" }}>{"Wishlist"}</h1>
            <div style={{ display: "flex", alignItems: "center", gap: "var(--space-5)" }}>
              <svg fill="none" viewBox="0 0 24 24" style={{ width: "18px", height: "18px", color: "var(--color-text-secondary)" }}>
                <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9M13.73 21a2 2 0 0 1-3.46 0" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              <span style={styles.frame}>
                <span>{"Price drop email alerts enabled for "}</span>
                <strong style={{ color: "var(--color-lime)" }}>{"4 favourited items"}</strong>
              </span>
            </div>
          </div>
          <div style={{ display: "flex", alignItems: "flex-start", gap: "var(--space-12)", width: "1200px" }}>
            <EnebaWishlistFilter />
            <div style={{ flex: "1", display: "flex", flexDirection: "column", gap: "var(--space-8)" }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                <span style={styles.frame}>
                  <span>{"Results found: "}</span>
                  <strong style={{ color: "var(--color-text)" }}>{"4"}</strong>
                </span>
                <span style={styles.productName}>{"Sort by: Price drop % ▼"}</span>
              </div>
              <div style={{ display: "flex", gap: "var(--space-10)", flexWrap: "wrap" }}>
                <EnebaProductCard />
                <div className="eneba-card eneba-card--cashback">
                  <div className="eneba-card-media">
                    <img src="/assets/da06e5ca.jpg" alt="Game Cover" style={styles.image} />
                    <Frame />
                    <div className="eneba-card-platform">
                      <img src="/assets/54194691.png" alt="Platform" style={styles.image2} />
                      <span>{"Rockstar Games Launcher"}</span>
                    </div>
                  </div>
                  <div className="eneba-card-body">
                    <div style={styles.column}>
                      <span className="eneba-card-title">{"Grand Theft Auto V: Premium Edition"}</span>
                      <span className="eneba-card-region">{"GLOBAL"}</span>
                    </div>
                    <div style={styles.column2}>
                      <div style={styles.row}>
                        <span className="eneba-card-from">{"From"}</span>
                        <span className="eneba-card-from" style={styles.style}>{"€29.98"}</span>
                        <span className="eneba-card-discount">{"-67%"}</span>
                      </div>
                      <div className="eneba-card-price-row">
                        <span className="eneba-card-price">{"€9.89"}</span>
                        <InfoCircle />
                      </div>
                      <span className="eneba-card-cashback-text">{"Cashback: €1.09"}</span>
                    </div>
                  </div>
                </div>
                <div className="eneba-card eneba-card--cashback">
                  <div className="eneba-card-media">
                    <img src="/assets/61b5e001.jpg" alt="Game Cover" style={styles.image} />
                    <Frame />
                    <div className="eneba-card-platform">
                      <img src="/assets/4be8cbc3.png" alt="Platform" style={styles.image2} />
                      <span>{"Roblox"}</span>
                    </div>
                  </div>
                  <div className="eneba-card-body">
                    <div style={styles.column}>
                      <span className="eneba-card-title">{"Roblox - 2000 Robux Key GLOBAL"}</span>
                      <span className="eneba-card-region">{"GLOBAL"}</span>
                    </div>
                    <div style={styles.column2}>
                      <Row />
                      <div className="eneba-card-price-row">
                        <span className="eneba-card-price">{"€18.29"}</span>
                        <InfoCircle />
                      </div>
                      <span className="eneba-card-cashback-text">{"Cashback: €1.10"}</span>
                    </div>
                  </div>
                </div>
                <div className="eneba-card eneba-card--cashback">
                  <div className="eneba-card-media">
                    <img src="/assets/a5d63ff0.jpg" alt="Game Cover" style={styles.image} />
                    <Frame />
                    <div className="eneba-card-platform">
                      <img src="/assets/ffef6df5.png" alt="Platform" style={styles.image2} />
                      <span>{"Steam Gift Card"}</span>
                    </div>
                  </div>
                  <div className="eneba-card-body">
                    <div style={styles.column}>
                      <span className="eneba-card-title">{"Steam Wallet Gift Card 20 EUR EUROPE"}</span>
                      <span className="eneba-card-region">{"EUROPE"}</span>
                    </div>
                    <div style={styles.column2}>
                      <Row />
                      <div className="eneba-card-price-row">
                        <span className="eneba-card-price">{"€20.90"}</span>
                        <InfoCircle />
                      </div>
                      <span className="eneba-card-cashback-text">{"Cashback: €1.05"}</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
      <section className="eneba-section eneba-section--alt">
        <div className="eneba-container">
          <div className="eneba-section-title-row">
            <h2 className="eneba-section-title">{"Categories"}</h2>
          </div>
          <div style={{ display: "flex", gap: "var(--space-10)", justifyContent: "space-between", width: "1200px" }}>
            <a className="eneba-genre-tile" href="#">
              <span style={styles.style2}>{"44550"}</span>
              <svg fill="none" viewBox="0 0 40 40" style={styles.genreAdventure}>
                <rect x="6" y="9" width="28" height="22" rx="2" stroke="currentColor" strokeWidth="2" />
                <path d="M13 16l6 4 8-5M15 24l3-3 3 3M23 22l4 4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              <span style={styles.style2}>{"Adventure"}</span>
            </a>
            <a className="eneba-genre-tile" href="#">
              <span style={styles.style2}>{"34276"}</span>
              <svg viewBox="0 0 40 40" style={styles.genreAdventure}>
                <path fill="currentColor" d="M12 10h3v3h-3zM25 10h3v3h-3zM15 13h3v3h-3zM22 13h3v3h-3zM12 16h16v3H12zM9 19h22v3H9zM6 22h28v3H6zM6 25h3v4H6zM31 25h3v4h-3zM12 25h16v3H12zM13 28h4v3h-4zM23 28h4v3h-4z" />
              </svg>
              <span style={styles.style2}>{"Indie"}</span>
            </a>
            <a className="eneba-genre-tile" href="#">
              <span style={styles.style2}>{"28867"}</span>
              <svg fill="none" viewBox="0 0 40 40" style={styles.genreAdventure}>
                <circle cx="20" cy="20" r="13" stroke="currentColor" strokeWidth="2.5" />
                <circle cx="20" cy="20" r="3" fill="currentColor" />
                <path d="M7.5 18h9.5M23 18h9.5M20 23v10" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
              </svg>
              <span style={styles.style2}>{"Simulation"}</span>
            </a>
            <a className="eneba-genre-tile" href="#">
              <span style={styles.style2}>{"28352"}</span>
              <svg fill="none" viewBox="0 0 40 40" style={styles.genreAdventure}>
                <path d="M10 12l5 5M15 12l-5 5M24 23l6 6M30 23l-6 6M14 27c2-5 6-8 12-10l-3 5 3 2" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              <span style={styles.style2}>{"Strategy"}</span>
            </a>
            <a className="eneba-genre-tile" href="#">
              <span style={styles.style2}>{"21213"}</span>
              <svg fill="none" viewBox="0 0 40 40" style={styles.genreAdventure}>
                <path d="M10 18l8-4 8 6-6 3 4 7-5-5-6 4 2-6-5-5z" fill="currentColor" />
              </svg>
              <span style={styles.style2}>{"Action"}</span>
            </a>
            <a className="eneba-genre-tile" href="#">
              <span style={styles.style2}>{"17188"}</span>
              <svg fill="none" viewBox="0 0 40 40" style={styles.genreAdventure}>
                <path d="M12 11c0 5 3 8 8 8s8-3 8-8c0 0 3 4 3 8 0 6-5 11-11 12-6-1-11-6-11-12 0-4 3-8 3-8z" stroke="currentColor" strokeWidth="2" />
                <path d="M16 19v7l4 3 4-3v-7" fill="currentColor" />
              </svg>
              <span style={styles.style2}>{"RPG"}</span>
            </a>
            <a className="eneba-genre-tile" href="#">
              <span style={styles.style2}>{"9624"}</span>
              <svg fill="none" viewBox="0 0 40 40" style={styles.genreAdventure}>
                <path d="M8 15h20v5H16l-3 8H9l2-8H8v-5z" fill="currentColor" />
              </svg>
              <span style={styles.style2}>{"FPS / TPS"}</span>
            </a>
          </div>
          <div style={{ display: "flex", justifyContent: "center", marginTop: "var(--space-16)" }}>
            <button className="eneba-btn-outline" type="button">{"Load more"}</button>
          </div>
        </div>
      </section>
      <EnebaPaymentStrip />
      <EnebaFooterFull />
    </div>
  );
}
