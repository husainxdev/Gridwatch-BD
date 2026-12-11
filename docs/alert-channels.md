# Alert channels (Step 5, review)

Browser notifications are device- and account-specific, opt-in, and use the existing authenticated inbox. The existing foreground channel works while the site is open. A separate opt-in background Web Push channel uses device subscriptions, encrypted payloads, and a durable queue. Closed-tab delivery depends on browser, operating system, permissions and the backend being awake. Browser or OS notification permissions may prevent alerts. The inbox is retained.

Email is opt-in after verifying the registered email address with a one-time code. Alerts are queued transactionally with newly published notice events, deduplicated, and preferences are checked again before delivery. There is no SMS integration. Demo events are excluded.

## Production prerequisites

- Back up and explicitly migrate the intended production database to Alembic revision 0018 using the repository's release migration procedure. Do not deploy the new backend against an unmigrated production database.
- Email delivery is off by default. Obtain operator approval of sender, provider, and applicable costs before configuring Resend. Verify the sender domain with the provider.
- Configure only in the server environment: ALERT_EMAIL_ENABLED=true, ALERT_EMAIL_API_KEY, ALERT_EMAIL_FROM. Never put credentials in frontend code, GitHub, or screenshots.
- Render free instances block standard SMTP ports; this implementation uses the HTTPS email API instead. No provider account has been provisioned by this change.
- Delivery runs only while the backend process is running. A sleeping free service can delay delivery; old queued alerts expire after 12 hours. Do not promise instant delivery.
- Test with an explicitly authorized recipient before enabling the service for users. Switching delivery off at the operator level stops processing; each user may independently opt out.

## Background push configuration

Generate a stable VAPID key pair locally, for example using the repository script below after installing backend dependencies. Store the private key in the backend environment only. Do not rotate keys without a resubscription plan.

- ALERT_PUSH_ENABLED=true
- ALERT_PUSH_PRIVATE_KEY: base64url DER EC private key
- ALERT_PUSH_PUBLIC_KEY: base64url uncompressed P-256 public key
- ALERT_PUSH_SUBJECT: operator contact mailto URI or HTTPS URL
- On iOS/iPadOS, install the website on the Home Screen and enable permission from a user gesture.
- Web Push uses browser push services; no SMS or separate paid Firebase plan is required. No keys are provisioned or real pushes sent by this change.
- Notifications contain a generic message only; no personal task, location or report content is sent to the lock screen.
