# S3-compatible storage

**Version 0.1.0**

A [Mailflare](https://github.com/coworkinc/mailflare) plugin that stores mail, attachments, Drive files, avatars and backups in AWS S3, Backblaze B2 or another S3-compatible service, instead of Cloudflare R2 or local files.

<table>
  <tr>
    <td align="center" width="120"><picture><source media="(prefers-color-scheme: dark)" srcset="assets/aws-dark.svg"><img src="assets/aws.svg" alt="AWS S3" width="48" height="48"></picture><br>AWS S3</td>
    <td align="center" width="120"><img src="assets/backblaze.svg" alt="Backblaze B2" width="48" height="48"><br>Backblaze B2</td>
    <td align="center" width="120"><img src="assets/wasabi.svg" alt="Wasabi" width="48" height="48"><br>Wasabi</td>
    <td align="center" width="120"><img src="assets/digitalocean.svg" alt="DigitalOcean Spaces" width="48" height="48"><br>DigitalOcean Spaces</td>
    <td align="center" width="120"><img src="assets/cloudflare.svg" alt="Cloudflare R2" width="48" height="48"><br>Cloudflare R2</td>
    <td align="center" width="120"><img src="assets/minio.svg" alt="MinIO" width="48" height="48"><br>MinIO</td>
  </tr>
</table>

## Supported storage

| Service | `COWORKINC_S3_PROVIDER` | Also set | Address used |
| --- | --- | --- | --- |
| AWS S3 | `aws` (default) | `COWORKINC_S3_REGION` | `bucket.s3.<region>.amazonaws.com` |
| Backblaze B2 | `backblaze` | `COWORKINC_S3_REGION` | `bucket.s3.<region>.backblazeb2.com` |
| Wasabi | `wasabi` | `COWORKINC_S3_REGION` | `bucket.s3.<region>.wasabisys.com` |
| DigitalOcean Spaces | `digitalocean` | `COWORKINC_S3_REGION` | `bucket.<region>.digitaloceanspaces.com` |
| Cloudflare R2 (S3 API), MinIO and others | `custom` | `COWORKINC_S3_ENDPOINT` | `endpoint/bucket` |

A `custom` service must accept the bucket name in the path (`endpoint/bucket/file`).

## Install

Mailflare includes this plugin in every build, so there is nothing to install. To name the version yourself, add it to `mailflare.config.json`:

```json
{ "plugins": { "storage-s3": "0.1.0" } }
```

Then set it up:

1. Create a private bucket at your service.
2. Create an access key limited to that bucket, with read, write, delete and list access.
3. Add the [settings](#settings) and redeploy.
4. Check it under **Admin → System**.

## Settings

Every service needs:

```bash
COWORKINC_S3_BUCKET=mailflare
COWORKINC_S3_ACCESS_KEY_ID=your_key_id
COWORKINC_S3_SECRET_ACCESS_KEY=your_secret_key
```

plus the region or address from the table above.

| Setting | Meaning |
| --- | --- |
| `COWORKINC_S3_PROVIDER` | The service: `aws`, `backblaze`, `wasabi`, `digitalocean` or `custom`. Unset means `aws`. |
| `COWORKINC_S3_BUCKET` | Bucket name. |
| `COWORKINC_S3_REGION` | Region. Optional for `custom` (default `us-east-1`; Cloudflare R2 takes `auto`). |
| `COWORKINC_S3_ACCESS_KEY_ID` | Access key id. |
| `COWORKINC_S3_SECRET_ACCESS_KEY` | Access key secret. |
| `COWORKINC_S3_ENDPOINT` | Service address, for `custom` only. |
| `COWORKINC_STORAGE` | Optional. `s3` or `backblaze` makes this the storage, ahead of everything else. |

For AWS only, the keys and region fall back to `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` and `AWS_REGION`.

### Examples

Cloudflare R2 over its S3 API:

```bash
COWORKINC_S3_PROVIDER=custom
COWORKINC_S3_ENDPOINT=https://ACCOUNT_ID.r2.cloudflarestorage.com
COWORKINC_S3_REGION=auto
```

MinIO on your own network:

```bash
COWORKINC_S3_PROVIDER=custom
COWORKINC_S3_ENDPOINT=http://minio:9000
```

> With `http://`, data travels unencrypted. Use it only on a network you trust.

On Cloudflare, add each secret setting with `npx wrangler secret put NAME`. On Docker, put them in `.env.docker`. On Vercel, use the project's environment variables.

### Older names

These keep working. `COWORKINC_*` wins when both are set.

- `MAILFLARE_S3_*` and `S3_*` for the settings above
- `MAILFLARE_STORAGE` for `COWORKINC_STORAGE`
- `B2_KEY_ID`, `B2_APPLICATION_KEY`, `B2_BUCKET`, `B2_ENDPOINT` for Backblaze B2 (all four; they win over the S3 settings)

## AWS permissions

```json
{
  "Version": "2012-10-17",
  "Statement": [
    { "Effect": "Allow", "Action": ["s3:GetObject", "s3:PutObject", "s3:DeleteObject", "s3:AbortMultipartUpload"], "Resource": "arn:aws:s3:::YOUR_BUCKET/*" },
    { "Effect": "Allow", "Action": "s3:ListBucket", "Resource": "arn:aws:s3:::YOUR_BUCKET" }
  ]
}
```

## Uploads from the browser (Vercel)

On Vercel, files over 4 MB go straight from the browser to the bucket, so the bucket needs a CORS rule (permission for your site to send files to it):

```json
[{ "AllowedOrigins": ["https://mail.example.com"], "AllowedMethods": ["PUT"], "AllowedHeaders": ["*"] }]
```

Redeploy after changing storage settings, so the app allows the new address.

## Good to know

- Changing storage does not move existing files. Copy them first, keeping the same names (for example with `rclone`).
- Keep the bucket private.

## Development

Clone this repository into `extensions/plugin-storage-s3` of a Mailflare checkout. A Git checkout there is used as is. Run `npm test` from the Mailflare folder.

| File | What it does |
| --- | --- |
| `src/platform.ts` | Connects the plugin to Mailflare |
| `src/config.ts` | Reads the settings |
| `src/bucket.ts` | Talks to the storage service |

## License

[AGPL-3.0-only](LICENSE). Service logos are trademarks of their owners.
