# PayTrail

Payment tracker by Nokto for any business. Record payments, split spend by site (or project, branch...) and person, review what needs a second look, and get a PDF report on the 1st of every month.

Mobile-first, installable as an app (PWA). Many businesses share one deployment, each isolated by Postgres row-level security.

> **Status:** manual entry, review queue, dashboard, daily view, ledgers, Excel/PDF export, monthly reports, and the PWA shell are built. Automatic reading of payment screenshots by a vision model (`/api/extract`) is **not built yet**, so `VISION_*`, `GEMINI_API_KEY` and `OPENAI_API_KEY` are not used for now.

## Stack

Next.js 16 (App Router) · React 19 · TypeScript (strict) · Tailwind CSS 4 + shadcn/ui · React Hook Form + Zod · TanStack Query · Supabase (Postgres, Storage, Auth) · Recharts · ExcelJS · `@react-pdf/renderer` · Serwist · Vercel

## Requirements

- Node.js 20 or newer (developed on 22) and npm
- A [Supabase](https://supabase.com) project
- A [Vercel](https://vercel.com) account for hosting (optional for local use)
- About 1 GB of free disk space for `node_modules` and build output

## Setup

### 1. Install

```powershell
npm install
```

### 2. Create the database

1. In Supabase, create a project.
2. Open **SQL Editor** and run these files from `supabase/migrations/`, in order:
   1. `0001_init.sql`: tables, views, row-level security, private storage buckets, starter categories
   2. `0002_payee_match.sql`: payee matching function
   3. `0003_reimbursement_type.sql`: adds the `reimbursement` payment type
3. Under **Storage**, confirm the buckets `screenshots` and `reports` exist and are **private**.
4. Under **Authentication > URL Configuration**, add your redirect URLs:
   - `http://localhost:3000/auth/callback`
   - `https://YOUR-DOMAIN/auth/callback` (once deployed)

Never edit a migration after it has been run. Schema changes go in a new numbered file.

### 3. Configure environment variables

Copy the template and fill it in. **Never commit `.env.local`.**

```powershell
Copy-Item .env.example .env.local
```

| Variable | Required | Notes |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Yes | Supabase > Project Settings > API |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Yes | Public key; safe in the browser because RLS protects the data |
| `SUPABASE_SERVICE_ROLE_KEY` | Yes | **Server only.** Bypasses RLS. Used by the monthly cron. Never put it in a `NEXT_PUBLIC_*` variable |
| `CRON_SECRET` | Yes in production | Any long random string. The monthly cron route returns 401 without `Authorization: Bearer <CRON_SECRET>`, and is closed entirely if this is unset |
| `RESEND_API_KEY` | No | Enables emailing the monthly PDF to each business's owner |
| `REPORT_EMAIL_FROM` | No | Verified Resend sender, e.g. `PayTrail <reports@yourdomain.com>`. Defaults to `onboarding@resend.dev`, which only delivers to your own Resend account email |
| `REPORT_EMAIL_TO` | No | Currently unused: reports go to each business's owner, never to one shared address |
| `VISION_PROVIDER` | Later | `gemini` or `openai`. For the screenshot reader, not built yet |
| `VISION_MODEL` | Later | Model name; never hard-code it |
| `GEMINI_API_KEY` / `OPENAI_API_KEY` | Later | For the screenshot reader |

### 4. Run it

```powershell
npm run dev
```

Open http://localhost:3000, enter your email, and open the magic link. The first sign-in asks for a business name and what you call a site (Site, Project, Branch...), then creates your business with you as admin.

## Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Dev server (Turbopack). No service worker, so nothing is cached while developing |
| `npm run build` | Production build. **Uses webpack** (`next build --webpack`) because the Serwist service worker plugin is webpack-only |
| `npm start` | Serve the production build |
| `npm run lint` | ESLint |
| `npm run typecheck` | `tsc --noEmit` for the app and for the service worker (`tsconfig.sw.json`) |

Run `npm run lint` and `npm run typecheck` after changes, and `npm run build` before any deploy.

## Deploy to Vercel

1. Push the repo and import it in Vercel. The build command is already `npm run build`.
2. Add the environment variables above (Production, and Preview if you use it).
3. Add your Vercel domain to Supabase's redirect URLs (`/auth/callback`).
4. `vercel.json` schedules the monthly report at `0 1 1 * *` (01:00 UTC, 06:30 IST on the 1st). Vercel sends `CRON_SECRET` as a bearer token automatically when the variable is set.
5. To test the cron once deployed:
   ```powershell
   curl.exe -H "Authorization: Bearer YOUR_CRON_SECRET" https://YOUR-DOMAIN/api/cron/monthly-report
   ```
   It builds last month's report for every business and returns a per-business result.

## Install as an app (PWA)

The service worker is only active in production builds. To try it locally:

```powershell
npm run build
npm start
```

Then open http://localhost:3000 in Chrome. Install it from the address bar or the in-app banner. On iPhone, use Safari: Share, then **Add to Home Screen** (the app shows a hint).

The service worker caches only the app shell (scripts, styles, icons) and an offline page. It deliberately never caches pages, `/api/*` or Supabase responses, because they contain private financial data. Offline, you see a "You're offline" screen; saving a payment still needs a connection. Screenshot uploads retry automatically on network errors.

## Rules the code follows

- **IST everywhere.** Days and months use `Asia/Kolkata`. A payment at 11:50 PM on the 30th belongs to that month.
- **Money is never a float.** Amounts are `numeric(12,2)` in Postgres, strings in transit, and summed in paise. Indian grouping (₹1,86,300) via `src/lib/money.ts`.
- **Total expenses** = payments with status `paid` or `verified`, not deleted. Advances and reimbursements are included and shown separately by type.
- **Soft delete only.** Transactions are never hard-deleted; every change is written to `audit_log` by a database trigger.
- **Every query is scoped by `business_id`**, and RLS enforces it again. The active business comes from the session, never from the request.
- **Private files.** Screenshots and reports live in private buckets under `{business_id}/...` and are served only through short-lived signed URLs.
- **Humans confirm.** Suggested categories are flagged for review until someone confirms them.

## Project structure

```
src/
  app/            routes: (auth)/login, (app)/..., api/..., ~offline, manifest.ts, sw.ts
  components/     UI pieces (ui/ is shadcn)
  lib/            money, date (IST), categorize, reports/, pdf/, supabase/, ...
  proxy.ts        auth guard (Next 16's name for middleware)
supabase/migrations/   numbered SQL migrations
public/icons/          PWA icons
```

`CLAUDE.md` holds the full project rules and build plan.

## Known limits

- PDFs use built-in fonts with no rupee sign, so amounts read `Rs 1,23,456.00`, and names in non-Latin scripts show as `?`. Excel and the app show them correctly.
- Screenshot reading by AI, batch upload and the dealer/worker roles are not built yet.
