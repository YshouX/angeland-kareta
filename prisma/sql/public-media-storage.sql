BEGIN;

CREATE TABLE IF NOT EXISTS public.tblpublic_media_objects (
    storage_key text PRIMARY KEY,
    bytes bytea NOT NULL,
    CONSTRAINT ck_public_media_object_key CHECK (storage_key LIKE 'facility-uploads/%' OR storage_key LIKE 'website-uploads/%'),
    CONSTRAINT ck_public_media_object_size CHECK (octet_length(bytes) BETWEEN 1 AND 4194304)
);

COMMIT;
