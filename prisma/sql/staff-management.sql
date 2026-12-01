BEGIN;

ALTER TABLE public.tblauth_accounts DROP CONSTRAINT IF EXISTS ck_customer_password_hash;
ALTER TABLE public.tblauth_accounts ADD CONSTRAINT ck_customer_password_hash
  CHECK ((provider IN ('customer-password', 'staff-password')) = (password_hash IS NOT NULL));
CREATE UNIQUE INDEX IF NOT EXISTS uq_staff_password_user ON public.tblauth_accounts (user_id) WHERE provider = 'staff-password';

ALTER TABLE public.tblroles ADD COLUMN IF NOT EXISTS permissions text[] NOT NULL DEFAULT ARRAY[]::text[];
ALTER TABLE public.tblstaff_profiles
  ADD COLUMN IF NOT EXISTS first_name character varying(100),
  ADD COLUMN IF NOT EXISTS middle_name character varying(100),
  ADD COLUMN IF NOT EXISTS last_name character varying(100),
  ADD COLUMN IF NOT EXISTS suffix character varying(20),
  ADD COLUMN IF NOT EXISTS contact_number character varying(30),
  ADD COLUMN IF NOT EXISTS must_change_password boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS temporary_password_expires_at timestamptz;

CREATE OR REPLACE FUNCTION public.angeland_notify_staff() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
  PERFORM pg_notify('angeland_staff', '');
  IF NEW.entity_name IN ('tblstaff_profiles','tblstaff_roles','tblroles') THEN
    PERFORM pg_notify('angeland_staff_access', '');
  END IF;
  RETURN NULL;
END;
$$;

CREATE OR REPLACE TRIGGER angeland_notify_staff AFTER INSERT ON public.tblaudit_logs
  FOR EACH ROW WHEN (NEW.actor_role = 'staff' OR NEW.entity_name IN ('tblstaff_profiles','tblstaff_roles','tblroles'))
  EXECUTE FUNCTION public.angeland_notify_staff();

CREATE OR REPLACE FUNCTION public.angeland_require_permission(actor_id bigint, capability text) RETURNS void
LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM public.tblusers u JOIN public.tblstaff_roles a ON a.user_id = u.id
    JOIN public.tblroles r ON r.id = a.role_id
    WHERE u.id = actor_id AND u.account_status = 'active' AND lower(btrim(r.role_name)) IN ('admin', 'administrator')
  ) THEN RETURN; END IF;

  PERFORM 1 FROM public.tblusers u JOIN public.tblstaff_profiles sp ON sp.user_id = u.id
  JOIN public.tblstaff_roles a ON a.user_id = u.id JOIN public.tblroles r ON r.id = a.role_id
  WHERE u.id = actor_id AND u.account_status = 'active' AND sp.staff_status = 'active' AND NOT sp.must_change_password
    AND capability = ANY(r.permissions) AND (split_part(capability, '.', 1) || '.view') = ANY(r.permissions)
    FOR SHARE OF u, sp, a, r;
  IF NOT FOUND THEN RAISE EXCEPTION 'Permission required' USING ERRCODE = '42501'; END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.angeland_review_reservation_extension(actor_id bigint, target_extension_id bigint, decision character varying, note text) RETURNS void
    LANGUAGE plpgsql
    AS $$
DECLARE
    extension public.tblreservation_extensions%ROWTYPE;
    booking public.tblreservations%ROWTYPE;
    booking_id bigint;
    decision_at timestamptz;
BEGIN
    PERFORM public.angeland_require_permission(actor_id, 'reservations.requests');
    IF decision IS NULL OR decision NOT IN ('approved', 'rejected') THEN
        RAISE EXCEPTION 'Decision must be approved or rejected' USING ERRCODE = '23514';
    END IF;

    SELECT reservation_id INTO STRICT booking_id FROM public.tblreservation_extensions
        WHERE id = target_extension_id;
    SELECT * INTO STRICT booking FROM public.tblreservations WHERE id = booking_id FOR UPDATE;
    SELECT * INTO STRICT extension FROM public.tblreservation_extensions
        WHERE id = target_extension_id AND reservation_id = booking_id FOR UPDATE;
    IF extension.extension_status <> 'pending' THEN
        RAISE EXCEPTION 'This extension has already been reviewed' USING ERRCODE = '23514';
    END IF;
    decision_at := clock_timestamp();

    IF decision = 'approved' THEN
        IF booking.reservation_status NOT IN ('confirmed', 'checked_in')
            OR booking.booked_end_at IS DISTINCT FROM extension.previous_end_at
            OR booking.booked_end_at <= decision_at THEN
            RAISE EXCEPTION 'This reservation is no longer eligible for the requested extension' USING ERRCODE = '23514';
        END IF;
        IF NOT EXISTS (SELECT 1 FROM public.tblreservation_items WHERE reservation_id = booking_id)
            OR EXISTS (
                SELECT 1 FROM public.tblreservation_items item JOIN public.tblfacilities facility ON facility.id = item.facility_id
                WHERE item.reservation_id = booking_id AND facility.operational_status <> 'active'
            ) THEN
            RAISE EXCEPTION 'A reserved facility is no longer available' USING ERRCODE = '23514';
        END IF;
        -- The reservation trigger updates every blocking period. Its exclusion
        -- constraint rejects overlaps, including concurrent approvals or bookings.
        UPDATE public.tblreservations SET booked_end_at = extension.requested_end_at, updated_at = decision_at
        WHERE id = booking_id;
    END IF;

    UPDATE public.tblreservation_extensions
    SET extension_status = decision, approved_at = CASE WHEN decision = 'approved' THEN decision_at END
    WHERE id = target_extension_id;

    INSERT INTO public.tblaudit_logs (user_id, action, entity_name, record_id, details)
    VALUES (actor_id, 'reservation_extension_reviewed', 'tblreservation_extensions',
        target_extension_id::text, jsonb_build_object('reservation_id', booking_id, 'decision', decision, 'reason', note));
