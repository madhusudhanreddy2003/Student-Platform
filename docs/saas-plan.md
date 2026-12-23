# Two-institute pilot

## Implemented

The existing account and content belong to CodeChamps. CodeBuilders is reserved as an inactive second workspace. Institute admins can only read or modify their own content, filters, students, invitations, events, and file references. Browser database roles retain default-deny access. Privileged server queries use an allowlisted tenant adapter with institute ownership derived from the authenticated account, never a request body.

The pilot supports one institute per account, with globally unique emails and Platform IDs. Cross-institute memberships and workspace switching are deferred. Categories and technologies have institute-specific names. Technology renames propagate only within their institute; linked filters cannot be deleted.

Database limits: 300,000,000 bytes of files, 100 assigned account IDs (including admins and unused invitations), and 20,000,000 bytes per upload. Concurrent reservations serialize on the institute row. Smaller image limits still apply. Admins see institute name, storage usage, assigned accounts, and upload limit. Disabling an institute blocks access without deleting content.

Private file ownership is checked before issuing links or attaching files to content. New paths include institute and user IDs; existing files retain their paths and belong to the original institute. Deleting content retains its stored files and storage usage. Failed or abandoned uploads may require operator reconciliation; no automatic orphan cleanup runs.

## Provisioning CodeBuilders

An operator supplies its administrator email using:

`node --env-file=.env.local --use-env-proxy scripts/configure-institute.mjs INSTITUTE_ID "CodeBuilders" ADMIN_EMAIL`

This activates the workspace, seeds filters, and prints a Platform ID bound to the administrator email. It does not send mail or set a password. The administrator registers and verifies their email before receiving access. Ordinary institute admins cannot grant administrator invitations or change institute ownership.

The Resend test sender currently only delivers to the owner's email. CodeBuilders onboarding needs email delivery to its administrator. Domain purchase remains deferred; OTP verification must not be removed to bypass that limitation.

## Validation and remaining work

Local tests cover migration preservation, scoped filter renames, capacity, default-deny access, and the tenant query adapter. Live fixture checks cover foreign institute records and deletions, file attachment/access denial, private downloads, favorites, OTP ownership and reuse, and account deactivation. Test fixtures are removed afterward.

The owner workspace at `/owner` now supports institute provisioning, admin invitations, manual payment records, subscription expiry, and suspension. See `docs/super-admin.md` for its permissions and workflow.

Pending: multi-institute memberships, logos/colors, self-service onboarding, filter hiding/reordering, actual bandwidth accounting, automated billing, external monitoring, and automated backup/restore drills. Signed-link authorization events do not measure actual downloaded bytes. Pilot quotas are application limits, not guaranteed Supabase free-tier capacity.
