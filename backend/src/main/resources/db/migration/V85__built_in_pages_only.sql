-- Kontakt, FAQ and Blog are built-in pages with their own editors (/kontakt, /faq, /blog). Information pages with the
-- addresses "kontakt" and "faq" duplicated them; from now on those addresses belong to the built-in pages only.

-- The text of a published "kontakt" page was shown under the contact details: keep it as the contact page's intro
-- (plain text, as the intro field is) when the store has not written one.
WITH page AS (
    SELECT DISTINCT ON (tenant_id) tenant_id,
           left(btrim(regexp_replace(regexp_replace(regexp_replace(regexp_replace(body,
                '\[([^\]]*)\]\([^)]*\)', '\1', 'g'),   -- [text](link) -> text
                '^#{1,6}\s*', '', 'gn'),                  -- headings
                '(\*\*|__|\*|_)', '', 'g'),               -- bold / italics
                '\n{3,}', E'\n\n', 'g')), 1000) AS intro
    FROM content_entries
    WHERE kind = 'PAGE' AND slug = 'kontakt' AND status = 'PUBLISHED' AND btrim(coalesce(body, '')) <> ''
    ORDER BY tenant_id, updated_at DESC
)
INSERT INTO contact_settings (tenant_id, intro)
SELECT tenant_id, intro FROM page WHERE intro <> ''
ON CONFLICT (tenant_id) DO UPDATE SET intro = excluded.intro, updated_at = now()
WHERE contact_settings.intro IS NULL OR btrim(contact_settings.intro) = '';

DELETE FROM content_revisions r USING content_entries e
WHERE r.entry_id = e.id AND e.kind = 'PAGE' AND e.slug IN ('kontakt', 'faq') AND e.system_key IS NULL;

DELETE FROM content_entries WHERE kind = 'PAGE' AND slug IN ('kontakt', 'faq') AND system_key IS NULL;
