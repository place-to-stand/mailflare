# Email accounts (`email-client`)

Add Gmail, Outlook or any IMAP/SMTP account to Mailflare and read, send, move and delete from the inbox.
The provider's server is the source of truth; Mailflare keeps a partial copy in step with it.

## Setup

1. Set `MAILFLARE_ENCRYPTION_KEY` (16 characters or more) on the server. On Cloudflare: `npx wrangler secret put MAILFLARE_ENCRYPTION_KEY`.
2. List the plugin in `mailflare.config.json`: `"email-client": "1.1.0"` (needs `app-email`), then build and deploy.
3. Apply pending database migrations (Admin → Overview).
4. In the account menu choose **Add another account**, pick the provider and sign in on the same screen with the
   address and an app password. **Default (your domain)** is the normal Mailflare sign-in.

An added account is one more inbox inside your Mailflare account.

Without a valid key the plugin stays off; Admin → System says why.

Lose or change the key and saved passwords cannot be read: remove each account and add it again.

## Name and picture

- Name: what you type when adding it; else the name on the account's own sent mail; else the address.
- Picture: the address's Gravatar (the address is sent to gravatar.com as a hash), else initials.
  Google and others do not give their profile picture to app passwords.

## Folders and labels

- Your own folders (Gmail labels) become Mailflare labels in the left menu, for the inbox you have open.
- Gmail's Important and Starred lists are not copied as labels (starred mail shows under Starred).
- Adding or removing a label here does not change it at the provider.

## Account types

Gmail, Outlook (also Hotmail and Live), Yandex, iCloud, Yahoo, Zoho, Fastmail, AOL, GMX, or **Other** (your own IMAP and SMTP server names).
Outlook signs in on Microsoft's page (no password is stored, only a token, encrypted the same way).

## Outlook setup

1. In Microsoft Entra, register an app. Supported accounts: **organizational and personal**.
2. Add the platform **Web** with redirect URI `https://<your Mailflare address>/api/email-client/oauth/microsoft/callback`.
3. Under API permissions add the delegated permissions `IMAP.AccessAsUser.All`, `SMTP.Send` and `offline_access`.
4. Create a client secret, then set `COWORKINC_MICROSOFT_CLIENT_ID` and `COWORKINC_MICROSOFT_CLIENT_SECRET` on the server.

The secret expires (at most 24 months): renew it before then. A sign-in that stops working is renewed by signing in
again with the same address. Microsoft 365 organizations may need admin consent and SMTP AUTH turned on for the mailbox.

## What it does

| Action here | On the provider |
|---|---|
| Read, unread, star | Same |
| Move, archive, spam, trash | Moved to the matching folder |
| Delete from Trash or Spam | Deleted |
| Send | Sent through the account's SMTP server; a copy is kept in Sent |

Changes made on the provider show up here: new mail, read and star state, moves and deletions.

Not synced: drafts, snooze, Mailflare-only labels, rules, auto-reply, Mailflare's spam filter.

## How much is copied

- The newest 50 messages per folder (sender, subject, date). Your own folders are added one per check.
- All unread inbox mail, up to 500.
- Older mail is copied in the background, 50 per folder every 5 minutes, up to 1,000 per folder.
- The normal search box also asks the provider (plain words, 3 letters or more), so mail never copied is found.
- Full text and attachments: when a message is opened, and ahead of time for the newest inbox mail.
- Messages over 25 MB keep only their headers here.

## When it checks

- While the inbox is open: about every minute, and a few seconds after you change something.
- Otherwise: every 5, 15, 30 or 60 minutes (per account). Hourly after 3 days without anyone looking.

## Limits

- Only the person who added an account can read it. A Team admin who turns its mailbox into a shared inbox could too.
- The password is stored encrypted (AES-256-GCM) and never shown again. Anyone who can read the server's
  environment and database can decrypt it.
- One address can be added once per installation, and not on a domain Mailflare already manages.
- One run checks the read and star state of up to 1,500 messages per folder; older ones are not refreshed.
- **Remove** deletes only Mailflare's copy. Handing over or deleting a Mailflare user removes their added accounts.

## Code

| Path | What |
|---|---|
| `src/server/` | IMAP and SMTP, sync (`sync`, `pull`, `push`, `store`, `bodies`), accounts |
| `src/routes/` | `/api/email-client/*` |
| `src/components/` | Accounts screen, background refresh, provider picker |
| `migrations/` | The three `email_client_*` tables |

Mailflare itself provides: the tables in `src/db/schema`, the `mail.accounts` register (sending, opening, deleting),
the thin files in `src/app`, and the placeholder "external" domain that stays off the Domains page.
