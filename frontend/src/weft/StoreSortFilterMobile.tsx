import type { CSSProperties } from 'react';
/* eslint-disable @typescript-eslint/no-explicit-any */

const styles: Record<string, CSSProperties> = {
  row: { display: "flex", justifyContent: "space-between", fontSize: "var(--fs-14)", fontWeight: "800" },
  row2: { display: "flex", alignItems: "center", gap: "var(--space-5)" },
  frame: { width: "18px", height: "18px", borderRadius: "var(--radius-pill)", border: "2px solid var(--color-border-muted)" },
  column: { padding: "var(--space-8)", borderBottom: "1px solid var(--color-border-subtle)", display: "flex", flexDirection: "column", gap: "var(--space-4)" },
  row3: { display: "flex", alignItems: "center", gap: "var(--space-4)" },
  style: { flex: "1", height: "38px", backgroundColor: "var(--color-bg-section-alt)", border: "1px solid var(--color-border-subtle)", paddingLeft: "var(--space-5)", display: "flex", alignItems: "center", fontSize: "var(--fs-12)", color: "var(--color-text-muted)" },
  row4: { display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: "var(--fs-12)" },
  style2: { color: "var(--color-text-muted)" },
  cart: { width: "20px", height: "20px" },
  frame2: { height: "120px", border: "1px solid var(--color-border-card)", opacity: "0.35" },
};

