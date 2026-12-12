# User Stories — Catalog & Search

Stories covering browsing, searching, filtering, and viewing product details.

---

## US-2.1: Browse the product catalog

**As a** buyer,
**I want to** see a grid of available digital products when I visit the store,
**so that** I can discover what's for sale.

### Acceptance Criteria

- [ ] The store page (`/store`) loads a paginated grid of active products.
- [ ] Each product card shows: cover image, title, platform, price in EUR, and stock status.
- [ ] Products with zero available keys show an "Out of stock" badge and a disabled "Add to Cart" button.
- [ ] The page loads with skeleton loaders while the API responds.
- [ ] If the API is slow (cold start), a "Retrying…" banner appears after 5 seconds.

---

## US-2.2: Search for a product by name

**As a** buyer looking for a specific game,
**I want to** type a name into the search bar and see matching results,
**so that** I can find what I want without browsing the entire catalog.

### Acceptance Criteria

- [ ] Typing in the header search bar triggers `GET /api/products/autocomplete?q=...` after a 250ms debounce.
- [ ] A dropdown shows up to 5 suggestions with cover image, title, and price.
- [ ] Clicking a suggestion navigates to that product's detail page.
- [ ] Pressing Enter submits the search and navigates to `/store?q=<query>` with full results.
- [ ] Full-text search matches across title, publisher, developer, and description (title matches rank highest).
- [ ] Misspelled queries still return results via trigram fallback (e.g., "witchre" → "The Witcher 3").

### Edge Cases

- Empty query → show no dropdown, load the default catalog.
- No results → show "No products found" with suggestions to clear filters or try different keywords.
- Special characters in query → handled safely via parameterized SQL (no injection).
- Query longer than 200 characters → truncated before hitting the database.

---

## US-2.3: Filter products

**As a** buyer,
**I want to** filter products by type, platform, genre and price range,
**so that** I only see products that are relevant to me.

### Acceptance Criteria

- [ ] Filters available: product type (`game`, `dlc`, `giftcard`, `egift`), platform (`Steam`, `PlayStation`, `Xbox`, etc.), price range (min/max in EUR; the API takes cents, e.g. `min_price=1000` = €10.00).
- [ ] Genre filter (`action`, `adventure`, `indie`, `rpg`, `shooter`, `simulation`, `strategy`): a product matches if it has any of the chosen genres. The home page genre tiles open the store with one genre chosen, and the product page links each of its genres.
- [ ] An "In stock only" toggle hides products with zero available keys.
- [ ] Filters are reflected in the URL query string (shareable/bookmarkable).
- [ ] Filters combine with search — e.g., `?q=witcher&platform=Steam&in_stock=true`.
- [ ] Filter values are validated against allowed enums; unknown values are ignored.

---

## US-2.4: Sort products

**As a** buyer,
**I want to** sort the catalog by price, date, name, or popularity,
**so that** I can find the cheapest option or the newest releases quickly.

### Acceptance Criteria

- [ ] Sort options: `Price: Low → High`, `Price: High → Low`, `Newest`, `Oldest`, `A → Z`, `Z → A`, `Most Popular`.
- [ ] When a search query is active, the default sort is `Relevance`.
- [ ] Changing the sort resets pagination (fetches from the beginning).
- [ ] Sort is passed to the API (`?sort=price_asc`) — not done client-side.

---

## US-2.5: Paginate through results

**As a** buyer browsing a large catalog,
**I want to** load more products as I scroll or click "Load more",
**so that** the page doesn't try to show thousands of products at once.

### Acceptance Criteria

- [ ] The API returns 24 products per page by default.
- [ ] The response includes a `nextCursor` and a `hasMore` flag.
- [ ] Clicking "Load more" appends the next page of results below the current ones.
- [ ] Changing filters, search, or sort resets to the first page.

---

## US-2.6: View product details

**As a** buyer,
**I want to** click on a product and see its full details,
**so that** I can decide whether to buy it.

### Acceptance Criteria

- [ ] The product detail page (`/product/:slug`) shows: cover image, title, description, platform, region, publisher, developer, release date, price, original price (with discount percentage if applicable), and live available key count.
- [ ] Activation steps are displayed (e.g., "1. Open Steam → 2. Click 'Add a Game' → 3. Enter your key").
- [ ] An "Add to Cart" button is visible and functional (disabled if out of stock).
- [ ] A "Add to Wishlist" heart icon is visible (filled if already wishlisted, requires sign-in).

### Edge Cases

- Product slug doesn't exist → `404` from API → "This product is no longer available" page with a link back to the store.
- Product was deactivated since the user loaded the page → same treatment as 404.
