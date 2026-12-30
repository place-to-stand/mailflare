CREATE TABLE `send_as_addresses` (
	`id` varchar(191) NOT NULL,
	`user_id` varchar(191) NOT NULL,
	`address` varchar(191) NOT NULL,
	`name` longtext,
	`reply_to` longtext,
	`method` varchar(191) NOT NULL,
	`status` varchar(191) NOT NULL DEFAULT 'pending',
	`code_hash` longtext,
	`code_expires_at` bigint,
	`code_attempts` bigint NOT NULL DEFAULT 0,
	`smtp_host` longtext,
	`smtp_port` bigint,
	`smtp_security` varchar(191),
	`smtp_username` longtext,
	`smtp_password` longtext,
	`domain_id` varchar(191),
	`verified_at` bigint,
	`created_at` bigint NOT NULL,
	CONSTRAINT `send_as_addresses_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `send_as_addresses` ADD CONSTRAINT `send_as_addresses_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE `send_as_addresses` ADD CONSTRAINT `send_as_addresses_domain_id_domains_id_fk` FOREIGN KEY (`domain_id`) REFERENCES `domains`(`id`) ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
CREATE UNIQUE INDEX `send_as_addresses_user_address_idx` ON `send_as_addresses` (`user_id`,`address`);
--> statement-breakpoint
CREATE INDEX `send_as_addresses_domain_idx` ON `send_as_addresses` (`domain_id`);
