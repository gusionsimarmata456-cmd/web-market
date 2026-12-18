# Data Plan

## Context provenance
- `buat web market kyk indomaret` + `Toko online bisa belanja + keranjang + checkout syg` (verbatim request; toko online minimarket dengan katalog, keranjang, checkout, bahasa Indonesia santai)
- No external context applied beyond the verbatim request; no real Indomaret data, prices, or branding is claimed — the catalog is this store's own generic minimarket inventory defined in server code.
- `price checker mandiri kyk gitu` (follow-up request; self-service price-checker kiosk added: each product gets a fixed 13-digit store barcode (899…), `checkPrice` action looks up by barcode/name, client offers camera scan via BarcodeDetector when supported, numeric keypad, name suggestions, scanner beep, recent-check history, add-to-cart from the result).

## Tested sources
No external data sources. Product catalog (generic minimarket items with this store's own IDR prices) lives in server code; cart and orders persist in the artifact DB via actions. No fetch() to outside hosts at runtime.

## Image slots
- Hero/promo illustration: one generated flat illustration of a cheerful Indonesian minimarket shelf/storefront (decoration, drawn style, no text/logo), generated at build time into `client/src/assets/` and imported. Product cards use distinct color tiles with Lucide icons per product (no fake product photos, no real-brand packaging).

## Long-term data behavior
- **Refresh policy**: none; catalog is static store inventory, cart/orders are user-entered.
- **Growth**: orders accumulate in DB; cart rows per product.
- **Ordering**: products grouped/filterable by category; orders newest first.
- **Time semantics**: order timestamps are creation instants rendered viewer-local (Asia/Jakarta for the user).

## Rejected approaches
- **Tried**: real Indomaret product photos/prices via web search.
  **Why rejected**: would present another store's prices/branding as this store's; generic catalog with own prices is honest and functional.
