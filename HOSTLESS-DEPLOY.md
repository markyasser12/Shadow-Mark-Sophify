# SHADOW MARK STORE — Hostless test deployment

## Important
- This is a test deployment scaffold, not a production-ready store or payment system.
- Set `ADMIN_API_KEY` in Hostless environment variables before exposing the app. Admin routes fail closed when it is missing.
- Add a persistent Hostless disk mounted at `/data`; the app stores the editable `products.json` there. Without persistent storage, admin edits may be lost on redeploy/restart.
- Keep this GitHub repository Private. Never commit `.env` or real secrets.

## Hostless settings
- Resource type: App
- Git provider: GitHub; select this private repository and your deployment branch
- Build system: Docker
- Dockerfile path: `./Dockerfile`
- Start command: `./shadow-mark-server`
- Environment variables:
  - `ADMIN_API_KEY`: a long random secret (set in Hostless only)
  - `DATA_DIR`: `/data`
  - `BIND_HOST`: `0.0.0.0`
- Add a persistent disk mounted at `/data` before relying on admin changes.
- Health-check path: `/healthz` (if the Hostless UI asks for one).

## Admin
Open `/admin.html`. The page asks for the `ADMIN_API_KEY`; it is kept in the browser session only. Clearing the tab/session requires entering it again.

## Local Linux build check
```sh
g++ -O2 -std=c++17 -pthread server.cpp -o shadow-mark-server -lcurl
PORT=8080 BIND_HOST=0.0.0.0 DATA_DIR=./data ADMIN_API_KEY=local-test-key ./shadow-mark-server
```

## Scope limits before public launch
The current checkout route is explicitly demo-only and does not collect payment or persist orders. Do not accept real customer payments/orders yet. Support email and Discord notifications are not connected in this deployment scaffold.
