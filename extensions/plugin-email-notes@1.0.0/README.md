# plugin-email-notes

Notes on a conversation, shared with everyone who can read the mailbox. Needs Mailflare 0.6.1 or newer. The notes show in an Email app that has the `mail.conversation` and `mail.list.note` slots; an older one keeps its built-in notes screens.

List it in Mailflare's `mailflare.config.json`; the build downloads it:

```json
{ "plugins": { "email-notes": "1.0.0" } }
```

The `conversation_notes` table stays in Mailflare's own migrations, so existing notes are kept.
