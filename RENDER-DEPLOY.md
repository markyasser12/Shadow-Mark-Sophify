# Render deployment — SHADOW MARK Steam Importer

## Before deployment

1. Push this project to a **private** GitHub repository. Do not commit `.env`, Shopify credentials, admin keys, customer data, or `data/*.json`.
2. In Shopify Dev Dashboard, confirm the app has the `write_products` scope and is installed on `shadowmark-store.myshopify.com`. For the client credentials grant, the app and store must belong to the same Shopify organization.
3. Keep the Shopify Client Secret private. Enter it only in Render Environment settings.

## Create the Render service

1. In Render, choose **New → Web Service** and connect the private GitHub repository.
2. Select the repository branch containing this project.
3. Choose **Docker** as the runtime/build method and use the root `Dockerfile`.
4. Set the health check path to `/healthz`.
5. Add a persistent disk mounted at `/data` so the existing JSON-backed admin catalog and account/order data do not disappear on restart.

## Environment variables

Set these in Render (do not add them to Git):

| Variable | Value |
|---|---|
| `BIND_HOST` | `0.0.0.0` |
| `DATA_DIR` | `/data` |
| `ADMIN_API_KEY` | A long random password generated for this service |
| `SHOPIFY_SHOP` | `shadowmark-store.myshopify.com` |
| `SHOPIFY_CLIENT_ID` | Client ID from Dev Dashboard |
| `SHOPIFY_CLIENT_SECRET` | Client Secret from Dev Dashboard |
| `SHOPIFY_API_VERSION` | `2026-10` |

Deploy the service. Render supplies `PORT`; the server reads it automatically.

## Verify

- Open `https://YOUR-SERVICE.onrender.com/healthz`; expect a healthy response.
- Open `https://YOUR-SERVICE.onrender.com/admin.html` and enter `ADMIN_API_KEY`.
- Use **Import from Steam**, enter a Steam App ID, and review the imported game.
- Set the selling price and optional compare-at price.
- Click **Create Shopify Draft**. The backend re-fetches Steam data, checks for an existing `steam-app-<id>` tag, creates a Shopify product with status `DRAFT`, attaches the Steam header and up to four screenshots, stores source metadata in the `shadow_mark` metafield namespace, and sets the product variant price.
- Confirm the product appears under Shopify Admin → Products → Draft.

## Troubleshooting

- `Shopify is not configured`: check all three `SHOPIFY_*` environment variables.
- `unauthorized` / invalid client: verify Client ID and Client Secret in Render and confirm the app is installed.
- `app is not in the same organization`: verify the store is listed under Dev Dashboard → Dev stores in the same organization as the app.
- `access denied` / scope error: ensure the app version includes `write_products`, release the version, then update/reinstall the app on the store so the new scope is granted.
- `already exists`: search Shopify products for the `steam-app-<id>` tag; no duplicate is created.

## Security notes

- Never commit Shopify credentials or `ADMIN_API_KEY`.
- Rotate any secret that was accidentally exposed.
- The admin page is protected by `ADMIN_API_KEY`; use HTTPS and a persistent disk.
- This integration creates Draft products only. It does not publish products or process payments.
