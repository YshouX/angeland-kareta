-- Reserba Angeland PostgreSQL initialization
-- Run as a single script on a new UTF-8 database with btree_gist available.
-- This file creates the schema and its reference data in one transaction.
BEGIN;
SET LOCAL client_encoding = 'UTF8';
SET LOCAL standard_conforming_strings = on;
SET LOCAL search_path = '';

DO $initialize$
BEGIN
    IF pg_catalog.to_regclass('public.tblusers') IS NOT NULL THEN
        RAISE EXCEPTION 'Reserba Angeland tables already exist. Initialize a fresh database instead.';
    END IF;
END;
$initialize$;

-- Extension

CREATE EXTENSION IF NOT EXISTS btree_gist WITH SCHEMA public;

COMMENT ON EXTENSION btree_gist IS 'support for indexing common datatypes in GiST';

-- Tables and identity sequences

CREATE TABLE public.tblaudit_logs (
    id bigint NOT NULL,
    user_id bigint,
    action character varying(100) NOT NULL,
    entity_name character varying(100) NOT NULL,
    record_id character varying(100),
    details jsonb,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);

ALTER TABLE public.tblaudit_logs ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.tblaudit_logs_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

CREATE TABLE public.tblauth_accounts (
    id bigint NOT NULL,
    user_id bigint NOT NULL,
    provider character varying(100) NOT NULL,
    provider_account_id character varying(255) NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    password_hash text,
    CONSTRAINT ck_customer_password_hash CHECK ((provider IN ('customer-password', 'staff-password')) = (password_hash IS NOT NULL))
);

ALTER TABLE public.tblauth_accounts ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.tblauth_accounts_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

CREATE TABLE public.tblcustomer_auth_challenges (
    purpose text NOT NULL,
    email character varying(320) NOT NULL,
    browser_hash text NOT NULL,
    code_hash text,
    attempts integer DEFAULT 0 NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    verified_at timestamp with time zone,
    CONSTRAINT tblcustomer_auth_challenges_purpose_check CHECK ((purpose = ANY (ARRAY['registration'::text, 'reset'::text])))
);

CREATE TABLE public.tblcustomer_auth_limits (
    scope text NOT NULL,
    subject_hash text NOT NULL,
    attempts integer NOT NULL,
    expires_at timestamp with time zone NOT NULL
);

CREATE TABLE public.tblcustomers (
    id bigint NOT NULL,
    user_id bigint,
    first_name character varying(100) NOT NULL,
    middle_name character varying(100),
    last_name character varying(100) NOT NULL,
    suffix character varying(30),
    contact_number character varying(30),
    date_of_birth date,
    origin_location_id bigint NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);

ALTER TABLE public.tblcustomers ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.tblcustomers_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

CREATE TABLE public.tblfacilities (
    id bigint NOT NULL,
    name character varying(200) NOT NULL,
    facility_type character varying(100) NOT NULL,
    description text,
    minimum_capacity integer,
    capacity integer,
    operational_status character varying(30) DEFAULT 'active'::character varying NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    inclusions text[] DEFAULT '{}'::text[] NOT NULL,
    resort_access text[] DEFAULT '{}'::text[] NOT NULL,
    CONSTRAINT tblfacilities_capacity_check CHECK (((capacity IS NULL) OR (capacity > 0))),
    CONSTRAINT ck_facility_capacity_range CHECK (((minimum_capacity IS NULL) OR ((minimum_capacity > 0) AND (capacity IS NOT NULL) AND (minimum_capacity <= capacity)))),
    CONSTRAINT tblfacilities_operational_status_check CHECK (((operational_status)::text = ANY (ARRAY[('active'::character varying)::text, ('inactive'::character varying)::text, ('maintenance'::character varying)::text])))
);

ALTER TABLE public.tblfacilities ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.tblfacilities_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

CREATE TABLE public.tblfacility_rates (
    id bigint NOT NULL,
    facility_id bigint NOT NULL,
    rate_amount numeric(12,2) NOT NULL,
    currency character(3) DEFAULT 'PHP'::bpchar NOT NULL,
    rate_unit character varying(50) NOT NULL,
    effective_from timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    effective_to timestamp with time zone,
    CONSTRAINT ck_facility_rate_period CHECK (((effective_to IS NULL) OR (effective_to > effective_from))),
    CONSTRAINT tblfacility_rates_rate_amount_check CHECK ((rate_amount >= (0)::numeric))
);

ALTER TABLE public.tblfacility_rates ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.tblfacility_rates_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

CREATE TABLE public.tbllocations (
    id bigint NOT NULL,
    city_municipality character varying(150) NOT NULL,
    province character varying(150) NOT NULL,
    location_code character varying(30)
);

ALTER TABLE public.tbllocations ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.tbllocations_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

CREATE TABLE public.tblmedia_assets (
    id bigint NOT NULL,
    storage_key text NOT NULL,
    mime_type text NOT NULL,
    facility_crop jsonb,
    uploaded_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    uploaded_by bigint,
    CONSTRAINT ck_media_mime_type CHECK ((mime_type = ANY (ARRAY['image/jpeg'::text, 'image/png'::text, 'image/webp'::text, 'image/avif'::text]))),
    CONSTRAINT ck_media_storage_key CHECK ((btrim(storage_key) <> ''::text))
);

ALTER TABLE public.tblmedia_assets ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.tblmedia_assets_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

CREATE TABLE public.tblpublic_media_objects (
    storage_key text PRIMARY KEY,
    bytes bytea NOT NULL,
    CONSTRAINT ck_public_media_object_key CHECK (storage_key LIKE 'facility-uploads/%' OR storage_key LIKE 'website-uploads/%'),
    CONSTRAINT ck_public_media_object_size CHECK (octet_length(bytes) BETWEEN 1 AND 4194304)
);

CREATE TABLE public.tblmedia_placements (
    id bigint NOT NULL,
    placement_type character varying(30) NOT NULL,
    facility_id bigint,
    map_area_key text,
    display_order integer NOT NULL,
    facility_cover boolean DEFAULT false NOT NULL,
    published_asset_id bigint,
    published_alt_text text,
    draft_asset_id bigint,
    draft_alt_text text,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_by bigint,
    CONSTRAINT ck_media_draft_alt CHECK (((draft_asset_id IS NULL) = (draft_alt_text IS NULL))),
    CONSTRAINT ck_media_facility_scope CHECK ((((placement_type)::text = 'facility_photo'::text) = (facility_id IS NOT NULL))),
    CONSTRAINT ck_media_facility_cover CHECK (NOT facility_cover OR (placement_type = 'facility_photo' AND published_asset_id IS NOT NULL)),
    CONSTRAINT ck_media_informative_alt CHECK ((((placement_type)::text <> ALL (ARRAY[('logo'::character varying)::text, ('resort_map'::character varying)::text])) OR (((published_asset_id IS NULL) OR (btrim(published_alt_text) <> ''::text)) AND ((draft_asset_id IS NULL) OR (btrim(draft_alt_text) <> ''::text))))),
    CONSTRAINT ck_media_map_scope CHECK ((((placement_type)::text = 'resort_map'::text) = (map_area_key IS NOT NULL))),
    CONSTRAINT ck_media_order CHECK (((display_order >= 0) AND (((placement_type)::text <> ALL (ARRAY[('logo'::character varying)::text, ('landing_hero'::character varying)::text])) OR (display_order = 0)))),
    CONSTRAINT ck_media_placement_type CHECK (((placement_type)::text = ANY (ARRAY[('logo'::character varying)::text, ('landing_hero'::character varying)::text, ('landing_gallery'::character varying)::text, ('auth_slide'::character varying)::text, ('facility_photo'::character varying)::text, ('resort_map'::character varying)::text]))),
    CONSTRAINT ck_media_published_alt CHECK (((published_asset_id IS NULL) = (published_alt_text IS NULL)))
);

ALTER TABLE public.tblmedia_placements ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.tblmedia_placements_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

