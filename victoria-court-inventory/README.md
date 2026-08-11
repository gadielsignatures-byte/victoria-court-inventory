# Victoria Court — Inventory & Stock Management System

A full-stack inventory app built from Victoria Court's paper stock ledger
(S/N, Item, Opening Stock, New Stock, Total Stock, Rate, Qty Sold, Amount,
Balance). Runs as a secure, password-protected web app that works on PC,
iOS, and Android through any browser, and can be "installed" to a phone's
home screen like a native app (PWA).

## What's included

- **Backend** (`/server`) — Node.js + Express + SQLite (`better-sqlite3`).
  JWT login, bcrypt-hashed passwords, role-based permissions
  (Admin / Manager / Staff), Excel export & import, an audit log of every
  change, and a "close period" action that archives a day's/week's figures
  to history and rolls the balance forward as the next opening stock
  (this replaces the paper ledger's B/D column).
- **Frontend** (`/public`) — a responsive single-page app (plain HTML/CSS/JS,
  no build step needed). Table view on desktop, card view on mobile.
  Installable as a PWA via `manifest.json` + `sw.js`.
- 82 items pre-loaded from your three ledger photos, grouped into 9
  categories (Beer & Malt, Spirits, Wines, Juices, etc).

## Quick start (run it locally first)

Requires [Node.js](https://nodejs.org) 18+.

```bash
cd server
npm install
cp .env.example .env
```

Open `.env` and set two things:
1. `JWT_SECRET` — generate one with:
   `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`
2. `SEED_ADMIN_PASSWORD` — the password for the first admin account
   (default username is `admin`).

Then start the server:

```bash
npm start
```

Open **http://localhost:4000** in a browser. Log in with the admin
username/password from your `.env`, then **change the password
immediately** via the user menu → "Change password."

## Deploying so staff can reach it from their phones

This is a normal Node.js + SQLite app, so it deploys anywhere Node runs.
Two easy, low-cost options:

- **Render.com** or **Railway.app** — connect the repo (or upload this
  folder), set the same environment variables from `.env.example` in
  their dashboard, and they'll give you a public `https://` URL. Free
  tiers are sufficient for a single-location bar/hotel.
- **A VPS** (DigitalOcean, Linode, etc.) — run `npm start` behind a
  process manager like `pm2`, and put it behind a domain with HTTPS
  (e.g. via Caddy or Nginx + Let's Encrypt).

Once it's live at a real URL, anyone on staff can open that URL on their
phone and tap "Add to Home Screen" (iOS Safari: Share → Add to Home
Screen; Android Chrome: menu → Install app) to get an app-like icon.

**Important:** the SQLite database file lives at `server/data/inventory.db`.
Back this up regularly (it's a single file — just copy it) or point
`DATA_DIR` at a persistent disk/volume on whichever host you choose,
since some free hosting tiers wipe local disk on redeploy.

## Roles & permissions ("designated personnel")

- **Staff** — can log in and edit New Stock / Rate / Qty Sold for
  existing items.
- **Manager** — everything Staff can do, plus adding new items,
  importing spreadsheets, and closing out a period.
- **Admin** — everything above, plus managing user accounts
  (add/disable/reset passwords for staff) and viewing the audit log.

Add accounts under the **Personnel** tab (admin only). Give each staff
member their own login rather than sharing one — the audit log records
who changed what.

## Day-to-day use

1. **Inventory tab** — the live ledger. Search or filter by category.
   Editable cells (New Stock, Rate, Qty Sold) save automatically when you
   tab out or press Enter. Rows below their low-stock threshold are
   highlighted red.
2. **Export Excel** — downloads the current sheet in the same
   S/N–Item–Opening–New–Total–Rate–Sold–Amount–Balance layout as the
   paper ledger.
3. **Import Excel** — upload a spreadsheet (matching that same layout,
   matched by item name) to bulk-update New Stock, Rate, and Qty Sold —
   handy if a staff member fills in numbers offline first.
4. **Close period** — at the end of a shift/day/week, this archives every
   item's current figures into **History** and sets tomorrow's Opening
   Stock to today's Balance, resetting New Stock/Sold to zero — exactly
   like turning the page in the paper ledger.
5. **Reports tab** — totals, low-stock list, and top sellers at a glance.
6. **History tab** — search past closed periods by item name or date
   range, and export that history to Excel too.

## Security notes

- Passwords are hashed with bcrypt; nothing is ever stored in plain text.
- Sessions are JWTs that expire after 12 hours by default (`TOKEN_EXPIRY`
  in `.env`) — staff will need to log in again after that.
- Login attempts are rate-limited (10 per 15 minutes per IP) to slow down
  password guessing.
- All edit/delete/import/close-period/user-management actions require a
  valid login and the right role, enforced on the server — not just
  hidden in the UI.
- Every change is written to an audit log (who, what, when) visible to
  admins.
- File uploads for import are capped at 5MB and parsed with `exceljs`
  (deliberately not the `xlsx`/SheetJS npm package, which has a known,
  currently-unpatched high-severity vulnerability).
- Change the default admin password and `JWT_SECRET` before putting this
  in front of real staff — the values in `.env.example` are placeholders
  only.

## Project structure

```
victoria-court-inventory/
├── server/
│   ├── server.js            # Express app entry point
│   ├── db/
│   │   ├── database.js      # SQLite schema
│   │   ├── seed.js          # First-run admin user + the 82 ledger items
│   │   └── audit.js         # Audit log helper
│   ├── middleware/auth.js   # JWT verification + role checks
│   ├── routes/               # auth, items, users, spreadsheet, reports
│   └── .env.example
└── public/                   # Frontend (static, no build step)
    ├── index.html
    ├── css/style.css
    ├── js/api.js, app.js
    ├── manifest.json, sw.js  # PWA install support
    └── icons/
```

## Extending it further

Some natural next additions if useful later:
- Barcode/QR scanning for faster stock counts on mobile (camera access
  via the browser).
- Automatic low-stock email/SMS alerts.
- Multi-location support if Victoria Court has more than one bar/outlet.
- Supplier/purchase-order tracking linked to the New Stock column.
