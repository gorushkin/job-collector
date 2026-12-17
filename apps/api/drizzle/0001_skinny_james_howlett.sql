CREATE TABLE "collection_runs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"search_id" uuid NOT NULL,
	"trigger" text NOT NULL,
	"status" text NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone,
	"fetched_count" integer DEFAULT 0 NOT NULL,
	"inserted_count" integer DEFAULT 0 NOT NULL,
	"updated_count" integer DEFAULT 0 NOT NULL,
	"unchanged_count" integer DEFAULT 0 NOT NULL,
	"pages_fetched" integer DEFAULT 0 NOT NULL,
	"error" text,
	CONSTRAINT "collection_runs_trigger_valid" CHECK ("collection_runs"."trigger" IN ('manual', 'scheduled')),
	CONSTRAINT "collection_runs_status_valid" CHECK ("collection_runs"."status" IN ('running', 'success', 'partial', 'failed')),
	CONSTRAINT "collection_runs_fetched_count_non_negative" CHECK ("collection_runs"."fetched_count" >= 0),
	CONSTRAINT "collection_runs_inserted_count_non_negative" CHECK ("collection_runs"."inserted_count" >= 0),
	CONSTRAINT "collection_runs_updated_count_non_negative" CHECK ("collection_runs"."updated_count" >= 0),
	CONSTRAINT "collection_runs_unchanged_count_non_negative" CHECK ("collection_runs"."unchanged_count" >= 0),
	CONSTRAINT "collection_runs_pages_fetched_non_negative" CHECK ("collection_runs"."pages_fetched" >= 0)
);
--> statement-breakpoint
CREATE TABLE "search_vacancies" (
	"search_id" uuid NOT NULL,
	"vacancy_id" uuid NOT NULL,
	"first_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "search_vacancies_search_id_vacancy_id_pk" PRIMARY KEY("search_id","vacancy_id")
);
--> statement-breakpoint
CREATE TABLE "vacancies" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"source" text NOT NULL,
	"external_id" text NOT NULL,
	"title" text NOT NULL,
	"external_url" text NOT NULL,
	"employer_name" text,
	"salary_text" text,
	"location" text,
	"first_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "collection_runs" ADD CONSTRAINT "collection_runs_search_id_searches_id_fk" FOREIGN KEY ("search_id") REFERENCES "public"."searches"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "search_vacancies" ADD CONSTRAINT "search_vacancies_search_id_searches_id_fk" FOREIGN KEY ("search_id") REFERENCES "public"."searches"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "search_vacancies" ADD CONSTRAINT "search_vacancies_vacancy_id_vacancies_id_fk" FOREIGN KEY ("vacancy_id") REFERENCES "public"."vacancies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "collection_runs_search_started_idx" ON "collection_runs" USING btree ("search_id","started_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "search_vacancies_vacancy_id_idx" ON "search_vacancies" USING btree ("vacancy_id");--> statement-breakpoint
CREATE UNIQUE INDEX "vacancies_source_external_id_unique" ON "vacancies" USING btree ("source","external_id");