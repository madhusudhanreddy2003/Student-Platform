# Institute SaaS implementation sequence

Current release remains a single-institute application. Do not onboard unrelated institutes until isolation checks pass.

## Filter management

Implemented: category/technology CRUD, usage counts, technology rename propagation to projects and materials, deletion protection for used filters, catalog refresh after edits.

Next: stable filter identifiers, visibility and display order, replacement of a used filter during deletion. Retain hidden options in admin editors while excluding them from student filter menus.

## Institute isolation

Introduce institutes and memberships rather than adding an institute field to the global user identity. A user may belong to multiple institutes with different roles. Sessions must select an institute and every request must verify active membership. Platform IDs and filter names become unique within an institute, not globally.

Backfill the existing data into the owner's initial institute. Scope projects, materials, banners, favorites, invitations, events, and challenges to it. Use composite foreign keys to prevent cross-institute references. Replace technology text arrays with scoped relation rows before exposing institute-specific filters.

The current server uses privileged Supabase clients, so RLS alone does not protect tenant access. Scope every query and mutation by the verified institute, including admin endpoints, signed URLs, uploads, OTP targets, and deletions. Add database policies for normal user access and minimize privileged operations. Store new files under institute-scoped prefixes; migrate existing file references without losing access.

Gate release on two-institute tests covering guessed IDs, role differences, sessions, invitations, file paths, signed downloads, and OTP ownership. Preserve the owner's current account throughout migration.

## Onboarding and branding

After isolation passes, add institute creation, owner membership, workspace selection, name/logo/colors, invitations, and setup progress. Keep platform-operator privileges separate from institute admin privileges. Run a small pilot before opening public signup.

## Limits and subscriptions

Meter students and storage per institute. Enforce quotas on the server. Choose billing provider, currency, prices, trial length, and cancellation policy before implementing checkout and verified, idempotent billing webhooks. Domain purchase and broad email delivery remain deferred by the owner.
