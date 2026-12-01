BEGIN;

ALTER TABLE public.tblreservation_change_requests
    ADD COLUMN IF NOT EXISTS revision bigint NOT NULL DEFAULT 0,
    DROP CONSTRAINT IF EXISTS ck_change_requests_review,
    ADD CONSTRAINT ck_change_requests_review CHECK (
        (request_status IN ('pending', 'withdrawn') AND reviewed_at IS NULL AND reviewed_by IS NULL AND review_reason IS NULL)
        OR (request_status IN ('approved', 'rejected') AND reviewed_at IS NOT NULL AND reviewed_by IS NOT NULL AND reviewed_at >= created_at));

ALTER TABLE public.tblreservation_extensions
    ADD COLUMN IF NOT EXISTS revision bigint NOT NULL DEFAULT 0,
    DROP CONSTRAINT IF EXISTS tblreservation_extensions_extension_status_check,
    ADD CONSTRAINT tblreservation_extensions_extension_status_check
        CHECK (extension_status IN ('pending', 'approved', 'rejected', 'cancelled', 'withdrawn'));

CREATE OR REPLACE TRIGGER angeland_customer_booking_changed AFTER INSERT OR UPDATE OF
    request_status, revision ON public.tblreservation_change_requests
    FOR EACH ROW EXECUTE FUNCTION public.angeland_notify_customer_booking();
CREATE OR REPLACE TRIGGER angeland_customer_booking_changed AFTER INSERT OR UPDATE OF
    extension_status, revision ON public.tblreservation_extensions
    FOR EACH ROW EXECUTE FUNCTION public.angeland_notify_customer_booking();

CREATE OR REPLACE TRIGGER angeland_operations_changed AFTER INSERT OR UPDATE OF
    request_status, revision ON public.tblreservation_change_requests
    FOR EACH ROW EXECUTE FUNCTION public.angeland_notify_operations();
CREATE OR REPLACE TRIGGER angeland_operations_changed AFTER INSERT OR UPDATE OF
    extension_status, extension_amount, revision ON public.tblreservation_extensions
    FOR EACH ROW EXECUTE FUNCTION public.angeland_notify_operations();

COMMIT;
