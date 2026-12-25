-- A language is added hidden: the merchant translates it and sees it in the preview, customers get it only once it is
-- published. Languages added before this change were live already.
ALTER TABLE store_languages ADD COLUMN published boolean NOT NULL DEFAULT false;
UPDATE store_languages SET published = true;
