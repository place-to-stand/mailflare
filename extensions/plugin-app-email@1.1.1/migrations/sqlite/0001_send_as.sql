CREATE TABLE `send_as_addresses` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL REFERENCES `users`(`id`) ON DELETE cascade,
	`address` text NOT NULL,
	`name` text,
	`reply_to` text,
	`method` text NOT NULL,
	`status` text NOT NULL DEFAULT 'pending',
	`code_hash` text,
	`code_expires_at` integer,
	`code_attempts` integer NOT NULL DEFAULT 0,
	`smtp_host` text,
	`smtp_port` integer,
	`smtp_security` text,
	`smtp_username` text,
	`smtp_password` text,
	`domain_id` text REFERENCES `domains`(`id`) ON DELETE set null,
	`verified_at` integer,
	`created_at` integer NOT NULL
)
--> statement-breakpoint
CREATE UNIQUE INDEX `send_as_addresses_user_address_idx` ON `send_as_addresses` (`user_id`, `address`)
--> statement-breakpoint
CREATE INDEX `send_as_addresses_domain_idx` ON `send_as_addresses` (`domain_id`)
