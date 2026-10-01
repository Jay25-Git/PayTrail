# CLAUDE.md: PayTrail

Project context for Claude Code. Read this fully before writing code. Follow the build order and rules below.

## What this is

PayTrail by Nokto: a mobile-first web app (installable PWA) that tracks expenses for any business (the first customer is a solar distribution business: installation, shipping and worker costs such as food, room, travel, fuel, labour, freight, materials). Today these payments live in a WhatsApp group: a worker sends a QR, the owner pays, the worker sends back a screenshot. This app replaces that mess.

**Core flow:** upload payment screenshot -> vision AI extracts details -> auto-suggest category and site -> owner confirms in one tap -> record saved to per-site and per-person ledgers.

**Multi-tenant:** many businesses use one deployment. A user belongs to one or more businesses through `business_members` (role `admin`, `member` or `worker`). In v1 only `admin` and `member` (staff) have access; `worker` logins are v2, not built yet. Each business names its "site" concept via `businesses.project_label` (Site, Project, Branch...).

**Goal:** upload, glance, confirm in under 15 seconds per payment.

## Stack

- Next.js (App Router) + React + TypeScript (strict)
- Tailwind CSS + shadcn/ui
- React Hook Form + Zod (one Zod schema validates both forms and AI output)
- TanStack Query
- Supabase: Postgres, Storage (private buckets), Auth
- Vision AI: Gemini Flash-class or OpenAI mini vision model, selected by env vars
- Charts: Recharts. Excel: ExcelJS. PDF: `@react-pdf/renderer` (or pdf-lib)
- PWA: Serwist + web manifest
- Hosting: Vercel (app + API + Cron), Supabase (data)

Do not add new libraries without asking. Prefer what is listed above.

## Environment

Windows dev machine. Use PowerShell-safe commands (no `&&` chains that assume bash, no `rm -rf`, no `export`). Use forward slashes in code and imports.

Env vars (see `.env.local`, never commit it):

```
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=      # server only
VISION_PROVIDER=gemini          # or openai
VISION_MODEL=                   # model name lives here, never hardcode it
GEMINI_API_KEY=
OPENAI_API_KEY=
CRON_SECRET=
RESEND_API_KEY=                 # optional
REPORT_EMAIL_TO=                # optional, currently unused: reports are emailed to each business owner, never to one shared address
REPORT_EMAIL_FROM=              # optional, verified Resend sender; defaults to onboarding@resend.dev
```

## Commands

```
npm install
npm run dev          # local dev server
npm run build        # must pass before any deploy (uses --webpack: the Serwist plugin is webpack-only)
npm run lint
npx tsc --noEmit     # typecheck the app (run `npm run build` once first so Next generates its route types)
npm run typecheck    # app + service worker (tsconfig.sw.json)
```

Run `npm run lint` and `npx tsc --noEmit` after every meaningful change. Fix errors before moving on.

## Project structure

```
src/
  proxy.ts                        # auth guard (Next 16 renamed middleware to proxy)
  app/
    (auth)/login/page.tsx
    (app)/
      layout.tsx                  # bottom nav on mobile, sidebar on desktop
      page.tsx                    # dashboard (total boxes)
      add/page.tsx                # upload + review form
      daily/page.tsx              # day-to-day totals
      transactions/page.tsx
      transactions/[id]/page.tsx
      review/page.tsx             # needs-review queue
      sites/ , sites/[id]/        # ledger per site (UI label comes from businesses.project_label)
      people/ , people/[id]/      # person ledger
      reports/page.tsx            # monthly PDF archive + custom export
      settings/page.tsx
    api/
      extract/route.ts
      transactions/route.ts , transactions/[id]/route.ts
      onboarding/route.ts         # first login: create business + admin membership
      stats/route.ts , daily/route.ts , payees/route.ts
      reports/export/route.ts , reports/monthly/[month]/route.ts
      cron/monthly-report/route.ts
  lib/
    supabase/{client.ts,server.ts,admin.ts}
    vision/{index.ts,prompt.ts,schema.ts}
    pdf/monthlyReport.tsx
    business.ts                   # getActiveBusiness() from the session
    categorize.ts  hash.ts  money.ts
  components/
    UploadDropzone  ReviewForm  ScreenshotViewer  TransactionCard
    SiteLedger  Filters  StatCard
supabase/migrations/0001_init.sql
vercel.json                       # cron schedule
```

## Database (Supabase / Postgres)

Source of truth: `supabase/migrations/0001_init.sql`. Never change schema outside a new numbered migration file.

