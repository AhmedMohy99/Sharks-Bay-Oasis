# Production security checklist (for the hotel owner)

Work through this before the site is announced and before `sharksbayoasis.com` is pointed
at it. Items marked ✅ are already done and verified. Items marked ☐ need someone with access to
the Cloudflare account, the domain registrar or DNS host, or the Resend account.
Dashboard paths are as of November 2026.

## A. Already in place (verified on the live site)
- ✅ HTTPS everywhere: HTTP returns 301 to HTTPS, and HSTS is sent (1 year).
- ✅ Content-Security-Policy with no inline-script allowance, generated for each build; framing blocked; nosniff, Referrer-Policy, COOP and Permissions-Policy.
- ✅ The enquiry endpoint:
  - rejects cross-site requests, wrong content types, oversized and malformed bodies, unknown fields and invalid values;
  - rate-limits per IP and per email;
  - catches spam traps;
  - suppresses duplicates;
  - never reports success unless the email was accepted.
- ✅ No secrets in the code, the Git history or the published files; the build check enforces this from now on.
- ✅ No admin panel, login or database, so there are no credentials to steal on the site itself.

## B. Before taking enquiries by email (required)
1. ☐ **Create the Resend account** using the reservations team's shared mailbox, not a personal one. Turn on **two-factor authentication**.
2. ☐ **Verify the domain** in Resend. Add the DNS records it shows (SPF/DKIM, and the return-path MX on the `send` subdomain) at **prosmart-it.net**, which hosts the domain's DNS. **Do not change the existing MX records for mail delivery.**
3. ☐ **Create an API key** with *Sending access* restricted to `sharksbayoasis.com` only, not "Full access".
4. ☐ In Cloudflare: **Workers & Pages → sharks-bay-oasis-website → Settings → Variables and Secrets → Production → Add → Type: Secret**, name `RESEND_API_KEY`, and paste the key. Never put the key in an email, chat, document or the code.
5. ☐ **Redeploy** (secrets apply to new deployments), then send one real test enquiry and confirm it arrives at `reservation@sharksbayoasis.com`.
6. ☐ Add a **DMARC** record at the DNS host if there isn't one (start with `p=none` and a reporting address), so spoofed mail claiming to be from the hotel can be detected.

## C. Abuse protection (strongly recommended, about 15 minutes)
7. ✅ **Durable rate limiting and duplicate detection.** Done on 2026-11-01: KV namespace `sbo-rate-limit` is bound as `RATE_LIMIT` in `wrangler.toml`, so it applies to every deployment.
   - **Verified live:** the 6th request from one IP got 429 with `Retry-After: 3600`; production shares the counter with previews; the only stored key is a hashed IP with a one-hour expiry.
   - Preview and production share this namespace, so testing a preview uses up the tester's own production quota for an hour.
   - **To recreate it elsewhere:**
   - **Workers & Pages → KV → Create namespace** named `sbo-rate-limit`.
   - Then **sharks-bay-oasis-website → Settings → Bindings → Add → KV namespace**, variable name `RATE_LIMIT`, and choose the namespace (Production, and Preview if wanted).
   - Redeploy.
8. ☐ **Turnstile** (invisible bot check):
   - **Cloudflare dashboard → Turnstile → Add widget**, hostnames `sharksbayoasis.com`, `www.sharksbayoasis.com` and `sharks-bay-oasis-website.pages.dev`, mode **Managed**.
   - Put the **secret key** in Pages as secret `TURNSTILE_SECRET`.
   - Add the **site key** as the build variable `PUBLIC_TURNSTILE_SITE_KEY` in the local `.env` before running `npm run deploy` (it's public, so it's fine in the build).
   - The CSP updates itself automatically.
   - Test one enquiry afterwards.

## D. Access and accounts
9. ☐ Cloudflare account: **two-factor authentication** on every member; remove anyone who no longer needs access; give people the narrowest role (*Pages: Edit* or *Read only*).
10. ✅ **Protect preview deployments.** Done on 2026-11-01 and verified: preview URLs redirect (302) to the Cloudflare Access login, and production returns 200. Setting: **sharks-bay-oasis-website → Settings → General → Access policy → Enable**. Preview URLs (`<branch>.sharks-bay-oasis-website.pages.dev`) then need a login; production stays public.
11. ☐ For deployments from a script or CI, use an **API token** scoped to *Account → Cloudflare Pages → Edit* only, never the Global API Key. Store it as a CI secret.
12. ☐ The reservations mailbox, the domain registrar and the DNS host (prosmart-it.net) all hold the keys to the domain. Turn on **two-factor authentication** on each and record who has access.