CREATE TABLE public.tblpayment_proofs (
    payment_id bigint NOT NULL,
    image bytea NOT NULL,
    CONSTRAINT tblpayment_proofs_image_check CHECK (((octet_length(image) >= 4) AND (octet_length(image) <= 4194304)))
);

CREATE TABLE public.tblpayments (
    id bigint NOT NULL,
    reservation_id bigint,
    extension_id bigint,
    payment_type character varying(40) NOT NULL,
    amount numeric(12,2) NOT NULL,
    currency character(3) DEFAULT 'PHP'::bpchar NOT NULL,
    payment_method character varying(50) NOT NULL,
    reference_number character varying(150),
    payment_date timestamp with time zone,
    payment_status character varying(30) DEFAULT 'pending'::character varying NOT NULL,
    verification_source character varying(50),
    verified_by bigint,
    verified_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    provider_checkout_id character varying(150),
    rejection_reason text,
    CONSTRAINT ck_payment_exactly_one_owner CHECK ((((reservation_id IS NOT NULL) AND (extension_id IS NULL)) OR ((reservation_id IS NULL) AND (extension_id IS NOT NULL)))),
    CONSTRAINT ck_payment_type_owner CHECK ((((extension_id IS NOT NULL) AND ((payment_type)::text = 'extension'::text)) OR ((reservation_id IS NOT NULL) AND ((payment_type)::text <> 'extension'::text)))),
    CONSTRAINT ck_verified_payment_timestamp CHECK ((((payment_status)::text <> 'verified'::text) OR (verified_at IS NOT NULL))),
    CONSTRAINT tblpayments_amount_check CHECK ((amount > (0)::numeric)),
    CONSTRAINT tblpayments_payment_status_check CHECK (((payment_status)::text = ANY (ARRAY[('pending'::character varying)::text, ('verified'::character varying)::text, ('rejected'::character varying)::text, ('voided'::character varying)::text, ('refunded'::character varying)::text]))),
    CONSTRAINT tblpayments_payment_type_check CHECK (((payment_type)::text = ANY (ARRAY[('reservation_down_payment'::character varying)::text, ('reservation_balance_payment'::character varying)::text, ('reservation_full_payment'::character varying)::text, ('extension'::character varying)::text])))
);

ALTER TABLE public.tblpayments ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.tblpayments_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

CREATE TABLE public.tblreservation_change_requests (
    id bigint NOT NULL,
    reservation_id bigint NOT NULL,
    requested_by bigint NOT NULL,
    request_type character varying(20) NOT NULL,
    requested_start_at timestamp with time zone,
    requested_end_at timestamp with time zone,
    requested_guest_count integer,
    request_reason text,
    request_status character varying(20) DEFAULT 'pending'::character varying NOT NULL,
    requested_against_revision bigint CONSTRAINT tblreservation_change_reque_requested_against_revision_not_null NOT NULL,
    revision bigint DEFAULT 0 NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    reviewed_at timestamp with time zone,
    reviewed_by bigint,
    review_reason text,
    replaced_item_id bigint,
    requested_facility_id bigint,
    CONSTRAINT ck_change_requests_guest_count CHECK ((requested_guest_count > 0)),
    CONSTRAINT ck_change_requests_payload CHECK (((((request_type)::text = 'change'::text) AND ((replaced_item_id IS NULL) = (requested_facility_id IS NULL)) AND (num_nonnulls(requested_start_at, requested_end_at, requested_guest_count, requested_facility_id) > 0)) OR (((request_type)::text = 'cancellation'::text) AND (num_nonnulls(requested_start_at, requested_end_at, requested_guest_count, replaced_item_id, requested_facility_id) = 0)))),
    CONSTRAINT ck_change_requests_period CHECK ((requested_end_at > requested_start_at)),
    CONSTRAINT ck_change_requests_review CHECK (
        (request_status IN ('pending', 'withdrawn') AND reviewed_at IS NULL AND reviewed_by IS NULL AND review_reason IS NULL)
        OR (request_status IN ('approved', 'rejected') AND reviewed_at IS NOT NULL AND reviewed_by IS NOT NULL AND reviewed_at >= created_at)),
    CONSTRAINT ck_change_requests_revision CHECK ((requested_against_revision >= 0))
);

ALTER TABLE public.tblreservation_change_requests ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.tblreservation_change_requests_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

CREATE TABLE public.tblreservation_extensions (
    id bigint NOT NULL,
    reservation_id bigint NOT NULL,
    previous_end_at timestamp with time zone NOT NULL,
    requested_end_at timestamp with time zone NOT NULL,
    additional_hours numeric(6,2) NOT NULL,
    extension_amount numeric(12,2) NOT NULL,
    currency character(3) DEFAULT 'PHP'::bpchar NOT NULL,
    extension_status character varying(30) DEFAULT 'pending'::character varying NOT NULL,
    revision bigint DEFAULT 0 NOT NULL,
    approved_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    request_reason text,
    CONSTRAINT ck_extension_end CHECK ((requested_end_at > previous_end_at)),
    CONSTRAINT tblreservation_extensions_additional_hours_check CHECK ((additional_hours > (0)::numeric)),
    CONSTRAINT tblreservation_extensions_extension_amount_check CHECK ((extension_amount >= (0)::numeric)),
    CONSTRAINT tblreservation_extensions_extension_status_check
        CHECK (extension_status IN ('pending', 'approved', 'rejected', 'cancelled', 'withdrawn'))
);

ALTER TABLE public.tblreservation_extensions ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.tblreservation_extensions_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

CREATE TABLE public.tblreservation_items (
    id bigint NOT NULL,
    reservation_id bigint NOT NULL,
    facility_id bigint NOT NULL,
    unit_rate_at_booking numeric(12,2) NOT NULL,
    currency character(3) DEFAULT 'PHP'::bpchar NOT NULL,
    rate_unit character varying(50) NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    blocking_period tstzrange,
    CONSTRAINT tblreservation_items_unit_rate_at_booking_check CHECK ((unit_rate_at_booking >= (0)::numeric))
);

ALTER TABLE public.tblreservation_items ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.tblreservation_items_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

CREATE TABLE public.tblreservation_status_history (
    id bigint NOT NULL,
    reservation_id bigint NOT NULL,
    old_status character varying(30),
    new_status character varying(30) NOT NULL,
    changed_by bigint,
    change_reason text,
    changed_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);

ALTER TABLE public.tblreservation_status_history ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.tblreservation_status_history_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

CREATE TABLE public.tblreservations (
    id bigint NOT NULL,
    reference_code character varying(50) NOT NULL,
    customer_id bigint NOT NULL,
    tourist_category_id bigint,
    origin_location_id bigint NOT NULL,
    booked_start_at timestamp with time zone NOT NULL,
    booked_end_at timestamp with time zone NOT NULL,
    guest_count integer,
    booking_channel character varying(50) NOT NULL,
    reservation_status character varying(30) DEFAULT 'pending'::character varying NOT NULL,
    checked_in_at timestamp with time zone,
    checked_out_at timestamp with time zone,
    confirmed_at timestamp with time zone,
    cancellation_reason text,
    cancelled_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    schedule_revision bigint DEFAULT 0 NOT NULL,
    booking_charges jsonb,
    submission_key uuid,
    CONSTRAINT uq_reservations_customer_submission UNIQUE (customer_id, submission_key),
    CONSTRAINT ck_reservation_period CHECK ((booked_end_at > booked_start_at)),
    CONSTRAINT ck_reservation_schedule_revision CHECK ((schedule_revision >= 0)),
    CONSTRAINT ck_reservation_arrival_details CHECK (
      (guest_count IS NOT NULL OR (booking_channel = 'online' AND submission_key IS NOT NULL
        AND checked_in_at IS NULL AND checked_out_at IS NULL AND reservation_status NOT IN ('checked_in', 'checked_out')))
      AND (tourist_category_id IS NOT NULL OR (booking_channel = 'online' AND submission_key IS NOT NULL))
    ),
    CONSTRAINT tblreservations_guest_count_check CHECK ((guest_count >= 1)),
    CONSTRAINT tblreservations_reservation_status_check CHECK (reservation_status IN ('pending', 'confirmed', 'checked_in', 'checked_out', 'cancelled', 'no_show', 'rejected'))
);

