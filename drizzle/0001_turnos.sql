CREATE TABLE `appointments` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`chat_id` text NOT NULL,
	`customer_name` text NOT NULL,
	`service` text NOT NULL,
	`starts_at` integer NOT NULL,
	`ends_at` integer NOT NULL,
	`created_at` integer NOT NULL,
	`cancelled_at` integer
);
--> statement-breakpoint
CREATE UNIQUE INDEX `appointments_start_active` ON `appointments` (`starts_at`) WHERE "appointments"."cancelled_at" is null;--> statement-breakpoint
CREATE INDEX `appointments_chat_idx` ON `appointments` (`chat_id`);