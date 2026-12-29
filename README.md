# Momentum OS

Momentum opens on Today. Add a dated task, plan a week, or create a goal with an optional deadline. New workspaces start empty.

## What's included

- **Projects** lets you create a blank project, course, session series, creative studio, personal brand, or client pipeline. Sessions includes Speakers. Existing records are grouped under their original project names.
- **Week** lets you add weekly goals and schedule tasks on individual days.
- **Dashboard** separates today's plan from the selected month's paid sales and revenue, with outreach, creative progress, real follow-ups, upcoming sessions, and project visibility.
- **Today** supports dated tasks, three high-priority outcomes, timeboxes, estimates and actual time, reordering, explicit carry-forward, focus mode, and daily reflections. Editable recurring plans are generated once when a local day is first opened; they start incomplete.
- **Course Growth** records products, paid/pending/refunded sales, enquiries, campaigns, and manually logged promotions. Only positive-amount records marked `paid` count as sales and realised revenue.
- **Client Pipeline** stores prospects, separate research dates and interaction records, follow-ups, deal values, and a separate job-application list. Only recorded outreach and sent follow-ups count as outreach; research and replies do not.
- **Creative Studio** manages briefs, deadlines, stages, output links, and project-to-content relationships. A completed stage records its actual completion time.
- **Next Chapter** manages sessions, guest details, a generated session checklist and linked planning tasks. The **Speaker Register** tracks invitations, confirmations, dates, asset requirements, flyer approval and follow-up history separately from the course promotional-partner workflow. Session content and AI-assisted content require explicit human approval before being marked published or distributed.
- **Personal Brand** manages an idea bank and date-ordered content list, platforms, drafts, project/session links, and manually recorded publication states. It does not publish externally.
- **Goals** connects dated goals to weekly goals and tasks. Each level can also stand alone. Choose manual progress or a source such as paid sales, revenue, completed tasks, or publishing.
- **Weekly Review** derives its numbers from recorded activity and saves reflections. Settings cover profile, working hours, timezone, recurring plans, platforms, theme, in-app attention badges, products, cycles, and JSON export.
- **Cycle rollover** archives the active cycle, accepts new targets and objectives, and optionally creates linked copies of unfinished tasks while marking the originals as carried. Projects, prospects, and content remain available. Historical sales and targets are retained. A reminder appears when an active cycle is in the past; rollover is deliberately user-initiated, not silent.
- **Team Workspace** shares intentionally created goals and assignments without sharing the owner's personal data. Members see shared goals, the team roster, and their own assignments and discussions. Owners and managers can manage and review shared work. Assigned team work appears separately in the owner's My Day when due and never changes personal task metrics. Team members get their own Momentum OS portal and appearance preference.

The white-first Light appearance is the default across personal and team workspaces. In **Settings → General → Appearance**, you can also choose Dark or have the interface follow your device, then save. A one-time migration changes the previous automatic default (and untouched legacy dark defaults) to Light; explicit Light/Dark choices and all workspace records are retained. A later System selection is never reset on restart.

## Upgrading an existing installation

Apply `supabase/migrations/20261229000100_project_tools.sql` to the existing PostgreSQL schema before deploying this version. SQLite upgrades on startup. Both add `work_spaces` and nullable `work_id` references. Existing rows keep their original links. The existing `workspace_id` fields on speakers and goals identify their project. Project records are grouped by `src/lib/workspace.ts`. Team accounts remain separate.

## Architecture

The interface uses React, TypeScript, Vite, and a reusable component/design system. Two persistence modes now exist. The original Express API persists data in a relational SQLite database using Node's built-in `node:sqlite` (experimental in Node 22); it remains the default for the local/sandbox preview. **Momentum AI** adds a managed PostgreSQL backend on the connected Supabase **Momentum** project: versioned migrations, row level security, Supabase Auth, RPC functions and a deployed Edge Function REST API. See [Momentum AI — cloud backend](#momentum-ai--cloud-backend) and `supabase/README.md`.

