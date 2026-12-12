# Security incident response

A practical playbook for the Shark's Bay Oasis website. Keep a copy offline, for example printed.
In any incident: **contain first, then investigate, then recover, then learn.** Write down
what you see, with times, as you go.

## 0. Contacts and access (fill in and keep current)

| Role | Name | Phone / email | Has access to |
|---|---|---|---|
| Incident lead (hotel management) | | | Decisions, guest communication |
| Website technical contact | | | Code, Cloudflare Pages, deployments |
| Cloudflare account owner | | | Cloudflare account (`565b772a…`), secrets, Access |
| Email provider admin (Resend) | | | API keys, sending domain |
| DNS / domain (prosmart-it.net) | | | DNS records, registrar |
| Reservations mailbox owner | | | `reservation@sharksbayoasis.com` |

**Severity**
- **P1:** guest data exposed, the site defaced or serving malicious content, or credentials in the wrong hands. Act within an hour.
- **P2:** enquiries failing, or spam flooding the inbox. Act within 4 hours.
- **P3:** suspicious but contained activity. Next business day.

**Fast containment tools**
- **Roll back** to a known-good deployment: Workers & Pages → `sharks-bay-oasis-website` → Deployments → choose an earlier production deployment → **⋯ → Rollback to this deployment**. This takes seconds and needs no code.
- **Stop email delivery at once:** delete or roll the `RESEND_API_KEY` secret, then redeploy. The form then shows its honest "couldn't send" message with the phone numbers and email address, so guests can still reach the hotel.
- **Make previews private:** Settings → General → Access policy.

---

## 1. Exposed credential
*Examples: a Resend API key pasted in a chat, committed to Git, shown on screen or in a screenshot; a Cloudflare API token leaked; a Turnstile secret exposed.*

1. **Rotate immediately. Deleting the copy is not enough**: anything that has been seen must be treated as compromised.
   - **Resend:** API Keys → revoke the exposed key → create a new *Sending access, one domain* key → Cloudflare Pages → Settings → Variables and Secrets → update `RESEND_API_KEY` → redeploy.
   - **Cloudflare API token:** My Profile → API Tokens → **Roll** or delete the token. If the *Global API Key* leaked, roll it there and review account members.
   - **Turnstile secret:** Turnstile → widget → **Rotate secret key** → update `TURNSTILE_SECRET` → redeploy.
2. **Check for misuse:**
   - Resend → Emails / Logs: look for mail you didn't send (phishing as the hotel).
   - Cloudflare → Manage Account → Audit Log: look for unexpected deployments, secret changes or new members.
3. **If it was committed to Git:** rotation is the fix. Optionally purge it from history (`git filter-repo`) and force-push, but still treat the old key as public. Then run the secret scan in `security-audit.md` §I1 or `npm run check:links`.
4. **Record** what leaked, where, for how long, and when it was rotated.

## 2. Suspicious or abusive enquiries
*Examples: a flood of enquiries, gibberish or link spam, phishing in guest messages, messages asking staff to "verify payment" through a link.*

1. **Don't click links or open attachments** in suspicious enquiries. The website never collects card details or passwords; any request for them is fraud.
2. **Check the logs** (Deployments → production → Functions → Real-time Logs):
   - `enquiry_rate_limited`, `enquiry_spam_dropped`, `enquiry_rejected_*`, `enquiry_invalid` and `enquiry_challenge_failed` show what's being blocked.
   - Logs contain no guest details; correlate by time.
3. **Contain, from fastest to most thorough:**
   - Tighten the limits: add the variables `ENQUIRY_IP_LIMIT=2` and/or `ENQUIRY_EMAIL_LIMIT=1`, then redeploy.
   - Enable **Turnstile** if it isn't on (checklist C8), and bind the **KV** namespace so limits hold across Cloudflare's servers (C7).
   - With a Cloudflare zone: add or tighten the WAF **rate-limiting rule** on `/api/enquiry`, turn on **Bot Fight Mode**, or temporarily **Managed Challenge** the path.
   - As a last resort, remove `RESEND_API_KEY`. The form keeps working honestly, and guests are pointed to phone and email.
4. **If a guest's identity was used** (spam sent under their address), the hotel's replies go to that address. Answer cautiously and don't disclose booking details until the guest is confirmed.
5. Block the offending sender in the mailbox if it's targeted phishing, and warn the team.

