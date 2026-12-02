BEGIN;

CREATE TABLE IF NOT EXISTS public.tblcustomer_notification_reads (
    customer_id bigint NOT NULL REFERENCES public.tblcustomers(id) ON DELETE CASCADE,
    notification_key varchar(64) NOT NULL,
    read_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (customer_id, notification_key)
);

COMMIT;