- **Permanent layer:** owner/profile and preferences, products, projects, prospects, jobs, sessions, and content.
- **Cycle and execution layer:** operating cycles and targets, tasks, sales, enquiries, campaigns/promotions, interactions, session checklists, daily notes, and weekly reviews. Links associate cycle-specific records with their cycle and connect content to projects or sessions.
- **History:** cycle-specific sales are never reset during rollover; the selected cycle determines monthly sales/revenue. Weekly and daily figures are computed from the dates and statuses of actual records. Archived cycles remain selectable.
- **Shared layer:** team workspaces, membership roles, invitations, goals, assignments, comments, and activity are stored separately from personal records. Goal progress is entered deliberately, not inferred from task states. Server-side filters and authorization—not just navigation—restrict what each account can read or change.
- **Privacy:** production mode has one owner account and invited team accounts. Passwords use bcrypt; random session and invitation tokens are stored as hashes. Sessions use HttpOnly cookies and CSRF protection. Personal APIs are owner-only. Team accounts receive no seeded personal cycles, tasks, or financial records. Input and cross-record references are validated server-side. The first owner account must be created immediately after deployment.

The schema is in `server/schema.sql`; personal API validation and cross-record rules are in `server/validation.ts` and `server/index.ts`; team authorization and workflow rules are in `server/team.ts`. `src/lib/metrics.ts` contains the derived personal reporting rules. Existing databases receive additive settings, account-type, and team-table migrations without deleting records. Accounts from the earlier GitHub team draft are classified as team-only; any personal rows it seeded for them are retained but no longer exposed through personal APIs. Future schema changes should be introduced as explicit, versioned migrations.

## Momentum AI — cloud backend

The connected Supabase project **Momentum** now hosts the production backend:

- **30 Postgres tables** covering the personal workspace, the deliberately separate shared team workspace, and a new Momentum AI layer (`ai_suggestions`, `ai_daily_briefs`, `ai_runs`, `activity_events`).
- **Supabase Auth** replaces bcrypt/cookie sessions in cloud mode. A trigger seeds each new owner with editable settings, the *Graphic Design with AI* product, the monthly cycle and a private team workspace. Team accounts receive no personal records.
- **41 RLS policies** isolate every account. The anonymous/publishable key has no table privileges; the service-role key is never used by browser code.
- **Postgres RPCs**: `momentum_health`, `workspace_bootstrap`, `command_centre`, `ensure_daily_plan` (the goal-driven daily planner) and `generate_ai_suggestions` (rules-based briefing from real records).
- **Edge Function `momentum-api`** exposes a CORS-enabled REST API at `/functions/v1/momentum-api`. It verifies the caller's JWT and runs all queries as that user, so RLS remains the final authorization boundary.

Open **Momentum Cloud** in the app sidebar to see the live health check, create the owner account, build a daily plan, generate a brief and review the AI inbox. The browser talks to Supabase directly; the sandbox itself has restricted outbound network access, so the health check needs a normal network connection from your device.

```bash
# .env.local (gitignored) — publishable key only, never a secret key
VITE_SUPABASE_URL=https://<project-ref>.supabase.co
VITE_SUPABASE_ANON_KEY=<publishable key>

npm run verify:cloud   # optional health check from a machine with internet access
```

Full schema, endpoint list and limits: [`supabase/README.md`](supabase/README.md). SQL source of truth: `supabase/migrations/`; API source: `supabase/functions/momentum-api/index.ts`.

### Safe connection to the existing project

An evidence-based audit of the **exact** Momentum project (tables, migrations, policies, data), the additive `momentum_os` PostgreSQL schema, the server-side `pg` layer, the SQLite→PostgreSQL import script and the Netlify configuration are documented in [`docs/SUPABASE-AUDIT.md`](docs/SUPABASE-AUDIT.md). No existing table or row was dropped, renamed or overwritten; no new Supabase project was created. Env var **names only**: `DATABASE_URL` (server-only secret, Netlify Environment variables), `PG_POOL_MAX`, `MOMENTUM_PG_ROUTES`; the browser receives only the public `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY`.