ALTER TABLE public.tblreservations ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.tblreservations_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

CREATE TABLE public.tblresort_map_areas (
    area_key text NOT NULL,
    area_name text NOT NULL,
    CONSTRAINT ck_map_area_key CHECK ((area_key ~ '^[a-z0-9]+(-[a-z0-9]+)*$'::text)),
    CONSTRAINT ck_map_area_name CHECK ((btrim(area_name) <> ''::text))
);

CREATE TABLE public.tblresort_settings (
    id smallint DEFAULT 1 NOT NULL,
    public_name text NOT NULL,
    public_description text,
    public_address text,
    contact_phone character varying(30),
    contact_email character varying(320),
    booking_policy_text text,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_by bigint,
    CONSTRAINT ck_resort_settings_name CHECK ((btrim(public_name) <> ''::text)),
    CONSTRAINT ck_resort_settings_singleton CHECK ((id = 1))
);

CREATE TABLE public.tblroles (
    id bigint NOT NULL,
    role_name character varying(80) NOT NULL,
    description text
);

ALTER TABLE public.tblroles ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.tblroles_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

CREATE TABLE public.tblstaff_profiles (
    id bigint NOT NULL,
    user_id bigint NOT NULL,
    staff_status character varying(30) DEFAULT 'active'::character varying NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    CONSTRAINT tblstaff_profiles_staff_status_check CHECK (((staff_status)::text = ANY (ARRAY[('active'::character varying)::text, ('inactive'::character varying)::text, ('suspended'::character varying)::text])))
);

ALTER TABLE public.tblstaff_profiles ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.tblstaff_profiles_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

CREATE TABLE public.tblstaff_roles (
    id bigint NOT NULL,
    user_id bigint NOT NULL,
    role_id bigint NOT NULL,
    assigned_by bigint,
    assigned_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);

ALTER TABLE public.tblstaff_roles ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.tblstaff_roles_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

CREATE TABLE public.tbltourist_categories (
    id bigint NOT NULL,
    category_name character varying(100) NOT NULL,
    is_active boolean DEFAULT true
);

ALTER TABLE public.tbltourist_categories ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.tbltourist_categories_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

CREATE TABLE public.tbluser_sessions (
    id bigint NOT NULL,
    user_id bigint NOT NULL,
    session_token character varying(512) NOT NULL,
    expires_at timestamp with time zone NOT NULL
);

ALTER TABLE public.tbluser_sessions ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.tbluser_sessions_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

CREATE TABLE public.tblusers (
    id bigint NOT NULL,
    email character varying(320) NOT NULL,
    display_name character varying(200),
    email_verified boolean DEFAULT false NOT NULL,
    account_status character varying(30) DEFAULT 'active'::character varying NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    CONSTRAINT tblusers_account_status_check CHECK (((account_status)::text = ANY (ARRAY[('active'::character varying)::text, ('inactive'::character varying)::text, ('locked'::character varying)::text, ('pending'::character varying)::text])))
);

ALTER TABLE public.tblusers ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.tblusers_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

-- Application functions and execution privileges

CREATE FUNCTION public.angeland_audit_public_content() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
DECLARE
    before_row jsonb;
    after_row jsonb;
    editor bigint;
BEGIN
    IF TG_OP <> 'INSERT' THEN before_row := to_jsonb(OLD); END IF;
    IF TG_OP <> 'DELETE' THEN after_row := to_jsonb(NEW); END IF;

    IF TG_OP = 'UPDATE' AND before_row = after_row THEN RETURN NULL; END IF;

    -- No current editor is available on a direct delete or an FK cascade.
    editor := (COALESCE(after_row ->> 'updated_by', after_row ->> 'uploaded_by'))::bigint;
    INSERT INTO public.tblaudit_logs (user_id, action, entity_name, record_id, details)
    VALUES (editor, lower(TG_OP), TG_TABLE_NAME,
        COALESCE(after_row ->> 'id', before_row ->> 'id', after_row ->> 'area_key', before_row ->> 'area_key'),
        jsonb_build_object('before', before_row, 'after', after_row));

    RETURN NULL;
END;
$$;

CREATE FUNCTION public.angeland_blocking_period(booking_status text, starts_at timestamp with time zone, ends_at timestamp with time zone) RETURNS tstzrange
    LANGUAGE sql IMMUTABLE STRICT
    AS $$
    SELECT CASE WHEN booking_status IN ('confirmed', 'checked_in')
        THEN tstzrange(starts_at, ends_at, '[)')
    END;
$$;

CREATE FUNCTION public.angeland_publish_media_draft(actor_id bigint, placement_id bigint, expected_asset_id bigint, expected_alt_text text) RETURNS void
    LANGUAGE plpgsql
    AS $$
BEGIN
    PERFORM public.angeland_require_admin(actor_id);
    UPDATE public.tblmedia_placements
    SET published_asset_id = draft_asset_id, published_alt_text = draft_alt_text,
        draft_asset_id = NULL, draft_alt_text = NULL,
        updated_at = clock_timestamp(), updated_by = actor_id
    WHERE id = placement_id
        AND draft_asset_id = expected_asset_id AND draft_alt_text = expected_alt_text;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Draft missing or changed since it was loaded' USING ERRCODE = '23514';
    END IF;
END;
$$;

CREATE FUNCTION public.angeland_require_admin(actor_id bigint) RETURNS void
    LANGUAGE plpgsql
    AS $$
BEGIN
    -- The calling service must authenticate the actor before passing their ID.
    IF NOT EXISTS (
        SELECT 1
        FROM public.tblusers account
        JOIN public.tblstaff_roles assignment ON assignment.user_id = account.id
        JOIN public.tblroles role ON role.id = assignment.role_id
        WHERE account.id = actor_id AND account.account_status = 'active'
          AND lower(btrim(role.role_name)) IN ('admin', 'administrator')
    ) THEN
        RAISE EXCEPTION 'An active administrator is required' USING ERRCODE = '42501';
    END IF;
END;
$$;

CREATE FUNCTION public.angeland_review_reservation_extension(actor_id bigint, target_extension_id bigint, decision character varying, note text) RETURNS void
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

CREATE FUNCTION public.angeland_review_reservation_request(actor_id bigint, target_request_id bigint, decision character varying, note text) RETURNS void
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

CREATE FUNCTION public.angeland_revision_booking() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
    NEW.schedule_revision := OLD.schedule_revision + 1;
    RETURN NEW;
END;
$$;

CREATE FUNCTION public.angeland_submit_reservation_request(actor_id bigint, booking_id bigint, kind character varying, proposed_start timestamp with time zone, proposed_end timestamp with time zone, proposed_guest_count integer, reason text) RETURNS bigint
    LANGUAGE plpgsql
    AS $$
DECLARE
    booking public.tblreservations%ROWTYPE;
    request_id bigint;
BEGIN
    SELECT reservation.* INTO booking
    FROM public.tblreservations reservation
    JOIN public.tblcustomers customer ON customer.id = reservation.customer_id
    JOIN public.tblusers account ON account.id = customer.user_id
    WHERE reservation.id = booking_id AND account.id = actor_id
        AND account.account_status = 'active'
    FOR UPDATE OF reservation;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Reservation unavailable to this customer' USING ERRCODE = '42501';
    END IF;
    IF booking.reservation_status NOT IN ('pending', 'confirmed') THEN
        RAISE EXCEPTION 'Reservation status does not allow a request' USING ERRCODE = '23514';
    END IF;
    IF kind = 'change' AND NOT (
        (COALESCE(proposed_start, booking.booked_start_at),
         COALESCE(proposed_end, booking.booked_end_at),
         COALESCE(proposed_guest_count, booking.guest_count))
        IS DISTINCT FROM (booking.booked_start_at, booking.booked_end_at, booking.guest_count)
    ) THEN
        RAISE EXCEPTION 'Requested values match the current reservation' USING ERRCODE = '23514';
    END IF;
    IF COALESCE(proposed_end, booking.booked_end_at)
        <= COALESCE(proposed_start, booking.booked_start_at) THEN
        RAISE EXCEPTION 'Requested end must follow the requested start' USING ERRCODE = '23514';
    END IF;

    INSERT INTO public.tblreservation_change_requests (
        reservation_id, requested_by, request_type, requested_start_at,
        requested_end_at, requested_guest_count, request_reason, requested_against_revision
    ) VALUES (
        booking_id, actor_id, kind, proposed_start, proposed_end,
        proposed_guest_count, reason, booking.schedule_revision
    ) RETURNING id INTO request_id;

    INSERT INTO public.tblaudit_logs (user_id, action, entity_name, record_id, details)
    VALUES (actor_id, 'reservation_request_submitted', 'tblreservation_change_requests',
        request_id::text, jsonb_build_object('reservation_id', booking_id, 'type', kind));

    RETURN request_id;
