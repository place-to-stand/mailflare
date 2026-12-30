# plugin-app-calendar

Calendar: a [Mailflare](https://github.com/coworkinc/mailflare) plugin.

List it in Mailflare's `mailflare.config.json`; the build downloads it:

```json
{ "plugins": { "app-calendar": "1.1.1" } }
```

To work on it, clone this repository into `extensions/plugin-app-calendar` of a Mailflare checkout (a folder with `.git` is never replaced). Tests run from Mailflare's folder with `npm test`.