```bash
npm run verify:cloud   # live Edge Function health
npm run verify:db      # real PostgreSQL write/read round trip (needs DATABASE_URL)
npm run import:sqlite  # repeatable FK-safe import, only if production SQLite data exists
```

The Express data layer is now fully async. With no `DATABASE_URL` it uses the original local SQLite database (preview, dev and tests); with `DATABASE_URL` set it uses the `momentum_os` PostgreSQL schema on the existing Momentum project via `server/postgres.ts` — every query awaited, every route handler async, transactions kept atomic with a per-request pooled client. Auth, CSRF, ownership scoping, role checks, API response shapes and export redaction are preserved. Verified with 10 PostgreSQL acceptance tests plus the 47 existing SQLite-mode tests; see the status table in the audit document. A deployed Netlify function reaching Supabase has not been verified from this sandbox — that still needs `DATABASE_URL` in Netlify and a deployed URL.

> **Integration status.** The existing workspace pages still read and write through the local Express/SQLite API. The cloud backend is live and fully usable from the Momentum Cloud page; wiring the rest of the UI to the cloud adapter is the next step. The AI layer is deterministic (`rules-v1`) and never fabricates sales, outreach or completed work — an external model can replace it later.

## Run locally

Requires **Node.js 22.13+** and npm. Node's SQLite API is experimental in the current runtime and may emit a warning.

```bash
npm ci
npm run dev
```

Open `http://localhost:5173`. On first use, create the owner account with an email and a password of at least 12 characters. The API listens on port 3001 and Vite proxies `/api` to it; browser code never calls a separate localhost service. The private local database defaults to `data/workspace/momentum.sqlite`. It is ignored by Git.

### Invite and work with a team

1. In a private HTTPS deployment, sign in as the owner and open **Team Workspace → Invite member**. Managers can invite members; only the owner can invite managers.
2. Enter the recipient's email and create the link. The application **does not send email**: copy the link and deliver it privately yourself. It is shown once, is valid for seven days, is bound to that email, and can be used once. A lost link can be revoked and recreated. A link is a bearer secret; this MVP does not independently verify control of the mailbox, so verify the recipient and share it securely. Existing accounts cannot yet be added to a team.
3. The recipient opens the link, enters the same email, creates a password of at least 12 characters, and signs in to their own team portal. Invited accounts have no access to the owner's personal API, finances, clients, tasks, or notes. All members can read shared goals and the team roster; members see only their own assignments and associated comments/activity. Owners and managers can see all **team** assignments, so do not put personal information in shared records.
4. An owner or manager creates a shared goal or assigns work to an active teammate. A different active owner/manager must be selected as reviewer. The assignee starts and submits the work with a description or link; the designated manager or the owner reviews it, requests changes with feedback, or explicitly approves it. The assignee cannot approve their own work. The owner can replace an unavailable reviewer after submission without changing the submitted work. Approved work can then be marked complete by the reviewer or owner. Goal progress remains a separate, manual input.
5. The owner can change member/manager roles, and the owner or a permitted manager can suspend and restore member access. Suspension revokes existing sessions. A manager cannot manage the owner or another manager. Team work refreshes on focus and periodically while the page is visible; a connection error is shown rather than silently treating stale data as current.

For an **isolated, unauthenticated sandbox only**:

```bash
npm run dev:preview
```

Preview uses a separate `data/preview` database and opens automatically. **Anyone with access to a preview URL can access its preview data. Do not use real private information in preview mode.** Preview mode is disabled when `NODE_ENV=production`; it is not a production authentication mechanism.

### Browser-only visual demo

To make a portable preview that opens directly in Chrome without running a server:

```bash
npm run build:preview
# Open preview-dist/index.html in your browser.
```

The standalone preview starts empty and saves changes in this browser only. Clearing browser data can remove the preview records. Keep sensitive data out of the preview. To build a separate example with sample activity, run `node --import tsx scripts/build-preview.ts --personal` after `npm run build:preview`. The two builds use different storage keys. Neither reads the production database.

