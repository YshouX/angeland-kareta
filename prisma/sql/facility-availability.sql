BEGIN;

CREATE TABLE IF NOT EXISTS public.tblfacility_conditions (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    facility_id bigint REFERENCES public.tblfacilities(id),
    starts_on date NOT NULL,
    ends_on date NOT NULL,
    advisory varchar(500) NOT NULL,
    restrict_booking boolean DEFAULT false NOT NULL,
    CONSTRAINT ck_facility_condition_dates CHECK (ends_on >= starts_on),
    CONSTRAINT ck_facility_condition_advisory CHECK (char_length(btrim(advisory)) > 0)
);
CREATE INDEX IF NOT EXISTS ix_facility_conditions_scope ON public.tblfacility_conditions (facility_id, starts_on, ends_on);

CREATE OR REPLACE FUNCTION public.angeland_notify_facility_availability() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
    PERFORM pg_notify('angeland_facility_availability', '');
    RETURN NULL;
END;
$$;
CREATE OR REPLACE TRIGGER angeland_availability_changed AFTER INSERT OR UPDATE OR DELETE ON public.tblfacility_conditions
    FOR EACH STATEMENT EXECUTE FUNCTION public.angeland_notify_facility_availability();
CREATE OR REPLACE TRIGGER angeland_availability_changed AFTER INSERT OR UPDATE OF operational_status, capacity OR DELETE ON public.tblfacilities
    FOR EACH STATEMENT EXECUTE FUNCTION public.angeland_notify_facility_availability();
CREATE OR REPLACE TRIGGER angeland_availability_changed AFTER INSERT OR UPDATE OR DELETE ON public.tblfacility_rates
    FOR EACH STATEMENT EXECUTE FUNCTION public.angeland_notify_facility_availability();
CREATE OR REPLACE TRIGGER angeland_availability_hold_added AFTER INSERT ON public.tblreservation_items
    FOR EACH ROW WHEN (NEW.blocking_period IS NOT NULL) EXECUTE FUNCTION public.angeland_notify_facility_availability();
CREATE OR REPLACE TRIGGER angeland_availability_hold_removed AFTER DELETE ON public.tblreservation_items
    FOR EACH ROW WHEN (OLD.blocking_period IS NOT NULL) EXECUTE FUNCTION public.angeland_notify_facility_availability();
CREATE OR REPLACE TRIGGER angeland_availability_hold_changed AFTER UPDATE OF blocking_period, facility_id ON public.tblreservation_items
    FOR EACH ROW WHEN (OLD.blocking_period IS DISTINCT FROM NEW.blocking_period OR
        (OLD.facility_id IS DISTINCT FROM NEW.facility_id AND NEW.blocking_period IS NOT NULL))
    EXECUTE FUNCTION public.angeland_notify_facility_availability();

COMMIT;
