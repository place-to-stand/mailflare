<img src="public/icon-192.png" alt="Mailflare" width="96" />


# Mailflare

_(previously hieunc229/mailflare)_

Mailflare is a self-hosted alternative to Google Workspace, deploy to Cloudflare, Vercel or Docker. Comes with apps like **Email** with custom domains, **Calendar, Drive, Booking, Calls** with **built-in AI agents**. Or use [skills](#skills) to create your own apps and features



**Don't want to manage a deployment?** Try [Cowork.inc](https://cowork.inc?ref=github), official managed Mailflare platform with high-deliverability email.

<img src="screenshots/cover.png" alt="Mail">

<table>
  <tr>
    <td align="center" valign="top"><img src="screenshots/inbox.png" alt="Inbox" width="320"><br>Inbox</td>
    <td align="center" valign="top"><img src="screenshots/assistant.png" alt="Manage domains" width="320"><br>Assistant</td>
    <td align="center" valign="top"><img src="screenshots/user-settings.png" alt="Calendar" width="320"><br>Settings</td>
    <td align="center" valign="top"><img src="screenshots/admin.png" alt="Calendar" width="320"><br>Admin</td>
    <td align="center" valign="top"><img src="screenshots/extensions.png" alt="Booking" width="320"><br>Extensions</td>
  </tr>
</table>

## Skills

Teach your AI agent to work with Mailflare ([Agent Skills](skills/README.md)):

| Skill | Use it for |
| --- | --- |
| `create` | Say what you want. Your agent builds it as a plugin. |
| `deploy` | Put Mailflare online, update it and install plugins. |
| `manage` | Domains, mailboxes, accounts, plugins and backups. |

```bash
npx skills add coworkinc/skills
```

## Features

Mailflare has a built-in AI agent and MCP (Model Context Protocol) support to work with your AI Agents

Admins get an activity log, with a switch for each type of activity.

It is modular. The default apps are Email, Calendar, Contacts, Booking, Drive and Video calls. Add or remove apps, or ask your AI agent to build a new one with [skills](#skills).

Below are apps and plugins available

<details>
<summary><strong>Apps</strong></summary>

| App | What you get |
| --- | --- |
| [Email](https://github.com/coworkinc/plugin-app-email) | Personal or shared mailboxes on your domain, with access you control. |
| [Calendar](https://github.com/coworkinc/plugin-app-calendar) | Repeating events with time zones. Attendees get email invitations. |
| [Contacts](https://github.com/coworkinc/plugin-app-contacts) | An address book that fills itself from your mail. |
| [Booking](https://github.com/coworkinc/plugin-app-booking) | A public link so anyone can book a free time on your calendar. |
| [Drive](https://github.com/coworkinc/plugin-app-drive) | Store and share files. |
| [Video calls](https://github.com/coworkinc/plugin-app-calls) | Add a meeting link to any event. |
| [Launcher](https://github.com/coworkinc/plugin-app-launcher) | One home screen for all your apps. |
| [Email accounts](https://github.com/coworkinc/plugin-email-client) | Add Gmail or any other IMAP/SMTP email and use it in your inbox. |

</details>

<details>
<summary><strong>Plugins</strong></summary>

Plugins add to Mailflare. Turn them on or off in Admin.

| Type | Available |
| --- | --- |
| Send and receive mail | [Cloudflare Email](https://github.com/coworkinc/plugin-email-cloudflare), [Resend](https://github.com/coworkinc/plugin-email-resend), [Amazon SES](https://github.com/coworkinc/plugin-email-ses), [SMTP](https://github.com/coworkinc/plugin-email-smtp), [IMAP](https://github.com/coworkinc/plugin-email-imap) |
| Email extras | [Spam filter](https://github.com/coworkinc/plugin-email-spamml) (default, learns from your mail), [Read receipts](https://github.com/coworkinc/plugin-email-tracking), [conversation notes](https://github.com/coworkinc/plugin-email-notes), [unified inbox](https://github.com/coworkinc/plugin-email-unified-inbox) |
| Databases | [Cloudflare D1](https://github.com/coworkinc/plugin-db-d1) (default), [PostgreSQL](https://github.com/coworkinc/plugin-db-postgres) ([postgres.js](https://github.com/coworkinc/plugin-db-postgres-js)), [MySQL](https://github.com/coworkinc/plugin-db-mysql), [Neon](https://github.com/coworkinc/plugin-db-neon), [PlanetScale](https://github.com/coworkinc/plugin-db-planetscale), [Turso / libSQL](https://github.com/coworkinc/plugin-db-libsql), [PGlite](https://github.com/coworkinc/plugin-db-pglite). Works with Supabase, TiDB and more ([databases](docs/databases.md)). |
| File storage | [Cloudflare R2](https://github.com/coworkinc/plugin-storage-r2) (default), [Backblaze B2](docs/deployment.md#object-storage-r2-backblaze-b2-or-aws-s3), [AWS S3 and S3-compatible services](#file-storage) |
| Video calls | [Cloudflare Realtime](https://github.com/coworkinc/plugin-calls-cloudflare), [Jitsi Meet](https://github.com/coworkinc/plugin-calls-jitsi) |

</details>

Mailflare supports 34 languages: English, Português (Brasil), Português (Portugal), Español, Français, Deutsch, Italiano, Nederlands, Polski, Українська, Русский, Türkçe, 中文（简体）, 日本語, 한국어, Bahasa Indonesia, Bahasa Melayu, Tiếng Việt, ไทย, हिन्दी, বাংলা, मराठी, తెలుగు, தமிழ், ગુજરાતી, ಕನ್ನಡ, മലയാളം, ਪੰਜਾਬੀ, සිංහල, Kiswahili, Hausa, plus العربية, اردو and فارسی (right-to-left).

## File storage

Mail and files are stored in Cloudflare R2 by default. You can use AWS S3 or an S3-compatible service instead, through the [S3 storage plugin](https://github.com/coworkinc/plugin-storage-s3), which is always included:

<table>
  <tr>
    <td align="center" width="120"><picture><source media="(prefers-color-scheme: dark)" srcset="screenshots/storage/aws-dark.svg"><img src="screenshots/storage/aws.svg" alt="AWS S3" width="48" height="48"></picture><br>AWS S3</td>
    <td align="center" width="120"><img src="screenshots/storage/backblaze.svg" alt="Backblaze B2" width="48" height="48"><br>Backblaze B2</td>
    <td align="center" width="120"><img src="screenshots/storage/wasabi.svg" alt="Wasabi" width="48" height="48"><br>Wasabi</td>
    <td align="center" width="120"><img src="screenshots/storage/digitalocean.svg" alt="DigitalOcean Spaces" width="48" height="48"><br>DigitalOcean Spaces</td>
    <td align="center" width="120"><img src="screenshots/storage/cloudflare.svg" alt="Cloudflare R2" width="48" height="48"><br>Cloudflare R2</td>
    <td align="center" width="120"><img src="screenshots/storage/minio.svg" alt="MinIO" width="48" height="48"><br>MinIO</td>
  </tr>
</table>

| Service | `COWORKINC_S3_PROVIDER` | Also set |
| --- | --- | --- |
| AWS S3 | `aws` (default) | `COWORKINC_S3_REGION` |
| Backblaze B2 | `backblaze` | `COWORKINC_S3_REGION` |
| Wasabi | `wasabi` | `COWORKINC_S3_REGION` |
| DigitalOcean Spaces | `digitalocean` | `COWORKINC_S3_REGION` |
| Cloudflare R2 (over its S3 address), MinIO and others | `custom` | `COWORKINC_S3_ENDPOINT` |

Every service also needs:

```bash
COWORKINC_S3_BUCKET=mailflare
COWORKINC_S3_ACCESS_KEY_ID=your_key_id
COWORKINC_S3_SECRET_ACCESS_KEY=your_secret_key
```

Changing storage does not move existing files; copy them first. Details: [storage guide](docs/deployment.md#object-storage-r2-backblaze-b2-or-aws-s3).

## Deployment

<details>
<summary><strong>Deploy to Cloudflare</strong></summary>

You need:

- A Cloudflare account with your domain on it.
- A Cloudflare API token for `CF_TOKEN` (**required**). [Create it here](https://dash.cloudflare.com/?to=/:account/api-tokens&permissionGroupKeys=%5B%7B%22key%22%3A%225df633d6b41c42bcaf5b4a62b9d14b64%22%2C%22type%22%3A%22edit%22%7D%2C%7B%22key%22%3A%22dc44f27f48ab405392a5f69fe822bd01%22%2C%22type%22%3A%22edit%22%7D%2C%7B%22key%22%3A%22e4589eb09e63436686cd64252a3aebeb%22%2C%22type%22%3A%22edit%22%7D%2C%7B%22key%22%3A%22c4df38be41c247b3b4b7702e76eadae0%22%2C%22type%22%3A%22edit%22%7D%2C%7B%22key%22%3A%2279b3ec0d10ce4148a8f8bdc0cc5f97f2%22%2C%22type%22%3A%22edit%22%7D%2C%7B%22key%22%3A%223030687196b94b638145a3953da2b699%22%2C%22type%22%3A%22edit%22%7D%2C%7B%22key%22%3A%224755a26eedb94da69e1066d98aa820be%22%2C%22type%22%3A%22edit%22%7D%2C%7B%22key%22%3A%22c8fed203ed3043cba015a93ad1616f1f%22%2C%22type%22%3A%22read%22%7D%5D&name=mailflare-runtime) with the permissions already filled in, or add them yourself:
  - All accounts: Email Sending:Edit, DNS Settings:Edit, Email Routing Addresses:Edit
  - All zones: DNS Settings:Edit, Email Routing Rules:Edit, Zone Settings:Edit, DNS:Edit

Steps:

1. Click the button below. Keep the app name `mailflare`, or the app breaks.
2. Add your `CF_TOKEN` when asked.
3. Open the app at `/setup` and create your admin account.
4. Add a domain from the same Cloudflare account.
5. Create your first mailbox and send it a test message.

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/coworkinc/mailflare)

Details: [Cloudflare guide](docs/deploy-cloudflare.md). Problems: [troubleshooting](docs/troubleshooting.md).

</details>

<details>
<summary><strong>Deploy to Vercel</strong></summary>

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fcoworkinc%2Fmailflare&env=CRON_SECRET&envDescription=See%20docs%2Fdeploy-vercel.md&envLink=https%3A%2F%2Fgithub.com%2Fcoworkinc%2Fmailflare%2Fblob%2Fmain%2Fdocs%2Fdeploy-vercel.md)

| Need | Options |
| --- | --- |
| Database | A hosted one, such as Turso from the Vercel Marketplace |
| Storage | Vercel Blob (**must be private**; check the [free limits](docs/deploy-vercel.md#storage)), AWS S3 or an [S3-compatible service](#file-storage) |
| Queues | Vercel Queues (beta) |
| Receiving mail | [Email relay Worker](deploy/cloudflare-email-relay/README.md), Resend or Amazon SES |

The Hobby plan is for non-commercial use. After deploying, add the database and storage, then start the [five-minute schedule](docs/deploy-vercel.md#five-minute-schedule). Keep the database in the same region as the functions, or [first setup](docs/deploy-vercel.md#first-setup) can take many minutes.

Next: [Vercel guide](docs/deploy-vercel.md).

</details>

<details>
<summary><strong>Self-host with Docker</strong></summary>

Runs as one container on any server, with SQLite and local files.

```bash
git clone https://github.com/coworkinc/mailflare && cd mailflare
cp .env.docker.example .env.docker
docker compose up -d --build
```

Edit `.env.docker` first to set how mail is received and sent. To skip the build, use the prebuilt image: `docker compose -f docker-compose.image.yml up -d`.

Next: [self-hosting guide](docs/deploy-docker.md).

</details>

<details>
<summary><strong>Deploy with an AI agent</strong></summary>

Paste this into an AI agent that has terminal access (Claude Code, Codex, Cursor and similar):

```text
Install Mailflare for me from https://github.com/coworkinc/mailflare.

1. Read README.md and the guides in docs/ first.
2. Ask me these, one at a time. Offer the default (first option) and let me choose:
   - Where to deploy: Cloudflare (default), Docker or Vercel.
   - Database: Cloudflare D1 (default), PostgreSQL, MySQL, Turso or SQLite.
   - File storage: Cloudflare R2 (default), AWS S3 or an S3-compatible service.
   - Receiving mail: Cloudflare Email (default), Resend or Amazon SES.
   - Sending mail: Resend (default), Amazon SES or Cloudflare Email.
   - Apps and plugins to keep. Default is all.
3. If the host needs tokens, tell me exactly which ones and send me the link to
   create each. On Cloudflare that is two: a deploy token (for Wrangler, permissions
   in docs/deploy-cloudflare.md) and a runtime token for CF_TOKEN (use the "Create it
   here" link in the README). Ask me to paste them using a secret input, then fill
   them in yourself. Never print them, commit them, or pass them as command arguments.
4. Deploy with my choices. Keep the Worker name exactly "mailflare" on Cloudflare.
   Do not run remote database migrations yourself. The /setup page does that.
5. Give me the app URL and anything I still need to do. I will open /setup, create
   the admin account and connect my domain.
```

Token permissions: [deployment guide](docs/deploy-cloudflare.md#deploy-with-an-ai-coding-agent).

</details>

<details>
<summary><strong>Local development</strong></summary>

```bash
cp .dev.vars.example .dev.vars
npm install
npm run db:migrate:local
npm run dev
```

Add your Cloudflare credentials to `.dev.vars`, then open [localhost:3000](http://localhost:3000).

| Command | What it does |
| --- | --- |
| `npm run build` | Build the Worker |
| `npm run deploy` | Build and deploy |
| `npm run lint` | Lint |

A schema change needs a migration for each database type. See [migrations](docs/databases.md#migrations).

</details>

## Documentation

### Using Mailflare

- [Getting started](docs/usage/getting-started.md)
- [Writing and sending email](docs/usage/email.md)
- [Organizing your mail](docs/usage/organize.md)
- [Contacts](docs/usage/contacts.md)
- [Calendar](docs/usage/calendar.md)
- [Calendar and contacts sync](docs/caldav-carddav.md)
- [Booking pages](docs/usage/booking.md)
- [Drive](docs/usage/drive.md)
- [Account security](docs/usage/account-security.md)
- [Mail apps](docs/usage/mail-apps.md)
- [Managing people and mailboxes](docs/usage/admin-users.md)
- [Backup and restore](docs/usage/admin-backups.md)

### Setup and reference

- [Deployment and configuration](docs/deployment.md)
- [Deploying to Cloudflare](docs/deploy-cloudflare.md)
- [Self-hosting with Docker](docs/deploy-docker.md)
- [Deploying to Vercel](docs/deploy-vercel.md)
- [Databases](docs/databases.md)
- [Sending and receiving providers](docs/providers.md)
- [Cloudflare mail](docs/provider-cloudflare.md)
- [Resend](docs/provider-resend.md)
- [Amazon SES](docs/provider-ses.md)
- [Troubleshooting](docs/troubleshooting.md)
- [Importing from Google Takeout](docs/import.md)
- [Email assistant and MCP](docs/email-assistant-and-mcp.md)
- [Spam protection](docs/spam-protection.md)
- [Promotions and subscriptions](docs/promotions.md)
- [Bounce and complaint suppression list](docs/deliverability.md)
- [DMARC aggregate reports](docs/dmarc-reports.md)
- [MTA-STS and TLS reports](docs/mta-sts.md)
- [Security notes](docs/security.md)
- [API and integrations](docs/api.md)
- [Interface languages](docs/localization.md)

## Fork updates

This fork grants all features locally without paid keys or account seat limits.
Mailflare itself is MIT licensed since upstream 0.7; the plugins under `extensions/` stay AGPL-3.0. Upstream licensing interfaces, translations,
and database schema remain intact to reduce conflicts when updating.
`src/lib/licenses/fork-policy.ts` owns the local policy; the license service and
mailbox sharing helper use it before checking persisted settings or Paymug.
The purchase page redirects to admin settings and its navigation links are hidden.

### Plugins are committed here

Upstream downloads its plugins (Email, Calendar, Drive and so on) from Git tags during every build. A tag can be
moved to other code after a review, so this fork commits the plugins it uses as `extensions/plugin-<id>@<version>`,
and a build never downloads any: `scripts/fetch-plugins.mjs` stops when a listed plugin is not committed.
`mailflare.config.json` lists the plugins and their versions. There is no plugin update workflow, so installing or
updating a plugin from the admin screens does not work; it goes through a pull request:

```sh
# 1. change the version in mailflare.config.json, then
MAILFLARE_ALLOW_PLUGIN_DOWNLOAD=1 npm run db:bundle
# 2. review the new folder against the old one
git diff --no-index extensions/plugin-app-email@OLD extensions/plugin-app-email@NEW
# 3. carry our own edits over (below), delete the old folder, commit
```

Edits of ours inside committed plugins, which a new version must get again:

- `app-email`: aliases are admin-only (`src/routes/mailboxes/[id]/aliases/route.ts`), JSON send requests cannot name
  stored files (`src/routes/send/utils.ts`), and cancelling a scheduled send over MCP only touches outgoing mail
  (`src/tools/conversation-tools.ts`).
- Some plugin tests are adjusted to the fork's rules. `git log -- extensions` shows all of them.

### Updating from upstream

Upstream is `https://github.com/coworkinc/mailflare`. Replay the fork's commits on top of it instead of merging it in:

```sh
git fetch upstream
git switch -c update/upstream-YYYY-MM-DD upstream/main
git cherry-pick <the fork commits since the last upstream base>
git merge -s ours origin/main   # so the pull request merges cleanly
npm run db:bundle && npm test && npx tsc --noEmit && npm run lint && npm run build
```

Review new licensing checks and security-relevant changes before merging. The five-minute cron applies new database
migrations after the deploy, so for up to five minutes the new code runs on the old tables.

## License

See [LICENSE](LICENSE).