## 3. Website compromise
*Examples: defaced pages, unexpected redirects, injected scripts, an unknown deployment, `csp_violation` logs pointing at an unknown domain.*

1. **Roll back** to the last known-good deployment (see Fast containment). This restores the site within seconds.
2. **Lock the doors:**
   - Rotate every secret (§1).
   - Roll all Cloudflare API tokens.
   - Remove unknown account members.
   - Enforce 2FA.
   - Check that the deploying computer is free of malware.
3. **Investigate:**
   - Cloudflare Audit Log: who deployed, from where and when.
   - Compare the deployed files with the Git commit: `git status`, `git log`, and a rebuild with `npm run build` plus a file diff.
   - Check the domain's DNS at prosmart-it.net for changed records (a DNS hijack looks like a defacement).
4. **Rebuild clean** from a trusted commit:
   ```bash
   npm ci && npm run build && npm run check:links
   ```
   Deploy to a **preview branch**, then run `node scripts/qa-security.mjs remote <preview-url>` and check the pages yourself. Promote to production only when it is clean.
5. **Assess data exposure.** The site stores no guest data. If the attacker could change the enquiry function, enquiries submitted during the window may have been sent elsewhere: find the window in the Audit Log and treat those guests as affected (§7).

## 4. Database compromise
**The website has no database.** Guest enquiries exist only in the reservations mailbox. Treat a compromise of that mailbox as this scenario:

1. Reset the mailbox password, **sign out all sessions**, and enable or re-enroll 2FA.
2. Review forwarding rules, filters and connected apps. Attackers often add a hidden forward. Remove anything unknown.
3. Check the sign-in history to establish the window and the source.
4. Determine which enquiries were accessible in that window (that's personal data). Follow §7.
5. If the hotel later adds a booking system or database, extend this section with its access logs, backup restore steps and credential rotation.

## 5. Unauthorized access to accounts
*Cloudflare, Resend, DNS or registrar, or the mailbox.*

1. Reset the password, revoke sessions, enable 2FA, and remove unknown members and API tokens.
2. Review the account's audit or activity log for changes made, and **revert** them:
   - DNS records;
   - Pages secrets and variables;
   - custom domains;
   - Access policies;
   - Resend domains and keys.
3. Rotate every secret the account could read (§1).
4. Confirm the website still matches the expected deployment (§3, step 3).

## 6. Service disruption
*The site is down, enquiries are failing, or there's a flood of traffic.*

1. **Is it everyone?** Check `https://www.cloudflarestatus.com` and `https://status.resend.com`.
2. **Site down:** roll back to the last good deployment, then check the custom-domain DNS and SSL status in Pages → Custom domains.
3. **Enquiries failing:**
   - Look for `enquiry_delivery_failed` with a status: 401/403 means the key was revoked or rotated, 422 means the sender domain is unverified, 429 means the Resend quota was hit.
   - Look for `enquiry_not_configured`, which means the secret is missing after a change.
   - Guests still see the phone numbers and email address, so nothing is lost silently. Post a short notice on the contact channels if it lasts.
4. **Traffic flood:** Cloudflare absorbs network-level DDoS automatically. With a zone, enable **Under Attack Mode** temporarily, plus WAF rate limiting. Disable it again once things are calm, because it adds a check page for every visitor.

## 7. If guest personal data may have been exposed
1. Work out **which guests, which data** (name, email, phone, dates, message) and **which time window**.
2. Take advice on legal obligations. Egypt's Personal Data Protection Law (Law 151 of 2020) and, for guests from the EU or UK, the GDPR may require notifying the regulator (the GDPR's deadline is 72 hours) and the guests concerned. Record the decision and the reasoning either way.
3. Tell affected guests plainly what happened, what data was involved, what you've done, and what they should watch for (for example, phishing in the hotel's name).
4. Keep the timeline, logs and decisions for at least the period your adviser recommends.

## 8. After every incident (within a week)
- A short blameless write-up: what happened, how it was detected, the timeline, what worked, and what to change.
- Update this playbook, `production-security-checklist.md`, and the contact table above.
- If code changed, add a test to `scripts/qa-security.mjs` that would have caught it.
