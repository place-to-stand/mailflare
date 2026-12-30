CREATE TABLE `delivery_daily_stats` (
	`id` text PRIMARY KEY NOT NULL,
	`domain_id` text NOT NULL,
	`day` text NOT NULL,
	`sent` integer DEFAULT 0 NOT NULL,
	`bounced` integer DEFAULT 0 NOT NULL,
	`complained` integer DEFAULT 0 NOT NULL,
	FOREIGN KEY (`domain_id`) REFERENCES `domains`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `delivery_daily_stats_domain_day_idx` ON `delivery_daily_stats` (`domain_id`,`day`);--> statement-breakpoint
CREATE INDEX `delivery_daily_stats_day_idx` ON `delivery_daily_stats` (`day`);
