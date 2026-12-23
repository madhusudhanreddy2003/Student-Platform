# Acceptance checks

## Automated local checks

TypeScript, production compilation, input-validation tests, and browser workflows cover demo discovery, filters, favorite persistence, project details, separate download verification, profile edits, theme/mobile navigation, admin content CRUD, login verification, and unconfigured API denial.

An embedded PostgreSQL test applies the migration in PGlite with mocked Supabase auth/storage schemas, exercises the real OTP and rate-limit functions, and checks table/function access denial. This validates SQL behavior locally; it does not replace staging checks against Supabase Auth, hosted PostgreSQL, Storage, and Resend.

## Verified against the connected live services

The database and all four private buckets passed configuration checks. A private file upload and signed download passed. The owner confirmed email receipt and successful sign-in. Password recovery was tested with a temporary account: the old password and reused reset link were rejected, and the new password worked.

`scripts/check-workflows.mjs` exercises admin access denial, draft/published visibility, per-user favorites, material uploads and signed downloads, download-code ownership and single use, account deactivation, and self-deletion prevention. Run it explicitly with `node --env-file=.env.local --use-env-proxy scripts/check-workflows.mjs` against a running local app. It creates temporary accounts, server-created test sessions, records, and files, then removes them. It does not exercise email delivery or password login. All these workflow checks passed; fixture cleanup was verified.

Three browser tests in `tests/browser/live-catalog.spec.ts` use mocked responses to check empty-catalog guidance, clearing filters, and institute usage display. The local suite now has ten tests, including institute migration, quota, cross-institute relationship, and query-scoping checks.

The live workflow script additionally creates two temporary institutes and verifies foreign-institute catalog isolation, deletion denial, file access/attachment denial, storage quota rejection, and disabled-institute denial. These checks passed. The owner remains an active CodeChamps administrator; CodeBuilders is inactive pending onboarding. The production build passed.

## Additional rollout checks

The Super Admin release adds two owner-validation tests (12 local tests total), three owner browser tests (six live-mode UI tests total), and live checks for owner-only access, institute creation, admin invitations, payment-reference uniqueness, and subscription expiry. All passed. The mobile owner screen was visually reviewed; temporary institutes, users, invitations, and payment records were removed.

- Apply the migration in a clean staging Supabase project and confirm all tables/buckets are private and direct anon/authenticated calls are denied.
- Bootstrap one admin, assign two student IDs to two different emails, and register both. Reject unknown IDs, another email's ID, and already-claimed IDs. Confirm password verification alone does not create an app session.
- Exercise wrong, expired, reused and concurrently submitted OTPs; only one verification may consume a challenge. Verify login/signup codes cannot authorize a project download and another student's session cannot consume it.
- Save different favorites in two isolated browser sessions. Confirm neither student can read or edit the other's profile, favorites, avatar or sessions, even with modified request payloads.
- Call every admin endpoint as a student and while signed out. Expect 403/401. Deactivate a student and confirm all protected routes deny the session immediately.
- Publish/unpublish a real project and material, upload their files, and download them. Verify private object paths alone cannot retrieve files. Confirm signed project URLs expire after 60 seconds.
- Upload PNG/JPEG/WebP avatars and reject SVG, oversized files and mismatched image signatures. Check replacement/removal.
- Verify email delivery for signup, login and download with the configured sender. Exercise delivery failure and inspect the critical event.
- Test scheduled announcements, dashboard banners and post-login popups. Ensure no banner appears on login or signup. Try unsafe HTML; the server must sanitize it and the iframe must block scripts.
- Run a database/storage restore drill and configure external alerting before admitting real students.
