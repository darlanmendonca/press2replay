ALTER TABLE "court" ADD COLUMN "friendly_id" text;--> statement-breakpoint
-- Backfill: o nome da quadra em slug (minusculas, sem acentos, "-" entre palavras). Se dois
-- nomes do mesmo local dao o mesmo slug, so o 1.o recebe (o outro fica sem, e o admin
-- escolhe); tambem fica sem se o slug for igual ao id de OUTRA quadra do local.
WITH slugs AS (
  SELECT venue_id, id,
    left(trim(both '-' from regexp_replace(lower(translate(name,
      'áàâãäéèêëíìîïóòôõöúùûüçñÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇÑ',
      'aaaaaeeeeiiiiooooouuuucnaaaaaeeeeiiiiooooouuuucn')), '[^a-z0-9]+', '-', 'g')), 64) AS slug
  FROM court
), ranked AS (
  SELECT venue_id, id, slug, row_number() OVER (PARTITION BY venue_id, slug ORDER BY id) AS rn
  FROM slugs WHERE slug <> ''
)
UPDATE court c SET friendly_id = r.slug
FROM ranked r
WHERE r.rn = 1 AND c.venue_id = r.venue_id AND c.id = r.id
  AND NOT EXISTS (SELECT 1 FROM court o WHERE o.venue_id = c.venue_id AND o.id <> c.id AND o.id = r.slug);--> statement-breakpoint
ALTER TABLE "court" ADD CONSTRAINT "court_venue_friendly_id_unique" UNIQUE("venue_id","friendly_id");
