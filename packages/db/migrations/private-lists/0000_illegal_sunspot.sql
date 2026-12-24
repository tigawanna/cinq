CREATE TABLE `device_state` (
	`key` text PRIMARY KEY NOT NULL,
	`value` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `watchlist_items` (
	`key` text PRIMARY KEY NOT NULL,
	`list_id` text NOT NULL,
	`id` integer NOT NULL,
	`media_type` text NOT NULL,
	`title` text NOT NULL,
	`poster_path` text,
	`backdrop_path` text,
	`release_date` text,
	`vote_average` real,
	`added_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `watchlist_items_by_list` ON `watchlist_items` (`list_id`,`added_at`);--> statement-breakpoint
CREATE TABLE `watchlists` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`created_at` integer NOT NULL
);
