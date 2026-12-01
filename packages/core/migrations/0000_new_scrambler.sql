CREATE TABLE `accounts` (
	`id` text PRIMARY KEY NOT NULL,
	`account_id` text NOT NULL,
	`provider_id` text NOT NULL,
	`user_id` text NOT NULL,
	`access_token` text,
	`refresh_token` text,
	`id_token` text,
	`access_token_expires_at` integer,
	`refresh_token_expires_at` integer,
	`scope` text,
	`password` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `accounts_user_id_idx` ON `accounts` (`user_id`);--> statement-breakpoint
CREATE TABLE `sessions` (
	`id` text PRIMARY KEY NOT NULL,
	`expires_at` integer NOT NULL,
	`token` text NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`ip_address` text,
	`user_agent` text,
	`user_id` text NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `sessions_token_unique` ON `sessions` (`token`);--> statement-breakpoint
CREATE INDEX `sessions_user_id_idx` ON `sessions` (`user_id`);--> statement-breakpoint
CREATE TABLE `users` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`deleted_at` integer,
	`name` text NOT NULL,
	`email` text NOT NULL,
	`email_verified` integer DEFAULT false NOT NULL,
	`image` text,
	`role` text DEFAULT 'parish_editor' NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `users_email_unique` ON `users` (`email`);--> statement-breakpoint
CREATE TABLE `verifications` (
	`id` text PRIMARY KEY NOT NULL,
	`identifier` text NOT NULL,
	`value` text NOT NULL,
	`expires_at` integer NOT NULL,
	`created_at` integer,
	`updated_at` integer
);
--> statement-breakpoint
CREATE INDEX `verifications_identifier_idx` ON `verifications` (`identifier`);--> statement-breakpoint
CREATE TABLE `bulletins` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`deleted_at` integer,
	`title` text NOT NULL,
	`published_for_date` text NOT NULL,
	`media_id` text,
	`file_key` text NOT NULL,
	`file_url` text NOT NULL,
	`file_size_bytes` integer,
	`summary` text,
	`is_published` integer DEFAULT true NOT NULL,
	FOREIGN KEY (`media_id`) REFERENCES `media_objects`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `bulletins_date_idx` ON `bulletins` (`published_for_date`);--> statement-breakpoint
CREATE TABLE `announcements` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`deleted_at` integer,
	`group_id` text,
	`level` text DEFAULT 'info' NOT NULL,
	`title` text NOT NULL,
	`body` text NOT NULL,
	`cta_label` text,
	`cta_url` text,
	`is_pinned` integer DEFAULT false NOT NULL,
	`starts_at` integer,
	`ends_at` integer,
	FOREIGN KEY (`group_id`) REFERENCES `groups`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "announcements_level_chk" CHECK("announcements"."level" in ('info', 'important', 'urgent'))
);
--> statement-breakpoint
CREATE INDEX `announcements_group_idx` ON `announcements` (`group_id`);--> statement-breakpoint
CREATE INDEX `announcements_level_idx` ON `announcements` (`level`);--> statement-breakpoint
CREATE TABLE `pages` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`deleted_at` integer,
	`group_id` text,
	`slug` text NOT NULL,
	`title` text NOT NULL,
	`excerpt` text,
	`content_markdown` text DEFAULT '' NOT NULL,
	`status` text DEFAULT 'draft' NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	FOREIGN KEY (`group_id`) REFERENCES `groups`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "pages_status_chk" CHECK("pages"."status" in ('draft', 'published'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `pages_group_slug_active_uidx` ON `pages` (`group_id`,`slug`) WHERE "pages"."deleted_at" is null;--> statement-breakpoint
CREATE TABLE `group_memberships` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`deleted_at` integer,
	`group_id` text NOT NULL,
	`user_id` text NOT NULL,
	`role` text DEFAULT 'editor' NOT NULL,
	FOREIGN KEY (`group_id`) REFERENCES `groups`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "group_memberships_role_chk" CHECK("group_memberships"."role" in ('leader', 'editor'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `group_memberships_active_uidx` ON `group_memberships` (`group_id`,`user_id`) WHERE "group_memberships"."deleted_at" is null;--> statement-breakpoint
CREATE TABLE `groups` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`deleted_at` integer,
	`slug` text NOT NULL,
	`name` text NOT NULL,
	`category` text DEFAULT 'fellowship' NOT NULL,
	`summary` text,
	`description_markdown` text,
	`meeting_schedule` text,
	`contact_name` text,
	`contact_email` text,
	`is_public` integer DEFAULT true NOT NULL,
	`subsite_enabled` integer DEFAULT false NOT NULL,
	CONSTRAINT "groups_category_chk" CHECK("groups"."category" in ('liturgy', 'faith_formation', 'outreach', 'fellowship', 'youth', 'council', 'other'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `groups_slug_active_uidx` ON `groups` (`slug`) WHERE "groups"."deleted_at" is null;--> statement-breakpoint
CREATE TABLE `media_objects` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`deleted_at` integer,
	`object_key` text NOT NULL,
	`public_url` text NOT NULL,
	`filename` text NOT NULL,
	`content_type` text NOT NULL,
	`size_bytes` integer NOT NULL,
	`alt_text` text
);
--> statement-breakpoint
CREATE UNIQUE INDEX `media_objects_key_uidx` ON `media_objects` (`object_key`);--> statement-breakpoint
CREATE TABLE `media_tombstones` (
	`id` text PRIMARY KEY NOT NULL,
	`object_key` text NOT NULL,
	`reason` text NOT NULL,
	`created_at` integer NOT NULL,
	`swept_at` integer
);
--> statement-breakpoint
CREATE INDEX `media_tombstones_swept_idx` ON `media_tombstones` (`swept_at`);--> statement-breakpoint
CREATE TABLE `churches` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`deleted_at` integer,
	`slug` text NOT NULL,
	`name` text NOT NULL,
	`short_name` text,
	`address` text,
	`phone` text,
	`livestream_url` text,
	`is_primary` integer DEFAULT false NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `churches_slug_active_uidx` ON `churches` (`slug`) WHERE "churches"."deleted_at" is null;--> statement-breakpoint
CREATE TABLE `clergy_staff` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`deleted_at` integer,
	`name` text NOT NULL,
	`role_title` text NOT NULL,
	`category` text DEFAULT 'staff' NOT NULL,
	`bio` text,
	`email` text,
	`phone` text,
	`photo_url` text,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`is_public` integer DEFAULT true NOT NULL,
	CONSTRAINT "clergy_staff_category_chk" CHECK("clergy_staff"."category" in ('clergy', 'staff'))
);
--> statement-breakpoint
CREATE TABLE `parish_profile` (
	`id` text PRIMARY KEY DEFAULT 'primary' NOT NULL,
	`name` text NOT NULL,
	`tagline` text,
	`diocese` text,
	`pastor_name` text,
	`address` text,
	`phone` text,
	`email` text,
	`office_hours` text,
	`timezone` text DEFAULT 'America/Chicago' NOT NULL,
	`links` text,
	`theme_key` text DEFAULT 'classic-stone' NOT NULL,
	`liturgical_theme_auto` integer DEFAULT true NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `schedule_overrides` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`deleted_at` integer,
	`church_id` text,
	`date` text NOT NULL,
	`type` text NOT NULL,
	`action` text NOT NULL,
	`replaces_rule_id` text,
	`title` text,
	`start_time` text,
	`end_time` text,
	`language` text,
	`location` text,
	`reason` text NOT NULL,
	FOREIGN KEY (`church_id`) REFERENCES `churches`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`replaces_rule_id`) REFERENCES `schedule_rules`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "schedule_overrides_action_chk" CHECK("schedule_overrides"."action" in ('add', 'cancel', 'modify')),
	CONSTRAINT "schedule_overrides_type_chk" CHECK("schedule_overrides"."type" in ('mass', 'confession', 'adoration', 'devotion'))
);
--> statement-breakpoint
CREATE INDEX `schedule_overrides_date_idx` ON `schedule_overrides` (`date`);--> statement-breakpoint
CREATE INDEX `schedule_overrides_church_idx` ON `schedule_overrides` (`church_id`);--> statement-breakpoint
CREATE TABLE `schedule_rules` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`deleted_at` integer,
	`church_id` text,
	`type` text NOT NULL,
	`title` text NOT NULL,
	`day_of_week` integer NOT NULL,
	`start_time` text NOT NULL,
	`end_time` text,
	`language` text DEFAULT 'English' NOT NULL,
	`location` text DEFAULT 'Main Church' NOT NULL,
	`notes` text,
	`is_vigil` integer DEFAULT false NOT NULL,
	`is_active` integer DEFAULT true NOT NULL,
	FOREIGN KEY (`church_id`) REFERENCES `churches`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "schedule_rules_dow_chk" CHECK("schedule_rules"."day_of_week" between 0 and 6),
	CONSTRAINT "schedule_rules_type_chk" CHECK("schedule_rules"."type" in ('mass', 'confession', 'adoration', 'devotion'))
);
--> statement-breakpoint
CREATE INDEX `schedule_rules_day_type_idx` ON `schedule_rules` (`day_of_week`,`type`);--> statement-breakpoint
CREATE INDEX `schedule_rules_church_idx` ON `schedule_rules` (`church_id`);