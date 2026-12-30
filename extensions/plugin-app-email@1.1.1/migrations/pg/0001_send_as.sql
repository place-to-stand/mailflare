CREATE TABLE "send_as_addresses" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"address" text NOT NULL,
	"name" text,
	"reply_to" text,
	"method" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"code_hash" text,
	"code_expires_at" bigint,
	"code_attempts" bigint DEFAULT 0 NOT NULL,
	"smtp_host" text,
	"smtp_port" bigint,
	"smtp_security" text,
	"smtp_username" text,
	"smtp_password" text,
	"domain_id" text,
	"verified_at" bigint,
	"created_at" bigint NOT NULL
);
--> statement-breakpoint
ALTER TABLE "send_as_addresses" ADD CONSTRAINT "send_as_addresses_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "send_as_addresses" ADD CONSTRAINT "send_as_addresses_domain_id_domains_id_fk" FOREIGN KEY ("domain_id") REFERENCES "public"."domains"("id") ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
CREATE UNIQUE INDEX "send_as_addresses_user_address_idx" ON "send_as_addresses" USING btree ("user_id","address");
--> statement-breakpoint
CREATE INDEX "send_as_addresses_domain_idx" ON "send_as_addresses" USING btree ("domain_id");
