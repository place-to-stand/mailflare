CREATE TABLE `delivery_daily_stats` (
	`id` varchar(191) NOT NULL,
	`domain_id` varchar(191) NOT NULL,
	`day` varchar(64) NOT NULL,
	`sent` bigint NOT NULL DEFAULT 0,
	`bounced` bigint NOT NULL DEFAULT 0,
	`complained` bigint NOT NULL DEFAULT 0,
	CONSTRAINT `delivery_daily_stats_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE INDEX `delivery_daily_stats_domain_day_idx` ON `delivery_daily_stats` (`domain_id`,`day`);--> statement-breakpoint
CREATE INDEX `delivery_daily_stats_day_idx` ON `delivery_daily_stats` (`day`);--> statement-breakpoint
ALTER TABLE `delivery_daily_stats` ADD CONSTRAINT `delivery_daily_stats_domain_id_domains_id_fk` FOREIGN KEY (`domain_id`) REFERENCES `domains`(`id`) ON DELETE cascade ON UPDATE no action;