END;
$$;

CREATE FUNCTION public.angeland_sync_booking_schedule() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
DECLARE
    period tstzrange := public.angeland_blocking_period(
        NEW.reservation_status, NEW.booked_start_at, NEW.booked_end_at
    );
BEGIN
    UPDATE public.tblreservation_items
    SET blocking_period = period
    WHERE reservation_id = NEW.id AND blocking_period IS DISTINCT FROM period;
    RETURN NULL;
END;
$$;

CREATE FUNCTION public.angeland_sync_item_schedule() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
DECLARE
    booking public.tblreservations%ROWTYPE;
    affected_ids bigint[];
    affected_id bigint;
BEGIN
    IF TG_OP = 'INSERT' THEN
        affected_ids := ARRAY[NEW.reservation_id];
    ELSIF TG_OP = 'DELETE' THEN
        affected_ids := ARRAY[OLD.reservation_id];
    ELSIF (OLD.reservation_id, OLD.facility_id)
        IS DISTINCT FROM (NEW.reservation_id, NEW.facility_id) THEN
        affected_ids := ARRAY[OLD.reservation_id, NEW.reservation_id];
    END IF;

    -- Make schedule membership an MVCC change to the parent as well.
    -- A concurrent date/status update must see the new membership or retry.
    FOR affected_id IN
        SELECT DISTINCT id FROM unnest(affected_ids) AS ids(id) ORDER BY id
    LOOP
        UPDATE public.tblreservations
        SET schedule_revision = schedule_revision + 1
        WHERE id = affected_id;
    END LOOP;

    IF TG_OP = 'DELETE' THEN
        RETURN OLD;
    END IF;

    SELECT * INTO booking
    FROM public.tblreservations
    WHERE id = NEW.reservation_id
    FOR NO KEY UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Reservation % does not exist', NEW.reservation_id
            USING ERRCODE = '23503';
    END IF;

    NEW.blocking_period := public.angeland_blocking_period(
        booking.reservation_status, booking.booked_start_at, booking.booked_end_at
    );
    RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.angeland_publish_media_draft(actor_id bigint, placement_id bigint, expected_asset_id bigint, expected_alt_text text) FROM PUBLIC;

REVOKE ALL ON FUNCTION public.angeland_require_admin(actor_id bigint) FROM PUBLIC;

REVOKE ALL ON FUNCTION public.angeland_review_reservation_extension(actor_id bigint, target_extension_id bigint, decision character varying, note text) FROM PUBLIC;

REVOKE ALL ON FUNCTION public.angeland_review_reservation_request(actor_id bigint, target_request_id bigint, decision character varying, note text) FROM PUBLIC;

REVOKE ALL ON FUNCTION public.angeland_submit_reservation_request(actor_id bigint, booking_id bigint, kind character varying, proposed_start timestamp with time zone, proposed_end timestamp with time zone, proposed_guest_count integer, reason text) FROM PUBLIC;

-- Public media view

CREATE VIEW public.v_angeland_public_media AS
 SELECT placement.id,
    placement.placement_type,
    placement.facility_id,
    placement.display_order,
    area.area_key AS map_area_key,
    area.area_name AS map_area_name,
    asset.storage_key,
    asset.mime_type,
    placement.published_alt_text AS alt_text,
    placement.facility_cover
   FROM ((public.tblmedia_placements placement
     JOIN public.tblmedia_assets asset ON ((asset.id = placement.published_asset_id)))
     LEFT JOIN public.tblresort_map_areas area ON ((area.area_key = placement.map_area_key)));

-- Keys, constraints and indexes

ALTER TABLE ONLY public.tblreservation_items
    ADD CONSTRAINT ex_facility_booking_overlap EXCLUDE USING gist (facility_id WITH =, reservation_id WITH <>, blocking_period WITH &&) WHERE ((blocking_period IS NOT NULL));

ALTER TABLE ONLY public.tblaudit_logs
    ADD CONSTRAINT tblaudit_logs_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.tblauth_accounts
    ADD CONSTRAINT tblauth_accounts_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.tblcustomer_auth_challenges
    ADD CONSTRAINT tblcustomer_auth_challenges_pkey PRIMARY KEY (purpose, email);

ALTER TABLE ONLY public.tblcustomer_auth_limits
    ADD CONSTRAINT tblcustomer_auth_limits_pkey PRIMARY KEY (scope, subject_hash);

ALTER TABLE ONLY public.tblcustomers
    ADD CONSTRAINT tblcustomers_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.tblcustomers
    ADD CONSTRAINT tblcustomers_user_id_key UNIQUE (user_id);

ALTER TABLE ONLY public.tblfacilities
    ADD CONSTRAINT tblfacilities_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.tblfacility_rates
    ADD CONSTRAINT tblfacility_rates_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.tbllocations
    ADD CONSTRAINT tbllocations_location_code_key UNIQUE (location_code);

ALTER TABLE ONLY public.tbllocations
    ADD CONSTRAINT tbllocations_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.tblmedia_assets
    ADD CONSTRAINT tblmedia_assets_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.tblmedia_assets
    ADD CONSTRAINT tblmedia_assets_storage_key_key UNIQUE (storage_key);

ALTER TABLE ONLY public.tblmedia_placements
    ADD CONSTRAINT tblmedia_placements_map_area_key_key UNIQUE (map_area_key);

ALTER TABLE ONLY public.tblmedia_placements
    ADD CONSTRAINT tblmedia_placements_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.tblpayment_proofs
    ADD CONSTRAINT tblpayment_proofs_pkey PRIMARY KEY (payment_id);

ALTER TABLE ONLY public.tblpayments
    ADD CONSTRAINT tblpayments_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.tblreservation_change_requests
    ADD CONSTRAINT tblreservation_change_requests_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.tblreservation_extensions
    ADD CONSTRAINT tblreservation_extensions_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.tblreservation_items
    ADD CONSTRAINT tblreservation_items_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.tblreservation_status_history
    ADD CONSTRAINT tblreservation_status_history_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.tblreservations
    ADD CONSTRAINT tblreservations_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.tblreservations
    ADD CONSTRAINT tblreservations_reference_code_key UNIQUE (reference_code);

ALTER TABLE ONLY public.tblresort_map_areas
    ADD CONSTRAINT tblresort_map_areas_area_name_key UNIQUE (area_name);

ALTER TABLE ONLY public.tblresort_map_areas
    ADD CONSTRAINT tblresort_map_areas_pkey PRIMARY KEY (area_key);

ALTER TABLE ONLY public.tblresort_settings
    ADD CONSTRAINT tblresort_settings_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.tblroles
    ADD CONSTRAINT tblroles_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.tblroles
    ADD CONSTRAINT tblroles_role_name_key UNIQUE (role_name);

ALTER TABLE ONLY public.tblstaff_profiles
    ADD CONSTRAINT tblstaff_profiles_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.tblstaff_profiles
    ADD CONSTRAINT tblstaff_profiles_user_id_key UNIQUE (user_id);

ALTER TABLE ONLY public.tblstaff_roles
    ADD CONSTRAINT tblstaff_roles_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.tbltourist_categories
    ADD CONSTRAINT tbltourist_categories_category_name_key UNIQUE (category_name);