```bash
npm test          # business rules, authentication, persistence, and rollover
npm run build     # type-check and build the client
npm start         # serve the built client and API in production mode
```

## Deployment and environment

Copy `.env.example` to `.env` if desired, or provide environment variables through your host. The server reads `.env` with `dotenv`; process environment variables take precedence.

| Variable            | Purpose                                                     | Default                                              |
| ------------------- | ----------------------------------------------------------- | ---------------------------------------------------- |
| `PORT`              | API / production web server port                            | `3001`                                               |
| `DATA_DIR`          | Directory for the SQLite database                           | `./data/workspace` (or `./data/preview` for preview) |
| `MOMENTUM_API_PORT` | Optional Vite proxy target port when different from `PORT`  | `PORT` / `3001`                                      |
| `MOMENTUM_PREVIEW`  | `1` enables insecure sandbox sign-in in non-production only | disabled                                             |
| `NODE_ENV`          | `production` enables secure cookies and serves `dist`       | development                                          |
| `VITE_SUPABASE_URL` | Momentum Cloud project URL (browser, publishable)          | unset — cloud page shows setup instructions          |
| `VITE_SUPABASE_ANON_KEY` | Momentum Cloud publishable/anon key (browser)         | unset — protected by RLS                             |

For production, run `npm ci`, `npm run build`, then `npm start` behind an HTTPS reverse proxy. Set `DATA_DIR` to a **durable, private, writable volume**; application files and ephemeral containers alone are not durable storage. Protect the initial setup URL and create the owner account immediately. The proxy should strip untrusted forwarded headers and apply its own rate limiting. Secure cookies require HTTPS for remote access. Back up the database volume regularly using a SQLite-consistent backup (or stop the server before copying the database and its WAL files); the in-app JSON export is an additional portable backup. Do not commit databases, exports containing personal information, `.env`, or credentials.

This SQLite deployment is intended for **one server instance / one owner and one shared team**, not serverless or multi-instance shared storage. The Express API is now fully async: with `DATABASE_URL` set it uses the `momentum_os` PostgreSQL schema on the existing Supabase Momentum project instead of SQLite, which is what the Netlify Function does. The sandbox preview is not a production deployment. The in-app JSON export includes personal records and shared team work but omits passwords, sessions, and invitation token hashes; it cannot restore accounts. A durable SQLite backup is required for full recovery in SQLite mode.

## Netlify deployment

`netlify.toml` builds `dist/`, publishes it, and routes `/api/*` to
`netlify/functions/api.ts` **before** the SPA fallback. The Function serves the
async PostgreSQL API and fails closed with 503 when `DATABASE_URL` is absent.

| Variable | Required | Notes |
| --- | --- | --- |
| `DATABASE_URL` | **Yes** | Server-only secret — pooled connection string from the existing Momentum project. Never `VITE_`, never committed. |
| `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` | Yes (build) | Public publishable values; Vite bakes them into `dist/` at build time. |
| `PG_POOL_MAX` | No | Default 5; keep low for serverless. |
| `NODE_ENV` | Auto | `production` on Netlify. |
| `MOMENTUM_PREVIEW` | Must be unset | Never `1` on a real deployment. |

Full instructions, the exact deploy commands, the post-deploy verification
script and the current deployment blockers are in
**[docs/NETLIFY-DEPLOYMENT.md](docs/NETLIFY-DEPLOYMENT.md)**. Quick checks:

```bash
npm run verify:netlify -- --url https://YOUR-SITE.netlify.app
npm run verify:netlify -- --url https://YOUR-SITE.netlify.app --acceptance
```

No Netlify deploy has been created from this sandbox (no Netlify connector,
token, site ID or reachable Netlify API). No database secret is committed.

## Deliberate limits / future phases

