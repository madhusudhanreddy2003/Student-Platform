# Student Platform

A responsive Next.js student project and study-material platform based on the supplied platform blueprint. Includes an interactive browser-only demo and a server-backed implementation for Supabase and Resend.

## Local preview

```sh
npm ci
npm run dev
```

Open http://localhost:3000. Without Supabase credentials the app displays **Demo workspace**. Demo edits and favorites are stored in that browser's local storage, not on a server. Demo OTP is `123456`. The demo download produces an explicitly labeled text receipt, not project source code. Photo/document uploads and student provisioning require live services. Reset demo data by removing the `sp-demo-v1` local storage key.

## Live setup

Run `npm run check:live` after entering the server configuration. It reports missing settings and checks database tables and private storage without sending emails or printing credentials. Partial configuration shows a setup page instead of silently falling back to a demo. Mode is determined at request time, so restarting with the completed configuration enables live services without baking a demo flag into the build.

For a temporary no-domain test, Resend's `Student Platform <onboarding@resend.dev>` sender can send only to the email address of your Resend account. Use that same email for the test admin and OTP checks. A verified sender domain is required before sending to students; this restricted test setup is not production launch readiness.

1. Create a Supabase project and apply the SQL files in `supabase/migrations` in numeric order, once each. They create the private platform tables/buckets and migrate them into institute workspaces. For existing projects apply only unapplied migrations after reviewing their data migration steps.
2. Copy `.env.example` to `.env.local`. Configure `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `RESEND_API_KEY`, `EMAIL_FROM`, `APP_ORIGIN`, and `OTP_SECRET` (a random value of at least 32 characters). Use a verified Resend sender domain. Keep service-role and email credentials server-only; never use `NEXT_PUBLIC_` for them.
3. Set `APP_ORIGIN` to the exact HTTPS origin of the deployed app. State-changing endpoints enforce this origin. Production session cookies are Secure, HttpOnly, SameSite=Lax, and expire after eight hours.
4. Bootstrap an admin using the instructions below. Students cannot choose their role or create their own Platform IDs.
5. Sign in at `/login`, complete the email OTP, then open `/admin`. Assign each student an email-bound Platform ID. Students register at `/signup` using exactly that ID and email.
6. Add categories and technologies, create projects/materials, upload real files, then mark records as published. Empty live databases deliberately show empty states, not demo content.

### Bootstrap the first admin

Find the intended institute UUID in the `institutes` table. An operator can issue an email-bound admin invitation:

```sh
node --env-file=.env.local --use-env-proxy scripts/configure-institute.mjs INSTITUTE_UUID "Institute name" admin@your-domain.com
```

The script prints a Platform ID. The account owner uses it at `/signup`, chooses their password, and verifies their email before receiving admin access. The current pilot supports one institute per email address. See `docs/saas-plan.md` for limits and remaining rollout work.

Admin and student sign-in both require a password plus an email OTP. Admin privilege is read from the database for every request; there is no client-side role override. To promote another administrator, use a reviewed database operation, not student-supplied metadata.

## Features

- SaaS owner workspace at `/owner`: create institutes, manage limits and expiry, issue institute-admin invitations, record received payments, and review owner activity. Owner grants are separate from institute-admin roles. See `docs/super-admin.md`.

- Project search, categories, technology filters, sorting, dedicated project pages, sample-image gallery, requirements and architecture sections.
- Separate signup, login and download OTP purposes. Download challenges are bound to a user and a project; successful verification issues a 60-second signed download URL.
- Account-specific project/material favorites, profile edits, avatar upload/replacement/removal, study-material downloads, dark mode and mobile navigation.
- Admin CRUD for projects, materials, categories, technologies and announcements; private uploads; manually assigned Platform IDs; student name/phone edits, deactivation and deletion; operational event viewer with critical severity.
- Scheduled banners, announcements and post-login popups. HTML is sanitized on the server and displayed in a sandboxed iframe. Banners never appear on login/signup screens.
- PostgreSQL-backed rate limits and atomic OTP consumption, max five verification attempts, five-minute expiry, hashed sessions and keyed OTP digests. Direct anonymous/authenticated database access is denied; scoped server endpoints use service-role access.

## Verification

```sh
npm run typecheck
npm test
npm run build
# Start the app, then run browser workflows using installed Chromium:
npx playwright test
```

Set `CHROMIUM_PATH` when Chromium is not at `/usr/bin/chromium`. Demo browser tests expect Supabase environment variables to be unset. See `docs/acceptance.md` for live-service validation, which cannot run without a configured Supabase project and email provider.

## Deployment and operations

Run `npm run build` followed by `npm start`, or deploy to a compatible Next.js host with the environment variables above. TLS is required in production. Do not deploy real student data until the live acceptance checklist passes.

See `docs/architecture.md` for the system model and `docs/operations.md` for backups, recovery, retention, and known limitations. Project ZIPs and study resources must be supplied by your administrators; the interface examples are not complete downloadable academic projects.
