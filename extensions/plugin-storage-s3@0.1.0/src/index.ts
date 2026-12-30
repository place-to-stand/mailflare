import { definePlugin } from "@mailflare/plugin-sdk";

export default definePlugin({ id: "storage-s3", version: "0.1.0", mailflare: ">=0.6.5", name: "S3-compatible storage", capabilities: [] });