This is a working MVP, not the entire long-term specification. The managed Supabase database, auth, RLS, RPCs and REST API are now built; **not yet implemented**: switching the existing workspace pages from the local adapter to the cloud adapter, a real LLM behind the rules-based suggestion engine, scheduled cron planning, account recovery, email delivery or independent mailbox verification, adding existing accounts to a team, multiple team workspaces, in-app JSON restore or CSV export, external integrations or notifications, file uploads, automatic session generation, a drag-and-drop calendar, dedicated guest/customer directories, detailed campaign/content performance analytics, and a dedicated end-of-month review form. Campaign results, session transcripts, guest names, and other context can currently be recorded as notes or fields. Project/task time is entered manually. No AI drafting, payment processing, WhatsApp/email sending, or publishing is performed by the app. The user must explicitly record those actions elsewhere and log what actually happened.

## Goal hierarchy

Dated goals, weekly goals and tasks use the existing tables
(`monthly_goals`, `weekly_goals`, `goal_links`, `tasks.weekly_goal_id`) with
owner scoping, foreign keys and indexes. See [`docs/GOAL-HIERARCHY.md`](docs/GOAL-HIERARCHY.md)
for the schema, the owner-only backfill, progress-source rules and the current
release status. No existing records are deleted or reseeded.

## GitHub

This checkout already has `origin` configured for `Sainchigreat/Personal-Dashboad`; the repository is the source of application code, not of private database records. Continue development on the existing Arena session branch. To sync after reviewing the changes:

```bash
git status
git diff
# Commit your reviewed changes if they have not already been committed.
git push origin <your-working-branch>
```

Open a pull request from that branch when you want to merge the work. No repository credentials are needed in the codebase.


## Sign up, sign in and private workspaces

Momentum OS is a multi-user platform. The sign-in screen shows **Sign in** and
**Create account** tabs; a new visitor registers with a name, email and a
12-character password and gets an independent, clean private workspace. No
course, sales target, November goal, team assignment or daily routine is copied
into another account. Existing users sign in directly; invitations, team
membership and workspace isolation are preserved.

## Chisom's personal November plan

Chisom's plan belongs to **one verified account only** (`personal_plan_owner`
marker / `MOMENTUM_PERSONAL_OWNER_EMAIL`, server-side). Data lives in
`server/personalPlan.ts`; `npm run reconcile:personal -- --owner-id <id> --apply`
applies it idempotently. All other accounts start clean and build their own
routine through Settings.

- **Prospecting:** research is delivered by the separate prospect-research
  system as a daily prospect report. Chisom reviews the report, sends 20
  targeted proposals/outreach messages, logs them and follows up. There is no
  job-search task, no 5/6/8 AM batches and no "research 20 businesses" task.
- **Course growth:** daily promotion, enquiry/warm-lead follow-up and three
  Graphic Design with AI promotional partners (not Next Chapter speakers).
- **Publishing:** a fixed Monday–Sunday calendar (Monday selected post, Tuesday
  Carousel 1, Wednesday Brand Identity Project 1 + campaign output, Thursday
  Carousel 2 + YouTube tutorial, Friday Next Chapter content, Saturday Brand
  Identity Project 2 installment, Sunday Creative Studio Project 2 output). No
  generic publishing item is generated when a specific publication is scheduled.
- **Four distinct project tracks:** Creative Studio Project 1 (social-media
  campaign), Creative Studio Project 2 (flyer), Brand Identity Project 1,
  Brand Identity Project 2. Sunday adds the full weekly review, writing and
  next-week planning session.
- **Five monthly goals:** Graphic Design with AI course (₦1,000,000 revenue /
  ₦14,900 / ~68 sales / 17 weekly), Next Chapter, Cartridge, Personal brand and
  creative development, Client acquisition. November 2–8 weekly outcomes are
  linked to them. Sales, publishing and project progress come from real records;
  activity goals come from linked completed tasks counted once.

The date-aware planner (`ensureDailyPlan`) is scoped by owner; it never injects
Chisom's weekday schedule into another workspace. Supabase Auth's
`handle_new_user` / `ensure_daily_plan` are likewise neutral: new Auth accounts
get clean defaults only. See `docs/PERSONAL-PLAN-CORRECTIONS.md`.

