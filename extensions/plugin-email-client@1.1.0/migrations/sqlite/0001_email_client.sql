CREATE TABLE `email_client_accounts` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL REFERENCES `users`(`id`) ON DELETE cascade,
	`mailbox_id` text NOT NULL REFERENCES `mailboxes`(`id`) ON DELETE cascade,
	`email` text NOT NULL,
	`provider` text NOT NULL,
	`username` text NOT NULL,
	`secret` text NOT NULL,
	`imap_host` text NOT NULL,
	`imap_port` integer NOT NULL,
	`imap_security` text NOT NULL,
	`smtp_host` text NOT NULL,
	`smtp_port` integer NOT NULL,
	`smtp_security` text NOT NULL,
	`interval_minutes` integer NOT NULL DEFAULT 5,
	`last_synced_at` integer,
	`last_viewed_at` integer,
	`last_error` text,
	`locked_until` integer,
	`created_at` integer NOT NULL
)
--> statement-breakpoint
CREATE UNIQUE INDEX `email_client_accounts_mailbox_idx` ON `email_client_accounts` (`mailbox_id`)
--> statement-breakpoint
CREATE INDEX `email_client_accounts_user_idx` ON `email_client_accounts` (`user_id`)
--> statement-breakpoint
CREATE TABLE `email_client_folders` (
	`id` text PRIMARY KEY NOT NULL,
	`account_id` text NOT NULL REFERENCES `email_client_accounts`(`id`) ON DELETE cascade,
	`path` text NOT NULL,
	`role` text NOT NULL,
	`folder_id` text,
	`uid_validity` integer NOT NULL DEFAULT 0,
	`newest_uid` integer NOT NULL DEFAULT 0,
	`oldest_uid` integer NOT NULL DEFAULT 0,
	`started` integer NOT NULL DEFAULT 0
)
--> statement-breakpoint
CREATE UNIQUE INDEX `email_client_folders_path_idx` ON `email_client_folders` (`account_id`, `path`)
--> statement-breakpoint
CREATE TABLE `email_client_messages` (
	`message_id` text PRIMARY KEY NOT NULL,
	`account_id` text NOT NULL REFERENCES `email_client_accounts`(`id`) ON DELETE cascade,
	`folder_path` text NOT NULL,
	`uid` integer NOT NULL,
	`read` integer NOT NULL DEFAULT 0,
	`starred` integer NOT NULL DEFAULT 0,
	`status` text NOT NULL,
	`folder_id` text,
	`body_loaded` integer NOT NULL DEFAULT 0,
	`deleted` integer NOT NULL DEFAULT 0
)
--> statement-breakpoint
CREATE INDEX `email_client_messages_uid_idx` ON `email_client_messages` (`account_id`, `folder_path`, `uid`)
