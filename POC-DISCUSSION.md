# Community Audio Library: Proof of Concept

Status: discussion draft. No implementation decisions are final.

## The idea

Give community scholars a simple way to share recorded lessons, and give listeners a place to find and play them later. The proof of concept (POC) should demonstrate the full journey with a small number of real, permissioned recordings, without committing to paid infrastructure.

The immediate goal is feedback from the scholars: does the library present their lessons well, can administrators upload easily, and can the community find and listen to the lessons?

## Proposed POC

**For listeners**

- Browse scholars, their collections, and the audio recordings in each collection, with title, topic, language, and date.
- Search by title or scholar and filter by scholar or topic.
- Open a recording and play, pause, and seek using an accessible audio player.
- Download a recording for offline listening when the scholar has permitted it.
- Use the site on a phone without creating an account.

**For administrators, in a separate interface**

- Sign in using an assigned six-digit PIN.
- Create scholars, organize their collections, and upload audio to a collection, subject to permissions.
- Review recordings before publishing, edit their details, remove them, and set whether a download link is offered.
- Allow a primary admin to create named admin accounts, assign PINs and scholar access, and review admin activity.

Scholars are represented in the library; they do not need accounts for this POC unless they are also administrators.

## Content and permissions

The content hierarchy is **scholar -> collections -> audio recordings**. Each collection belongs to one scholar; each recording belongs to one collection. A scholar can have many collections, and a collection can have many recordings. Recording details can include title, description, language, date, publication status, download setting, and Cloudinary asset identifier.

Proposed access model, to confirm:

- **Primary admin:** creates scholars, manages all collections and recordings, creates and disables admins, assigns scholar access, and reviews the activity log.
- **Scoped admin:** manages collections and recordings only for explicitly assigned scholars. They cannot manage admins or assign themselves access. Whether they may create scholars, publish, or delete content needs a decision.
- **Listener:** browses and plays published content without signing in.

The backend must check the admin's scholar assignment for every affected scholar, collection, recording, and upload request; hiding buttons is not authorization.

### PIN sign-in

The primary admin creates a named account and generates a unique, random six-digit PIN for it. The admin signs in with the PIN alone; the backend identifies the matching account and associates subsequent actions with that name. Treat the PIN as text so leading zeroes work. No email, phone number, or SMS service is required. Display the PIN only when it is created or reset, and share it privately with its owner; never put it in logs. The primary admin can reset a PIN or disable an account, revoking its active sessions.

Six digits allow only one million possible PINs, and PIN-only login means any active PIN can grant access. This is a risk for an internet-facing admin interface, especially as the number of admins grows. Use HTTPS, strict server-side rate limits across accounts and sources, monitoring, secure expiring sessions, and a way to revoke access. Store PINs using a slow password hash; if a lookup index is needed for PIN-only login, protect it with a server-side secret kept separately from the database, and enforce uniqueness without storing plaintext PINs. Bootstrap the first primary admin through a controlled setup process, not public registration. These measures reduce risk but do not make six-digit PINs strong authentication; reassess before a public launch.

### Admin activity log

Record who performed an action, when, the action type, and the affected scholar, collection, recording, or admin. Log scholar, collection, and audio creation, edits, publication and removal, plus admin account, PIN reset, and permission changes. Include useful before/after details where appropriate without storing PINs, session tokens, or unnecessary personal data. Restrict log viewing to the primary admin; record failed authorization attempts as security events, with an appropriate retention policy. Persist logs with the other database records and protect them from ordinary admin edits or deletion.

**Not needed initially:** subscriptions, payments, comments, live streaming, mobile apps, recommendations, transcription, or complex analytics.

## Suggested technology

| Part | Proposal | Purpose |
| --- | --- | --- |
| Frontend | React, hosted as Render static site(s) | Separate listener and admin interfaces |
| Backend | Python with FastAPI, hosted as a Render free web service | API, PIN authentication, permissions, audit logs, and recording metadata |
| Database | SQLite locally; hosted database for a persistent online demo | Scholars, accounts, and recording details |
| Audio | Cloudinary | Store and deliver audio files |

FastAPI is the working recommendation for a dedicated API and React admin interface; Flask is also a reasonable choice. Neither provides the entire PIN authentication and admin permission workflow automatically, so these must be designed and tested. The two React interfaces can live in one repository while remaining separate experiences; deployment details remain open.

### Important: SQLite on Render free

SQLite is a good fit for local development and an in-person demo running on your own computer. However, **a SQLite file on a free Render web service is not persistent**: Render says local filesystem changes are lost on restart, redeployment, or idle spin-down. Free services cannot attach a persistent disk. Cloudinary preserves the audio, but it does not automatically preserve the application's database records or accounts.

Options to discuss:

1. **Keep SQLite and demo locally.** Lowest complexity and no database service; the demo depends on your computer and is not a durable public deployment.
2. **Use SQLite locally and a free hosted PostgreSQL database for the online demo.** Neon offers a free plan; this keeps the online metadata outside Render's temporary filesystem, but introduces a separate provider and PostgreSQL. Render's free Postgres expires after 30 days, so it is only suitable for a short-lived demo.
3. **Explore a hosted SQLite-compatible service**, such as Turso Cloud. This stays closer to SQLite, but is not the same as a local SQLite file. Before choosing it, verify the current free plan, Python driver and ORM compatibility, migrations, and operational limits.
4. **Pay for a Render service and persistent disk.** This can preserve a SQLite file but conflicts with the zero-cost goal; backups and single-instance constraints still matter.

