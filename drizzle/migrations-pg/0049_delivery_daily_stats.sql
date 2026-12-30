CREATE TABLE "delivery_daily_stats" (
	"id" text PRIMARY KEY NOT NULL,
	"domain_id" text NOT NULL,
	"day" text NOT NULL,
	"sent" bigint DEFAULT 0 NOT NULL,
	"bounced" bigint DEFAULT 0 NOT NULL,
	"complained" bigint DEFAULT 0 NOT NULL
);
--> statement-breakpoint
ALTER TABLE "delivery_daily_stats" ADD CONSTRAINT "delivery_daily_stats_domain_id_domains_id_fk" FOREIGN KEY ("domain_id") REFERENCES "public"."domains"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "delivery_daily_stats_domain_day_idx" ON "delivery_daily_stats" USING btree ("domain_id","day");--> statement-breakpoint
CREATE INDEX "delivery_daily_stats_day_idx" ON "delivery_daily_stats" USING btree ("day");
