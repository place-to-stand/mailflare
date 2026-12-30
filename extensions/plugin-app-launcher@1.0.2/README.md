# plugin-app-launcher

Launcher: a [Mailflare](https://github.com/coworkinc/mailflare) plugin.

List it in Mailflare's `mailflare.config.json`; the build downloads it:

```json
{ "plugins": { "app-launcher": "1.0.0" } }
```

To work on it, clone this repository into `packages/plugin-app-launcher` of a Mailflare checkout (a folder with `.git` is never replaced). Tests run from Mailflare's folder with `npm test`.
