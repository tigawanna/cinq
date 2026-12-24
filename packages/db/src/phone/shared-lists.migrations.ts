// Made by `pnpm db:generate`. Do not edit.
export default {
  journal: {
    version: "7",
    dialect: "sqlite",
    entries: [
      {
        idx: 0,
        version: "6",
        when: 1798111846568,
        tag: "0000_material_rictor",
        breakpoints: true,
      },
    ],
  },
  migrations: {
    m0000:
      "CREATE TABLE `items` (\n\t`key` text PRIMARY KEY NOT NULL,\n\t`list_id` text NOT NULL,\n\t`id` integer NOT NULL,\n\t`media_type` text NOT NULL,\n\t`title` text NOT NULL,\n\t`poster_path` text,\n\t`backdrop_path` text,\n\t`release_date` text,\n\t`vote_average` real,\n\t`added_at` integer NOT NULL,\n\t`added_by` text NOT NULL\n);\n--> statement-breakpoint\nCREATE INDEX `items_by_list` ON `items` (`list_id`,`added_at`);--> statement-breakpoint\nCREATE TABLE `lists` (\n\t`id` text PRIMARY KEY NOT NULL,\n\t`name` text NOT NULL,\n\t`owner_uid` text NOT NULL,\n\t`created_at` integer NOT NULL\n);\n--> statement-breakpoint\nCREATE TABLE `marks` (\n\t`key` text PRIMARY KEY NOT NULL,\n\t`list_id` text NOT NULL,\n\t`id` integer NOT NULL,\n\t`media_type` text NOT NULL,\n\t`uid` text NOT NULL,\n\t`watched_at` integer,\n\t`rating` integer\n);\n--> statement-breakpoint\nCREATE INDEX `marks_by_list` ON `marks` (`list_id`);--> statement-breakpoint\nCREATE TABLE `members` (\n\t`key` text PRIMARY KEY NOT NULL,\n\t`list_id` text NOT NULL,\n\t`uid` text NOT NULL,\n\t`name` text NOT NULL,\n\t`role` text NOT NULL\n);\n--> statement-breakpoint\nCREATE INDEX `members_by_list` ON `members` (`list_id`);",
  },
};
