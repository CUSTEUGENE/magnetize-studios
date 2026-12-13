# Snavvo

*Snap it. Keep it.*

Custom photo magnets and keychains, as an online shop and as a platform: a public website (Our story, Event activations, Shop, Pricing, Login), customer accounts with plan tiers, a phone-first ordering flow with a frame designer, and an operator portal for booths, orders and print sheets.

Built by Custominations Pte Ltd, Singapore.

## How it fits together

| Part | Where | What it does |
|---|---|---|
| Website and app | `public/index.html` (built from `src/`) | One page: landing site, guest ordering, staff dashboard |
| Settings endpoint | `api/config.js` (Vercel function) | Gives the browser the Supabase URL and public key |
| Database, logins, photos | Supabase (`supabase/migrations/`) | Orders, events, outlets, staff logins, photo storage, live updates |

If the Supabase settings are missing, the app runs in **local mode**, the same as the prototype: everything stays in one browser and there is no login. This is handy for demos.

## Set up (about 20 minutes)

### 1. Supabase

1. Create a project at [supabase.com](https://supabase.com). Pick the Singapore region.
2. Open **SQL Editor** and run each file in `supabase/migrations/` in order (`…000000_init.sql`, `…010000_grants.sql`, `…020000_customers.sql`).
3. **Authentication → Sign In / Providers:** keep **"Allow new users to sign up"** and **"Confirm email"** on, so customers can register and must verify their email. Operator access is never granted by signing up; it comes only from the team list.
4. **Authentication → URL Configuration:** set the Site URL to `https://www.snavvo.com` and add `https://www.snavvo.com/admin` to the redirect URLs. Invite and password-reset emails send people there.
5. **Project Settings → API:** copy the **Project URL**, the **anon public** key and the **service_role** key.

### 2. Vercel

Under **Settings → Environment Variables**, add:

| Name | Value | Used by |
|---|---|---|
| `SUPABASE_URL` | Project URL | browser and server |
| `SUPABASE_ANON_KEY` | anon public key | browser and server |
| `SUPABASE_SERVICE_ROLE_KEY` | service_role key | `api/invite.js` only (server). Never put it anywhere else. |

Redeploy after adding them. Every push to `main` deploys automatically.

### 3. Create the first HQ admin (once)

1. Supabase → **Authentication → Users → Add user**: enter your email and a password, and tick **Auto confirm**.
2. In **SQL Editor**, run (with your email):

```sql
insert into public.staff (user_id, role)
select id, 'hq' from auth.users where email = 'you@example.com';
```

3. Open `https://www.snavvo.com/admin` and sign in.

### 4. Adding staff and franchisees

In **Franchise HQ → Team logins**, enter the person's email, pick the outlet and role, and tap **Add to team**. They receive an email invite, choose a password, and land in the dashboard. Forgotten passwords are reset from the sign-in screen.

| Role | Sees |
|---|---|
| HQ admin | Every outlet, team logins, enquiries |
| Outlet owner / Staff | Only their own outlet's orders and photos |

## Customers, roles and plans

| | |
|---|---|
| **Roles** | `profiles.role` is `customer` or `operator`. A login becomes an operator only when HQ adds it to the team (`public.staff`); the role is kept in sync automatically. |
| **Plans** | `profiles.tier` is `free`, `basic` or `pro` (Pro = everything unlocked). New accounts start on Free. Only HQ operators can change a plan (Settings → Customers and plans). |
| **Gating** | In the browser: `CLOUD.can('eventPages')`, with the feature list in `PLAN_FEATURES` (`src/shell.html`). In the database: `public.has_tier('pro')`. |
| **Paid plans** | Prices live in `PLANS` (`src/site.js`). `price: null` shows "Coming soon" with a "Tell me when it launches" button that records interest in enquiries. |

- Customers sign up and sign in on the website (`#login`) and see their orders in **My account** (`#account`).
- Online orders use the **Online shop** event (type `online`): sign-in required, paid by PayNow after ordering, then self-collect or delivery. Operators see them in Booth/Orders under that event.
- The franchise model (several outlets, royalties) is switched off with `FEATURES.franchise = false` in `src/shell.html`. All of its code and data structure is still there; set it to `true` to bring the outlet tools back.

## Shop bundles

The online Shop is bundle-first, like a fast-food menu:

1. The customer picks a bundle (for example 4 for S$24) on the Shop page.
2. They add and edit one photo at a time. The builder shows progress ("2 of 4 done").
3. After each photo they can **Duplicate** it into the next slot.
4. When the bundle is full, they can upgrade to the next bundle or **add single extras** at the bundle's per-piece price (Fab four extras are S$6 each). Reaching a bigger bundle's size switches to its price automatically. With the cap on (Settings), the total never goes above the next bundle up, so 8 pieces cost S$45, the same as the 9-pack.
5. Checkout opens once the chosen bundle is filled.
6. The big round (58 mm front) comes with four backs: magnet, button badge, pocket mirror or bottle opener.

Default ladder: 1 for S$8 · 4 for S$24 (S$6 each) · 9 for S$45 (S$5) · 15 for S$67.50 (S$4.50).

Operators manage bundles in **Settings → Shop bundles**: name, number of photos, price, keepsakes allowed, badge and on/off. Bundles live in the public config (`app_config.data.bundles`). `place_order` checks online orders against them (bundle on sale, exact number of photos, allowed keepsakes) and sets the total from the config, so the price can't be changed in the browser. Migrations: `20261209030000_bundles.sql`, `20261210010000_bundle_extras.sql`.

### Ordering in the Shop

- **Several photos at once.** On the bundle screen shoppers can pick all their photos together; the editor then takes them through each one in turn, with a Skip button. They can change the keepsake (keychain, square magnet, big round and its back) for each photo while editing.
- **Live preview.** The editor shows how the finished piece will look (only the front face, with the key ring for keychains) and warns before adding a photo that is too small to print sharply.
- **Change any slot.** The pencil on a finished slot swaps the back of a big round, replaces the photo, or removes it.
- **Checkout.** Shows the dispatch date for orders paid today (working days, skipping weekends and the public holidays listed in `SG_PH` in `src/shell.html`: add next year's dates each June when MOM publishes them), fills the street from the postal code (OneMap), and says how upgrading changes the total.
- **Guest checkout.** Shoppers can pay with just their name, mobile, email and address. The app opens a Supabase anonymous session just before placing the order, so the order rules and row-level security are unchanged. After paying, guests can save their orders to an account by email link (no password needed); "Email me a sign-in link" on the login page signs them in later. To switch it on:
  1. Supabase → Authentication → Sign In / Providers → turn on **Allow anonymous sign-ins** (keep the default rate limits; add CAPTCHA if abuse appears).
  2. Run `supabase/migrations/20261212000000_guest_checkout.sql` (keeps customer emails in step when a guest saves their account; rollback steps are in the file).
  3. Operator portal → Settings → Checkout and delivery → tick **Guest checkout**.
  While the switch is off, checkout asks shoppers to sign in, as before.

## Event Mode (Bazaar Booth and Live Station)

Event Mode is fully separate from the online Shop. Event orders are **pickup only** and appear in the same Orders list, tagged with the event name.

- **Two event types.**
  - Bazaar Booth: guests buy at the booth.
  - Live Station: a client books you and guests get keepsakes free, up to the package.
- **Opening hours.** Each event has a date, an optional last day, and start and end times (Singapore time). The kiosk and the guest QR open at the start and close at the end every day, showing a "We open soon" or "Thanks for coming" screen. A guest in the middle of an order gets 10 more minutes. The server also refuses guest orders outside the hours, with 15 minutes' grace either side.
- **iPad kiosk.** Events → iPad kiosk gives a link (`/#kiosk-<event>`) and QR to open on any number of iPads. No sign-in is needed.
  - Each iPad works on its own, and every guest starts fresh.
  - It resets after 2 minutes idle and keeps the screen awake.
  - It shows a "scan to order on your phone" QR.
  - Lock each iPad with Guided Access.
- **Phone ordering.** Guests scan the event QR (`/#ev-<event>`) and track their number live.
- **One guest, one order.** Each order is for one named guest, up to the event's "keepsakes per guest" (new events: 5 for Bazaar Booth, 2 for Live Station; 0 = no limit). A phone can have only one order being made at a time; it can order again once that one is ready. `place_order` enforces all of this for guests; staff are exempt.
- **TV pickup screen.** `/#tv-<event>` (Events → TV screen) is a full-screen board showing "Preparing" and "Ready for pickup" numbers, refreshing every few seconds. New ready numbers pulse. It shows numbers only, no names, and a QR to order. Open it on a TV browser or a spare tablet.
- Migration: `supabase/migrations/20261211010000_event_mode.sql` (`event_open`, `event_board`, event rules in `place_order`).

## Event activations tools

These apply to booths, keepsake stations and walk-in orders only. The online Shop is not affected.

- **Plan per event business.** Each business (outlet) has an event plan in `business_plans` (Free, Basic or Pro). Anyone can read it; only HQ admins can change it, in **Settings → Event plan**.
  - Free and Basic: guests get standard crop and fit to the keepsake size, plus photo quality checks.
  - Pro: borders, banners, frame templates, guest decorations and custom machine templates.
- **Machine templates** (Settings → Machine templates). Each template has an image size, a gap between images (2–3 mm is easiest to cut) and a paper size. Pro businesses can add custom templates for non-standard machines, with optional overlay artwork. Custom templates appear as keepsakes at that business's events. A database trigger refuses new custom templates for businesses that aren't on Pro.
- **Print-ready PDF per order.** Open an event order and tap **Print-ready PDF**. Each keepsake is placed at its template's image size, with the template's gap and a thin cut guide.
- **7-day photo clean-up.** Event photos (and the guest's mobile number) are deleted 7 days after the event's last day; walk-in orders, 7 days after the order. Guests see this notice before they upload, in the consent text and on their ticket. `api/cleanup.js` runs every night from Vercel Cron (`vercel.json`, 02:30 Singapore time). It needs `CRON_SECRET` set in Vercel. HQ admins can also run it from Settings.
- **Guest photo downloads** (Orders → Guest photos): download one photo, or tick several (or Select all) and download a ZIP. Search and filters apply.
- Migration: `supabase/migrations/20261210000000_event_tools.sql`.

## Payments (Stripe) and email

Shop orders are paid with **Stripe Checkout** (card, and PayNow if it is on in Stripe). Event businesses buy **Pro** there too: a 24-hour pass, a 48-hour pass, or monthly.

- **Shop orders** are always delivered. Delivery costs a flat fee below the free-delivery amount. Both are set in Settings → Shop checkout (default S$4, free from S$30).
- **GST:** prices include GST (9% by default). Every order stores its GST part, and the receipt shows it. Add your GST registration number in Settings so receipts print as tax invoices.
- **Confirmation email:** sent after payment through [Resend](https://resend.com).
- **Prices come from the server.** `place_order` adds delivery and GST, `api/checkout.js` charges what the database says, and `api/stripe-webhook.js` marks orders paid and switches plans on and off.
- **Plans and Shop rules are HQ-only.** Plan prices and which options are on sale (passes, monthly) are set by HQ in Settings → Event plan. A database trigger lets only HQ change plan prices, Shop rules and bundles.

Environment variables (Vercel → Settings → Environment Variables):

| Name | What it is |
|---|---|
| `STRIPE_SECRET_KEY` | Stripe secret key (`sk_live_…` or `sk_test_…`) |
| `STRIPE_WEBHOOK_SECRET` | Signing secret of the webhook endpoint below (`whsec_…`) |
| `RESEND_API_KEY` | Resend API key, for order confirmation emails |
| `MAIL_FROM` | Sender, e.g. `Snavvo <orders@snavvo.com>` (domain verified in Resend) |
| `CRON_SECRET` | Any long random value, for the nightly event photo clean-up |

Stripe setup:
1. Developers → Webhooks → Add endpoint `https://www.snavvo.com/api/stripe-webhook` with the events `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `customer.subscription.updated` and `customer.subscription.deleted`.
2. Settings → Billing → Customer portal → Save, so owners can cancel the monthly plan themselves.
3. Settings → Payment methods: turn on PayNow if you want it at checkout.

Migration: `supabase/migrations/20261211000000_stripe.sql`.

## Staff area

- The operator portal lives at **`/admin`** (also `/#staff`). It is not linked anywhere on the public site; operators also get a button to it in My account.
- Nothing in the portal shows until an operator signs in. Customer accounts see a note that the page is for operators.
- If Supabase is not configured, the staff area is **locked** on the live site. It only opens without a login on `localhost`, for development.
- All business data (orders, photos, enquiries, client contacts, claim codes, team) lives in Supabase and is only sent to signed-in staff, enforced by the database's row-level security. The page code itself is public, as with any website, but it contains no business data.

### What's in the portal

| Section | What it does |
|---|---|
| **Dashboard** | Paid revenue, orders, average order value, keepsakes and money still awaiting payment, for Today / 7 days / 30 days / All time (Singapore time). Shop vs Event split, a daily (hourly for Today) revenue chart, and a by-event table. Revenue counts paid orders only; prepaid and complimentary event orders count as orders, not revenue. |
| **Booth** | The live print queue at an event: Received → Printing → Ready for pickup. |
| **Orders** | Every order, filterable by type (Shop or Events), event, status and search. Status runs Received → Printing → Ready → **Shipped** (Shop) or **Picked up** (events). Print-ready PDF per order from the order drawer, or tick orders and make one batch PDF (nothing ticked = everything the filters show). Batches end with a pick list: page, slot, piece code, order, guest and delivery or pickup. Photo downloads (Pro) and CSV export are here too. |
| **Events** | Create Bazaar Booth and Live Station events, with the days, kiosk opening and closing times, keepsakes per guest, products, iPad kiosk and TV board links. |
| **Users and plans** | Team logins and roles (HQ admins), customer accounts and tiers, and each business's event plan (Free, pass or Pro monthly) with the HQ override. |
| **Settings** | Product prices, Shop bundles and extras, checkout and delivery (fee, free-delivery threshold, GST), the pricing model (24/48-hour passes and monthly subscription, on or off, and prices), machine templates, privacy and kiosk PIN. Only HQ admins can change Shop bundles, checkout rules and the pricing model; the database enforces this. |

## Security and privacy (PDPA)

- Guests never get a list of orders. A guest's phone holds a private token and can only ask for the status of its own orders.
- Photos sit in a private storage bucket. Only staff of that outlet can view or delete them.
- Claim codes, client contacts, royalty rates and the kiosk PIN are stored separately from the public shop settings, so guests can't read them.
- Order numbers, complimentary limits and claim codes are checked on the server, so they can't be bypassed from the browser.
- **Franchise HQ → Privacy** deletes photos and mobile numbers older than your retention period, from the database and from storage.

## Brand

Three colours only, used in a 60-30-10 balance. Tints are the same three colours mixed with each other, never new hues.

| | |
|---|---|
| Logo | `assets/snavvo-logo.svg` (orange), `assets/snavvo-logo-ink.svg` (dark), `assets/snavvo-mark.svg` (camera icon, also the favicon). Source: `assets/snavvo-logo-source.pdf` |
| Warm ivory `#FFF8EF` (60%) | Backgrounds, content areas, space. Cards sit on it with a thin royal-blue hairline. |
| Royal blue `#142D78` (30%) | All text, navigation, feature bands, the footer, secondary buttons. Ivory text on blue for bands. |
| Orange `#FFA124` (10%) | The logo's own orange. Primary buttons (with royal-blue text), icons, the highlighter behind headline words, the dot before section labels, the TV "Ready" tickets. Never used as text on ivory (too little contrast). |
| Tints | `#FFEBD1` warm card, `#F1ECE8` soft surface, `#F7F1EB` portal background, `#4F6096` secondary text, `#E3E0E1` secondary text on blue, `#0B1942` / `#0F225A` deep blue |
| Type | Headings: Bricolage Grotesque (800). Body: Figtree. |
| States | No extra colours for success or errors: icons plus wording, blue text, orange accents. |
| Print | Keepsake print files, print-sheet paper, posters and the colours guests pick for banners and stickers keep their own colours. |
| Tagline | Snap it. Keep it. |

## Develop

```bash
npm run build          # builds public/index.html from src/
cp .env.example .env   # optional: add Supabase keys for cloud mode
npm run dev            # http://localhost:3000
```

Edit the files in `src/`, not `public/index.html`:

| File | Contents |
|---|---|
| `src/shell.html` | App shell, styles, guest flow, booth, orders, events, HQ |
| `src/site.html`, `src/site.js` | Landing, Our story and event-activation pages |
| `src/designer.js` | Frame designer (fonts, Twemoji stickers, gestures) |
| `src/cloud.js` | Supabase connection: logins, sync, photos, live updates |
| `supabase/migrations/` | Database tables, security rules, server functions |

Run `npm run build` and commit `public/index.html` together with your source changes.

## Known limits

- **Payments:** none online yet. Guests pay at the booth, use a claim code, or get complimentary pieces. PayNow or Stripe is the next step.
- **Shared settings:** outlets and events are saved as one settings record. If two people edit events at the same moment, the last save wins. Any signed-in staff member can change these shared settings, so give logins only to people you trust; tighter per-outlet editing rights are a planned improvement.
- **Custom domains per franchisee:** add them in Vercel → Domains. Every domain shows the same platform, and guests choose an outlet with its shop QR code.
- **Retention:** photos are deleted when someone taps the purge button in HQ. A scheduled clean-up (Supabase cron) can be added later.

## Credits

Emoji stickers: Twemoji by Twitter, CC BY 4.0. Libraries: jsPDF, qrcode-generator, JSZip, supabase-js.

## Speed, page addresses and measurement (Phase 3)

- **Build output.** `scripts/build.mjs` writes one HTML file per public page (titles and descriptions live in `src/pages.json`), the app code as `app.<hash>.js`, sticker artwork as `emoji.<hash>.js` (loaded only by the designer), the logo files in `assets/`, and pinned libraries in `vendor/`. Hashed files are cached for a year. Supabase settings are written into the page at build time when Vercel provides them.
- **Addresses.** `/shop`, `/events`, `/story`, `/pricing`, `/login`, `/account`, `/delivery`, `/reprints`, `/terms`, `/contact`, `/faq`. Old links such as `snavvo.com/#shop` move to the new address by themselves; kiosk (`#kiosk-…`), TV (`#tv-…`) and order links are unchanged. `robots.txt`, `sitemap.xml`, `404.html`, icons and the link-preview image are built or copied from `static/`.
- **Measurement.** First-party only (no cookies, no third-party service, no names, emails or photos; Do Not Track and Global Privacy Control respected). Needs `supabase/migrations/20261213000000_site_events.sql` applied once. HQ admins see the Shop funnel, kiosk use and recent site errors on the Dashboard. Rows are kept 90 days.
- **Cart.** Photos in a Shop cart are kept in the browser's IndexedDB so a 16-photo bundle survives a reload or sign-in; they are removed when the order is placed or paid, and after 2 days at most.

## Growth features (Phase 4)

- **Order again** (My account): rebuilds a paid Shop order with the same photos, keepsakes and bundle. Prices are worked out again at checkout.
- **Gift orders**: at checkout, "This is a gift" takes the recipient's details, a gift note (200 characters) and the sender's name. The buyer's saved address is not changed. Stored in the order as `gift: {note, from}`.
- **Packing slips** (portal, order drawer, and at the end of batch PDFs for Shop orders): A5, never shows prices, prints the gift note.
- **Shipping**: courier, tracking number and optional tracking link on Shop orders; saving marks the order Shipped and shows it in My account. `api/ship-notify` emails the customer once `RESEND_API_KEY` is set.
- **Orders CSV** (one row per order) beside the pieces CSV; both open cleanly in Excel.
- **Events**: each event has "Minutes per order" (default 3). Guests see their wait and how many orders are ahead; the TV shows the wait for new orders. The TV has a "Turn on sound" button (browsers need a tap before playing sound) and chimes when a number turns Ready. After 60 seconds untouched on the start screen, the iPad kiosk plays a loop of the keepsakes and prices; a tap starts an order.

## Privacy and security (PDPA)

- **Privacy policy** at `/privacy` and **vendor data terms** at `/vendor-terms` (`INFO` in `src/site.js`). The DPO, retention periods and terms version live in `PRIVACY` there; keep `RETAIN` in `api/cleanup.js` in step.
- **Two-step sign-in** is required for HQ admins and business owners (authenticator app, Supabase MFA). The app asks for it at sign-in; the server functions check it; `20261222010000_require_two_step.sql` makes the database check it too (run it after the app version is live and you have signed in with it once).
- **Consent:** event orders need the consent tick; under-13s need a parent or guardian's name; staff-captured consent records the staff login and time (`20261222000000_privacy_records.sql`).
- **Data access log:** every export and manual delete is recorded in `audit_log` (HQ → Users and plans → Data access log).
- **Retention:** the nightly clean-up (`api/cleanup.js`) deletes Shop photos 90 days after delivery, enquiries and unaccepted quotes after 12 months, records after 5 years, guest sessions after 1 year, and inactive accounts after 3 years (with a 30-day email notice; needs `RESEND_API_KEY`).
- **Customer rights:** My account → Download my data / Delete my account (`api/account.js`); data requests from `/privacy` arrive in HQ → Enquiries.
- **Bot protection:** set `TURNSTILE_SITE_KEY` in Vercel, redeploy, then turn on Captcha in Supabase → Authentication → Attack Protection with the matching secret key.
- Optional `SITE_URL` (https) sets the address used in emails and payment redirects; default `https://www.snavvo.com`.
