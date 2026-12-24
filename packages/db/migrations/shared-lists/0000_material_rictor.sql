CREATE TABLE `items` (
	`key` text PRIMARY KEY NOT NULL,
	`list_id` text NOT NULL,
	`id` integer NOT NULL,
	`media_type` text NOT NULL,
	`title` text NOT NULL,
	`poster_path` text,
	`backdrop_path` text,
	`release_date` text,
	`vote_average` real,
	`added_at` integer NOT NULL,
	`added_by` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `items_by_list` ON `items` (`list_id`,`added_at`);--> statement-breakpoint
CREATE TABLE `lists` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`owner_uid` text NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `marks` (
	`key` text PRIMARY KEY NOT NULL,
	`list_id` text NOT NULL,
	`id` integer NOT NULL,
	`media_type` text NOT NULL,
	`uid` text NOT NULL,
	`watched_at` integer,
	`rating` integer
);
--> statement-breakpoint
CREATE INDEX `marks_by_list` ON `marks` (`list_id`);--> statement-breakpoint
CREATE TABLE `members` (
	`key` text PRIMARY KEY NOT NULL,
	`list_id` text NOT NULL,
	`uid` text NOT NULL,
	`name` text NOT NULL,
	`role` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `members_by_list` ON `members` (`list_id`);