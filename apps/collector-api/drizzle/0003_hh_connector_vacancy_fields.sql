ALTER TABLE "vacancies" ALTER COLUMN "title" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "vacancies" ADD COLUMN "published_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "vacancies" ADD COLUMN "source_created_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "vacancies" ADD COLUMN "last_changed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "vacancies" ADD COLUMN "responses_count" integer;--> statement-breakpoint
ALTER TABLE "vacancies" ADD COLUMN "total_responses_count" integer;--> statement-breakpoint
ALTER TABLE "vacancies" ADD COLUMN "source_data" jsonb;--> statement-breakpoint
ALTER TABLE "vacancies" ADD CONSTRAINT "vacancies_responses_count_non_negative" CHECK ("vacancies"."responses_count" >= 0);--> statement-breakpoint
ALTER TABLE "vacancies" ADD CONSTRAINT "vacancies_total_responses_count_non_negative" CHECK ("vacancies"."total_responses_count" >= 0);