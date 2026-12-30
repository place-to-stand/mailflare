# plugin-email-unified-inbox

Replaces the Email left menu: views over all inboxes on top, then each inbox with its folders. Settings -> Plugins -> Unified inbox chooses the combined sections (all at first) and the inboxes (only the main one at first); other inboxes are not loaded in those views. Switch it off to get the normal menu back.

List it in Mailflare's `mailflare.config.json`; the build downloads it:

```json
{ "plugins": { "email-unified-inbox": "1.0.2" } }
```

It needs a Mailflare and an Email app with the `mail.navigation` slot.
