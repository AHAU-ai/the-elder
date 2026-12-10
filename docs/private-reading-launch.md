# Private reading: preview, then launch

On a Vercel Preview deployment, open `/saved-reading/preview`. Use an
`example.test` address. A mock email link and a sample code are shown on the
page. Open the link on a second browser or device and enter the sample code.
The claim, account and deletion in this preview are simulations. They use no
live accounts, database, email provider or model. A refresh resets the demo.
The actual write/claim endpoints are forced off on Vercel Preview.

Before enabling live intake (no part of this checklist is done by merging):

1. Jesse signs off on the age and privacy disclosures and the adult-only
   collection policy. The checkbox is an attestation, not age verification.
   Ship changes if the review requires more. The initial offer is English-only;
   get disclosure, error, account and mail copy reviewed before adding locales.
   No prompt change and no extra model call. The receipt only covers complete,
   guardian-passed text from the ordinary welfare lane, proven segment by
   segment. No visitor text or date of birth is added to the save record.
2. Apply `035_private_reading_save.sql` on a disposable staging database using
   fake accounts and synthetic data; keep project providers mocked. Validate
   the migration and auth/claim/delete behavior there, and obtain approval
   before applying it separately on production. Only the new pending and
   saved tables/index are created; no existing table is altered. The shared
   account table is used only when a verified visitor actually claims a save.
3. Verify Vercel, Neon and Resend headroom, restore/snapshot/replica retention,
   and how account closure is handled. Agree on language for deletion from
   the live database vs. expiry from backups. A pending link cannot be used
   at/after 24 hours. Arrange cleanup independently before launch: schedule
   a protected GET of `/api/cron/purge-private-readings`, with the existing
   `CRON_SECRET` Bearer authorization. Start at least daily with alerting on
   missed runs/non-2xx, and verify the job deletes an expired synthetic row
   before launch. A daily job can leave expired encrypted rows for up to
   another day when healthy. Set a tighter schedule or update the disclosure
   if a stricter purge window is required. Keep cleanup on during rollback.
   No scheduler or external setting is changed by this PR.
4. Provision a dedicated, random 32-byte hexadecimal
   `ELDER_PRIVATE_READING_KEY` using the secret manager; do not paste it into
   chat or Git. Treat its retention and a future rotation plan as necessary
   to keep existing readings accessible. Set `ELDER_PRIVATE_READING_ORIGIN`
   to the exact canonical HTTPS app origin (no path), and confirm the app's
   `DATABASE_URL`, `ELDER_SESSION_SECRET`, `CRON_SECRET`, `RESEND_API_KEY`,
   `EMAIL_FROM`. Keep open/click tracking off on the transactional sender's
   domain. The link's secret stays in the URL fragment; the screen code is
   separate from the message. Confirm logging/analytics and error recording
   don't capture request/response bodies or email links. See the provider
   settings at https://resend.com/docs/dashboard/domains/tracking .
5. Verify bounded sends, missed mail handling, mixed-account device behavior,
   the existing slot surviving a second claim, return sign-in, and deletion.
   Check that ordinary sign-in and Kept+ journal/Stripe still work as before.
   After review, enable existing-user discoverability with
   `ELDER_PRIVATE_READING_ACCESS=true` and then pilot intake with
   `ELDER_PRIVATE_READING_ENABLED=true`. Roll back by removing the latter;
   leave discoverability, DB, origin, encryption key, and cleanup in place so
   saved readings can still be opened and deleted.
