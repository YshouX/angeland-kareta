BEGIN;

-- Online facility bookings defer guest information until the resort records attendance.
-- Existing rows and the positive-count constraint are preserved.
ALTER TABLE public.tblreservations
    ALTER COLUMN guest_count DROP NOT NULL,
    ALTER COLUMN tourist_category_id DROP NOT NULL;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conrelid = 'public.tblreservations'::regclass
            AND conname = 'ck_reservation_arrival_details'
    ) THEN
        ALTER TABLE public.tblreservations ADD CONSTRAINT ck_reservation_arrival_details CHECK (
            (guest_count IS NOT NULL OR (booking_channel = 'online' AND submission_key IS NOT NULL
                AND checked_in_at IS NULL AND checked_out_at IS NULL
                AND reservation_status NOT IN ('checked_in', 'checked_out')))
            AND (tourist_category_id IS NOT NULL OR (booking_channel = 'online' AND submission_key IS NOT NULL))
        );
    END IF;
END;
$$;

-- Refresh only the affected customer's authenticated portal.
CREATE OR REPLACE FUNCTION public.angeland_notify_customer_booking() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog AS $$
DECLARE owner_id bigint;
BEGIN
    IF TG_TABLE_NAME = 'tblreservations' THEN
        owner_id := NEW.customer_id;
    ELSIF TG_TABLE_NAME = 'tblreservation_extensions' OR TG_TABLE_NAME = 'tblreservation_change_requests' THEN
        SELECT customer_id INTO owner_id FROM public.tblreservations WHERE id = NEW.reservation_id;
    ELSE
        SELECT booking.customer_id INTO owner_id FROM public.tblreservations booking
        WHERE booking.id = COALESCE(NEW.reservation_id,
            (SELECT reservation_id FROM public.tblreservation_extensions WHERE id = NEW.extension_id));
    END IF;
    IF owner_id IS NOT NULL THEN
        PERFORM pg_notify('angeland_customer_booking', owner_id::text);
    END IF;
    RETURN NULL;
END;
$$;

CREATE OR REPLACE TRIGGER angeland_customer_booking_changed AFTER INSERT OR UPDATE OF
    reservation_status, booked_start_at, booked_end_at, guest_count ON public.tblreservations
    FOR EACH ROW EXECUTE FUNCTION public.angeland_notify_customer_booking();

CREATE OR REPLACE TRIGGER angeland_customer_booking_changed AFTER INSERT OR UPDATE OF
    payment_status, amount ON public.tblpayments
    FOR EACH ROW EXECUTE FUNCTION public.angeland_notify_customer_booking();

CREATE OR REPLACE TRIGGER angeland_customer_booking_changed AFTER INSERT OR UPDATE OF
    request_status ON public.tblreservation_change_requests
    FOR EACH ROW EXECUTE FUNCTION public.angeland_notify_customer_booking();

CREATE OR REPLACE TRIGGER angeland_customer_booking_changed AFTER INSERT OR UPDATE OF
    extension_status ON public.tblreservation_extensions
    FOR EACH ROW EXECUTE FUNCTION public.angeland_notify_customer_booking();

COMMIT;
