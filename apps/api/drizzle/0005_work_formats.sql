ALTER TABLE "vacancies" ADD COLUMN "work_formats" text[];--> statement-breakpoint
UPDATE "vacancies"
SET "work_formats" = (
  SELECT array_agg(DISTINCT code ORDER BY code)
  FROM (
    SELECT element #>> '{}' AS code
    FROM jsonb_array_elements(
      CASE
        WHEN jsonb_typeof("source_data"->'workFormats') = 'array'
        THEN "source_data"->'workFormats'
        ELSE '[]'::jsonb
      END
    ) AS format_group
    CROSS JOIN LATERAL jsonb_array_elements(
      CASE
        WHEN jsonb_typeof(format_group->'workFormatsElement') = 'array'
        THEN format_group->'workFormatsElement'
        ELSE '[]'::jsonb
      END
    ) AS element
    WHERE jsonb_typeof(element) = 'string'
  ) AS codes
  WHERE length(btrim(code)) > 0
)
WHERE "work_formats" IS NULL
  AND jsonb_typeof("source_data") = 'object'
  AND jsonb_typeof("source_data"->'workFormats') = 'array';
