# GridWatch BD release checklist

Read [the production gate and provider audit](docs/RELEASE-GATE.md) before any release. Freeze publication until the hosting controls and required check are verified.
Open separate pull requests and schedule separate releases for UI changes, database or data changes, and notification changes. Keep SMS off. Keep notifications off in a new environment until the staging notification checks pass and the release owner explicitly enables them.

## Target verification

Check the Vercel project serving https://gridwatch-bd.vercel.app (root `frontend`) and its server-only API target against the Render service. Confirm the Neon project, branch, TLS and backup policy in the provider consoles before any migration. Neon is owner-reported. The Netlify configuration is retained for legacy builds. Run `python scripts/validate-release-config.py` for local consistency. Verify automatic deployments and preview isolation separately before pushing. Never supply production secrets to previews.

## Before approving a pull request

- [ ] Identify the release owner, staging target, release category and previous deployed commit.
- [ ] Run the main journeys against staging with data labeled নমুনা. Confirm area selection, public notices, sign-in and saving a task. Verify mobile, keyboard and slow network behavior for affected pages.
- [ ] Check that failure messages contain no server details. Verify that authorized operators can see error and backup status before approving any production release that depends on monitoring.
- [ ] For schema changes, add compatible structures first. Confirm the old app can use the new schema. Remove obsolete structures in a later release. Record either the tested downgrade or the safe forward recovery path.
- [ ] Confirm private backup and isolated restore evidence. Record the backup reference and the expected recovery time.
- [ ] Document how to disable each changed flag. Where a feature allows staged rollout, start with admins, expand to the agreed pilot group and then enable for everyone.
- [ ] Run the staging deploy and rollback drill below before authorizing production deployment.

## Rollback plan

1. Before the deploy, record the old frontend and API revisions separately. In staging, record the IDs and server responses for a saved area, a task and a reminder owned by a sample account.
2. Deploy the candidate to staging. Sign in as the sample account and verify that all three records still exist with the expected values.
3. Disable any flag used by the candidate and redeploy the previous app revisions using the existing providers. Keep the compatible database schema. Never restore over the running database during an application rollback.
4. Verify readiness, the public home page, the original three record IDs and values, and the sample account's ability to read and update its data. Record what was actually run and each outcome.
5. If the previous app cannot start on the current schema, use the reviewed forward recovery migration or escalate to the release owner and database operator.

Use the existing [deployment and database recovery instructions](docs/DEPLOYMENT.md) for provider-specific commands.

## Release log

Record the date, release owner, deployed revisions, rollout setting, backup reference, preflight and rollback results, and any incidents. After a production deploy, observe readiness and the admin health page for 30 minutes and record the observation window and outcome. Keep sample account details and private archive locations out of the log.