Tables: `profiles`, `businesses`, `business_members`, `sites`, `categories`, `category_rules`, `payees`, `transactions`, `payment_requests` (v2), `audit_log`, `monthly_reports`, `usage_log`.
Views: `site_spend`, `payee_totals`, `daily_spend`, `daily_spend_by_category`, `monthly_spend`.

Key rules:
- `transactions.amount` is `numeric(12,2)`. Never use floats for money.
- Unique indexes per business: `(business_id, utr)` and `(business_id, screenshot_hash)` (where not null and not deleted) are the duplicate guards. Also `(business_id, upi_id)` on payees and `(business_id, month)` on monthly_reports.
- Every tenant table has `business_id not null` (except `categories`, where null = global starter set). Views carry `business_id` and use `security_invoker`.
- Soft delete only (`deleted_at`). Never hard-delete transactions.
- RLS is enabled on every table. Policies are business-scoped via `is_member(business_id)` (admin or member) and `is_business_admin(business_id)`. There is no global admin.
- Storage buckets `screenshots` and `reports` are **private**. Serve files only through short-lived signed URLs.
- Storage paths start with the business id. Screenshots: `screenshots` bucket, `{business_id}/{yyyy}/{mm}/{uuid}.jpg`. Reports: `reports` bucket, `{business_id}/{yyyy}/{yyyy-mm}.pdf`. Storage RLS reads the first folder.
- `usage_log` counts vision extractions per business per IST month; call `increment_extraction(business_id)` on every model call.

## Multi-tenancy rules (do not break these)

- **Every query is filtered by `business_id`**, even though RLS also enforces it. Every insert sets `business_id`.
- The active business comes from the session via `getActiveBusiness()` in `lib/business.ts`. Never accept `business_id` from the client as the source of truth; derive it server-side and verify membership.
- The admin (service-role) client bypasses RLS, so code using it (extraction download, cron) must scope by `business_id` explicitly. The cron loops over all businesses and builds one report each.
- Never hardcode the word "Sites" in the UI. Use `businesses.project_label` (plural form derived in the UI). Internal table and route names stay `sites`.
- First login with no membership goes through `/api/onboarding`.

## Domain rules (do not break these)

1. **Total expenses** = all transactions with status `paid` or `verified`, `deleted_at is null`. Advances are included, shown separately by `type`.
2. **Timezone is IST (`Asia/Kolkata`) everywhere.** Day and month boundaries use IST, not UTC. A payment at 11:50 PM on the 30th belongs to that month.
3. **Currency is INR.** Format with Indian grouping (1,86,300) in the UI via `lib/money.ts`.
4. **Human confirms everything.** AI fills the form; nothing is final until the owner taps Confirm. Store raw model output in `extraction_raw`.
5. **Only successful payments count.** If extraction reads status `failed` or `pending`, show a warning.
6. **Duplicates:** check file hash first, then UTR. On a hit, show the existing record and disable Save.
7. **Never block the user.** If extraction fails or confidence is low, open the same form with the screenshot beside it for manual entry. Cash payments can be added without a screenshot (marked "No proof").

## Screenshot extraction (`/api/extract`)

Flow, in order:
1. Verify the caller is logged in.
2. Download the image from Storage with the service-role client.
3. Compute SHA-256. If it exists in `transactions.screenshot_hash`, return `{ duplicate: true, existing }`.
4. Call the vision model (provider and model from env) with the strict prompt in `lib/vision/prompt.ts`, plus active sites, categories and the pasted note.
5. Validate the JSON with the Zod schema in `lib/vision/schema.ts`. On parse error or timeout return `{ status: 'failed' }`.
6. If UTR exists, return duplicate.
7. Match payee: exact `upi_id`, else fuzzy name (`pg_trgm` similarity > 0.6).
8. Suggest category in this order: payee default -> keyword rules -> model suggestion -> null.
9. `needs_review = confidence < 0.85 OR missing required field OR category null`.

Prompt rules: return only JSON, never guess, use `null` plus `unreadable_fields` for anything unclear, dates as ISO 8601 with `+05:30`.

Personal UPI IDs (`payees.is_personal = true`) never auto-apply a default category.

## Monthly PDF report

- `vercel.json` cron: `0 1 1 * *` (01:00 UTC = 6:30 AM IST on the 1st), path `/api/cron/monthly-report`.
- The route requires `Authorization: Bearer ${CRON_SECRET}`; otherwise return 401.
- Builds the report for the **previous** month in IST. Page 1 shows the large TOTAL EXPENSES figure, payment count, change vs last month, daily average and the count of unresolved (needs-review or no-proof) payments. Then breakdowns (category, site, top 15 payees, type), day-by-day table with running total, and the full transaction list with a grand total.
- Upload to the private `reports` bucket and upsert `monthly_reports`. Optionally email via Resend (REST API, no SDK) to the business owner's account email.
- PDFs use the built-in fonts, which have no rupee sign: write amounts as `Rs 1,23,456.00` (`formatRs`) and pass text through `safe()`. Names in non-Latin scripts show as `?` in PDFs; Excel keeps them intact.
- Transaction types: `expense` (shown as "Direct"), `advance`, `reimbursement`. All count towards totals when paid or verified.
- A "Generate now" and "Regenerate" action must exist in the Reports screen.