**Working recommendation:** if the demo must remain online and retain uploads, use option 2; otherwise option 1 preserves the original SQLite preference with the fewest moving parts. Confirm this choice before implementation.

## How an online version would work

1. A listener opens the React site. It requests published recording details from the Python API.
2. The browser plays the audio directly from Cloudinary, so audio does not pass through the Python server. If downloading is allowed, the site provides a download link and checks that it behaves correctly on supported browsers.
3. An authorized admin signs in with their PIN, selects an assigned scholar and collection, and enters the recording details. The backend checks permissions and creates signed, restricted upload parameters; the browser sends the audio directly to Cloudinary.
4. The backend verifies the Cloudinary result and saves the recording details and asset identifier in the database, recording the action in the audit log. It must handle failed uploads and clean up abandoned assets.

Cloudinary classifies audio under its `video` resource type. Start with MP3 recordings for broad browser compatibility, and test actual sample files, seeking, download behavior, upload size limits, and long lessons before the demo. Avoid unnecessary transformations that consume credits. Large uploads may need chunking; choose the maximum file size after measuring the scholars' recordings and checking the account's limits.

**Privacy:** the simplest public delivery URLs can be shared or downloaded independently of the website. Hiding a download button does not prevent saving audio. A draft must not be uploaded with a publicly accessible delivery URL if pre-publication privacy is required; confirm Cloudinary's access controls and plan availability first. Only upload recordings the scholars have authorized for the chosen level of access.

## Costs and practical limits

- Render free web services sleep after 15 minutes without incoming traffic and may take about a minute to start again. Wake the backend before the demo and explain that this is a POC limitation.
- Render's free services have usage limits. Exceeding included bandwidth can result in charges if a payment method is on file, or suspension otherwise; build-minute limits can also stop new deployments. Check the dashboard and billing settings.
- Cloudinary's free plan advertises 25 monthly credits shared across usage categories. Storage, delivery, and transformations consume credits; check how audio delivery is metered for the actual account and monitor the dashboard. Do not assume the whole allowance is available separately for each category.
- For a rough bandwidth estimate, a one-hour recording at 64 kbps is about 29 MB. One hundred complete listens would transfer roughly 2.9 GB; downloads, repeated listening, and caching behavior affect actual usage. This is an illustration, not a provider quota or billing estimate.
- Free services can change their limits or suspend access. Confirm current terms, card requirements, alerts, and what happens at the limit before inviting the community. The POC is not a reliable long-term archive: keep original audio and separate database exports, and test restoration.

## Security and community trust

- Restrict uploads and edits to approved accounts; do not allow public upload or expose Cloudinary secrets in React.
- Use secure PIN handling and sessions, HTTPS, appropriate CORS and CSRF protections, and server-side authorization. Validate allowed formats and sizes on the server/provider side, not just in the browser.
- Obtain permission to publish each recording and provide a clear way to correct attribution or request removal. Decide who can approve content and who is responsible for handling requests.
- Minimize personal information. If recordings are public, make that clear to scholars before upload.

## Demo checklist

- Sign in as the primary admin, create a scholar and collection, upload a permissioned sample, and publish it.
- Find it from a phone, play it, pause, and seek to another point.
- Download it and play the downloaded file offline, if permitted.
- Edit a title and confirm the change appears to listeners.
- For an online demo, restart or redeploy the backend and confirm the recording details and audio still work.
- Create a second named admin with a unique PIN for one scholar, verify they can manage that scholar but cannot access another, and check that changes appear under their name in the audit log.
- Verify an unauthorized visitor cannot upload or edit, PIN guessing is rate-limited, and disabling an admin or resetting their PIN revokes existing sessions. Check upload failure and a recording that is not available for download.
- Prepare a local backup demo in case free services are slow or unavailable.

## Questions to decide together

1. Should the demo be accessible online after the meeting, or is a local in-person demo enough?
2. Who will be the first primary admin, and how will PINs be shared privately with other admins?
3. Should recordings be public to anyone with a link, or restricted to community members? Must drafts be private?
4. Should every recording be downloadable, or should the scholar choose? Is downloading essential for the first demo?
5. What languages will the interface and recordings use? Is right-to-left text needed?
6. Roughly how many recordings, how long are they, and what formats and file sizes do you already have?
7. Can scoped admins create scholars, publish, or delete content? Can they see any activity logs, and can there be multiple primary admins?
8. Who will approve recordings and handle corrections or removal requests? How long should activity logs be retained?

## References

- [Render free services and limitations](https://render.com/docs/free)
- [Render persistent disks](https://render.com/docs/disks)
- [Render static sites](https://render.com/docs/static-sites)
- [Cloudinary audio uploads](https://cloudinary.com/documentation/upload_parameters#uploading_audio_files)
- [Cloudinary pricing and credits](https://cloudinary.com/pricing)
- [Neon pricing](https://neon.com/pricing)
- [Turso documentation](https://docs.turso.tech/introduction)