ALTER TABLE `login_failures` ADD `ip_hash` text DEFAULT '' NOT NULL;--> statement-breakpoint
CREATE INDEX `login_failures_ip_idx` ON `login_failures` (`ip_hash`,`at`);