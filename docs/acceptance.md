# Acceptance checks

## Automated local checks

TypeScript, production compilation, input-validation tests, and browser workflows cover demo discovery, filters, favorite persistence, project details, separate download verification, profile edits, theme/mobile navigation, admin content CRUD, login verification, and unconfigured API denial.

An embedded PostgreSQL test applies the migration in PGlite with mocked Supabase auth/storage schemas, exercises the real OTP and rate-limit functions, and checks table/function access denial. This validates SQL behavior locally; it does not replace staging checks against Supabase Auth, hosted PostgreSQL, Storage, and Resend.

## Required live-service checks (not run without service credentials)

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
