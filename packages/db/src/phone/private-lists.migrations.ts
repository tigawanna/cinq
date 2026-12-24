// Made by `pnpm db:generate`. Do not edit.
export default {
  journal: {
    version: "7",
    dialect: "sqlite",
    entries: [
      {
        idx: 0,
        version: "6",
        when: 1798111846232,
        tag: "0000_illegal_sunspot",
        breakpoints: true,
      },
      {
        idx: 1,
        version: "6",
        when: 1798125351108,
        tag: "0001_spooky_maelstrom",
        breakpoints: true,
      },
    ],
  },
  migrations: {
    m0000:
      "CREATE TABLE `device_state` (\n\t`key` text PRIMARY KEY NOT NULL,\n\t`value` text NOT NULL\n);\n--> statement-breakpoint\nCREATE TABLE `watchlist_items` (\n\t`key` text PRIMARY KEY NOT NULL,\n\t`list_id` text NOT NULL,\n\t`id` integer NOT NULL,\n\t`media_type` text NOT NULL,\n\t`title` text NOT NULL,\n\t`poster_path` text,\n\t`backdrop_path` text,\n\t`release_date` text,\n\t`vote_average` real,\n\t`added_at` integer NOT NULL\n);\n--> statement-breakpoint\nCREATE INDEX `watchlist_items_by_list` ON `watchlist_items` (`list_id`,`added_at`);--> statement-breakpoint\nCREATE TABLE `watchlists` (\n\t`id` text PRIMARY KEY NOT NULL,\n\t`name` text NOT NULL,\n\t`created_at` integer NOT NULL\n);\n",
    m0001:
      "CREATE TABLE `catalogue_episodes` (\n\t`key` text PRIMARY KEY NOT NULL,\n\t`show_id` integer NOT NULL,\n\t`season` integer NOT NULL,\n\t`episode` integer NOT NULL,\n\t`name` text NOT NULL,\n\t`air_date` text,\n\t`runtime` integer\n);\n--> statement-breakpoint\nCREATE INDEX `catalogue_episodes_by_show` ON `catalogue_episodes` (`show_id`,`season`,`episode`);--> statement-breakpoint\nCREATE INDEX `catalogue_episodes_by_date` ON `catalogue_episodes` (`air_date`);--> statement-breakpoint\nCREATE TABLE `catalogue_seasons` (\n\t`key` text PRIMARY KEY NOT NULL,\n\t`show_id` integer NOT NULL,\n\t`season` integer NOT NULL,\n\t`name` text NOT NULL,\n\t`episode_count` integer NOT NULL,\n\t`air_date` text,\n\t`loaded_at` integer\n);\n--> statement-breakpoint\nCREATE INDEX `catalogue_seasons_by_show` ON `catalogue_seasons` (`show_id`,`season`);--> statement-breakpoint\nCREATE TABLE `catalogue_titles` (\n\t`key` text PRIMARY KEY NOT NULL,\n\t`id` integer NOT NULL,\n\t`media_type` text NOT NULL,\n\t`title` text NOT NULL,\n\t`poster_path` text,\n\t`backdrop_path` text,\n\t`vote_average` real,\n\t`status` text,\n\t`first_date` text,\n\t`theatrical_date` text,\n\t`theatrical_country` text,\n\t`digital_date` text,\n\t`digital_country` text,\n\t`region` text NOT NULL,\n\t`refreshed_at` integer NOT NULL,\n\t`refresh_after` integer NOT NULL\n);\n--> statement-breakpoint\nCREATE TABLE `muted_titles` (\n\t`key` text PRIMARY KEY NOT NULL,\n\t`id` integer NOT NULL,\n\t`media_type` text NOT NULL,\n\t`muted_at` integer NOT NULL\n);\n--> statement-breakpoint\nCREATE TABLE `planned_alerts` (\n\t`id` text PRIMARY KEY NOT NULL,\n\t`date` text NOT NULL,\n\t`fire_at` integer NOT NULL,\n\t`title` text NOT NULL,\n\t`body` text NOT NULL\n);\n--> statement-breakpoint\nCREATE TABLE `watched_episodes` (\n\t`key` text PRIMARY KEY NOT NULL,\n\t`show_id` integer NOT NULL,\n\t`season` integer NOT NULL,\n\t`episode` integer NOT NULL,\n\t`watched_at` integer NOT NULL\n);\n--> statement-breakpoint\nCREATE INDEX `watched_episodes_by_show` ON `watched_episodes` (`show_id`,`season`,`episode`);--> statement-breakpoint\nCREATE TABLE `watched_movies` (\n\t`key` text PRIMARY KEY NOT NULL,\n\t`id` integer NOT NULL,\n\t`watched_at` integer NOT NULL\n);\n",
  },
};