## E. When moving the domain to Cloudflare (recommended before launch)
Today the site runs only on `*.pages.dev`, which has no Cloudflare zone, so none of the following can be configured yet.
13. ☐ Add `sharksbayoasis.com` as a zone and change the nameservers at the registrar. **Re-create every existing DNS record first**, especially MX, SPF and DKIM for email.
14. ☐ **Pages → Custom domains:** add `www.sharksbayoasis.com` and the apex, and redirect one to the other.
15. ☐ **SSL/TLS:**
    - mode **Full (strict)**;
    - **Edge Certificates → Always Use HTTPS: On**;
    - **Minimum TLS Version: 1.2**;
    - **Automatic HTTPS Rewrites: On**.
16. ☐ **Security → WAF:**
    - enable the **Cloudflare Managed Ruleset** (on plans that include it);
    - add a **rate-limiting rule**: `URI Path equals /api/enquiry` and `Method equals POST`, 10 requests per 10 minutes per IP, action *Block* for 1 hour;
    - test that a normal enquiry still goes through.
17. ☐ **Security → Bots → Bot Fight Mode: On.** Then check that the enquiry form still works, from a phone network too.
18. ☐ **HSTS for the whole domain (optional, irreversible for a year).** First confirm that **every** subdomain (including mail and webmail hosted elsewhere) works over HTTPS. Only then add `includeSubDomains` in `public/_headers` and consider HSTS preload.
19. ☐ Put the new domain in `astro.config.mjs` (`site`) if it differs, and add it to the Turnstile widget's hostnames.

## F. Monitoring
20. ☐ Know where to look:
    - **Function logs:** Workers & Pages → project → Deployments → production → Functions → Real-time Logs. Watch for `enquiry_rate_limited`, `enquiry_delivery_failed`, `enquiry_not_configured`, `enquiry_unhandled` and `csp_violation`.
    - For stored logs and alerts, enable **Workers Logs / Logpush** (plan-dependent).
21. ☐ **Notifications:** Cloudflare → Notifications → add alerts for *Pages deployment failure* and, with a zone, *HTTP DDoS attack* and *Security events*.
22. ☐ In Resend, add an alert or a weekly check for **bounces and failures**.
23. ☐ Once a week for the first month: send a test enquiry and confirm it arrives.

## G. Data protection
24. ☐ Decide how long enquiries are kept in the mailbox (for example 24 months), state it in the privacy policy, and delete older enquiries on a schedule.
25. ☐ Only reservations staff should have access to `reservation@sharksbayoasis.com`; review the list each quarter.
26. ☐ Staff guidance: guest messages are untrusted. Never open links or attachments in an enquiry that asks for payment, passwords or logins; the website never asks guests for card details.

## H. Maintenance (each month or before each deploy)
27. ☐ `npm audit`: review new high or critical advisories (see `security-audit.md` §5 for the accepted ones and why).
28. ☐ Plan the **Astro 7 upgrade** on a separate branch (finding M8), then run the full QA suite below.
29. ☐ Deploy with `npm run deploy`, never a bare `astro build`. Verify on a preview branch first for anything security-related.
30. ☐ After each deploy, run:
    ```bash
    node scripts/qa-security.mjs remote https://sharks-bay-oasis-website.pages.dev
    ```
    All checks must pass. It sends no real enquiry.
31. ☐ When the code moves to GitHub: enable **Dependabot alerts and updates**, **secret scanning with push protection**, and **branch protection** on `main`.

## Full QA suite (local)
```bash
npm run build && npm run check:links
npx wrangler pages dev dist --port 8789 --binding RESEND_API_KEY=re_dummy_invalid_key
node scripts/qa-journeys.mjs http://127.0.0.1:8789
node scripts/qa-browser.mjs http://127.0.0.1:8789
node scripts/qa-reveals.mjs http://127.0.0.1:8789
# security suite: see the header of scripts/qa-security.mjs for the three local servers
```
