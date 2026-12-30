# plugin-email-tracking

Read receipts: a [Mailflare](https://github.com/coworkinc/mailflare) plugin.

List it in Mailflare's `mailflare.config.json`; the build downloads it:

```json
{ "plugins": { "email-tracking": "1.1.0" } }
```

To work on it, clone this repository into `extensions/plugin-email-tracking` of a Mailflare checkout (a folder with `.git` is never replaced). Tests run from Mailflare's folder with `npm test`.
