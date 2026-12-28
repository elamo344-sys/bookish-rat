-- Development Phase E. Review this migration before applying it anywhere.
-- Preflight: catalogue_editions currently admits EPUB/PDF, at most 100 MiB,
-- and search_catalogue returns SETOF catalogue_editions.
begin;

alter table public.catalogue_editions
  add column audio_file_format text,
  add column duration_seconds integer,
  add column narrator text;

alter table public.catalogue_editions
  drop constraint catalogue_editions_format_check,
  add constraint catalogue_editions_format_check
    check (format in ('epub', 'pdf', 'audiobook')),
  add constraint catalogue_editions_audio_metadata_check check (
    (format = 'audiobook'
      and audio_file_format is not null and audio_file_format in ('mp3', 'm4b')
      and duration_seconds is not null and duration_seconds > 0
      and pages is null
      and (narrator is null or length(btrim(narrator)) between 1 and 250))
    or (format in ('epub', 'pdf')
      and audio_file_format is null and duration_seconds is null and narrator is null)
  );

commit;

-- Rollout: apply in development, then deploy the compatible download handler.
-- Postflight: compare existing EPUB/PDF metadata, search for both formats,
-- and confirm unknown audio subtypes are rejected in a rolled-back test.
-- Rollback: redeploy the prior handler. If no audiobooks were published,
-- restore the original format check and remove the three unused audio columns.
-- If audio rows exist, retain the additive schema and suspend publication.
