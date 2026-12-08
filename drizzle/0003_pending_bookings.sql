CREATE TABLE `pending_bookings` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`chat_id` text NOT NULL,
	`date` text NOT NULL,
	`time` text NOT NULL,
	`service` text NOT NULL,
	`customer_name` text NOT NULL,
	`created_at` integer NOT NULL,
	`closed_at` integer
);
--> statement-breakpoint
CREATE INDEX `pending_bookings_chat_idx` ON `pending_bookings` (`chat_id`);