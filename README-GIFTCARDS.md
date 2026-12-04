# SHADOW MARK STORE update — Steam Gift Cards

## Included
- `public/gift-cards.html`: dedicated Steam Gift Cards page with Egypt (EG), Ukraine (UA), and India (IN) region selection.
- `public/admin.html`: add and remove Gift Card denominations and set selling prices in USD.
- `public/app.js`: keeps Gift Card catalog entries out of the main Games listing while preserving the existing ID-based cart.
- `public/cart.html`: existing cart and checkout continue to use the shared catalog IDs.
- `public/products.json`: retains existing games and adds an empty `giftCards` collection.
- `server.cpp`: public Gift Card catalog endpoint, admin create/delete endpoints, and virtual catalog IDs so existing cart and checkout can process cards.

## Important
- No Gift Card denomination or selling price has been prefilled. Add each region and denomination from `/admin.html`.
- This project still has the same demo checkout behavior; it does not collect payment or deliver codes automatically.
- The uploaded server source has no admin password check (`requireAdminAuth` currently allows requests). Keep the server private and do not expose the admin page publicly before authentication is enabled.
- `server.cpp` could not be compiled in this Linux environment because it depends on Windows headers (`windows.h` / WinHTTP). JavaScript syntax checks passed.
