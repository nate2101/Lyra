# Aurelia — fictional digital bank demo

A complete, polished banking website built as a **front-end demo**. Aurelia is a fictional premium digital bank: every balance, rate, transaction, review, and disclosure is invented, and all "banking" happens locally in the browser.

No build step, no backend, no external network requests. Fonts and icons are bundled locally.

## Open it

- **Quickest:** double-click `index.html` (works straight from `file://`).
- **Or serve the folder** with any static server, for example:
  ```powershell
  cd C:\Users\Administrator\Documents\aurelia-bank
  npx serve .
  ```
  (or `python -m http.server 8080`), then visit `http://localhost:8080`.

## Demo access

- **One-click demo:** any "Open demo" / "Launch demo" button, or open `app.html?demo=1` directly.
- **Sign in:** `alex@aurelia.demo` / `aurelia123` (shown in the demo access card on `login.html`; "Forgot password?" fills them in for you).
- **Create a local profile:** use the "Open account" tab on `login.html` — stored only in this browser, no email is sent.

## Pages

| File | Purpose |
| --- | --- |
| `index.html` | Marketing landing page: hero, product/account plans, features, security band, testimonials, FAQ, CTA, newsletter, footer. |
| `login.html` | Split-screen sign in / sign up with validation, password strength meter, show-password toggles, remember me, and one-click demo access. |
| `app.html` | Online banking single-page dashboard (requires a session; `?demo=1` creates one). |
| `legal.html` | Privacy, demo terms, disclosures, and cookies/local-storage notes (`#privacy`, `#terms`, `#disclosures`, `#cookies`). |

## Dashboard features

- **Overview** — total balance with hide/show toggle, monthly income and spending, six-month cash-flow chart, recent activity, spending donut, and account snapshots.
- **Accounts** — checking, savings, and credit card summaries; account detail modal; make a card payment; start a transfer.
- **Transactions** — live search (also from the topbar search, `/` shortcut), account/category/type filters with removable chips, "show more" paging, detail modal with copyable reference, CSV export.
- **Transfers** — move money between checking and savings or send to saved recipients; validation and balance checks; confirmation modal; recent transfers; add recipients; view and cancel scheduled transfers.
- **Bill pay** — upcoming and paid bills, one-tap pay with confirmation, per-bill autopay toggles, "enable autopay for all", add a payee modal, autopay summary, due/paid stats.
- **Cards** — debit and credit card visuals, freeze/unfreeze with frozen overlay, online/contactless/ATM controls, daily spending limit slider, card details modal with copy buttons, recent card activity.
- **Insights** — monthly stats, income-vs-spending bar chart, budget tracking, rule-based "smart nudges", savings goals (create, add money from checking to savings, progress tracking), CSV report export.
- **Chrome** — account menu (reset demo data, sign out), notifications popover, mobile sidebar drawer, mobile bottom navigation, toasts, accessible modals with focus trapping, reduced-motion support.

Everything you change persists in `localStorage`, so reloading keeps your state. **Reset demo data** in the profile menu restores the seeded workspace.

## Project structure

```
aurelia-bank/
├─ index.html
├─ login.html
├─ app.html
├─ legal.html
├─ README.md
├─ assets/
│  ├─ favicon.svg
│  └─ fonts/           (DM Sans variable, Instrument Serif regular + italic)
├─ css/
│  ├─ base.css         tokens, reset, shared components (buttons, cards, modals, toasts)
│  ├─ site.css         landing + auth pages
│  └─ app.css          dashboard shell, views, responsive rules
└─ js/
   ├─ icons.js         123 inline SVG icons (Lucide-derived + brand marks)
   ├─ core.js          shared helpers: storage, session, formatting, dates, toasts
   ├─ data.js          seeded fictional accounts, transactions, bills, goals, cards
   ├─ site.js          landing page interactions
   ├─ auth.js          sign in / sign up / demo login logic
   └─ app.js           dashboard router, views, modals, and state updates
```

## Browser storage

| Key | Storage | Contents |
| --- | --- | --- |
| `aurelia.session.v1` | `localStorage` (remember me) or `sessionStorage` | Active demo session (name, email, sign-in time). |
| `aurelia.profile.v1` | `localStorage` | One locally created sign-up profile; password stored only as a non-cryptographic demo digest. |
| `aurelia.state.v1::<email>` | `localStorage` | Per-user demo workspace: accounts, transactions, transfers, bills, recipients, goals, cards, notifications, monthly history, display settings. |

Signing out removes only the session. Use **Reset demo data** or clear site data to remove everything.

## Notes

- This is a **front-end demo**, not a bank. It must not be used with real credentials, card numbers, or financial data. The password digest is intentionally simple and not secure.
- Changing the current date changes how seeded "this month" figures are calculated, since seeded transactions are dated relative to the day the workspace was first created. Resetting demo data reseeds dates relative to today.
- Built with plain HTML, CSS, and JavaScript — no frameworks, trackers, or CDNs.