ALTER TABLE ONLY public.tbltourist_categories
    ADD CONSTRAINT tbltourist_categories_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.tbluser_sessions
    ADD CONSTRAINT tbluser_sessions_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.tbluser_sessions
    ADD CONSTRAINT tbluser_sessions_session_token_key UNIQUE (session_token);

ALTER TABLE ONLY public.tblusers
    ADD CONSTRAINT tblusers_email_key UNIQUE (email);

ALTER TABLE ONLY public.tblusers
    ADD CONSTRAINT tblusers_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.tblauth_accounts
    ADD CONSTRAINT uq_auth_accounts_provider_account UNIQUE (provider, provider_account_id);

ALTER TABLE ONLY public.tblmedia_placements
    ADD CONSTRAINT uq_media_placement_order UNIQUE NULLS NOT DISTINCT (placement_type, facility_id, display_order) DEFERRABLE;

CREATE UNIQUE INDEX uq_media_facility_cover ON public.tblmedia_placements (facility_id) WHERE facility_cover;

ALTER TABLE ONLY public.tblpayments
    ADD CONSTRAINT uq_payments_provider_checkout_id UNIQUE (provider_checkout_id);

ALTER TABLE ONLY public.tblstaff_roles
    ADD CONSTRAINT uq_staff_roles_user_role UNIQUE (user_id, role_id);

CREATE INDEX ix_audit_logs_details_gin ON public.tblaudit_logs USING gin (details);

CREATE INDEX ix_audit_logs_entity_record ON public.tblaudit_logs USING btree (entity_name, record_id);

CREATE INDEX ix_audit_logs_user_id ON public.tblaudit_logs USING btree (user_id);

CREATE INDEX ix_auth_accounts_user_id ON public.tblauth_accounts USING btree (user_id);

CREATE INDEX ix_change_requests_pending ON public.tblreservation_change_requests USING btree (created_at, id) WHERE ((request_status)::text = 'pending'::text);

CREATE INDEX ix_change_requests_requested_by ON public.tblreservation_change_requests USING btree (requested_by);

CREATE INDEX ix_change_requests_reservation ON public.tblreservation_change_requests USING btree (reservation_id);

CREATE INDEX ix_change_requests_reviewed_by ON public.tblreservation_change_requests USING btree (reviewed_by);

CREATE INDEX ix_customer_auth_limits_expires ON public.tblcustomer_auth_limits USING btree (expires_at);

CREATE INDEX ix_customers_origin_location_id ON public.tblcustomers USING btree (origin_location_id);

CREATE INDEX ix_facility_rates_facility_id ON public.tblfacility_rates USING btree (facility_id);

CREATE INDEX ix_facility_rates_period ON public.tblfacility_rates USING btree (facility_id, effective_from, effective_to);

CREATE INDEX ix_media_assets_uploaded_by ON public.tblmedia_assets USING btree (uploaded_by);

CREATE INDEX ix_media_placements_draft_asset ON public.tblmedia_placements USING btree (draft_asset_id);

CREATE INDEX ix_media_placements_facility ON public.tblmedia_placements USING btree (facility_id);

CREATE INDEX ix_media_placements_published_asset ON public.tblmedia_placements USING btree (published_asset_id);

CREATE INDEX ix_media_placements_updated_by ON public.tblmedia_placements USING btree (updated_by);

CREATE INDEX ix_payments_extension_id ON public.tblpayments USING btree (extension_id);

CREATE INDEX ix_payments_reservation_id ON public.tblpayments USING btree (reservation_id);

CREATE INDEX ix_payments_verified_by ON public.tblpayments USING btree (verified_by);

CREATE INDEX ix_reservation_extensions_reservation_id ON public.tblreservation_extensions USING btree (reservation_id);

CREATE INDEX ix_reservation_items_facility_id ON public.tblreservation_items USING btree (facility_id);

CREATE INDEX ix_reservation_items_reservation_id ON public.tblreservation_items USING btree (reservation_id);

CREATE INDEX ix_reservations_customer_id ON public.tblreservations USING btree (customer_id);

CREATE INDEX ix_reservations_origin_location_id ON public.tblreservations USING btree (origin_location_id);

CREATE INDEX ix_reservations_period ON public.tblreservations USING btree (booked_start_at, booked_end_at);

CREATE INDEX ix_reservations_tourist_category_id ON public.tblreservations USING btree (tourist_category_id);

CREATE INDEX ix_staff_roles_assigned_by ON public.tblstaff_roles USING btree (assigned_by);

CREATE INDEX ix_staff_roles_role_id ON public.tblstaff_roles USING btree (role_id);

CREATE INDEX ix_status_history_changed_by ON public.tblreservation_status_history USING btree (changed_by);

CREATE INDEX ix_status_history_reservation_id ON public.tblreservation_status_history USING btree (reservation_id);

CREATE INDEX ix_user_sessions_user_id ON public.tbluser_sessions USING btree (user_id);

-- Restrict the new uniqueness rules to records created by these workflows.
-- Legacy transactions may already contain duplicate or unstructured references.
CREATE UNIQUE INDEX uq_customer_manual_payment_reference
    ON public.tblpayments (lower(payment_method), regexp_replace(upper(reference_number), '[^A-Z0-9]', '', 'g'))
    WHERE verification_source = 'manual_ewallet' AND payment_status IN ('pending', 'verified');

CREATE UNIQUE INDEX uq_customer_password_user ON public.tblauth_accounts USING btree (user_id) WHERE ((provider)::text = 'customer-password'::text);
CREATE UNIQUE INDEX uq_staff_password_user ON public.tblauth_accounts USING btree (user_id) WHERE ((provider)::text = 'staff-password'::text);

CREATE UNIQUE INDEX uq_paymongo_payment_reference ON public.tblpayments USING btree (reference_number) WHERE ((provider_checkout_id IS NOT NULL) AND (reference_number IS NOT NULL));

ALTER TABLE ONLY public.tblreservation_change_requests
    ADD CONSTRAINT fk_change_requests_replaced_item FOREIGN KEY (replaced_item_id) REFERENCES public.tblreservation_items(id) ON DELETE RESTRICT;

ALTER TABLE ONLY public.tblreservation_change_requests
    ADD CONSTRAINT fk_change_requests_requested_facility FOREIGN KEY (requested_facility_id) REFERENCES public.tblfacilities(id) ON DELETE RESTRICT;

ALTER TABLE ONLY public.tblreservation_change_requests
    ADD CONSTRAINT fk_change_requests_requester FOREIGN KEY (requested_by) REFERENCES public.tblusers(id) ON DELETE RESTRICT;

ALTER TABLE ONLY public.tblreservation_change_requests
    ADD CONSTRAINT fk_change_requests_reservation FOREIGN KEY (reservation_id) REFERENCES public.tblreservations(id) ON DELETE RESTRICT;

ALTER TABLE ONLY public.tblreservation_change_requests
    ADD CONSTRAINT fk_change_requests_reviewer FOREIGN KEY (reviewed_by) REFERENCES public.tblusers(id) ON DELETE RESTRICT;

