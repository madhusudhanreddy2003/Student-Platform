# Operations and remaining production work

## Backups and recovery

Enable scheduled Supabase database backups (and point-in-time recovery if your plan supports it). Database backups do not replace Storage object backups. Export private bucket objects separately using a trusted server-side process and record object paths/checksums alongside the database snapshot timestamp. Keep secrets out of snapshots committed to Git.

At least monthly, restore a snapshot into an isolated staging project, restore the matching storage objects, and check profile/Platform ID references, object counts, published-file paths, and login/download/favorites flows. Do not switch production traffic until those checks pass. Use retention and access controls suitable for student personal data. No cloud backup job is provisioned by this repository.

## Retention

Schedule database cleanup of expired sessions and OTP challenges, stale rate-limit rows and old events according to your retention policy. Example maintenance queries, to run through a trusted scheduled database job:

```sql
delete from public.sessions where expires_at < now();
delete from public.otp_challenges where expires_at < now() - interval '1 day';
delete from public.rate_limits where resets_at < now() - interval '1 day';
-- Choose an event retention period appropriate to your institution.
delete from public.events where created_at < now() - interval '90 days';
```

Content deletion detaches database records, but uploaded files are retained to avoid accidentally destroying shared or recoverable assets. Inventory and remove unreferenced objects after a retention window. Avatar replacement/removal attempts to remove the old avatar immediately. Account deletion cascades database-owned records; review associated storage separately.

## Monitoring and limitations

The admin panel displays operational events and critical severity, including email-delivery failures. External alert delivery, a scheduled backup runner, centralized error aggregation, and client-error reporting still require operational integration. Self-service email changes, bulk import, advanced analytics, automatic malware scanning, and email/Platform ID reassignment after registration are not implemented. Pending registrations whose verification challenge is lost can be deleted by an admin and re-registered with their existing manual ID; do not manually activate an unverified account.

Password recovery is available through an operator-issued email: run `node --env-file=.env.local --use-env-proxy scripts/send-password-reset.mjs ACCOUNT_EMAIL` after the account owner requests a reset. The script sends the link through Resend without printing it. The user chooses a new password on `/reset-password`; successful resets remove existing application sessions and OTP challenges. There is no public self-service reset-request form yet. The current Resend test sender is restricted to the owner's email; a verified sending domain is deferred.

No Supabase project, Resend account, verified sender domain, paid service, or production deployment is created automatically. Live OTP delivery, SQL execution, and storage access must be verified against your configured services before rollout. Configure host/proxy request-size limits for file uploads; use a long-running Node host if your serverless provider's request limit is lower than the supported file sizes.
