# System architecture

## Components and trust boundaries

The browser renders Next.js pages and calls same-origin `/api` routes. Supabase Auth manages password identities. Next.js validates passwords with Supabase, then performs a separate email OTP before issuing the application session. Supabase access tokens from password verification never leave the server and are not accepted as application sessions.

The application uses an eight-hour opaque session cookie. Only a SHA-256 token digest is stored in PostgreSQL. Each request loads the session and active profile, then applies its resource and role checks. Service-role credentials bypass RLS, so the server authorization checks are essential. Database privileges for anon/authenticated roles are revoked and RLS is enabled on every application table. Storage buckets are private with no public policies.

## Data model

- `auth.users` → `profiles`: one identity per student/admin; name, phone, email, manually assigned Platform ID, role and status.
- `platform_ids`: unique manually assigned ID and lowercase email; claim binds the ID to one Auth user. Concurrent registrations use a conditional claim and clean up losing users.
- `projects` → `categories`: project metadata, technologies, private ZIP path and image paths.
- `materials`: published study-document metadata and private object path.
- `favorites`: user/item/kind composite key; every read/write is scoped to the signed-in account.
- `banners`: type, content, sanitized HTML, publication flag and optional schedule.
- `sessions`, `otp_challenges`, `rate_limits`: server-only authentication state. OTP consumption uses row locks in a PostgreSQL transaction.
- `events`: administrative, authentication, file and download activity; no passwords, OTPs or raw session tokens are logged.

## Authentication sequence

Registration requires a matching unclaimed Platform ID and email. A pending Supabase identity and profile are created. Signup OTP success confirms the email and activates the profile. Login verifies the password using Supabase Auth, sends a purpose-specific email OTP, then creates an application session on OTP success. Admin login uses the same sequence and additionally requires the stored admin role.

The OTP RPC checks purpose, expiry, consumed state, attempt count and optional expected user under a row lock. Login/signup challenges cannot authorize downloads. Download verification also rechecks the project's published state and file availability before issuing a signed URL. Signed URLs can be reused by their holder until their 60-second expiry; they are not single-use file streams.

## API map

| Endpoints                                                           | Access / purpose                                                     |
| ------------------------------------------------------------------- | -------------------------------------------------------------------- |
| `POST /api/auth/register, login, verify, resend`                    | Public, constrained validation and rate limits                       |
| `POST /api/auth/logout`                                             | Revokes current cookie session                                       |
| `GET /api/catalog`                                                  | Active account; published catalog, own favorites/profile             |
| `POST /api/favorites`                                               | Active account; own collection only                                  |
| `PATCH /api/profile`, `DELETE /api/profile/photo`                   | Active account; own editable fields/photo                            |
| `POST /api/downloads/request, verify`                               | Active account; separate project-bound download OTP                  |
| `POST /api/materials/download`                                      | Active account; published study documents                            |
| `POST /api/images, uploads`                                         | Own avatar or published project image; content uploads require admin |
| `/api/admin/projects, materials, banners, categories, technologies` | Admin GET/POST/PATCH/DELETE                                          |
| `/api/admin/students`                                               | Admin list, assign ID, edit, deactivate or delete account            |
| `GET /api/admin/events`                                             | Admin; latest 200 events                                             |

Image signatures are checked for PNG/JPEG/WebP; SVG/HTML uploads are not allowed as images. File size limits are enforced in both API and storage configuration. Files should undergo operational malware review before publication; automatic malware scanning is not implemented.
