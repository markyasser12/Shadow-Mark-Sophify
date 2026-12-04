# SHADOW MARK STORE — Restored project

## Project layout
- `server.cpp`, `httplib.h`, `json.hpp`, `build.bat`: C++ HTTP server and dependencies.
- `public/index.html`: advanced storefront UI.
- `public/app.js`: storefront logic (bilingual UI, currencies, cart, favorites, game details, comparison, etc.).
- `public/style.css`: storefront styles.
- `public/products.json`: game catalog.
- `public/cart.html`, `public/admin.html`, `public/account.html`, `public/order-confirmed.html`: standalone pages.

## Run on Windows
1. Install [MSYS2](https://www.msys2.org/).
2. Open **MSYS2 UCRT64** from the Start menu and run:
   ```sh
   pacman -Syu
   pacman -S --needed mingw-w64-ucrt-x86_64-gcc mingw-w64-ucrt-x86_64-curl mingw-w64-ucrt-x86_64-pkgconf
   ```
3. Add `C:\\msys64\\ucrt64\\bin` to the Windows PATH.
4. Open a new Command Prompt in this project folder.
5. Run `build.bat`.
6. Run `shadow_mark_server.exe`.
7. Open http://127.0.0.1:8080

The source uses **libcurl** for Steam HTTPS requests and Windows BCrypt for account password hashing. The Windows build script obtains libcurl flags from `pkg-config` and links the Windows BCrypt library.

## Customer accounts
- Open `/account.html` to register, sign in, edit your display name, change your password, and view account-linked orders.
- Passwords are stored as PBKDF2-HMAC-SHA256 hashes with per-user random salts (160,000 iterations); plaintext passwords are never written to disk.
- Sessions use an HttpOnly, SameSite=Lax cookie and expire after seven days. Sessions are held in memory and users must sign in again after a server restart.
- Account data is stored in `DATA_DIR/accounts.json` and signed-in demo orders in `DATA_DIR/orders.json`. For local development without `DATA_DIR`, files are stored under `./data/`.
- Order history is attached only when the customer is signed in during checkout. Checkout is still DEMO mode: no payment is collected and order status remains pending. Email verification and email-based password recovery are not configured.

Admin endpoints remain protected by `ADMIN_API_KEY`. Keep the server private until production HTTPS, persistent storage, and operational monitoring are configured.


## Hostless test deployment
See `HOSTLESS-DEPLOY.md`. Do not deploy publicly without setting `ADMIN_API_KEY` and attaching persistent storage at `/data`.


## Shopify Steam Importer (Render)

The admin dashboard can create a Shopify product draft from a Steam App ID. It reuses the existing Steam metadata importer and sends product data to Shopify Admin GraphQL. Products are created as **Draft**, the selling price is taken from the admin form, and duplicate Steam App IDs are blocked by a unique `steam-app-<id>` product tag.

Configure these environment variables on the host (never commit secrets):
- `SHOPIFY_SHOP`: `your-store.myshopify.com`
- `SHOPIFY_CLIENT_ID`: Client ID from the Shopify Dev Dashboard app
- `SHOPIFY_CLIENT_SECRET`: Client secret from the Shopify Dev Dashboard app
- `SHOPIFY_API_VERSION`: `2026-10` (optional; this is the default)
- `ADMIN_API_KEY`: strong random secret for the existing admin dashboard
- `DATA_DIR`: `/data` on Render with a persistent disk
- `BIND_HOST`: `0.0.0.0`

After deployment, open `/admin.html`, unlock the admin dashboard, choose **Import from Steam**, enter an App ID, review the data, set your selling price, then click **Create Shopify Draft**. The Shopify product remains unpublished.

The app uses Shopify's client credentials grant. The Dev Dashboard app must be installed on a store in the same Shopify organization. The Client ID and Client Secret are used only server-side.
