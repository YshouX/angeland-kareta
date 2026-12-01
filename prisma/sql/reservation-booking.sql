BEGIN;

ALTER TABLE public.tblreservations
    ADD COLUMN IF NOT EXISTS booking_charges jsonb,
    ADD COLUMN IF NOT EXISTS submission_key uuid;

CREATE UNIQUE INDEX IF NOT EXISTS uq_reservations_customer_submission
    ON public.tblreservations (customer_id, submission_key);

ALTER TABLE public.tblreservations DROP CONSTRAINT IF EXISTS tblreservations_reservation_status_check;
ALTER TABLE public.tblreservations ADD CONSTRAINT tblreservations_reservation_status_check
    CHECK (reservation_status IN ('pending', 'confirmed', 'checked_in', 'checked_out', 'cancelled', 'no_show', 'rejected'));

INSERT INTO public.tbltourist_categories (category_name)
SELECT 'Online visitor'
WHERE NOT EXISTS (SELECT 1 FROM public.tbltourist_categories WHERE is_active = true)
ON CONFLICT (category_name) DO UPDATE SET is_active = true;

CREATE OR REPLACE FUNCTION public.angeland_void_pending_cash() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    UPDATE public.tblpayments SET payment_status = 'voided'
    WHERE reservation_id = NEW.id AND verification_source = 'manual_cash' AND payment_status = 'pending';
    RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS angeland_void_pending_cash ON public.tblreservations;
CREATE TRIGGER angeland_void_pending_cash AFTER UPDATE OF reservation_status ON public.tblreservations
    FOR EACH ROW WHEN (NEW.reservation_status IN ('cancelled', 'rejected', 'no_show')
        AND OLD.reservation_status IS DISTINCT FROM NEW.reservation_status)
    EXECUTE FUNCTION public.angeland_void_pending_cash();

COMMIT;