function EnebaMobileSortFilterDrawer({ applyBtn = "Show results (1000+)" }: Record<string, any>) {
  return (
    <aside style={{ width: "296px", backgroundColor: "var(--color-bg-primary)", boxShadow: "var(--shadow-dropdown)", display: "flex", flexDirection: "column" }}>
      <div style={{ height: "54px", padding: "0 var(--space-8)", borderBottom: "1px solid var(--color-border-subtle)", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <span style={{ fontSize: "var(--fs-15)", fontWeight: "800", color: "var(--color-text)" }}>{"Sort and filter"}</span>
        <span style={{ fontSize: "var(--fs-18)", fontWeight: "800", color: "var(--color-text)" }}>{"✕"}</span>
      </div>
      <div style={{ padding: "var(--space-8)", borderBottom: "1px solid var(--color-border-subtle)", display: "flex", flexDirection: "column", gap: "var(--space-5)" }}>
        <div style={styles.row}>
          <span>{"Sort items"}</span>
          <span>{"▲"}</span>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)", fontSize: "var(--fs-13)" }}>
          <div style={styles.row2}>
            <div style={styles.frame} />
            <span>{"Price: Low to High"}</span>
          </div>
          <div style={styles.row2}>
            <div style={styles.frame} />
            <span>{"Price: High to Low"}</span>
          </div>
          <div style={styles.row2}>
            <div style={styles.frame} />
            <span>{"Date: Newest First"}</span>
          </div>
          <div style={styles.row2}>
            <div style={styles.frame} />
            <span>{"Date: Oldest First"}</span>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: "var(--space-5)", fontWeight: "800", color: "var(--color-yellow)" }}>
            <div style={{ width: "18px", height: "18px", borderRadius: "var(--radius-pill)", border: "5px solid var(--color-yellow)", backgroundColor: "var(--color-bg-card)" }} />
            <span>{"Popularity: Most popular"}</span>
          </div>
          <div style={styles.row2}>
            <div style={styles.frame} />
            <span>{"Alphabet: A-Z"}</span>
          </div>
          <div style={styles.row2}>
            <div style={styles.frame} />
            <span>{"Alphabet: Z-A"}</span>
          </div>
        </div>
      </div>
      <div style={styles.column}>
        <div style={styles.row}>
          <span>{"Price range (EUR)"}</span>
          <span>{"▲"}</span>
        </div>
        <div style={styles.row3}>
          <div style={styles.style}>{"5"}</div>
          <span>{"-"}</span>
          <div style={styles.style}>{"70"}</div>
        </div>
      </div>
      <div style={styles.column}>
        <div style={styles.row}>
          <span>{"Country"}</span>
          <span>{"▲"}</span>
        </div>
        <div style={{ height: "38px", backgroundColor: "var(--color-bg-section-alt)", border: "1px solid var(--color-border-subtle)", padding: "0 var(--space-5)", display: "flex", alignItems: "center", justifyContent: "space-between", fontSize: "var(--fs-12)" }}>
          <span>{"All countries"}</span>
          <span>{"▼"}</span>
        </div>
      </div>
      <div style={{ padding: "var(--space-8)", display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
        <div style={styles.row}>
          <span>{"Product type"}</span>
          <span>{"▲"}</span>
        </div>
        <div style={styles.row4}>
          <div style={styles.row3}>
            <span style={{ width: "16px", height: "16px", backgroundColor: "var(--color-yellow)", color: "var(--color-text-black)", fontWeight: "800", fontSize: "var(--fs-10)", display: "flex", alignItems: "center", justifyContent: "center" }}>{"✓"}</span>
            <span style={{ fontWeight: "800" }}>{"Game"}</span>
          </div>
          <span style={styles.style2}>{"107728"}</span>
        </div>
        <div style={styles.row4}>
          <div style={styles.row3}>
            <span style={{ width: "16px", height: "16px", border: "1px solid var(--color-border-muted)", display: "flex" }} />
            <span>{"DLC"}</span>
          </div>
          <span style={styles.style2}>{"44806"}</span>
        </div>
      </div>
      <div style={{ padding: "var(--space-8)", borderTop: "1px solid var(--color-border-subtle)", backgroundColor: "var(--color-bg-section-alt)" }}>
        <button className="eneba-btn-primary" type="button" style={{ height: "44px" }}>{applyBtn}</button>
      </div>
    </aside>
  );
}

export function StoreCatalogSortFilterOpenMobile390px() {
  return (
    <div style={{ position: "relative", width: "390px", height: "fit-content", backgroundColor: "var(--color-bg-primary)", overflow: "hidden", color: "var(--color-text)", display: "flex", flexDirection: "column", fontFamily: "var(--font-sans)" }}>
      <div style={{ width: "390px", display: "flex", backgroundColor: "var(--color-bg-card)", alignItems: "stretch" }}>
        <div style={{ width: "296px", display: "flex", flexDirection: "column", flexShrink: "0" }}>
          <EnebaMobileSortFilterDrawer />
        </div>
        <div style={{ width: "94px", backgroundColor: "var(--color-bg-overlay)", padding: "var(--space-8)", display: "flex", flexDirection: "column", gap: "var(--space-10)", overflow: "hidden" }}>
          <div style={{ display: "flex", justifyContent: "flex-end", gap: "var(--space-4)", opacity: "0.45" }}>
            <svg fill="none" viewBox="0 0 24 24" style={styles.cart}>
              <path d="M3 4h2l2.4 10.5a1 1 0 0 0 1 .8h9.6a1 1 0 0 0 1-.8L21 7H6.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
              <circle cx="9.5" cy="19.5" r="1.5" fill="currentColor" />
              <circle cx="17.5" cy="19.5" r="1.5" fill="currentColor" />
            </svg>
            <svg fill="none" viewBox="0 0 24 24" style={styles.cart}>
              <circle cx="12" cy="8" r="4" stroke="currentColor" strokeWidth="1.8" />
              <path d="M4.5 20.5c1.5-3.5 4.3-5 7.5-5s6 1.5 7.5 5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
            </svg>
          </div>
          <span style={{ fontSize: "var(--fs-18)", fontWeight: "800", color: "var(--color-text-muted)", opacity: "0.45" }}>{"Ups &"}</span>
          <div style={styles.frame2} />
          <div style={styles.frame2} />
        </div>
      </div>
    </div>
  );
}