## UI conventions

- Mobile-first. Bottom nav with a large centre **+** button; sidebar on desktop.
- Confidence colours on the review form: green = high, amber = please check, red = missing or duplicate.
- Show loading skeletons during extraction (2 to 4 seconds expected).
- Compress images in the browser (about 300 KB) before upload.
- Remember the last used site on the Add screen. Provide "Save and add another".
- Support batch upload: multiple screenshots extract in parallel into the review queue.
- Every screen needs empty, loading and error states.

## Code conventions

- TypeScript strict, no `any`. Validate all API input with Zod.
- Server-only code (service role key, vision keys) lives in route handlers or `lib/supabase/admin.ts`. Never import it into client components. Never put secrets in `NEXT_PUBLIC_*`.
- Use the Supabase server client with the user session for normal reads and writes so RLS applies. Use the admin client only where RLS must be bypassed (extraction download, cron).
- Keep components small. Put money formatting, hashing and categorization in `lib/`, not inline.
- Write every edit to `audit_log` (old and new data, who, when).
- No console logs of keys, screenshots or full model output in production.

## Build order (follow this, one phase at a time)

0. **Setup:** Next.js + Tailwind + shadcn/ui, Supabase project, run `0001_init.sql`, private buckets, first user signs in and onboards (creates a business), deploy empty app to Vercel.
1. **Core CRUD:** sites, payees, categories, manual Add form, transactions list with filters and totals, detail page with screenshot upload.
2. **AI extraction:** `/api/extract`, provider switch, Zod schema, hash and UTR duplicate checks, upload dropzone with compression, review form with colour cues, manual fallback.
3. **Smart categories:** payee matching, default-category learning, keyword rules, model suggestion, Needs review queue. Add the Today and This Month dashboard boxes here.
4. **Totals, ledgers, reports:** remaining dashboard boxes, Daily screen, site ledger, person ledger, Excel/PDF export, monthly PDF generator with Cron, reports archive.
5. **PWA and polish:** manifest, service worker, install prompt, batch upload, error states.
6. **V2 (do not start unless asked):** dealer and worker logins, request flow, role-based RLS, Android share-to-app.

Finish and verify each phase (build passes, manual test done) before starting the next. Ask before skipping ahead.

## Testing checklist before calling extraction done

- 30 to 40 real screenshots across GPay, PhonePe and Paytm, including blurry, cropped and dark-mode.
- Amount and UTR correct nearly every time.
- Failure paths: non-payment image, failed-payment screenshot, same file twice, re-screenshot of the same payment, image with no UTR.

## How to work in this repo

- Before large changes, state the plan in a few lines, then implement.
- Prefer small, reviewable commits with clear messages.
- If something in this file conflicts with the request, ask rather than guess.
- If a decision isn't covered here (new table, new dependency, change to money or date logic), ask first.
- Do not invent API behaviour for Supabase, Vercel or the vision providers. Check the current official docs when unsure.

## PWA and offline (Phase 5)

- Manifest: `src/app/manifest.ts`. Icons live in `public/icons/` (any + maskable) and `src/app/icon.svg`, `src/app/apple-icon.png`.
- Service worker source: `src/app/sw.ts` (Serwist). It is built to `public/sw.js` (gitignored) only in production builds; `next dev` has no service worker.
- The worker caches ONLY build assets, icons and fonts, plus the precached `/~offline` page. Never add runtime caching for pages, `/api/*` or Supabase responses: they hold private financial data that must not survive sign-out or leak on a shared phone.
- `/~offline` and `/login` must stay reachable without a session (they are listed in `PUBLIC_PATHS` in `src/proxy.ts`), because the offline page is fetched when the worker installs.
- Uploads retry on transient network errors (`lib/retry.ts`). Do not auto-retry non-idempotent calls such as creating a transaction.
- Install banner: `components/InstallPrompt.tsx` (native prompt, iOS hint, 14-day snooze).
- Check layouts at 390px wide. Every screen needs loading, empty and error states; app-wide fallbacks are `src/app/error.tsx`, `global-error.tsx`, `not-found.tsx` and `(app)/loading.tsx`.
