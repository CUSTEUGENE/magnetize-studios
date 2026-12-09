# Snavvo

*Snap it. Keep it.*

Live photo keepsake ordering for events and bazaars: a public website, a phone-first guest ordering flow with a frame designer, a booth dashboard with print sheets, and a franchise HQ.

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
2. Open **SQL Editor**, paste all of `supabase/migrations/20261209000000_init.sql`, and run it.
3. In the **Authentication** settings for the Email provider, decide whether staff must confirm their email. Leave it on for safety; turn it off if you want staff to sign in straight away.
4. Under **Project Settings → API**, copy the **Project URL** and the **anon public** key.

### 2. Vercel

1. Push this repo to GitHub.
2. In Vercel: **Add New → Project → Import** the GitHub repo. Leave the framework as "Other". The settings come from `vercel.json`.
3. Under **Environment Variables**, add:
   - `SUPABASE_URL` = your Project URL
   - `SUPABASE_ANON_KEY` = your anon public key
4. Deploy. Every push to `main` redeploys automatically.

The Vercel Supabase integration also works: it sets `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`, which `api/config.js` reads too.

Never put the Supabase **service_role** key in Vercel or in this code. The app only needs the public anon key; security is enforced by the database rules.

### 3. First login

1. Open `https://your-site/#staff` and tap **Create a staff account**.
2. **The first account ever created becomes the HQ admin.** Do this yourself, straight after deploying.
3. The site starts clean, with one outlet ("Snavvo", code SNV) and a walk-in shop. Rename it and add events under **Events** and **Franchise HQ**.

### 4. Adding staff and franchisees

1. The person opens `/#staff` and taps **Create a staff account**.
2. You go to **Franchise HQ → Team logins**, enter their email, pick the outlet and role, and tap **Add to team**.

| Role | Sees |
|---|---|
| HQ admin | Every outlet, team logins, enquiries |
| Outlet owner / Staff | Only their own outlet's orders and photos |

## Security and privacy (PDPA)

- Guests never get a list of orders. A guest's phone holds a private token and can only ask for the status of its own orders.
- Photos sit in a private storage bucket. Only staff of that outlet can view or delete them.
- Claim codes, client contacts, royalty rates and the kiosk PIN are stored separately from the public shop settings, so guests can't read them.
- Order numbers, complimentary limits and claim codes are checked on the server, so they can't be bypassed from the browser.
- **Franchise HQ → Privacy** deletes photos and mobile numbers older than your retention period, from the database and from storage.

## Brand

| | |
|---|---|
| Logo | `assets/snavvo-logo.svg` (orange), `assets/snavvo-logo-ink.svg` (dark), `assets/snavvo-mark.svg` (camera icon, also the favicon). Source: `assets/snavvo-logo-source.pdf` |
| Sun orange | `#FFA124`: logo, primary buttons (with navy text), queue ticket, highlighter behind headline words |
| Violet | `#5B3DF5`: brand text, icons, links, active states, and the gradient for bold sections (`#4B2FE0` → `#2B1A9A`) |
| Navy ink | `#1C1B3A`: text and dark buttons |
| Pink pop | `#FF5FA2`: small playful accents (quote marks, arrows) |
| Background | `#FFFBF5` page, `#FFF2E0` peach cards, `#ECE6F4` lines |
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
