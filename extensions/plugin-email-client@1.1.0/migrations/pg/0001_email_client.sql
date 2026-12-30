CREATE TABLE "email_client_accounts" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"mailbox_id" text NOT NULL,
	"email" text NOT NULL,
	"provider" text NOT NULL,
	"username" text NOT NULL,
	"secret" text NOT NULL,
	"imap_host" text NOT NULL,
	"imap_port" bigint NOT NULL,
	"imap_security" text NOT NULL,
	"smtp_host" text NOT NULL,
	"smtp_port" bigint NOT NULL,
	"smtp_security" text NOT NULL,
	"interval_minutes" bigint DEFAULT 5 NOT NULL,
	"last_synced_at" bigint,
	"last_viewed_at" bigint,
	"last_error" text,
	"locked_until" bigint,
	"created_at" bigint NOT NULL
);
--> statement-breakpoint
ALTER TABLE "email_client_accounts" ADD CONSTRAINT "email_client_accounts_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "email_client_accounts" ADD CONSTRAINT "email_client_accounts_mailbox_id_mailboxes_id_fk" FOREIGN KEY ("mailbox_id") REFERENCES "public"."mailboxes"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
CREATE UNIQUE INDEX "email_client_accounts_mailbox_idx" ON "email_client_accounts" USING btree ("mailbox_id");
--> statement-breakpoint
CREATE INDEX "email_client_accounts_user_idx" ON "email_client_accounts" USING btree ("user_id");
--> statement-breakpoint
CREATE TABLE "email_client_folders" (
	"id" text PRIMARY KEY NOT NULL,
	"account_id" text NOT NULL,
	"path" text NOT NULL,
	"role" text NOT NULL,
	"folder_id" text,
	"uid_validity" bigint DEFAULT 0 NOT NULL,
	"newest_uid" bigint DEFAULT 0 NOT NULL,
	"oldest_uid" bigint DEFAULT 0 NOT NULL,
	"started" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
ALTER TABLE "email_client_folders" ADD CONSTRAINT "email_client_folders_account_id_email_client_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."email_client_accounts"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
CREATE UNIQUE INDEX "email_client_folders_path_idx" ON "email_client_folders" USING btree ("account_id","path");
--> statement-breakpoint
CREATE TABLE "email_client_messages" (
	"message_id" text PRIMARY KEY NOT NULL,
	"account_id" text NOT NULL,
	"folder_path" text NOT NULL,
	"uid" bigint NOT NULL,
	"read" boolean DEFAULT false NOT NULL,
	"starred" boolean DEFAULT false NOT NULL,
	"status" text NOT NULL,
	"folder_id" text,
	"body_loaded" boolean DEFAULT false NOT NULL,
	"deleted" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
ALTER TABLE "email_client_messages" ADD CONSTRAINT "email_client_messages_account_id_email_client_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."email_client_accounts"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX "email_client_messages_uid_idx" ON "email_client_messages" USING btree ("account_id","folder_path","uid");
