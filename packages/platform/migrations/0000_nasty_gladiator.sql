CREATE TABLE `migration_runs` (
	`id` text PRIMARY KEY NOT NULL,
	`tenant_id` text NOT NULL,
	`target_version` text NOT NULL,
	`status` text NOT NULL,
	`error_message` text,
	`applied_at` integer NOT NULL,
	FOREIGN KEY (`tenant_id`) REFERENCES `tenants`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `migration_runs_tenant_idx` ON `migration_runs` (`tenant_id`);--> statement-breakpoint
CREATE TABLE `tenant_domains` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`deleted_at` integer,
	`tenant_id` text NOT NULL,
	`hostname` text NOT NULL,
	`path_prefix` text,
	`cloudflare_hostname_id` text,
	`verification_status` text DEFAULT 'pending' NOT NULL,
	`ssl_status` text DEFAULT 'pending' NOT NULL,
	`is_primary` integer DEFAULT false NOT NULL,
	FOREIGN KEY (`tenant_id`) REFERENCES `tenants`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "tenant_domains_verif_chk" CHECK("tenant_domains"."verification_status" in ('pending', 'verified', 'failed')),
	CONSTRAINT "tenant_domains_ssl_chk" CHECK("tenant_domains"."ssl_status" in ('pending', 'verified', 'failed'))
);
--> statement-breakpoint
CREATE INDEX `tenant_domains_tenant_idx` ON `tenant_domains` (`tenant_id`);--> statement-breakpoint
CREATE INDEX `tenant_domains_hostname_idx` ON `tenant_domains` (`hostname`);--> statement-breakpoint
CREATE UNIQUE INDEX `tenant_domains_route_active_uidx` ON `tenant_domains` (`hostname`,`path_prefix`) WHERE "tenant_domains"."deleted_at" is null;--> statement-breakpoint
CREATE TABLE `tenants` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`deleted_at` integer,
	`slug` text NOT NULL,
	`name` text NOT NULL,
	`kind` text DEFAULT 'parish' NOT NULL,
	`diocese_name` text,
	`turso_db_name` text NOT NULL,
	`turso_url` text NOT NULL,
	`turso_token_ref` text,
	`r2_prefix` text NOT NULL,
	`status` text DEFAULT 'provisioning' NOT NULL,
	`plan` text DEFAULT 'free' NOT NULL,
	`core_schema_version` text DEFAULT '0000' NOT NULL,
	CONSTRAINT "tenants_kind_chk" CHECK("tenants"."kind" in ('parish', 'pastorate', 'diocese')),
	CONSTRAINT "tenants_status_chk" CHECK("tenants"."status" in ('provisioning', 'active', 'suspended')),
	CONSTRAINT "tenants_plan_chk" CHECK("tenants"."plan" in ('free', 'supporter', 'self_hosted'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `tenants_slug_active_uidx` ON `tenants` (`slug`) WHERE "tenants"."deleted_at" is null;