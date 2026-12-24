CREATE TABLE `catalogue_episodes` (
	`key` text PRIMARY KEY NOT NULL,
	`show_id` integer NOT NULL,
	`season` integer NOT NULL,
	`episode` integer NOT NULL,
	`name` text NOT NULL,
	`air_date` text,
	`runtime` integer
);
--> statement-breakpoint
CREATE INDEX `catalogue_episodes_by_show` ON `catalogue_episodes` (`show_id`,`season`,`episode`);--> statement-breakpoint
CREATE INDEX `catalogue_episodes_by_date` ON `catalogue_episodes` (`air_date`);--> statement-breakpoint
CREATE TABLE `catalogue_seasons` (
	`key` text PRIMARY KEY NOT NULL,
	`show_id` integer NOT NULL,
	`season` integer NOT NULL,
	`name` text NOT NULL,
	`episode_count` integer NOT NULL,
	`air_date` text,
	`loaded_at` integer
);
--> statement-breakpoint
CREATE INDEX `catalogue_seasons_by_show` ON `catalogue_seasons` (`show_id`,`season`);--> statement-breakpoint
CREATE TABLE `catalogue_titles` (
	`key` text PRIMARY KEY NOT NULL,
	`id` integer NOT NULL,
	`media_type` text NOT NULL,
	`title` text NOT NULL,
	`poster_path` text,
	`backdrop_path` text,
	`vote_average` real,
	`status` text,
	`first_date` text,
	`theatrical_date` text,
	`theatrical_country` text,
	`digital_date` text,
	`digital_country` text,
	`region` text NOT NULL,
	`refreshed_at` integer NOT NULL,
	`refresh_after` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `muted_titles` (
	`key` text PRIMARY KEY NOT NULL,
	`id` integer NOT NULL,
	`media_type` text NOT NULL,
	`muted_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `planned_alerts` (
	`id` text PRIMARY KEY NOT NULL,
	`date` text NOT NULL,
	`fire_at` integer NOT NULL,
	`title` text NOT NULL,
	`body` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `watched_episodes` (
	`key` text PRIMARY KEY NOT NULL,
	`show_id` integer NOT NULL,
	`season` integer NOT NULL,
	`episode` integer NOT NULL,
	`watched_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `watched_episodes_by_show` ON `watched_episodes` (`show_id`,`season`,`episode`);--> statement-breakpoint
CREATE TABLE `watched_movies` (
	`key` text PRIMARY KEY NOT NULL,
	`id` integer NOT NULL,
	`watched_at` integer NOT NULL
);
