-- Account deletion requests from store owners arrive in the platform's inbox as their own topic.
ALTER TABLE contact_messages DROP CONSTRAINT IF EXISTS contact_messages_topic_check;
ALTER TABLE contact_messages ADD CONSTRAINT contact_messages_topic_check
    CHECK (topic IN ('OFFER', 'SUPPORT', 'MIGRATION', 'PARTNERSHIP', 'PRIVACY', 'OTHER'));
