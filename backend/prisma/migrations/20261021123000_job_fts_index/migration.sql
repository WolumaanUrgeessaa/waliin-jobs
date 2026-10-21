-- Full-text search index for public job directory (proposal §10.1)
CREATE INDEX "Job_fts_idx" ON "Job" USING GIN (
  to_tsvector(
    'simple',
    coalesce(title, '') || ' ' || coalesce("employerName", '') || ' ' || coalesce("descriptionText", '')
  )
);

-- Speed up region/city text filters used by public directory
CREATE INDEX "Job_region_city_idx" ON "Job" ("region", "city");
