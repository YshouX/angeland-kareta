BEGIN;

CREATE TABLE IF NOT EXISTS public.tbladmin_notifications (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    kind varchar(16) NOT NULL CHECK (kind IN ('booking', 'change', 'extension', 'cancellation', 'payment', 'balance')),
    source_id bigint NOT NULL,
    reservation_id bigint NOT NULL REFERENCES public.tblreservations(id) ON DELETE CASCADE,
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_admin_notification_source UNIQUE (kind, source_id)
);

CREATE INDEX IF NOT EXISTS ix_admin_notifications_reservation ON public.tbladmin_notifications (reservation_id);
CREATE INDEX IF NOT EXISTS ix_admin_notifications_kind_recent ON public.tbladmin_notifications (kind, id DESC);

CREATE TABLE IF NOT EXISTS public.tbladmin_notification_reads (
    user_id bigint NOT NULL REFERENCES public.tblusers(id) ON DELETE CASCADE,
    notification_id bigint NOT NULL REFERENCES public.tbladmin_notifications(id) ON DELETE CASCADE,
    read_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id, notification_id)
);

CREATE INDEX IF NOT EXISTS ix_admin_notification_reads_notification ON public.tbladmin_notification_reads (notification_id);

-- Capture each source once. PostgreSQL publishes the invalidation after commit.
CREATE OR REPLACE FUNCTION public.angeland_notify_operations() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog AS $$
DECLARE
    event_kind text;
    booking_id bigint;
    scope text;
BEGIN
    CASE TG_TABLE_NAME
        WHEN 'tblreservations' THEN
            booking_id := NEW.id;
            scope := 'reservations';
            IF NEW.booking_channel = 'online' AND NEW.reservation_status = 'pending' THEN
                event_kind := 'booking';
            ELSIF NEW.reservation_status IN ('confirmed', 'checked_in', 'checked_out') THEN
                -- The feed applies the application's exact balance calculation.
                event_kind := 'balance';
            END IF;
            IF NEW.reservation_status IN ('confirmed', 'checked_in', 'checked_out')
                OR (TG_OP = 'UPDATE' AND OLD.reservation_status IN ('confirmed', 'checked_in', 'checked_out')) THEN
                PERFORM pg_notify('angeland_ops_notifications', 'payments');
            END IF;
        WHEN 'tblreservation_change_requests' THEN
            booking_id := NEW.reservation_id;
            scope := 'reservations';
            IF NEW.request_status = 'pending' THEN event_kind := NEW.request_type; END IF;
        WHEN 'tblreservation_extensions' THEN
            booking_id := NEW.reservation_id;
            scope := 'reservations';
            IF NEW.extension_status = 'pending' THEN event_kind := 'extension'; END IF;
            IF NEW.extension_status = 'approved' OR (TG_OP = 'UPDATE' AND OLD.extension_status = 'approved') THEN
                PERFORM pg_notify('angeland_ops_notifications', 'payments');
            END IF;
        WHEN 'tblpayments' THEN
            scope := 'payments';
            IF NEW.payment_status = 'pending' AND lower(btrim(NEW.payment_method)) <> 'paymongo'
                AND coalesce(lower(btrim(NEW.verification_source)), '') <> 'paymongo' THEN
                event_kind := 'payment';
                booking_id := coalesce(NEW.reservation_id,
                    (SELECT reservation_id FROM public.tblreservation_extensions WHERE id = NEW.extension_id));
            END IF;
    END CASE;
    IF event_kind IS NOT NULL AND booking_id IS NOT NULL THEN
        INSERT INTO public.tbladmin_notifications (kind, source_id, reservation_id, created_at)
        VALUES (event_kind, NEW.id, booking_id, clock_timestamp())
        ON CONFLICT (kind, source_id) DO NOTHING;
    END IF;
    PERFORM pg_notify('angeland_ops_notifications', scope);
    RETURN NULL;
END;
$$;

CREATE OR REPLACE TRIGGER angeland_operations_changed AFTER INSERT OR UPDATE OF
    reservation_status, booking_charges, booked_start_at, booked_end_at ON public.tblreservations
    FOR EACH ROW EXECUTE FUNCTION public.angeland_notify_operations();
CREATE OR REPLACE TRIGGER angeland_operations_changed AFTER INSERT OR UPDATE OF request_status ON public.tblreservation_change_requests
    FOR EACH ROW EXECUTE FUNCTION public.angeland_notify_operations();
CREATE OR REPLACE TRIGGER angeland_operations_changed AFTER INSERT OR UPDATE OF extension_status, extension_amount ON public.tblreservation_extensions
    FOR EACH ROW EXECUTE FUNCTION public.angeland_notify_operations();
CREATE OR REPLACE TRIGGER angeland_operations_changed AFTER INSERT OR UPDATE OF
    payment_status, amount, currency, verification_source, payment_method ON public.tblpayments
    FOR EACH ROW EXECUTE FUNCTION public.angeland_notify_operations();

CREATE OR REPLACE FUNCTION public.angeland_notify_operations_payment() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
    PERFORM pg_notify('angeland_ops_notifications', 'payments');
    RETURN NULL;
END;
$$;
CREATE OR REPLACE TRIGGER angeland_operations_payment_changed AFTER INSERT OR DELETE ON public.tblpayment_proofs
    FOR EACH STATEMENT EXECUTE FUNCTION public.angeland_notify_operations_payment();
CREATE OR REPLACE TRIGGER angeland_operations_payment_changed AFTER INSERT OR DELETE OR UPDATE OF
    unit_rate_at_booking, rate_unit, currency, facility_id ON public.tblreservation_items
    FOR EACH STATEMENT EXECUTE FUNCTION public.angeland_notify_operations_payment();

-- Bring existing operational work into the feed without replaying closed requests.
INSERT INTO public.tbladmin_notifications (kind, source_id, reservation_id, created_at)
SELECT kind, source_id, reservation_id, created_at FROM (
    SELECT 'booking' AS kind, id AS source_id, id AS reservation_id, created_at
    FROM public.tblreservations WHERE booking_channel = 'online' AND reservation_status = 'pending'
    UNION ALL
    SELECT request_type, id, reservation_id, created_at FROM public.tblreservation_change_requests WHERE request_status = 'pending'
    UNION ALL
    SELECT 'extension', id, reservation_id, created_at FROM public.tblreservation_extensions WHERE extension_status = 'pending'
    UNION ALL
    SELECT 'payment', p.id, coalesce(p.reservation_id, e.reservation_id), p.created_at
    FROM public.tblpayments p LEFT JOIN public.tblreservation_extensions e ON e.id = p.extension_id
    WHERE p.payment_status = 'pending' AND lower(btrim(p.payment_method)) <> 'paymongo'
      AND coalesce(lower(btrim(p.verification_source)), '') <> 'paymongo'
    UNION ALL
    SELECT 'balance', id, id, coalesce(confirmed_at, created_at)
    FROM public.tblreservations WHERE reservation_status IN ('confirmed', 'checked_in', 'checked_out')
) pending
ORDER BY created_at, kind, source_id
ON CONFLICT (kind, source_id) DO NOTHING;

COMMIT;
