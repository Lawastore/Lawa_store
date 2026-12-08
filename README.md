# LAWA — connected storefront package

This package switches the approved LAWA storefront from demo mode to the existing LAWA Supabase project.

## Included
- Original LAWA hero, wordmark, symbol, and THE FIRST COLLECTION reference image.
- Storefront connected to the LAWA Supabase product catalogue.
- Original Set colour switching: BLACK / METALLIC GREY / CHANEL LIGHT each shows its own full-model image.
- Cart and checkout that call the transactional `create_lawa_order` database function.
- Private `admin.html` page using Supabase Auth and the `admin_users` allow-list.
- Admin product add/edit/hide/publish/delete, price and description edits, general image upload, colour-specific image URLs, stock by colour and size, order list and order status updates.

## Already configured in this project
- Supabase project URL and browser-safe publishable key in `supabase-config.js`.
- LAWA WhatsApp destination: `201020273790` (01020273790).
- The existing owner admin UUID was previously added to `public.admin_users`.

## Required one-time setup before live orders
1. Open the LAWA project in Supabase (not SOLEVA).
2. Open SQL Editor and run `lawa-production-migration.sql` once. This adds per-colour image URLs and installs the transactional checkout function. Do not paste any service-role/secret key into the site.
3. In Supabase Authentication, confirm the owner admin user has a working password. The owner account must be the same user already allow-listed in `public.admin_users`.
4. Open `admin.html`, sign in, edit THE ORIGINAL SET and enter actual stock quantities for every colour/size. Stock currently starts at zero, so checkout remains unavailable until stock is entered.
5. Test with a small test stock quantity and verify the order appears in the admin Orders tab and stock decreases. Remove/cancel the test order and restore stock before launch.
6. Deploy this folder as a NEW site on Netlify. Do not overwrite the existing `lawa-store` site unless you intentionally choose to replace it.

## WhatsApp delivery limitation
Checkout saves the order in Supabase and opens a prefilled WhatsApp message addressed to `201020273790`. The customer still has to press Send in WhatsApp. Automatic owner-side WhatsApp notifications, without the customer pressing Send, require WhatsApp Business Cloud API credentials and a secure server-side function. Those credentials are not included in this package and must never be placed in browser JavaScript.

## Security
- The publishable key is intended for browser use; it is not a service-role key.
- Admin access is checked against `public.admin_users`.
- Customer checkout uses a database function to validate stock and create the order atomically.
- Customer browsers cannot read the admin order list through the public storefront API.

## Status
The files are wired for the LAWA Supabase project, but a live login, SQL migration, real-stock checkout and hosting deployment have not been verified from this workspace. Do not accept customer orders until those checks pass.
