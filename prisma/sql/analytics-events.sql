BEGIN;

CREATE OR REPLACE FUNCTION public.angeland_notify_analytics() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
  PERFORM pg_notify('angeland_analytics', '');
  RETURN NULL;
END;
$$;

CREATE OR REPLACE TRIGGER angeland_analytics_changed AFTER INSERT OR DELETE OR UPDATE OF
  created_at, booked_start_at, booked_end_at, checked_in_at, reservation_status, guest_count, booking_channel, customer_id, origin_location_id, booking_charges, submission_key ON public.tblreservations
  FOR EACH ROW EXECUTE FUNCTION public.angeland_notify_analytics();

CREATE OR REPLACE TRIGGER angeland_analytics_changed AFTER INSERT OR DELETE OR UPDATE OF
  reservation_id, facility_id, rate_unit, unit_rate_at_booking, currency, blocking_period ON public.tblreservation_items
  FOR EACH ROW EXECUTE FUNCTION public.angeland_notify_analytics();

CREATE OR REPLACE TRIGGER angeland_analytics_changed AFTER INSERT OR DELETE OR UPDATE OF
  reservation_id, previous_end_at, extension_status, extension_amount, currency ON public.tblreservation_extensions
  FOR EACH ROW EXECUTE FUNCTION public.angeland_notify_analytics();

CREATE OR REPLACE TRIGGER angeland_analytics_changed AFTER INSERT OR DELETE OR UPDATE ON public.tblreservation_change_requests
  FOR EACH ROW EXECUTE FUNCTION public.angeland_notify_analytics();

CREATE OR REPLACE TRIGGER angeland_analytics_changed AFTER INSERT OR DELETE OR UPDATE OF
  reservation_id, extension_id, payment_date, payment_status, amount, currency, payment_method, verification_source, reference_number ON public.tblpayments
  FOR EACH ROW EXECUTE FUNCTION public.angeland_notify_analytics();

CREATE OR REPLACE TRIGGER angeland_analytics_changed AFTER INSERT OR DELETE OR UPDATE OF
  facility_type, name, operational_status, capacity, minimum_capacity ON public.tblfacilities
  FOR EACH ROW EXECUTE FUNCTION public.angeland_notify_analytics();

CREATE OR REPLACE TRIGGER angeland_analytics_changed AFTER INSERT OR DELETE OR UPDATE OF
  facility_id, rate_unit, effective_from, effective_to ON public.tblfacility_rates
  FOR EACH ROW EXECUTE FUNCTION public.angeland_notify_analytics();

CREATE OR REPLACE TRIGGER angeland_analytics_changed AFTER INSERT OR DELETE OR UPDATE OF
  date_of_birth ON public.tblcustomers
  FOR EACH ROW EXECUTE FUNCTION public.angeland_notify_analytics();

CREATE OR REPLACE TRIGGER angeland_analytics_changed AFTER INSERT OR DELETE OR UPDATE OF
  city_municipality, province ON public.tbllocations
  FOR EACH ROW EXECUTE FUNCTION public.angeland_notify_analytics();

COMMIT;
