CREATE TABLE "vacancy_outbox" (
	"sequence" bigserial PRIMARY KEY NOT NULL,
	"event_id" uuid NOT NULL,
	"type" text NOT NULL,
	"vacancy_id" uuid NOT NULL,
	"payload" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "vacancy_outbox_type_valid" CHECK ("vacancy_outbox"."type" IN ('vacancy.discovered', 'vacancy.updated'))
);
--> statement-breakpoint
ALTER TABLE "vacancy_outbox" ADD CONSTRAINT "vacancy_outbox_vacancy_id_vacancies_id_fk" FOREIGN KEY ("vacancy_id") REFERENCES "public"."vacancies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "vacancy_outbox_event_id_unique" ON "vacancy_outbox" USING btree ("event_id");