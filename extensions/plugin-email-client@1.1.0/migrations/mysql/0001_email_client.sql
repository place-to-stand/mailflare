CREATE TABLE `email_client_accounts` (
	`id` varchar(191) NOT NULL,
	`user_id` varchar(191) NOT NULL,
	`mailbox_id` varchar(191) NOT NULL,
	`email` longtext NOT NULL,
	`provider` longtext NOT NULL,
	`username` longtext NOT NULL,
	`secret` longtext NOT NULL,
	`imap_host` longtext NOT NULL,
	`imap_port` bigint NOT NULL,
	`imap_security` longtext NOT NULL,
	`smtp_host` longtext NOT NULL,
	`smtp_port` bigint NOT NULL,
	`smtp_security` longtext NOT NULL,
	`interval_minutes` bigint NOT NULL DEFAULT 5,
	`last_synced_at` bigint,
	`last_viewed_at` bigint,
	`last_error` longtext,
	`locked_until` bigint,
	`created_at` bigint NOT NULL,
	CONSTRAINT `email_client_accounts_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `email_client_accounts` ADD CONSTRAINT `email_client_accounts_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE `email_client_accounts` ADD CONSTRAINT `email_client_accounts_mailbox_id_mailboxes_id_fk` FOREIGN KEY (`mailbox_id`) REFERENCES `mailboxes`(`id`) ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
CREATE UNIQUE INDEX `email_client_accounts_mailbox_idx` ON `email_client_accounts` (`mailbox_id`);
--> statement-breakpoint
CREATE INDEX `email_client_accounts_user_idx` ON `email_client_accounts` (`user_id`);
--> statement-breakpoint
CREATE TABLE `email_client_folders` (
	`id` varchar(191) NOT NULL,
	`account_id` varchar(191) NOT NULL,
	`path` varchar(191) NOT NULL,
	`role` varchar(191) NOT NULL,
	`folder_id` varchar(191),
	`uid_validity` bigint NOT NULL DEFAULT 0,
	`newest_uid` bigint NOT NULL DEFAULT 0,
	`oldest_uid` bigint NOT NULL DEFAULT 0,
	`started` boolean NOT NULL DEFAULT false,
	CONSTRAINT `email_client_folders_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `email_client_folders` ADD CONSTRAINT `email_client_folders_account_id_fk` FOREIGN KEY (`account_id`) REFERENCES `email_client_accounts`(`id`) ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
CREATE UNIQUE INDEX `email_client_folders_path_idx` ON `email_client_folders` (`account_id`,`path`);
--> statement-breakpoint
CREATE TABLE `email_client_messages` (
	`message_id` varchar(191) NOT NULL,
	`account_id` varchar(191) NOT NULL,
	`folder_path` varchar(191) NOT NULL,
	`uid` bigint NOT NULL,
	`read` boolean NOT NULL DEFAULT false,
	`starred` boolean NOT NULL DEFAULT false,
	`status` varchar(191) NOT NULL,
	`folder_id` varchar(191),
	`body_loaded` boolean NOT NULL DEFAULT false,
	`deleted` boolean NOT NULL DEFAULT false,
	CONSTRAINT `email_client_messages_message_id` PRIMARY KEY(`message_id`)
);
--> statement-breakpoint
ALTER TABLE `email_client_messages` ADD CONSTRAINT `email_client_messages_account_id_fk` FOREIGN KEY (`account_id`) REFERENCES `email_client_accounts`(`id`) ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX `email_client_messages_uid_idx` ON `email_client_messages` (`account_id`,`folder_path`,`uid`);