ALTER TABLE ONLY public.tblmedia_assets
    ADD CONSTRAINT fk_media_assets_uploader FOREIGN KEY (uploaded_by) REFERENCES public.tblusers(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.tblmedia_placements
    ADD CONSTRAINT fk_media_placements_draft_asset FOREIGN KEY (draft_asset_id) REFERENCES public.tblmedia_assets(id) ON DELETE RESTRICT;

ALTER TABLE ONLY public.tblmedia_placements
    ADD CONSTRAINT fk_media_placements_editor FOREIGN KEY (updated_by) REFERENCES public.tblusers(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.tblmedia_placements
    ADD CONSTRAINT fk_media_placements_facility FOREIGN KEY (facility_id) REFERENCES public.tblfacilities(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.tblmedia_placements
    ADD CONSTRAINT fk_media_placements_map_area FOREIGN KEY (map_area_key) REFERENCES public.tblresort_map_areas(area_key) ON DELETE RESTRICT;

ALTER TABLE ONLY public.tblmedia_placements
    ADD CONSTRAINT fk_media_placements_published_asset FOREIGN KEY (published_asset_id) REFERENCES public.tblmedia_assets(id) ON DELETE RESTRICT;

ALTER TABLE ONLY public.tblresort_settings
    ADD CONSTRAINT fk_resort_settings_editor FOREIGN KEY (updated_by) REFERENCES public.tblusers(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.tblaudit_logs
    ADD CONSTRAINT tblaudit_logs_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.tblusers(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.tblauth_accounts
    ADD CONSTRAINT tblauth_accounts_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.tblusers(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.tblcustomers
    ADD CONSTRAINT tblcustomers_origin_location_id_fkey FOREIGN KEY (origin_location_id) REFERENCES public.tbllocations(id) ON DELETE RESTRICT;

ALTER TABLE ONLY public.tblcustomers
    ADD CONSTRAINT tblcustomers_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.tblusers(id) ON DELETE RESTRICT;

ALTER TABLE ONLY public.tblfacility_rates
    ADD CONSTRAINT tblfacility_rates_facility_id_fkey FOREIGN KEY (facility_id) REFERENCES public.tblfacilities(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.tblpayment_proofs
    ADD CONSTRAINT tblpayment_proofs_payment_id_fkey FOREIGN KEY (payment_id) REFERENCES public.tblpayments(id) ON DELETE RESTRICT;

ALTER TABLE ONLY public.tblpayments
    ADD CONSTRAINT tblpayments_extension_id_fkey FOREIGN KEY (extension_id) REFERENCES public.tblreservation_extensions(id) ON DELETE RESTRICT;

ALTER TABLE ONLY public.tblpayments
    ADD CONSTRAINT tblpayments_reservation_id_fkey FOREIGN KEY (reservation_id) REFERENCES public.tblreservations(id) ON DELETE RESTRICT;

ALTER TABLE ONLY public.tblpayments
    ADD CONSTRAINT tblpayments_verified_by_fkey FOREIGN KEY (verified_by) REFERENCES public.tblusers(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.tblreservation_extensions
    ADD CONSTRAINT tblreservation_extensions_reservation_id_fkey FOREIGN KEY (reservation_id) REFERENCES public.tblreservations(id) ON DELETE RESTRICT;

ALTER TABLE ONLY public.tblreservation_items
    ADD CONSTRAINT tblreservation_items_facility_id_fkey FOREIGN KEY (facility_id) REFERENCES public.tblfacilities(id) ON DELETE RESTRICT;

ALTER TABLE ONLY public.tblreservation_items
    ADD CONSTRAINT tblreservation_items_reservation_id_fkey FOREIGN KEY (reservation_id) REFERENCES public.tblreservations(id) ON DELETE RESTRICT;

ALTER TABLE ONLY public.tblreservation_status_history
    ADD CONSTRAINT tblreservation_status_history_changed_by_fkey FOREIGN KEY (changed_by) REFERENCES public.tblusers(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.tblreservation_status_history
    ADD CONSTRAINT tblreservation_status_history_reservation_id_fkey FOREIGN KEY (reservation_id) REFERENCES public.tblreservations(id) ON DELETE RESTRICT;

ALTER TABLE ONLY public.tblreservations
    ADD CONSTRAINT tblreservations_customer_id_fkey FOREIGN KEY (customer_id) REFERENCES public.tblcustomers(id) ON DELETE RESTRICT;

ALTER TABLE ONLY public.tblreservations
    ADD CONSTRAINT tblreservations_origin_location_id_fkey FOREIGN KEY (origin_location_id) REFERENCES public.tbllocations(id) ON DELETE RESTRICT;

ALTER TABLE ONLY public.tblreservations
    ADD CONSTRAINT tblreservations_tourist_category_id_fkey FOREIGN KEY (tourist_category_id) REFERENCES public.tbltourist_categories(id) ON DELETE RESTRICT;

ALTER TABLE ONLY public.tblstaff_profiles
    ADD CONSTRAINT tblstaff_profiles_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.tblusers(id) ON DELETE RESTRICT;

ALTER TABLE ONLY public.tblstaff_roles
    ADD CONSTRAINT tblstaff_roles_assigned_by_fkey FOREIGN KEY (assigned_by) REFERENCES public.tblusers(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.tblstaff_roles
    ADD CONSTRAINT tblstaff_roles_role_id_fkey FOREIGN KEY (role_id) REFERENCES public.tblroles(id) ON DELETE RESTRICT;

ALTER TABLE ONLY public.tblstaff_roles
    ADD CONSTRAINT tblstaff_roles_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.tblusers(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.tbluser_sessions
    ADD CONSTRAINT tbluser_sessions_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.tblusers(id) ON DELETE CASCADE;

-- Initial reference data

-- Defaults used by public content and first administrator provisioning.
INSERT INTO public.tblresort_settings (id, public_name)
VALUES (1, 'Angeland Kareta Falls Nature Park');

INSERT INTO public.tblresort_map_areas (area_key, area_name)
VALUES ('pook-agos', 'Pook Agos'), ('pook-balete', 'Pook Balete'), ('pook-siklab', 'Pook Siklab');

INSERT INTO public.tblmedia_placements (placement_type, map_area_key, display_order)
VALUES ('resort_map', 'pook-agos', 0), ('resort_map', 'pook-balete', 1), ('resort_map', 'pook-siklab', 2);

-- Confirmed public facility catalog. This guarded seed is intentionally a
-- no-op once any facility has been provisioned, so reapplying it cannot
-- overwrite administrator-managed records or create a second catalog.
DO $$
BEGIN
    PERFORM pg_advisory_xact_lock(hashtextextended('angeland-initial-facilities', 0));
    IF EXISTS (SELECT 1 FROM public.tblfacilities) THEN
        RAISE NOTICE 'Facility seed skipped because facilities already exist.';
        RETURN;
    END IF;

    WITH seed(name, facility_type, description, minimum_capacity, capacity, inclusions, resort_access, day_rate, overnight_rate) AS (
        VALUES
        ('Amihan Teepee Room', 'room', 'Recommended for families and barkadas.', 4, 6,
          ARRAY['Air-conditioned room', '3 comfortable mattresses', '5 pillows with pillowcases', '2 blankets', 'Mosquito net', 'First aid kit']::text[],
          ARRAY['Full access to resort facilities', 'Free use of the grill, kitchen, and utensil set']::text[], 2500.00::numeric, 3500.00::numeric),
        ('Ginhawa Regular Rooms 1 & 2', 'room', 'Rooms 1 and 2. Recommended for families and barkadas. Sleeping capacity is 5-8 Pax per room. Rates are per room.', 5, 8,
          ARRAY['2 comfortable mattresses', '4 pillows with pillowcases', '2 blankets', '2 wall-mounted fans', 'Mosquito net', 'First aid kit']::text[],
          ARRAY['Full access to resort facilities', 'Free use of the grill, kitchen, and utensil set']::text[], 1500.00::numeric, 2500.00::numeric),
        ('Ligaya Nipa Huts 1–4', 'room', 'Huts 1, 2, 3, and 4. Recommended for couples and small barkadas. Sleeping capacity is 2–3 Pax per hut. Rates are per hut.', 2, 3,
          ARRAY['1 comfortable mattress', '2 pillows with pillowcases', '1 blanket', '1 wall-mounted fan', 'Mosquito net', 'First aid kit']::text[],
          ARRAY['Full access to resort facilities', 'Free use of the grill, kitchen, and utensil set']::text[], 800.00::numeric, 1200.00::numeric),
        ('Ligaya Nipa Huts 5 & 6 (Double Deck)', 'room', 'Huts 5 and 6. Recommended for families and barkadas. Sleeping capacity is 3-5 Pax per hut. Rates are per hut.', 3, 5,
          ARRAY['2 comfortable mattresses', '3 pillows with pillowcases', '2 blankets', '1 wall-mounted fan', 'Mosquito net', 'First aid kit']::text[],
          ARRAY['Full access to resort facilities', 'Free use of the grill, kitchen, and utensil set']::text[], 1200.00::numeric, 2000.00::numeric),
        ('Haraya Nipa Huts 1 & 2', 'room', 'Huts 1 and 2. Recommended for families and barkadas. Group capacity is 6-8 Pax and sleeping capacity is 3-5 Pax per hut. Rates are per hut.', 6, 8,
          ARRAY[]::text[], ARRAY['Full access to resort facilities']::text[], 700.00::numeric, 1000.00::numeric),
        ('Haraya Nipa Hut 3', 'room', 'Recommended for families and barkadas. Group capacity is 10-15 Pax and sleeping capacity is 5-8 Pax.', 10, 15,
          ARRAY[]::text[], ARRAY['Free use of the kitchen']::text[], 1400.00::numeric, 2000.00::numeric),
        ('Small Umbrella Cottage', 'day_tour_cottage', 'A small cottage with a table and chairs. Recommended for couples, families, and barkadas.', 2, 6,
          ARRAY['First aid kit']::text[], ARRAY['Full access to resort facilities', 'Free use of the kitchen']::text[], 350.00::numeric, NULL::numeric),
        ('Big Umbrella Cottage', 'day_tour_cottage', 'A spacious cottage with a long table and chairs. Recommended for families and barkadas.', 7, 12,
          ARRAY['First aid kit']::text[], ARRAY['Full access to resort facilities', 'Free use of the kitchen']::text[], 600.00::numeric, NULL::numeric),
        ('Liwanag Cottage', 'day_tour_cottage', 'Recommended for barkadas.', 12, 15,
          ARRAY[]::text[], ARRAY[]::text[], 1400.00::numeric, NULL::numeric),
        ('Sulyap Cottage', 'day_tour_cottage', 'Recommended for families and barkadas.', 8, 10,
          ARRAY[]::text[], ARRAY[]::text[], 800.00::numeric, NULL::numeric),
        ('Teepee Tent', 'tent', 'Recommended for couples, families, and barkadas. The overnight rate is per tent.', 2, 3,
          ARRAY['First aid kit']::text[], ARRAY['Full access to resort facilities', 'Free use of the kitchen']::text[], NULL::numeric, 600.00::numeric),
        ('Camping Tent', 'tent', 'Recommended for couples and barkadas. The overnight rate is per tent for 2 Pax.', 2, 3,
          ARRAY['First aid kit']::text[], ARRAY['Full access to resort facilities', 'Free use of the kitchen']::text[], NULL::numeric, 300.00::numeric),
        ('Tent Pitching Only', 'tent', 'Bring your own tent. The overnight rate is per tent.', NULL::integer, NULL::integer,
          ARRAY[]::text[], ARRAY[]::text[], NULL::numeric, 100.00::numeric),
        ('Pavilions 1 & 2', 'pavilion', 'Pavilions 1 and 2. Recommended for family celebrations and barkada gatherings. Daytime and evening events are subject to curfew and management approval. Weddings, anniversaries, Christmas gatherings, and other special occasions are welcome. All bookings are subject to approval. Rates are per pavilion.', 30, 50,
          ARRAY['5 long tables per pavilion']::text[], ARRAY[]::text[], NULL::numeric, 2500.00::numeric)
    ), inserted AS (
        INSERT INTO public.tblfacilities
            (name, facility_type, description, minimum_capacity, capacity, operational_status, inclusions, resort_access)
        SELECT name, facility_type, description, minimum_capacity, capacity, 'active', inclusions, resort_access
        FROM seed
        RETURNING id, name
    )
    INSERT INTO public.tblfacility_rates (facility_id, rate_amount, currency, rate_unit)
    SELECT inserted.id, rate.amount, 'PHP', rate.rate_unit
    FROM inserted
    JOIN seed USING (name)
    CROSS JOIN LATERAL (VALUES ('day_tour', seed.day_rate), ('overnight', seed.overnight_rate)) AS rate(rate_unit, amount)
    WHERE rate.amount IS NOT NULL;
END
$$;

INSERT INTO public.tblroles (role_name)
VALUES ('administrator');

INSERT INTO public.tbltourist_categories (category_name)
VALUES ('Online visitor'), ('Walk-in visitor');

-- Provincial Government of Bulacan, official list of cities and municipalities:
-- https://sep.bulacan.gov.ph/lgus.php/sepdefault.php
-- Preserve imported location records and their IDs.

INSERT INTO public.tbllocations (city_municipality, province)
SELECT origin.name, 'Bulacan'
FROM (VALUES
  ('Angat'), ('Balagtas'), ('Baliwag'), ('Bocaue'), ('Bulakan'), ('Bustos'),
  ('Calumpit'), ('Doña Remedios Trinidad'), ('Guiguinto'), ('Hagonoy'),
  ('Malolos'), ('Marilao'), ('Meycauayan'), ('Norzagaray'), ('Obando'), ('Pandi'),
  ('Paombong'), ('Plaridel'), ('Pulilan'), ('San Ildefonso'), ('San Jose del Monte'),
  ('San Miguel'), ('San Rafael'), ('Santa Maria')
) AS origin(name)
WHERE NOT EXISTS (
  SELECT 1
  FROM public.tbllocations l
  WHERE lower(btrim(l.province)) = 'bulacan'
    AND regexp_replace(regexp_replace(lower(btrim(l.city_municipality)), '^city of ', ''), ' city$', '') =
        lower(origin.name)
);

-- Triggers

CREATE TRIGGER angeland_audit_map_areas AFTER INSERT OR DELETE OR UPDATE ON public.tblresort_map_areas FOR EACH ROW EXECUTE FUNCTION public.angeland_audit_public_content();

-- Initial website presentation. Existing deployments use prisma/sql/website-management.sql.
ALTER TABLE public.tblresort_settings ADD COLUMN IF NOT EXISTS website_copy jsonb;

UPDATE public.tblresort_settings SET website_copy = jsonb_build_object(
  'landing', jsonb_build_object('heading', 'Spend a day by Kareta Falls.',
    'description', 'Come for a day tour, stay overnight, or bring your group to Angeland Kareta Falls Nature Park in Doña Remedios Trinidad, Bulacan.'),
  'gallery', jsonb_build_object('heading', 'More than a view of the falls.',
    'description', 'Take the trail, linger by the water, then settle in for the rest of the day.'),
  'location', jsonb_build_object('heading', 'Explore the resort map.',
    'description', 'Choose an area to see its cottages, swimming spots, and amenities.')
) WHERE id = 1 AND website_copy IS NULL;

INSERT INTO public.tblmedia_assets (storage_key, mime_type) VALUES
  ('bundled/logo.png', 'image/png'), ('bundled/park.jpg', 'image/jpeg'),
  ('bundled/pook-agos.png', 'image/png'), ('bundled/pook-balete.png', 'image/png'), ('bundled/pook-siklab.png', 'image/png')
ON CONFLICT (storage_key) DO NOTHING;

WITH defaults (placement_type, storage_key, display_order, alt_text) AS (VALUES
  ('logo', 'bundled/logo.png', 0, 'Angeland Kareta Falls Nature Park'),
  ('landing_hero', 'bundled/park.jpg', 0, 'Resort grounds and swimming area at Angeland Kareta Falls Nature Park'),
  ('landing_gallery', 'bundled/park.jpg', 0, 'Swimming pool & falls'),
  ('landing_gallery', 'bundled/park.jpg', 1, 'Kawa Bath'),
  ('landing_gallery', 'bundled/park.jpg', 2, 'The falls'),
  ('auth_slide', 'bundled/park.jpg', 0, 'A place to pause by the water.'),
  ('auth_slide', 'bundled/park.jpg', 1, 'Stay a little longer.'),
  ('auth_slide', 'bundled/park.jpg', 2, 'Make room for the whole group.')
)
INSERT INTO public.tblmedia_placements (placement_type, display_order, published_alt_text, published_asset_id)
SELECT d.placement_type, d.display_order, d.alt_text, asset.id
FROM defaults d JOIN public.tblmedia_assets asset ON asset.storage_key = d.storage_key
WHERE NOT EXISTS (SELECT 1 FROM public.tblmedia_placements p WHERE p.placement_type = d.placement_type);

UPDATE public.tblmedia_placements p
SET published_asset_id = asset.id, published_alt_text = 'Aerial map of ' || area.area_name || ' with its original labels and legend'
FROM public.tblmedia_assets asset, public.tblresort_map_areas area
WHERE p.placement_type = 'resort_map' AND area.area_key = p.map_area_key
  AND asset.storage_key = 'bundled/' || p.map_area_key || '.png'
  AND p.published_asset_id IS NULL AND p.draft_asset_id IS NULL AND p.updated_by IS NULL;

CREATE TRIGGER angeland_audit_media_assets AFTER INSERT OR DELETE OR UPDATE ON public.tblmedia_assets FOR EACH ROW EXECUTE FUNCTION public.angeland_audit_public_content();

CREATE TRIGGER angeland_audit_media_placements AFTER INSERT OR DELETE OR UPDATE ON public.tblmedia_placements FOR EACH ROW EXECUTE FUNCTION public.angeland_audit_public_content();

CREATE TRIGGER angeland_audit_resort_settings AFTER INSERT OR DELETE OR UPDATE ON public.tblresort_settings FOR EACH ROW EXECUTE FUNCTION public.angeland_audit_public_content();

CREATE TRIGGER angeland_revision_booking BEFORE UPDATE OF booked_start_at, booked_end_at, reservation_status, guest_count ON public.tblreservations FOR EACH ROW WHEN (((old.booked_start_at IS DISTINCT FROM new.booked_start_at) OR (old.booked_end_at IS DISTINCT FROM new.booked_end_at) OR ((old.reservation_status)::text IS DISTINCT FROM (new.reservation_status)::text) OR (old.guest_count IS DISTINCT FROM new.guest_count))) EXECUTE FUNCTION public.angeland_revision_booking();

CREATE TRIGGER angeland_sync_booking_schedule AFTER UPDATE OF booked_start_at, booked_end_at, reservation_status ON public.tblreservations FOR EACH ROW WHEN (((old.booked_start_at IS DISTINCT FROM new.booked_start_at) OR (old.booked_end_at IS DISTINCT FROM new.booked_end_at) OR ((old.reservation_status)::text IS DISTINCT FROM (new.reservation_status)::text))) EXECUTE FUNCTION public.angeland_sync_booking_schedule();

CREATE TRIGGER angeland_sync_item_schedule BEFORE INSERT OR DELETE OR UPDATE OF reservation_id, facility_id, blocking_period ON public.tblreservation_items FOR EACH ROW EXECUTE FUNCTION public.angeland_sync_item_schedule();

CREATE FUNCTION public.angeland_void_pending_cash() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    UPDATE public.tblpayments SET payment_status = 'voided'
    WHERE reservation_id = NEW.id AND verification_source = 'manual_cash' AND payment_status = 'pending';
    RETURN NULL;
END;
$$;

CREATE TRIGGER angeland_void_pending_cash AFTER UPDATE OF reservation_status ON public.tblreservations
    FOR EACH ROW WHEN (NEW.reservation_status IN ('cancelled', 'rejected', 'no_show')
        AND OLD.reservation_status IS DISTINCT FROM NEW.reservation_status)
    EXECUTE FUNCTION public.angeland_void_pending_cash();

-- Audit attribution and committed activity notifications.
ALTER TABLE public.tblaudit_logs ADD COLUMN IF NOT EXISTS actor_role character varying(20);

CREATE INDEX IF NOT EXISTS ix_audit_logs_recent ON public.tblaudit_logs (created_at DESC, id DESC);

CREATE OR REPLACE FUNCTION public.angeland_audit_actor_role(actor bigint) RETURNS text
LANGUAGE sql STABLE SET search_path = pg_catalog AS $$
  SELECT CASE
    WHEN actor IS NULL THEN NULL
    WHEN EXISTS (SELECT 1 FROM public.tblstaff_roles s JOIN public.tblroles r ON r.id = s.role_id
      WHERE s.user_id = actor AND lower(btrim(r.role_name)) IN ('admin', 'administrator')) THEN 'administrator'
    WHEN EXISTS (SELECT 1 FROM public.tblstaff_roles WHERE user_id = actor)
      OR EXISTS (SELECT 1 FROM public.tblstaff_profiles WHERE user_id = actor) THEN 'staff'
    WHEN EXISTS (SELECT 1 FROM public.tblcustomers WHERE user_id = actor)
      OR EXISTS (SELECT 1 FROM public.tblauth_accounts WHERE user_id = actor AND provider IN ('google', 'customer-password')) THEN 'customer'
  END;
$$;

CREATE OR REPLACE FUNCTION public.angeland_prepare_audit_log() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
  NEW.actor_role := CASE WHEN NEW.user_id IS NOT NULL THEN public.angeland_audit_actor_role(NEW.user_id)
    WHEN NEW.action <> 'auth_sign_in_failed' THEN 'system' END;
  PERFORM pg_notify('angeland_audit', '');
  RETURN NEW;
END;
$$;

CREATE OR REPLACE TRIGGER angeland_prepare_audit_log BEFORE INSERT ON public.tblaudit_logs
  FOR EACH ROW EXECUTE FUNCTION public.angeland_prepare_audit_log();

CREATE OR REPLACE FUNCTION public.angeland_audit_staff_role() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog AS $$
DECLARE
  old_role text;
  new_role text;
  editor bigint;
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.role_id = OLD.role_id AND NEW.user_id = OLD.user_id THEN RETURN NULL; END IF;
  IF TG_OP <> 'INSERT' THEN SELECT role_name INTO old_role FROM public.tblroles WHERE id = OLD.role_id; END IF;
  IF TG_OP <> 'DELETE' THEN
    SELECT role_name INTO new_role FROM public.tblroles WHERE id = NEW.role_id;
    IF TG_OP = 'INSERT' THEN
      editor := NEW.assigned_by;
    ELSIF NEW.assigned_by IS DISTINCT FROM OLD.assigned_by OR NEW.assigned_at IS DISTINCT FROM OLD.assigned_at THEN
      editor := NEW.assigned_by;
    END IF;
  END IF;
  INSERT INTO public.tblaudit_logs (user_id, action, entity_name, record_id, details)
    VALUES (editor, CASE TG_OP WHEN 'INSERT' THEN 'staff_role_assigned' WHEN 'UPDATE' THEN 'staff_role_changed' ELSE 'staff_role_removed' END,
      'tblstaff_roles', COALESCE(NEW.user_id, OLD.user_id)::text,
      jsonb_build_object('before', jsonb_build_object('role', old_role), 'after', jsonb_build_object('role', new_role)));
  RETURN NULL;
END;
$$;

CREATE OR REPLACE TRIGGER angeland_audit_staff_role AFTER INSERT OR UPDATE OR DELETE ON public.tblstaff_roles
  FOR EACH ROW EXECUTE FUNCTION public.angeland_audit_staff_role();

-- Staff workspace delegates explicit capabilities while the original Admin guard still protects administration.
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
    request_status, revision ON public.tblreservation_change_requests
    FOR EACH ROW EXECUTE FUNCTION public.angeland_notify_customer_booking();

CREATE OR REPLACE TRIGGER angeland_customer_booking_changed AFTER INSERT OR UPDATE OF
    extension_status, revision ON public.tblreservation_extensions
    FOR EACH ROW EXECUTE FUNCTION public.angeland_notify_customer_booking();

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
CREATE OR REPLACE TRIGGER angeland_operations_changed AFTER INSERT OR UPDATE OF request_status, revision ON public.tblreservation_change_requests
    FOR EACH ROW EXECUTE FUNCTION public.angeland_notify_operations();
CREATE OR REPLACE TRIGGER angeland_operations_changed AFTER INSERT OR UPDATE OF extension_status, extension_amount, revision ON public.tblreservation_extensions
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
