# SaaS owner workspace

The owner signs in with the existing password-plus-email-OTP flow, and is redirected to `/owner`. The production owner's existing account has been provisioned in `platform_owners`. Owner grants require a trusted database operation; there is deliberately no public endpoint for granting owner privileges.

The owner has a separate `owner` role and cannot use institute-admin endpoints. Institute admins cannot edit or delete the owner. Historical institute references are preserved for existing records; they do not grant the owner institute-admin access.

## New client onboarding

1. Sign in as the owner using the existing password and the emailed OTP.
2. In **Onboard a new institute**, enter its name and first administrator's name/email.
3. Choose a free trial or paid subscription, a future expiry date, storage allowance, account limit (including invitations/admins), and maximum upload size.
4. For a paid subscription, record the amount in INR, receipt reference and payment date only after receiving payment externally. No payment is charged by this app.
5. Create the workspace. Institute, starter filters, admin invitation, optional receipt and audit entry are committed together. Retrying the same request returns the same invitation.
6. Copy/share the admin setup link. The recipient chooses a password, then verifies the emailed OTP. There is no shared or owner-visible password. Both password and OTP are required on subsequent logins.
7. Review the onboarding status under Institutes. Active workspace and active administrator are distinct states. An invitation alone is not a working login.
8. The institute admin can assign student Platform IDs, manage filters, publish projects/materials, and manage students within their own institute.
9. To renew, record the received payment and update the expiry in Manage institute. Suspend access there when needed; existing content is preserved.

The email test sender cannot deliver institute-admin OTPs yet. A verified sending domain is required before those administrators can complete registration. The dashboard displays this blocker; setup links are prepared for manual sharing without sending an invitation email automatically.

## Operations

- Add institutes with storage, account, and upload limits. New institutes default to inactive in the UI and receive starter category/technology options.
- Manage institute names, active status, quotas, and subscription expiry. Expiry is stored at the end of the selected UTC date. Null means no expiry. Suspension and expiry block institute users on their next request, without deleting content. Existing signed download URLs remain valid until their short expiration.
- Create institute-admin invitations using a name and email. This produces an email-bound Platform ID and registration URL. The owner shares these with the admin; the app does not send an invitation email automatically. Registration requires email OTP verification and never accepts a role or owner flag from the user. The assigned admin name is applied server-side. Passwords are chosen by the administrator and cannot be viewed by the owner.
- Record payments already received, with amount, currency, payment date, and reference. Money is stored in integer minor units. Supported UI currencies all use two decimal places. Duplicate references within one institute are rejected. These are manual records, not payment processing or bank verification. Recording payment does not automatically renew or activate access; edit institute status and expiry separately.
- Review recent payments, admin accounts, pending invitations, and owner activity.

Owner access remains available if the owner's institute is suspended or expired, so the owner can restore service. The owner's account itself must still be active, and every owner request checks the database grant. Institute admins cannot modify or delete another administrator. Ordinary users cannot query the owner, payment, or owner-audit tables directly.

## Current limits

The pilot still allows one institute per email. Invitations require an active institute with available account capacity. Resend test-sender restrictions still apply to registration OTP delivery. Invitation revocation, payment correction/refunds, automated billing, and temporary-password handover are not implemented. Operator review is needed for erroneous manual records. No payment gateway charges are initiated by this release.

## Validation

The live fixture suite verifies owner denial for signed-out users, students, and ordinary admins; institute creation; admin invitation roles; duplicate payment rejection; expiry denial; tenant isolation; and cleanup. Browser tests verify invitation form payloads, payment unit conversion, denied-owner screens, and mobile layout. No production payment records or client invitations are created by the tests.
