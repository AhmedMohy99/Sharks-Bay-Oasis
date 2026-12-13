# Deployment — Cloudflare Pages

## Architecture

The production site is the existing Cloudflare Pages project `sharks-bay-oasis-website`, connected to this GitHub repository. **Cloudflare Pages Git integration is the only deployment mechanism.** A push to `main` triggers the production Pages build; a pull request or branch push can produce a preview deployment.

GitHub Actions is CI only: it installs dependencies, builds, runs Astro/TypeScript checks and validates the generated output. It does not upload Pages assets or run production D1 migrations. This avoids two competing deploy paths and avoids a race between a Pages deploy and a database migration.

| Component | Purpose |
|---|---|
| Astro static output (`dist/`) | Public English and Arabic pages |
| Pages Functions (`functions/`) | Enquiry API, admin API, middleware and media delivery |
| D1 `sbo-site` | Production users, sessions, enquiries, CMS and analytics |
| D1 `sbo-site-staging` | Preview-only schema/data; never use production records for preview tests |
| KV `sbo-rate-limit` | Production rate limits and duplicate protection |
| KV `sbo-rate-limit-preview` | Preview rate limits and duplicate protection |
| KV `sbo-media` / `sbo-media-preview` | Production and preview media bytes |

## 1. Cloudflare Pages project and domain

- Project: `sharks-bay-oasis-website`
- Repository: `AhmedMohy99/Sharks-Bay-Oasis`
- Production branch: `main`
- Build command: `npm run build`
- Build output: `dist`
- Node.js: 22
- Production domain: `https://sharksbayoasis.com`

Keep the existing Pages project and custom domains. Do not create a second project or change the separate old website/domain. The canonical URL is set in `astro.config.mjs`. Preserve mail-related DNS records during any DNS change.

## 2. Resource bindings

`wrangler.toml` is the source-controlled reference for the Pages bindings. Production uses `sbo-site`, `sbo-rate-limit` and `sbo-media`. The `preview` environment uses `sbo-site-staging`, `sbo-rate-limit-preview` and `sbo-media-preview`.

Keep binding names exactly aligned with the Pages Functions: `DB`, `RATE_LIMIT` and `MEDIA`. Never copy production D1 data into staging just to make a preview work. Never point preview bindings at production resources.

## 3. Database migration procedure

Migrations are deliberate release operations, not part of the parallel Pages build. Before releasing a change that requires a schema update:

1. Review the SQL migration for backwards compatibility and data preservation.
2. Back up production D1.
3. Apply the migration to staging and verify the preview against it.
4. Apply the migration to production **before** merging/pushing application code that requires the new schema.
5. Verify the production deployment and database-backed flows.

Staging:
```sh
npx wrangler d1 migrations apply sbo-site-staging --remote --env preview
```

Production:
```sh
npx wrangler d1 migrations apply sbo-site --remote
```

Use a Cloudflare API token with the required D1 permissions in your own trusted terminal. Do not put tokens in source files, command-line arguments, logs or chat. Do not reset or recreate production D1.

## 4. GitHub Actions

The workflow `.github/workflows/deploy.yml` is CI only. Pull requests run:

- `npm ci`
- `npm run build`
- `npm run check`
- `node scripts/check-build.mjs`

A successful CI run does not itself deploy the website; Cloudflare Pages Git integration handles deployment. No `CLOUDFLARE_API_TOKEN` or Pages Edit permission is needed by this QA workflow. D1 migration credentials are only needed when an operator deliberately applies a migration.

## 5. Enquiry email configuration

Enquiries are stored in production D1 for the Admin → Reservations dashboard. Email notifications are optional and require a Resend account and verified sending domain.

In Cloudflare Pages → Settings → Variables and Secrets, configure the following in Production and Preview as appropriate:

| Name | Type | Purpose |
|---|---|---|
| `RESEND_API_KEY` | Secret | Resend API key |
| `ENQUIRY_TO` | Variable | Reservations inbox |
| `ENQUIRY_FROM` | Variable | Verified sender on `sharksbayoasis.com` |
| `TURNSTILE_SECRET` | Secret | Optional server-side Turnstile verification |

The non-secret `ENQUIRY_TO` and `ENQUIRY_FROM` defaults are already declared in `wrangler.toml`. Do not overwrite existing MX, SPF, DKIM or DMARC records when verifying email.

## 6. Admin account setup

The production `users` table must contain at least one active administrator before the admin panel can be used. Create the first individual Super Admin from a trusted local checkout after installing dependencies:

```sh
node scripts/admin-create-user.mjs --name "Full Name" --email you@example.com --target production
```

The script generates a temporary password, stores only its PBKDF2 hash and asks the user to change it at first sign-in. Run it locally in a private terminal; do not paste the generated password into GitHub, chat, tickets or logs. Use `--target staging` only for staging.

## 7. Payment integration status

The repository's `.env.example` explicitly marks Paymob credentials as reserved for a future integration. The current repository does not implement payment processing. Do not add Paymob secrets or tell guests that payments are supported until a payment flow, webhook/HMAC verification, idempotency, reconciliation and end-to-end tests have been implemented.

## 8. Optional hardening and analytics

- Turnstile: configure the public `PUBLIC_TURNSTILE_SITE_KEY` at build time and `TURNSTILE_SECRET` as a Pages secret.
- Analytics: set `PUBLIC_GA4_ID` only if analytics consent and the privacy policy are configured.
- Keep `RESEND_API_URL` unset in production; it is only a local loopback test override.

## 9. Backups and recovery

Back up production D1 and the reservations mailbox regularly. A Pages rollback restores application code, not database schema or data. Keep migrations backwards-compatible with the previous deployed application and retain a known-good deployment for rollback.
