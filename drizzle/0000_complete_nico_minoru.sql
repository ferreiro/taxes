CREATE TABLE `accounts` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`mercury_account_id` text NOT NULL,
	`name` text NOT NULL,
	`type` text,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `accounts_mercury_account_id_unique` ON `accounts` (`mercury_account_id`);--> statement-breakpoint
CREATE TABLE `attachments` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`transaction_id` integer,
	`invoice_id` integer,
	`filename` text NOT NULL,
	`mime_type` text NOT NULL,
	`file_path` text NOT NULL,
	`size` integer,
	`email_message_id` text,
	`created_at` text NOT NULL,
	FOREIGN KEY (`transaction_id`) REFERENCES `transactions`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`invoice_id`) REFERENCES `invoices`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `categories` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`type` text NOT NULL,
	`color` text DEFAULT '#6b7280' NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `categories_name_unique` ON `categories` (`name`);--> statement-breakpoint
CREATE TABLE `email_scan_status` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`status` text DEFAULT 'idle' NOT NULL,
	`total_processed` integer DEFAULT 0 NOT NULL,
	`total_found` integer DEFAULT 0 NOT NULL,
	`last_message_date` text,
	`last_error` text,
	`started_at` text,
	`completed_at` text,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `invoices` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`source` text DEFAULT 'manual' NOT NULL,
	`vendor` text NOT NULL,
	`invoice_number` text,
	`amount` real NOT NULL,
	`issue_date` text NOT NULL,
	`due_date` text,
	`status` text DEFAULT 'pending' NOT NULL,
	`merchant_id` integer,
	`transaction_id` integer,
	`email_message_id` text,
	`email_from` text,
	`email_subject` text,
	`email_body` text,
	`created_at` text NOT NULL,
	FOREIGN KEY (`merchant_id`) REFERENCES `merchants`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`transaction_id`) REFERENCES `transactions`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `merchant_rules` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`merchant_domain` text NOT NULL,
	`merchant_name` text,
	`category_id` integer,
	`approved` integer DEFAULT false NOT NULL,
	`website_description` text,
	`created_at` text NOT NULL,
	FOREIGN KEY (`category_id`) REFERENCES `categories`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `merchant_rules_merchant_domain_unique` ON `merchant_rules` (`merchant_domain`);--> statement-breakpoint
CREATE TABLE `merchants` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`domain` text NOT NULL,
	`website` text,
	`logo_url` text,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `merchants_domain_unique` ON `merchants` (`domain`);--> statement-breakpoint
CREATE TABLE `plaid_accounts` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`plaid_access_token` text NOT NULL,
	`plaid_item_id` text NOT NULL,
	`plaid_account_id` text,
	`institution_name` text,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `processed_emails` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`message_id` text NOT NULL,
	`thread_id` text,
	`from` text,
	`subject` text,
	`snippet` text,
	`body` text,
	`email_date` text,
	`has_transaction` integer DEFAULT false NOT NULL,
	`extracted_amount` real,
	`extracted_merchant` text,
	`transaction_id` integer,
	`invoice_id` integer,
	`processed_at` text NOT NULL,
	FOREIGN KEY (`transaction_id`) REFERENCES `transactions`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`invoice_id`) REFERENCES `invoices`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `processed_emails_message_id_unique` ON `processed_emails` (`message_id`);--> statement-breakpoint
CREATE TABLE `transactions` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`date` text NOT NULL,
	`description` text NOT NULL,
	`amount` real NOT NULL,
	`type` text NOT NULL,
	`category_id` integer,
	`source` text DEFAULT 'bank' NOT NULL,
	`merchant_id` integer,
	`merchant_domain` text,
	`account_id` integer,
	`status` text DEFAULT 'completed' NOT NULL,
	`notes` text,
	`kind` text,
	`external_id` text,
	`raw_data` text,
	`created_at` text NOT NULL,
	FOREIGN KEY (`category_id`) REFERENCES `categories`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`merchant_id`) REFERENCES `merchants`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`account_id`) REFERENCES `accounts`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `transactions_external_id_unique` ON `transactions` (`external_id`);