END;
$$;

CREATE OR REPLACE FUNCTION public.angeland_review_reservation_request(actor_id bigint, target_request_id bigint, decision character varying, note text) RETURNS void
    LANGUAGE plpgsql
    AS $$
DECLARE
    request public.tblreservation_change_requests%ROWTYPE;
    booking public.tblreservations%ROWTYPE;
    booking_id bigint;
    starts_at timestamptz;
    ends_at timestamptz;
    party_size integer;
    decision_at timestamptz;
    replaced public.tblreservation_items%ROWTYPE;
    replacement_rate public.tblfacility_rates%ROWTYPE;
BEGIN
    PERFORM public.angeland_require_permission(actor_id, 'reservations.requests');
    IF decision IS NULL OR decision NOT IN ('approved', 'rejected') THEN
        RAISE EXCEPTION 'Decision must be approved or rejected' USING ERRCODE = '23514';
    END IF;

    SELECT reservation_id INTO STRICT booking_id
    FROM public.tblreservation_change_requests WHERE id = target_request_id;
    SELECT * INTO STRICT booking FROM public.tblreservations
        WHERE id = booking_id FOR UPDATE;
    SELECT * INTO STRICT request FROM public.tblreservation_change_requests
        WHERE id = target_request_id AND reservation_id = booking_id FOR UPDATE;

    IF request.request_status <> 'pending' THEN
        RAISE EXCEPTION 'This request has already been reviewed' USING ERRCODE = '23514';
    END IF;
    decision_at := clock_timestamp();

    IF decision = 'approved' THEN
        IF booking.reservation_status NOT IN ('pending', 'confirmed')
            OR booking.schedule_revision <> request.requested_against_revision THEN
            RAISE EXCEPTION 'Reservation changed after this request was submitted'
                USING ERRCODE = '23514';
        END IF;

        starts_at := COALESCE(request.requested_start_at, booking.booked_start_at);
        ends_at := COALESCE(request.requested_end_at, booking.booked_end_at);
        party_size := COALESCE(request.requested_guest_count, booking.guest_count);

        IF request.request_type = 'cancellation' OR request.requested_facility_id IS NOT NULL
            OR (starts_at, ends_at) IS DISTINCT FROM (booking.booked_start_at, booking.booked_end_at) THEN
            IF EXISTS (
                SELECT 1 FROM public.tblreservation_extensions extension
                WHERE extension.reservation_id = booking_id
                    AND extension.extension_status = 'pending'
            ) THEN
                RAISE EXCEPTION 'Resolve pending extensions before applying this request'
                    USING ERRCODE = '23514';
            END IF;
        END IF;

        IF request.request_type = 'cancellation' THEN
            UPDATE public.tblreservations
            SET reservation_status = 'cancelled', cancelled_at = decision_at,
                cancellation_reason = COALESCE(request.request_reason, note),
                updated_at = decision_at
            WHERE id = booking_id;

            INSERT INTO public.tblreservation_status_history (
                reservation_id, old_status, new_status, changed_by, change_reason, changed_at
            ) VALUES (booking_id, booking.reservation_status, 'cancelled', actor_id,
                COALESCE(request.request_reason, note), decision_at);
        ELSE
            IF ends_at - starts_at <> booking.booked_end_at - booking.booked_start_at THEN
                RAISE EXCEPTION 'Duration changes require the existing extension or repricing workflow'
                    USING ERRCODE = '23514';
            END IF;

            IF request.requested_facility_id IS NOT NULL THEN
                SELECT * INTO STRICT replaced FROM public.tblreservation_items
                WHERE id = request.replaced_item_id AND reservation_id = booking_id;

                IF booking.reservation_status <> 'pending' OR starts_at <= decision_at OR NOT EXISTS (
                    SELECT 1 FROM public.tblfacilities facility
                    WHERE facility.id = request.requested_facility_id
                      AND facility.operational_status = 'active'
                      AND facility.capacity > 0
                ) OR EXISTS (
                    SELECT 1 FROM public.tblreservation_items item
                    WHERE item.reservation_id = booking_id AND item.facility_id = request.requested_facility_id
                ) THEN
                    RAISE EXCEPTION 'The replacement facility is no longer eligible' USING ERRCODE = '23514';
                END IF;

                IF NOT COALESCE((
                    SELECT bool_and(facility.capacity > 0 AND facility.capacity IS NOT NULL)
                       AND sum(facility.capacity) >= party_size
                    FROM public.tblfacilities facility
                    WHERE facility.id = request.requested_facility_id OR facility.id IN (
                        SELECT facility_id FROM public.tblreservation_items
                        WHERE reservation_id = booking_id AND id <> replaced.id
                          AND regexp_replace(lower(btrim(rate_unit)), '[[:space:]-]+', '_', 'g') <> 'add_on'
                    )
                ), false) THEN
                    RAISE EXCEPTION 'The requested facilities no longer have enough capacity' USING ERRCODE = '23514';
                END IF;

                -- Even pending bookings must check availability before approving a swap.
                IF EXISTS (
                    SELECT 1 FROM public.tblreservation_items item
                    WHERE item.reservation_id <> booking_id
                      AND item.blocking_period && tstzrange(starts_at, ends_at, '[)')
                      AND (item.facility_id = request.requested_facility_id OR item.facility_id IN (
                          SELECT facility_id FROM public.tblreservation_items
                          WHERE reservation_id = booking_id AND id <> replaced.id
                      ))
                ) THEN
                    RAISE EXCEPTION 'The requested facilities are no longer available' USING ERRCODE = '23P01';
                END IF;

                SELECT * INTO replacement_rate FROM public.tblfacility_rates rate
                WHERE rate.facility_id = request.requested_facility_id
                  AND regexp_replace(lower(btrim(rate.rate_unit)), '[[:space:]-]+', '_', 'g')
                    = regexp_replace(lower(btrim(replaced.rate_unit)), '[[:space:]-]+', '_', 'g')
                  AND rate.effective_from <= starts_at
                  AND (rate.effective_to IS NULL OR rate.effective_to > starts_at)
                ORDER BY rate.effective_from DESC, rate.id DESC LIMIT 1;
                IF NOT FOUND OR replacement_rate.currency <> replaced.currency THEN
                    RAISE EXCEPTION 'No compatible rate is available for the replacement' USING ERRCODE = '23514';
                END IF;

                INSERT INTO public.tblaudit_logs (user_id, action, entity_name, record_id, details)
                VALUES (actor_id, 'reservation_facility_replaced', 'tblreservation_items', replaced.id::text,
                    jsonb_build_object('request_id', request.id, 'previous_facility_id', replaced.facility_id,
                        'previous_rate', replaced.unit_rate_at_booking, 'currency', replaced.currency,
                        'previous_rate_unit', replaced.rate_unit, 'rate_id', replacement_rate.id));

                UPDATE public.tblreservation_items
                SET facility_id = request.requested_facility_id,
                    unit_rate_at_booking = replacement_rate.rate_amount, rate_unit = replacement_rate.rate_unit
                WHERE id = replaced.id;
            END IF;

            UPDATE public.tblreservations
            SET booked_start_at = starts_at, booked_end_at = ends_at,
                guest_count = party_size, updated_at = decision_at
            WHERE id = booking_id;
        END IF;

        INSERT INTO public.tblaudit_logs (user_id, action, entity_name, record_id, details)
        SELECT actor_id, 'reservation_request_applied', 'tblreservations',
            booking_id::text, jsonb_build_object(
                'request_id', target_request_id,
                'before', jsonb_build_object(
                    'start', booking.booked_start_at, 'end', booking.booked_end_at,
                    'pax', booking.guest_count, 'status', booking.reservation_status),
                'after', jsonb_build_object(
                    'start', current_booking.booked_start_at, 'end', current_booking.booked_end_at,
                    'pax', current_booking.guest_count, 'status', current_booking.reservation_status)
            )
        FROM public.tblreservations current_booking WHERE current_booking.id = booking_id;
    END IF;

    UPDATE public.tblreservation_change_requests
    SET request_status = decision, reviewed_at = decision_at,
        reviewed_by = actor_id, review_reason = note
    WHERE id = target_request_id;

    INSERT INTO public.tblaudit_logs (user_id, action, entity_name, record_id, details)
    VALUES (actor_id, 'reservation_request_reviewed', 'tblreservation_change_requests',
        target_request_id::text,
        jsonb_build_object('reservation_id', booking_id, 'decision', decision, 'reason', note));
END;
$$;

COMMIT;
