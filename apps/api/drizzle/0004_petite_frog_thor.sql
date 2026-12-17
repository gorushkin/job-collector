DROP INDEX "vacancies_first_seen_at_id_idx";--> statement-breakpoint
CREATE INDEX "vacancies_published_at_id_idx" ON "vacancies" USING btree ("published_at" DESC NULLS LAST,"id" DESC NULLS LAST);