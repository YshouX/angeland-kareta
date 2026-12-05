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
    ADD CONSTRAINT tblcustomer_auth_challenges_pkey PRIMARY KEY (purpose, email, browser_hash);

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

-- BEGIN CUSTOMER ORIGIN PSGC CATALOG
-- Source: Philippine Statistics Authority, PSGC as of 30 September 2026 (CC BY 4.0).
-- https://psa.gov.ph/classification/psgc
-- Includes 149 cities and 1,493 municipalities. Keep this block in sync with
-- prisma/sql/customer-origin-psgc.sql.
CREATE TEMP TABLE customer_origin_psgc (
    code varchar(10) PRIMARY KEY,
    name varchar(150) NOT NULL,
    jurisdiction varchar(150) NOT NULL,
    geographic_province varchar(150)
) ON COMMIT DROP;

INSERT INTO customer_origin_psgc (code, name, jurisdiction, geographic_province)
VALUES
    ('0102801000', 'Adams', 'Ilocos Norte', NULL),
    ('0102802000', 'Bacarra', 'Ilocos Norte', NULL),
    ('0102803000', 'Badoc', 'Ilocos Norte', NULL),
    ('0102804000', 'Bangui', 'Ilocos Norte', NULL),
    ('0102805000', 'City of Batac', 'Ilocos Norte', NULL),
    ('0102806000', 'Burgos', 'Ilocos Norte', NULL),
    ('0102807000', 'Carasi', 'Ilocos Norte', NULL),
    ('0102808000', 'Currimao', 'Ilocos Norte', NULL),
    ('0102809000', 'Dingras', 'Ilocos Norte', NULL),
    ('0102810000', 'Dumalneg', 'Ilocos Norte', NULL),
    ('0102811000', 'Banna', 'Ilocos Norte', NULL),
    ('0102812000', 'City of Laoag', 'Ilocos Norte', NULL),
    ('0102813000', 'Marcos', 'Ilocos Norte', NULL),
    ('0102814000', 'Nueva Era', 'Ilocos Norte', NULL),
    ('0102815000', 'Pagudpud', 'Ilocos Norte', NULL),
    ('0102816000', 'Paoay', 'Ilocos Norte', NULL),
    ('0102817000', 'Pasuquin', 'Ilocos Norte', NULL),
    ('0102818000', 'Piddig', 'Ilocos Norte', NULL),
    ('0102819000', 'Pinili', 'Ilocos Norte', NULL),
    ('0102820000', 'San Nicolas', 'Ilocos Norte', NULL),
    ('0102821000', 'Sarrat', 'Ilocos Norte', NULL),
    ('0102822000', 'Solsona', 'Ilocos Norte', NULL),
    ('0102823000', 'Vintar', 'Ilocos Norte', NULL),
    ('0102901000', 'Alilem', 'Ilocos Sur', NULL),
    ('0102902000', 'Banayoyo', 'Ilocos Sur', NULL),
    ('0102903000', 'Bantay', 'Ilocos Sur', NULL),
    ('0102904000', 'Burgos', 'Ilocos Sur', NULL),
    ('0102905000', 'Cabugao', 'Ilocos Sur', NULL),
    ('0102906000', 'City of Candon', 'Ilocos Sur', NULL),
    ('0102907000', 'Caoayan', 'Ilocos Sur', NULL),
    ('0102908000', 'Cervantes', 'Ilocos Sur', NULL),
    ('0102909000', 'Galimuyod', 'Ilocos Sur', NULL),
    ('0102910000', 'Gregorio del Pilar', 'Ilocos Sur', NULL),
    ('0102911000', 'Lidlidda', 'Ilocos Sur', NULL),
    ('0102912000', 'Magsingal', 'Ilocos Sur', NULL),
    ('0102913000', 'Nagbukel', 'Ilocos Sur', NULL),
    ('0102914000', 'Narvacan', 'Ilocos Sur', NULL),
    ('0102915000', 'Quirino', 'Ilocos Sur', NULL),
    ('0102916000', 'Salcedo', 'Ilocos Sur', NULL),
    ('0102917000', 'San Emilio', 'Ilocos Sur', NULL),
    ('0102918000', 'San Esteban', 'Ilocos Sur', NULL),
    ('0102919000', 'San Ildefonso', 'Ilocos Sur', NULL),
    ('0102920000', 'San Juan', 'Ilocos Sur', NULL),
    ('0102921000', 'San Vicente', 'Ilocos Sur', NULL),
    ('0102922000', 'Santa', 'Ilocos Sur', NULL),
    ('0102923000', 'Santa Catalina', 'Ilocos Sur', NULL),
    ('0102924000', 'Santa Cruz', 'Ilocos Sur', NULL),
    ('0102925000', 'Santa Lucia', 'Ilocos Sur', NULL),
    ('0102926000', 'Santa Maria', 'Ilocos Sur', NULL),
    ('0102927000', 'Santiago', 'Ilocos Sur', NULL),
    ('0102928000', 'Santo Domingo', 'Ilocos Sur', NULL),
    ('0102929000', 'Sigay', 'Ilocos Sur', NULL),
    ('0102930000', 'Sinait', 'Ilocos Sur', NULL),
    ('0102931000', 'Sugpon', 'Ilocos Sur', NULL),
    ('0102932000', 'Suyo', 'Ilocos Sur', NULL),
    ('0102933000', 'Tagudin', 'Ilocos Sur', NULL),
    ('0102934000', 'City of Vigan', 'Ilocos Sur', NULL),
    ('0103301000', 'Agoo', 'La Union', NULL),
    ('0103302000', 'Aringay', 'La Union', NULL),
    ('0103303000', 'Bacnotan', 'La Union', NULL),
    ('0103304000', 'Bagulin', 'La Union', NULL),
    ('0103305000', 'Balaoan', 'La Union', NULL),
    ('0103306000', 'Bangar', 'La Union', NULL),
    ('0103307000', 'Bauang', 'La Union', NULL),
    ('0103308000', 'Burgos', 'La Union', NULL),
    ('0103309000', 'Caba', 'La Union', NULL),
    ('0103310000', 'Luna', 'La Union', NULL),
    ('0103311000', 'Naguilian', 'La Union', NULL),
    ('0103312000', 'Pugo', 'La Union', NULL),
    ('0103313000', 'Rosario', 'La Union', NULL),
    ('0103314000', 'City of San Fernando', 'La Union', NULL),
    ('0103315000', 'San Gabriel', 'La Union', NULL),
    ('0103316000', 'San Juan', 'La Union', NULL),
    ('0103317000', 'Santo Tomas', 'La Union', NULL),
    ('0103318000', 'Santol', 'La Union', NULL),
    ('0103319000', 'Sudipen', 'La Union', NULL),
    ('0103320000', 'Tubao', 'La Union', NULL),
    ('0105501000', 'Agno', 'Pangasinan', NULL),
    ('0105502000', 'Aguilar', 'Pangasinan', NULL),
    ('0105503000', 'City of Alaminos', 'Pangasinan', NULL),
    ('0105504000', 'Alcala', 'Pangasinan', NULL),
    ('0105505000', 'Anda', 'Pangasinan', NULL),
    ('0105506000', 'Asingan', 'Pangasinan', NULL),
    ('0105507000', 'Balungao', 'Pangasinan', NULL),
    ('0105508000', 'Bani', 'Pangasinan', NULL),
    ('0105509000', 'Basista', 'Pangasinan', NULL),
    ('0105510000', 'Bautista', 'Pangasinan', NULL),
    ('0105511000', 'Bayambang', 'Pangasinan', NULL),
    ('0105512000', 'Binalonan', 'Pangasinan', NULL),
    ('0105513000', 'Binmaley', 'Pangasinan', NULL),
    ('0105514000', 'Bolinao', 'Pangasinan', NULL),
    ('0105515000', 'Bugallon', 'Pangasinan', NULL),
    ('0105516000', 'Burgos', 'Pangasinan', NULL),
    ('0105517000', 'Calasiao', 'Pangasinan', NULL),
    ('0105518000', 'City of Dagupan', 'Pangasinan', NULL),
    ('0105519000', 'Dasol', 'Pangasinan', NULL),
    ('0105520000', 'Infanta', 'Pangasinan', NULL),
    ('0105521000', 'Labrador', 'Pangasinan', NULL),
    ('0105522000', 'Lingayen', 'Pangasinan', NULL),
    ('0105523000', 'Mabini', 'Pangasinan', NULL),
    ('0105524000', 'Malasiqui', 'Pangasinan', NULL),
    ('0105525000', 'Manaoag', 'Pangasinan', NULL),
    ('0105526000', 'Mangaldan', 'Pangasinan', NULL),
    ('0105527000', 'Mangatarem', 'Pangasinan', NULL),
    ('0105528000', 'Mapandan', 'Pangasinan', NULL),
    ('0105529000', 'Natividad', 'Pangasinan', NULL),
    ('0105530000', 'Pozorrubio', 'Pangasinan', NULL),
    ('0105531000', 'Rosales', 'Pangasinan', NULL),
    ('0105532000', 'City of San Carlos', 'Pangasinan', NULL),
    ('0105533000', 'San Fabian', 'Pangasinan', NULL),
    ('0105534000', 'San Jacinto', 'Pangasinan', NULL),
    ('0105535000', 'San Manuel', 'Pangasinan', NULL),
    ('0105536000', 'San Nicolas', 'Pangasinan', NULL),
    ('0105537000', 'San Quintin', 'Pangasinan', NULL),
    ('0105538000', 'Santa Barbara', 'Pangasinan', NULL),
    ('0105539000', 'Santa Maria', 'Pangasinan', NULL),
    ('0105540000', 'Santo Tomas', 'Pangasinan', NULL),
    ('0105541000', 'Sison', 'Pangasinan', NULL),
    ('0105542000', 'Sual', 'Pangasinan', NULL),
    ('0105543000', 'Tayug', 'Pangasinan', NULL),
    ('0105544000', 'Umingan', 'Pangasinan', NULL),
    ('0105545000', 'Urbiztondo', 'Pangasinan', NULL),
    ('0105546000', 'City of Urdaneta', 'Pangasinan', NULL),
    ('0105547000', 'Villasis', 'Pangasinan', NULL),
    ('0105548000', 'Laoac', 'Pangasinan', NULL),
    ('0200901000', 'Basco', 'Batanes', NULL),
    ('0200902000', 'Itbayat', 'Batanes', NULL),
    ('0200903000', 'Ivana', 'Batanes', NULL),
    ('0200904000', 'Mahatao', 'Batanes', NULL),
    ('0200905000', 'Sabtang', 'Batanes', NULL),
    ('0200906000', 'Uyugan', 'Batanes', NULL),
    ('0201501000', 'Abulug', 'Cagayan', NULL),
    ('0201502000', 'Alcala', 'Cagayan', NULL),
    ('0201503000', 'Allacapan', 'Cagayan', NULL),
    ('0201504000', 'Amulung', 'Cagayan', NULL),
    ('0201505000', 'Aparri', 'Cagayan', NULL),
    ('0201506000', 'Baggao', 'Cagayan', NULL),
    ('0201507000', 'Ballesteros', 'Cagayan', NULL),
    ('0201508000', 'Buguey', 'Cagayan', NULL),
    ('0201509000', 'Calayan', 'Cagayan', NULL),
    ('0201510000', 'Camalaniugan', 'Cagayan', NULL),
    ('0201511000', 'Claveria', 'Cagayan', NULL),
    ('0201512000', 'Enrile', 'Cagayan', NULL),
    ('0201513000', 'Gattaran', 'Cagayan', NULL),
    ('0201514000', 'Gonzaga', 'Cagayan', NULL),
    ('0201515000', 'Iguig', 'Cagayan', NULL),
    ('0201516000', 'Lal-Lo', 'Cagayan', NULL),
    ('0201517000', 'Lasam', 'Cagayan', NULL),
    ('0201518000', 'Pamplona', 'Cagayan', NULL),
    ('0201519000', 'Peñablanca', 'Cagayan', NULL),
    ('0201520000', 'Piat', 'Cagayan', NULL),
    ('0201521000', 'Rizal', 'Cagayan', NULL),
    ('0201522000', 'Sanchez Mira', 'Cagayan', NULL),
    ('0201523000', 'Santa Ana', 'Cagayan', NULL),
    ('0201524000', 'Santa Praxedes', 'Cagayan', NULL),
    ('0201525000', 'Santa Teresita', 'Cagayan', NULL),
    ('0201526000', 'Santo Niño', 'Cagayan', NULL),
    ('0201527000', 'Solana', 'Cagayan', NULL),
    ('0201528000', 'Tuao', 'Cagayan', NULL),
    ('0201529000', 'Tuguegarao City', 'Cagayan', NULL),
    ('0203101000', 'Alicia', 'Isabela', NULL),
    ('0203102000', 'Angadanan', 'Isabela', NULL),
    ('0203103000', 'Aurora', 'Isabela', NULL),
    ('0203104000', 'Benito Soliven', 'Isabela', NULL),
    ('0203105000', 'Burgos', 'Isabela', NULL),
    ('0203106000', 'Cabagan', 'Isabela', NULL),
    ('0203107000', 'Cabatuan', 'Isabela', NULL),
    ('0203108000', 'City of Cauayan', 'Isabela', NULL),
    ('0203109000', 'Cordon', 'Isabela', NULL),
    ('0203110000', 'Dinapigue', 'Isabela', NULL),
    ('0203111000', 'Divilacan', 'Isabela', NULL),
    ('0203112000', 'Echague', 'Isabela', NULL),
    ('0203113000', 'Gamu', 'Isabela', NULL),
    ('0203114000', 'City of Ilagan', 'Isabela', NULL),
    ('0203115000', 'Jones', 'Isabela', NULL),
    ('0203116000', 'Luna', 'Isabela', NULL),
    ('0203117000', 'Maconacon', 'Isabela', NULL),
    ('0203118000', 'Delfin Albano', 'Isabela', NULL),
    ('0203119000', 'Mallig', 'Isabela', NULL),
    ('0203120000', 'Naguilian', 'Isabela', NULL),
    ('0203121000', 'Palanan', 'Isabela', NULL),
    ('0203122000', 'Quezon', 'Isabela', NULL),
    ('0203123000', 'Quirino', 'Isabela', NULL),
    ('0203124000', 'Ramon', 'Isabela', NULL),
    ('0203125000', 'Reina Mercedes', 'Isabela', NULL),
    ('0203126000', 'Roxas', 'Isabela', NULL),
    ('0203127000', 'San Agustin', 'Isabela', NULL),
    ('0203128000', 'San Guillermo', 'Isabela', NULL),
    ('0203129000', 'San Isidro', 'Isabela', NULL),
    ('0203130000', 'San Manuel', 'Isabela', NULL),
    ('0203131000', 'San Mariano', 'Isabela', NULL),
    ('0203132000', 'San Mateo', 'Isabela', NULL),
    ('0203133000', 'San Pablo', 'Isabela', NULL),
    ('0203134000', 'Santa Maria', 'Isabela', NULL),
    ('0203135000', 'City of Santiago', 'Isabela', NULL),
    ('0203136000', 'Santo Tomas', 'Isabela', NULL),
    ('0203137000', 'Tumauini', 'Isabela', NULL),
    ('0205001000', 'Ambaguio', 'Nueva Vizcaya', NULL),
    ('0205002000', 'Aritao', 'Nueva Vizcaya', NULL),
    ('0205003000', 'Bagabag', 'Nueva Vizcaya', NULL),
    ('0205004000', 'Bambang', 'Nueva Vizcaya', NULL),
    ('0205005000', 'Bayombong', 'Nueva Vizcaya', NULL),
    ('0205006000', 'Diadi', 'Nueva Vizcaya', NULL),
    ('0205007000', 'Dupax del Norte', 'Nueva Vizcaya', NULL),
    ('0205008000', 'Dupax del Sur', 'Nueva Vizcaya', NULL),
    ('0205009000', 'Kasibu', 'Nueva Vizcaya', NULL),
    ('0205010000', 'Kayapa', 'Nueva Vizcaya', NULL),
    ('0205011000', 'Quezon', 'Nueva Vizcaya', NULL),
    ('0205012000', 'Santa Fe', 'Nueva Vizcaya', NULL),
    ('0205013000', 'Solano', 'Nueva Vizcaya', NULL),
    ('0205014000', 'Villaverde', 'Nueva Vizcaya', NULL),
    ('0205015000', 'Alfonso Castaneda', 'Nueva Vizcaya', NULL),
    ('0205701000', 'Aglipay', 'Quirino', NULL),
    ('0205702000', 'Cabarroguis', 'Quirino', NULL),
    ('0205703000', 'Diffun', 'Quirino', NULL),
    ('0205704000', 'Maddela', 'Quirino', NULL),
    ('0205705000', 'Saguday', 'Quirino', NULL),
    ('0205706000', 'Nagtipunan', 'Quirino', NULL),
    ('0300801000', 'Abucay', 'Bataan', NULL),
    ('0300802000', 'Bagac', 'Bataan', NULL),
    ('0300803000', 'City of Balanga', 'Bataan', NULL),
    ('0300804000', 'Dinalupihan', 'Bataan', NULL),
    ('0300805000', 'Hermosa', 'Bataan', NULL),
    ('0300806000', 'Limay', 'Bataan', NULL),
    ('0300807000', 'Mariveles', 'Bataan', NULL),
    ('0300808000', 'Morong', 'Bataan', NULL),
    ('0300809000', 'Orani', 'Bataan', NULL),
    ('0300810000', 'Orion', 'Bataan', NULL),
    ('0300811000', 'Pilar', 'Bataan', NULL),
    ('0300812000', 'Samal', 'Bataan', NULL),
    ('0301401000', 'Angat', 'Bulacan', NULL),
    ('0301402000', 'Balagtas', 'Bulacan', NULL),
    ('0301403000', 'City of Baliwag', 'Bulacan', NULL),
    ('0301404000', 'Bocaue', 'Bulacan', NULL),
    ('0301405000', 'Bulacan', 'Bulacan', NULL),
    ('0301406000', 'Bustos', 'Bulacan', NULL),
    ('0301407000', 'Calumpit', 'Bulacan', NULL),
    ('0301408000', 'Guiguinto', 'Bulacan', NULL),
    ('0301409000', 'Hagonoy', 'Bulacan', NULL),
    ('0301410000', 'City of Malolos', 'Bulacan', NULL),
    ('0301411000', 'Marilao', 'Bulacan', NULL),
    ('0301412000', 'City of Meycauayan', 'Bulacan', NULL),
    ('0301413000', 'Norzagaray', 'Bulacan', NULL),
    ('0301414000', 'Obando', 'Bulacan', NULL),
    ('0301415000', 'Pandi', 'Bulacan', NULL),
    ('0301416000', 'Paombong', 'Bulacan', NULL),
    ('0301417000', 'Plaridel', 'Bulacan', NULL),
    ('0301418000', 'Pulilan', 'Bulacan', NULL),
    ('0301419000', 'San Ildefonso', 'Bulacan', NULL),
    ('0301420000', 'City of San Jose Del Monte', 'Bulacan', NULL),
    ('0301421000', 'San Miguel', 'Bulacan', NULL),
    ('0301422000', 'San Rafael', 'Bulacan', NULL),
    ('0301423000', 'Santa Maria', 'Bulacan', NULL),
    ('0301424000', 'Doña Remedios Trinidad', 'Bulacan', NULL),
    ('0304901000', 'Aliaga', 'Nueva Ecija', NULL),
    ('0304902000', 'Bongabon', 'Nueva Ecija', NULL),
    ('0304903000', 'City of Cabanatuan', 'Nueva Ecija', NULL),
    ('0304904000', 'Cabiao', 'Nueva Ecija', NULL),
    ('0304905000', 'Carranglan', 'Nueva Ecija', NULL),
    ('0304906000', 'Cuyapo', 'Nueva Ecija', NULL),
    ('0304907000', 'Gabaldon', 'Nueva Ecija', NULL),
    ('0304908000', 'City of Gapan', 'Nueva Ecija', NULL),
    ('0304909000', 'General Mamerto Natividad', 'Nueva Ecija', NULL),
    ('0304910000', 'General Tinio', 'Nueva Ecija', NULL),
    ('0304911000', 'Guimba', 'Nueva Ecija', NULL),
    ('0304912000', 'Jaen', 'Nueva Ecija', NULL),
    ('0304913000', 'Laur', 'Nueva Ecija', NULL),
    ('0304914000', 'Licab', 'Nueva Ecija', NULL),
    ('0304915000', 'Llanera', 'Nueva Ecija', NULL),
    ('0304916000', 'Lupao', 'Nueva Ecija', NULL),
    ('0304917000', 'Science City of Muñoz', 'Nueva Ecija', NULL),
    ('0304918000', 'Nampicuan', 'Nueva Ecija', NULL),
    ('0304919000', 'City of Palayan', 'Nueva Ecija', NULL),
    ('0304920000', 'Pantabangan', 'Nueva Ecija', NULL),
    ('0304921000', 'Peñaranda', 'Nueva Ecija', NULL),
    ('0304922000', 'Quezon', 'Nueva Ecija', NULL),
    ('0304923000', 'Rizal', 'Nueva Ecija', NULL),
    ('0304924000', 'San Antonio', 'Nueva Ecija', NULL),
    ('0304925000', 'San Isidro', 'Nueva Ecija', NULL),
    ('0304926000', 'San Jose City', 'Nueva Ecija', NULL),
    ('0304927000', 'San Leonardo', 'Nueva Ecija', NULL),
    ('0304928000', 'Santa Rosa', 'Nueva Ecija', NULL),
    ('0304929000', 'Santo Domingo', 'Nueva Ecija', NULL),
    ('0304930000', 'Talavera', 'Nueva Ecija', NULL),
    ('0304931000', 'Talugtug', 'Nueva Ecija', NULL),
    ('0304932000', 'Zaragoza', 'Nueva Ecija', NULL),
    ('0305402000', 'Apalit', 'Pampanga', NULL),
    ('0305403000', 'Arayat', 'Pampanga', NULL),
    ('0305404000', 'Bacolor', 'Pampanga', NULL),
    ('0305405000', 'Candaba', 'Pampanga', NULL),
    ('0305406000', 'Floridablanca', 'Pampanga', NULL),
    ('0305407000', 'Guagua', 'Pampanga', NULL),
    ('0305408000', 'Lubao', 'Pampanga', NULL),
    ('0305409000', 'Mabalacat City', 'Pampanga', NULL),
    ('0305410000', 'Macabebe', 'Pampanga', NULL),
    ('0305411000', 'Magalang', 'Pampanga', NULL),
    ('0305412000', 'Masantol', 'Pampanga', NULL),
    ('0305413000', 'Mexico', 'Pampanga', NULL),
    ('0305414000', 'Minalin', 'Pampanga', NULL),
    ('0305415000', 'Porac', 'Pampanga', NULL),
    ('0305416000', 'City of San Fernando', 'Pampanga', NULL),
    ('0305417000', 'San Luis', 'Pampanga', NULL),
    ('0305418000', 'San Simon', 'Pampanga', NULL),
    ('0305419000', 'Santa Ana', 'Pampanga', NULL),
    ('0305420000', 'Santa Rita', 'Pampanga', NULL),
    ('0305421000', 'Sto. Tomas', 'Pampanga', NULL),
    ('0305422000', 'Sasmuan', 'Pampanga', NULL),
    ('0306901000', 'Anao', 'Tarlac', NULL),
    ('0306902000', 'Bamban', 'Tarlac', NULL),
    ('0306903000', 'Camiling', 'Tarlac', NULL),
    ('0306904000', 'Capas', 'Tarlac', NULL),
    ('0306905000', 'Concepcion', 'Tarlac', NULL),
    ('0306906000', 'Gerona', 'Tarlac', NULL),
    ('0306907000', 'La Paz', 'Tarlac', NULL),
    ('0306908000', 'Mayantoc', 'Tarlac', NULL),
    ('0306909000', 'Moncada', 'Tarlac', NULL),
    ('0306910000', 'Paniqui', 'Tarlac', NULL),
    ('0306911000', 'Pura', 'Tarlac', NULL),
    ('0306912000', 'Ramos', 'Tarlac', NULL),
    ('0306913000', 'San Clemente', 'Tarlac', NULL),
    ('0306914000', 'San Manuel', 'Tarlac', NULL),
    ('0306915000', 'Santa Ignacia', 'Tarlac', NULL),
    ('0306916000', 'City of Tarlac', 'Tarlac', NULL),
    ('0306917000', 'Victoria', 'Tarlac', NULL),
    ('0306918000', 'San Jose', 'Tarlac', NULL),
    ('0307101000', 'Botolan', 'Zambales', NULL),
    ('0307102000', 'Cabangan', 'Zambales', NULL),
    ('0307103000', 'Candelaria', 'Zambales', NULL),
    ('0307104000', 'Castillejos', 'Zambales', NULL),
    ('0307105000', 'Iba', 'Zambales', NULL),
    ('0307106000', 'Masinloc', 'Zambales', NULL),
    ('0307108000', 'Palauig', 'Zambales', NULL),
    ('0307109000', 'San Antonio', 'Zambales', NULL),
    ('0307110000', 'San Felipe', 'Zambales', NULL),
    ('0307111000', 'San Marcelino', 'Zambales', NULL),
    ('0307112000', 'San Narciso', 'Zambales', NULL),
    ('0307113000', 'Santa Cruz', 'Zambales', NULL),
    ('0307114000', 'Subic', 'Zambales', NULL),
    ('0307701000', 'Baler', 'Aurora', NULL),
    ('0307702000', 'Casiguran', 'Aurora', NULL),
    ('0307703000', 'Dilasag', 'Aurora', NULL),
    ('0307704000', 'Dinalungan', 'Aurora', NULL),
    ('0307705000', 'Dingalan', 'Aurora', NULL),
    ('0307706000', 'Dipaculao', 'Aurora', NULL),
    ('0307707000', 'Maria Aurora', 'Aurora', NULL),
    ('0307708000', 'San Luis', 'Aurora', NULL),
    ('0330100000', 'City of Angeles', 'Region III (Central Luzon)', 'Pampanga'),
    ('0331400000', 'City of Olongapo', 'Region III (Central Luzon)', 'Zambales'),
    ('0401001000', 'Agoncillo', 'Batangas', NULL),
    ('0401002000', 'Alitagtag', 'Batangas', NULL),
    ('0401003000', 'Balayan', 'Batangas', NULL),
    ('0401004000', 'Balete', 'Batangas', NULL),
    ('0401005000', 'Batangas City', 'Batangas', NULL),
    ('0401006000', 'Bauan', 'Batangas', NULL),
    ('0401007000', 'City of Calaca', 'Batangas', NULL),
    ('0401008000', 'Calatagan', 'Batangas', NULL),
    ('0401009000', 'Cuenca', 'Batangas', NULL),
    ('0401010000', 'Ibaan', 'Batangas', NULL),
    ('0401011000', 'Laurel', 'Batangas', NULL),
    ('0401012000', 'Lemery', 'Batangas', NULL),
    ('0401013000', 'Lian', 'Batangas', NULL),
    ('0401014000', 'City of Lipa', 'Batangas', NULL),
    ('0401015000', 'Lobo', 'Batangas', NULL),
    ('0401016000', 'Mabini', 'Batangas', NULL),
    ('0401017000', 'Malvar', 'Batangas', NULL),
    ('0401018000', 'Mataasnakahoy', 'Batangas', NULL),
    ('0401019000', 'Nasugbu', 'Batangas', NULL),
    ('0401020000', 'Padre Garcia', 'Batangas', NULL),
    ('0401021000', 'Rosario', 'Batangas', NULL),
    ('0401022000', 'San Jose', 'Batangas', NULL),
    ('0401023000', 'San Juan', 'Batangas', NULL),
    ('0401024000', 'San Luis', 'Batangas', NULL),
    ('0401025000', 'San Nicolas', 'Batangas', NULL),
    ('0401026000', 'San Pascual', 'Batangas', NULL),
    ('0401027000', 'Santa Teresita', 'Batangas', NULL),
    ('0401028000', 'City of Sto. Tomas', 'Batangas', NULL),
    ('0401029000', 'Taal', 'Batangas', NULL),
    ('0401030000', 'Talisay', 'Batangas', NULL),
    ('0401031000', 'City of Tanauan', 'Batangas', NULL),
    ('0401032000', 'Taysan', 'Batangas', NULL),
    ('0401033000', 'Tingloy', 'Batangas', NULL),
    ('0401034000', 'Tuy', 'Batangas', NULL),
    ('0402101000', 'Alfonso', 'Cavite', NULL),
    ('0402102000', 'Amadeo', 'Cavite', NULL),
    ('0402103000', 'City of Bacoor', 'Cavite', NULL),
    ('0402104000', 'City of Carmona', 'Cavite', NULL),
    ('0402105000', 'City of Cavite', 'Cavite', NULL),
    ('0402106000', 'City of Dasmariñas', 'Cavite', NULL),
    ('0402107000', 'General Emilio Aguinaldo', 'Cavite', NULL),
    ('0402108000', 'City of General Trias', 'Cavite', NULL),
    ('0402109000', 'City of Imus', 'Cavite', NULL),
    ('0402110000', 'Indang', 'Cavite', NULL),
    ('0402111000', 'Kawit', 'Cavite', NULL),
    ('0402112000', 'Magallanes', 'Cavite', NULL),
    ('0402113000', 'Maragondon', 'Cavite', NULL),
    ('0402114000', 'Mendez', 'Cavite', NULL),
    ('0402115000', 'Naic', 'Cavite', NULL),
    ('0402116000', 'Noveleta', 'Cavite', NULL),
    ('0402117000', 'Rosario', 'Cavite', NULL),
    ('0402118000', 'Silang', 'Cavite', NULL),
    ('0402119000', 'City of Tagaytay', 'Cavite', NULL),
    ('0402120000', 'Tanza', 'Cavite', NULL),
    ('0402121000', 'Ternate', 'Cavite', NULL),
    ('0402122000', 'City of Trece Martires', 'Cavite', NULL),
    ('0402123000', 'Gen. Mariano Alvarez', 'Cavite', NULL),
    ('0403401000', 'Alaminos', 'Laguna', NULL),
    ('0403402000', 'Bay', 'Laguna', NULL),
    ('0403403000', 'City of Biñan', 'Laguna', NULL),
    ('0403404000', 'City of Cabuyao', 'Laguna', NULL),
    ('0403405000', 'City of Calamba', 'Laguna', NULL),
    ('0403406000', 'Calauan', 'Laguna', NULL),
    ('0403407000', 'Cavinti', 'Laguna', NULL),
    ('0403408000', 'Famy', 'Laguna', NULL),
    ('0403409000', 'Kalayaan', 'Laguna', NULL),
    ('0403410000', 'Liliw', 'Laguna', NULL),
    ('0403411000', 'Los Baños', 'Laguna', NULL),
    ('0403412000', 'Luisiana', 'Laguna', NULL),
    ('0403413000', 'Lumban', 'Laguna', NULL),
    ('0403414000', 'Mabitac', 'Laguna', NULL),
    ('0403415000', 'Magdalena', 'Laguna', NULL),
    ('0403416000', 'Majayjay', 'Laguna', NULL),
    ('0403417000', 'Nagcarlan', 'Laguna', NULL),
    ('0403418000', 'Paete', 'Laguna', NULL),
    ('0403419000', 'Pagsanjan', 'Laguna', NULL),
    ('0403420000', 'Pakil', 'Laguna', NULL),
    ('0403421000', 'Pangil', 'Laguna', NULL),
    ('0403422000', 'Pila', 'Laguna', NULL),
    ('0403423000', 'Rizal', 'Laguna', NULL),
    ('0403424000', 'City of San Pablo', 'Laguna', NULL),
    ('0403425000', 'City of San Pedro', 'Laguna', NULL),
    ('0403426000', 'Santa Cruz', 'Laguna', NULL),
    ('0403427000', 'Santa Maria', 'Laguna', NULL),
    ('0403428000', 'City of Santa Rosa', 'Laguna', NULL),
    ('0403429000', 'Siniloan', 'Laguna', NULL),
    ('0403430000', 'Victoria', 'Laguna', NULL),
    ('0405601000', 'Agdangan', 'Quezon', NULL),
    ('0405602000', 'Alabat', 'Quezon', NULL),
    ('0405603000', 'Atimonan', 'Quezon', NULL),
    ('0405605000', 'Buenavista', 'Quezon', NULL),
    ('0405606000', 'Burdeos', 'Quezon', NULL),
    ('0405607000', 'Calauag', 'Quezon', NULL),
    ('0405608000', 'Candelaria', 'Quezon', NULL),
    ('0405610000', 'Catanauan', 'Quezon', NULL),
    ('0405615000', 'Dolores', 'Quezon', NULL),
    ('0405616000', 'General Luna', 'Quezon', NULL),
    ('0405617000', 'General Nakar', 'Quezon', NULL),
    ('0405618000', 'Guinayangan', 'Quezon', NULL),
    ('0405619000', 'Gumaca', 'Quezon', NULL),
    ('0405620000', 'Infanta', 'Quezon', NULL),
    ('0405621000', 'Jomalig', 'Quezon', NULL),
    ('0405622000', 'Lopez', 'Quezon', NULL),
    ('0405623000', 'Lucban', 'Quezon', NULL),
    ('0405625000', 'Macalelon', 'Quezon', NULL),
    ('0405627000', 'Mauban', 'Quezon', NULL),
    ('0405628000', 'Mulanay', 'Quezon', NULL),
    ('0405629000', 'Padre Burgos', 'Quezon', NULL),
    ('0405630000', 'Pagbilao', 'Quezon', NULL),
    ('0405631000', 'Panukulan', 'Quezon', NULL),
    ('0405632000', 'Patnanungan', 'Quezon', NULL),
    ('0405633000', 'Perez', 'Quezon', NULL),
    ('0405634000', 'Pitogo', 'Quezon', NULL),
    ('0405635000', 'Plaridel', 'Quezon', NULL),
    ('0405636000', 'Polillo', 'Quezon', NULL),
    ('0405637000', 'Quezon', 'Quezon', NULL),
    ('0405638000', 'Real', 'Quezon', NULL),
    ('0405639000', 'Sampaloc', 'Quezon', NULL),
    ('0405640000', 'San Andres', 'Quezon', NULL),
    ('0405641000', 'San Antonio', 'Quezon', NULL),
    ('0405642000', 'San Francisco', 'Quezon', NULL),
    ('0405644000', 'San Narciso', 'Quezon', NULL),
    ('0405645000', 'Sariaya', 'Quezon', NULL),
    ('0405646000', 'Tagkawayan', 'Quezon', NULL),
    ('0405647000', 'City of Tayabas', 'Quezon', NULL),
    ('0405648000', 'Tiaong', 'Quezon', NULL),
    ('0405649000', 'Unisan', 'Quezon', NULL),
    ('0405801000', 'Angono', 'Rizal', NULL),
    ('0405802000', 'City of Antipolo', 'Rizal', NULL),
    ('0405803000', 'Baras', 'Rizal', NULL),
    ('0405804000', 'Binangonan', 'Rizal', NULL),
    ('0405805000', 'Cainta', 'Rizal', NULL),
    ('0405806000', 'Cardona', 'Rizal', NULL),
    ('0405807000', 'Jala-Jala', 'Rizal', NULL),
    ('0405808000', 'Rodriguez', 'Rizal', NULL),
    ('0405809000', 'Morong', 'Rizal', NULL),
    ('0405810000', 'Pililla', 'Rizal', NULL),
    ('0405811000', 'San Mateo', 'Rizal', NULL),
    ('0405812000', 'Tanay', 'Rizal', NULL),
    ('0405813000', 'Taytay', 'Rizal', NULL),
    ('0405814000', 'Teresa', 'Rizal', NULL),
    ('0431200000', 'City of Lucena', 'Region IV-A (CALABARZON)', 'Quezon'),
    ('0500501000', 'Bacacay', 'Albay', NULL),
    ('0500502000', 'Camalig', 'Albay', NULL),
    ('0500503000', 'Daraga', 'Albay', NULL),
    ('0500504000', 'Guinobatan', 'Albay', NULL),
    ('0500505000', 'Jovellar', 'Albay', NULL),
    ('0500506000', 'City of Legazpi', 'Albay', NULL),
    ('0500507000', 'Libon', 'Albay', NULL),
    ('0500508000', 'City of Ligao', 'Albay', NULL),
    ('0500509000', 'Malilipot', 'Albay', NULL),
    ('0500510000', 'Malinao', 'Albay', NULL),
    ('0500511000', 'Manito', 'Albay', NULL),
    ('0500512000', 'Oas', 'Albay', NULL),
    ('0500513000', 'Pio Duran', 'Albay', NULL),
    ('0500514000', 'Polangui', 'Albay', NULL),
    ('0500515000', 'Rapu-Rapu', 'Albay', NULL),
    ('0500516000', 'Santo Domingo', 'Albay', NULL),
    ('0500517000', 'City of Tabaco', 'Albay', NULL),
    ('0500518000', 'Tiwi', 'Albay', NULL),
    ('0501601000', 'Basud', 'Camarines Norte', NULL),
    ('0501602000', 'Capalonga', 'Camarines Norte', NULL),
    ('0501603000', 'Daet', 'Camarines Norte', NULL),
    ('0501604000', 'San Lorenzo Ruiz', 'Camarines Norte', NULL),
    ('0501605000', 'Jose Panganiban', 'Camarines Norte', NULL),
    ('0501606000', 'Labo', 'Camarines Norte', NULL),
    ('0501607000', 'Mercedes', 'Camarines Norte', NULL),
    ('0501608000', 'Paracale', 'Camarines Norte', NULL),
    ('0501609000', 'San Vicente', 'Camarines Norte', NULL),
    ('0501610000', 'Santa Elena', 'Camarines Norte', NULL),
    ('0501611000', 'Talisay', 'Camarines Norte', NULL),
    ('0501612000', 'Vinzons', 'Camarines Norte', NULL),
    ('0501701000', 'Baao', 'Camarines Sur', NULL),
    ('0501702000', 'Balatan', 'Camarines Sur', NULL),
    ('0501703000', 'Bato', 'Camarines Sur', NULL),
    ('0501704000', 'Bombon', 'Camarines Sur', NULL),
    ('0501705000', 'Buhi', 'Camarines Sur', NULL),
    ('0501706000', 'Bula', 'Camarines Sur', NULL),
    ('0501707000', 'Cabusao', 'Camarines Sur', NULL),
    ('0501708000', 'Calabanga', 'Camarines Sur', NULL),
    ('0501709000', 'Camaligan', 'Camarines Sur', NULL),
    ('0501710000', 'Canaman', 'Camarines Sur', NULL),
    ('0501711000', 'Caramoan', 'Camarines Sur', NULL),
    ('0501712000', 'Del Gallego', 'Camarines Sur', NULL),
    ('0501713000', 'Gainza', 'Camarines Sur', NULL),
    ('0501714000', 'Garchitorena', 'Camarines Sur', NULL),
    ('0501715000', 'Goa', 'Camarines Sur', NULL),
    ('0501716000', 'City of Iriga', 'Camarines Sur', NULL),
    ('0501717000', 'Lagonoy', 'Camarines Sur', NULL),
    ('0501718000', 'Libmanan', 'Camarines Sur', NULL),
    ('0501719000', 'Lupi', 'Camarines Sur', NULL),
    ('0501720000', 'Magarao', 'Camarines Sur', NULL),
    ('0501721000', 'Milaor', 'Camarines Sur', NULL),
    ('0501722000', 'Minalabac', 'Camarines Sur', NULL),
    ('0501723000', 'Nabua', 'Camarines Sur', NULL),
    ('0501724000', 'City of Naga', 'Camarines Sur', NULL),
    ('0501725000', 'Ocampo', 'Camarines Sur', NULL),
    ('0501726000', 'Pamplona', 'Camarines Sur', NULL),
    ('0501727000', 'Pasacao', 'Camarines Sur', NULL),
    ('0501728000', 'Pili', 'Camarines Sur', NULL),
    ('0501729000', 'Presentacion', 'Camarines Sur', NULL),
    ('0501730000', 'Ragay', 'Camarines Sur', NULL),
    ('0501731000', 'Sagñay', 'Camarines Sur', NULL),
    ('0501732000', 'San Fernando', 'Camarines Sur', NULL),
    ('0501733000', 'San Jose', 'Camarines Sur', NULL),
    ('0501734000', 'Sipocot', 'Camarines Sur', NULL),
    ('0501735000', 'Siruma', 'Camarines Sur', NULL),
    ('0501736000', 'Tigaon', 'Camarines Sur', NULL),
    ('0501737000', 'Tinambac', 'Camarines Sur', NULL),
    ('0502001000', 'Bagamanoc', 'Catanduanes', NULL),
    ('0502002000', 'Baras', 'Catanduanes', NULL),
    ('0502003000', 'Bato', 'Catanduanes', NULL),
    ('0502004000', 'Caramoran', 'Catanduanes', NULL),
    ('0502005000', 'Gigmoto', 'Catanduanes', NULL),
    ('0502006000', 'Pandan', 'Catanduanes', NULL),
    ('0502007000', 'Panganiban', 'Catanduanes', NULL),
    ('0502008000', 'San Andres', 'Catanduanes', NULL),
    ('0502009000', 'San Miguel', 'Catanduanes', NULL),
    ('0502010000', 'Viga', 'Catanduanes', NULL),
    ('0502011000', 'Virac', 'Catanduanes', NULL),
    ('0504101000', 'Aroroy', 'Masbate', NULL),
    ('0504102000', 'Baleno', 'Masbate', NULL),
    ('0504103000', 'Balud', 'Masbate', NULL),
    ('0504104000', 'Batuan', 'Masbate', NULL),
    ('0504105000', 'Cataingan', 'Masbate', NULL),
    ('0504106000', 'Cawayan', 'Masbate', NULL),
    ('0504107000', 'Claveria', 'Masbate', NULL),
    ('0504108000', 'Dimasalang', 'Masbate', NULL),
    ('0504109000', 'Esperanza', 'Masbate', NULL),
    ('0504110000', 'Mandaon', 'Masbate', NULL),
    ('0504111000', 'City of Masbate', 'Masbate', NULL),
    ('0504112000', 'Milagros', 'Masbate', NULL),
    ('0504113000', 'Mobo', 'Masbate', NULL),
    ('0504114000', 'Monreal', 'Masbate', NULL),
    ('0504115000', 'Palanas', 'Masbate', NULL),
    ('0504116000', 'Pio V. Corpus', 'Masbate', NULL),
    ('0504117000', 'Placer', 'Masbate', NULL),
    ('0504118000', 'San Fernando', 'Masbate', NULL),
    ('0504119000', 'San Jacinto', 'Masbate', NULL),
    ('0504120000', 'San Pascual', 'Masbate', NULL),
    ('0504121000', 'Uson', 'Masbate', NULL),
    ('0506202000', 'Barcelona', 'Sorsogon', NULL),
    ('0506203000', 'Bulan', 'Sorsogon', NULL),
    ('0506204000', 'Bulusan', 'Sorsogon', NULL),
    ('0506205000', 'Casiguran', 'Sorsogon', NULL),
    ('0506206000', 'Castilla', 'Sorsogon', NULL),
    ('0506207000', 'Donsol', 'Sorsogon', NULL),
    ('0506208000', 'Gubat', 'Sorsogon', NULL),
    ('0506209000', 'Irosin', 'Sorsogon', NULL),
    ('0506210000', 'Juban', 'Sorsogon', NULL),
    ('0506211000', 'Magallanes', 'Sorsogon', NULL),
    ('0506212000', 'Matnog', 'Sorsogon', NULL),
    ('0506213000', 'Pilar', 'Sorsogon', NULL),
    ('0506214000', 'Prieto Diaz', 'Sorsogon', NULL),
    ('0506215000', 'Santa Magdalena', 'Sorsogon', NULL),
    ('0506216000', 'City of Sorsogon', 'Sorsogon', NULL),
    ('0600401000', 'Altavas', 'Aklan', NULL),
    ('0600402000', 'Balete', 'Aklan', NULL),
    ('0600403000', 'Banga', 'Aklan', NULL),
    ('0600404000', 'Batan', 'Aklan', NULL),
    ('0600405000', 'Buruanga', 'Aklan', NULL),
    ('0600406000', 'Ibajay', 'Aklan', NULL),
    ('0600407000', 'Kalibo', 'Aklan', NULL),
    ('0600408000', 'Lezo', 'Aklan', NULL),
    ('0600409000', 'Libacao', 'Aklan', NULL),
    ('0600410000', 'Madalag', 'Aklan', NULL),
    ('0600411000', 'Makato', 'Aklan', NULL),
    ('0600412000', 'Malay', 'Aklan', NULL),
    ('0600413000', 'Malinao', 'Aklan', NULL),
    ('0600414000', 'Nabas', 'Aklan', NULL),
    ('0600415000', 'New Washington', 'Aklan', NULL),
    ('0600416000', 'Numancia', 'Aklan', NULL),
    ('0600417000', 'Tangalan', 'Aklan', NULL),
    ('0600601000', 'Anini-Y', 'Antique', NULL),
    ('0600602000', 'Barbaza', 'Antique', NULL),
    ('0600603000', 'Belison', 'Antique', NULL),
    ('0600604000', 'Bugasong', 'Antique', NULL),
    ('0600605000', 'Caluya', 'Antique', NULL),
    ('0600606000', 'Culasi', 'Antique', NULL),
    ('0600607000', 'Tobias Fornier', 'Antique', NULL),
    ('0600608000', 'Hamtic', 'Antique', NULL),
    ('0600609000', 'Laua-An', 'Antique', NULL),
    ('0600610000', 'Libertad', 'Antique', NULL),
    ('0600611000', 'Pandan', 'Antique', NULL),
    ('0600612000', 'Patnongon', 'Antique', NULL),
    ('0600613000', 'San Jose', 'Antique', NULL),
    ('0600614000', 'San Remigio', 'Antique', NULL),
    ('0600615000', 'Sebaste', 'Antique', NULL),
    ('0600616000', 'Sibalom', 'Antique', NULL),
    ('0600617000', 'Tibiao', 'Antique', NULL),
    ('0600618000', 'Valderrama', 'Antique', NULL),
    ('0601901000', 'Cuartero', 'Capiz', NULL),
    ('0601902000', 'Dao', 'Capiz', NULL),
    ('0601903000', 'Dumalag', 'Capiz', NULL),
    ('0601904000', 'Dumarao', 'Capiz', NULL),
    ('0601905000', 'Ivisan', 'Capiz', NULL),
    ('0601906000', 'Jamindan', 'Capiz', NULL),
    ('0601907000', 'Ma-Ayon', 'Capiz', NULL),
    ('0601908000', 'Mambusao', 'Capiz', NULL),
    ('0601909000', 'Panay', 'Capiz', NULL),
    ('0601910000', 'Panitan', 'Capiz', NULL),
    ('0601911000', 'Pilar', 'Capiz', NULL),
    ('0601912000', 'Pontevedra', 'Capiz', NULL),
    ('0601913000', 'President Roxas', 'Capiz', NULL),
    ('0601914000', 'City of Roxas', 'Capiz', NULL),
    ('0601915000', 'Sapi-An', 'Capiz', NULL),
    ('0601916000', 'Sigma', 'Capiz', NULL),
    ('0601917000', 'Tapaz', 'Capiz', NULL),
    ('0603001000', 'Ajuy', 'Iloilo', NULL),
    ('0603002000', 'Alimodian', 'Iloilo', NULL),
    ('0603003000', 'Anilao', 'Iloilo', NULL),
    ('0603004000', 'Badiangan', 'Iloilo', NULL),
    ('0603005000', 'Balasan', 'Iloilo', NULL),
    ('0603006000', 'Banate', 'Iloilo', NULL),
    ('0603007000', 'Barotac Nuevo', 'Iloilo', NULL),
    ('0603008000', 'Barotac Viejo', 'Iloilo', NULL),
    ('0603009000', 'Batad', 'Iloilo', NULL),
    ('0603010000', 'Bingawan', 'Iloilo', NULL),
    ('0603012000', 'Cabatuan', 'Iloilo', NULL),
    ('0603013000', 'Calinog', 'Iloilo', NULL),
    ('0603014000', 'Carles', 'Iloilo', NULL),
    ('0603015000', 'Concepcion', 'Iloilo', NULL),
    ('0603016000', 'Dingle', 'Iloilo', NULL),
    ('0603017000', 'Dueñas', 'Iloilo', NULL),
    ('0603018000', 'Dumangas', 'Iloilo', NULL),
    ('0603019000', 'Estancia', 'Iloilo', NULL),
    ('0603020000', 'Guimbal', 'Iloilo', NULL),
    ('0603021000', 'Igbaras', 'Iloilo', NULL),
    ('0603023000', 'Janiuay', 'Iloilo', NULL),
    ('0603025000', 'Lambunao', 'Iloilo', NULL),
    ('0603026000', 'Leganes', 'Iloilo', NULL),
    ('0603027000', 'Lemery', 'Iloilo', NULL),
    ('0603028000', 'Leon', 'Iloilo', NULL),
    ('0603029000', 'Maasin', 'Iloilo', NULL),
    ('0603030000', 'Miagao', 'Iloilo', NULL),
    ('0603031000', 'Mina', 'Iloilo', NULL),
    ('0603032000', 'New Lucena', 'Iloilo', NULL),
    ('0603034000', 'Oton', 'Iloilo', NULL),
    ('0603035000', 'City of Passi', 'Iloilo', NULL),
    ('0603036000', 'Pavia', 'Iloilo', NULL),
    ('0603037000', 'Pototan', 'Iloilo', NULL),
    ('0603038000', 'San Dionisio', 'Iloilo', NULL),
    ('0603039000', 'San Enrique', 'Iloilo', NULL),
    ('0603040000', 'San Joaquin', 'Iloilo', NULL),
    ('0603041000', 'San Miguel', 'Iloilo', NULL),
    ('0603042000', 'San Rafael', 'Iloilo', NULL),
    ('0603043000', 'Santa Barbara', 'Iloilo', NULL),
    ('0603044000', 'Sara', 'Iloilo', NULL),
    ('0603045000', 'Tigbauan', 'Iloilo', NULL),
    ('0603046000', 'Tubungan', 'Iloilo', NULL),
    ('0603047000', 'Zarraga', 'Iloilo', NULL),
    ('0607901000', 'Buenavista', 'Guimaras', NULL),
    ('0607902000', 'Jordan', 'Guimaras', NULL),
    ('0607903000', 'Nueva Valencia', 'Guimaras', NULL),
    ('0607904000', 'San Lorenzo', 'Guimaras', NULL),
    ('0607905000', 'Sibunag', 'Guimaras', NULL),
    ('0631000000', 'City of Iloilo', 'Region VI (Western Visayas)', 'Iloilo'),
    ('0701201000', 'Alburquerque', 'Bohol', NULL),
    ('0701202000', 'Alicia', 'Bohol', NULL),
    ('0701203000', 'Anda', 'Bohol', NULL),
    ('0701204000', 'Antequera', 'Bohol', NULL),
    ('0701205000', 'Baclayon', 'Bohol', NULL),
    ('0701206000', 'Balilihan', 'Bohol', NULL),
    ('0701207000', 'Batuan', 'Bohol', NULL),
    ('0701208000', 'Bilar', 'Bohol', NULL),
    ('0701209000', 'Buenavista', 'Bohol', NULL),
    ('0701210000', 'Calape', 'Bohol', NULL),
    ('0701211000', 'Candijay', 'Bohol', NULL),
    ('0701212000', 'Carmen', 'Bohol', NULL),
    ('0701213000', 'Catigbian', 'Bohol', NULL),
    ('0701214000', 'Clarin', 'Bohol', NULL),
    ('0701215000', 'Corella', 'Bohol', NULL),
    ('0701216000', 'Cortes', 'Bohol', NULL),
    ('0701217000', 'Dagohoy', 'Bohol', NULL),
    ('0701218000', 'Danao', 'Bohol', NULL),
    ('0701219000', 'Dauis', 'Bohol', NULL),
    ('0701220000', 'Dimiao', 'Bohol', NULL),
    ('0701221000', 'Duero', 'Bohol', NULL),
    ('0701222000', 'Garcia Hernandez', 'Bohol', NULL),
    ('0701223000', 'Guindulman', 'Bohol', NULL),
    ('0701224000', 'Inabanga', 'Bohol', NULL),
    ('0701225000', 'Jagna', 'Bohol', NULL),
    ('0701226000', 'Getafe', 'Bohol', NULL),
    ('0701227000', 'Lila', 'Bohol', NULL),
    ('0701228000', 'Loay', 'Bohol', NULL),
    ('0701229000', 'Loboc', 'Bohol', NULL),
    ('0701230000', 'Loon', 'Bohol', NULL),
    ('0701231000', 'Mabini', 'Bohol', NULL),
    ('0701232000', 'Maribojoc', 'Bohol', NULL),
    ('0701233000', 'Panglao', 'Bohol', NULL),
    ('0701234000', 'Pilar', 'Bohol', NULL),
    ('0701235000', 'President Carlos P. Garcia', 'Bohol', NULL),
    ('0701236000', 'Sagbayan', 'Bohol', NULL),
    ('0701237000', 'San Isidro', 'Bohol', NULL),
    ('0701238000', 'San Miguel', 'Bohol', NULL),
    ('0701239000', 'Sevilla', 'Bohol', NULL),
    ('0701240000', 'Sierra Bullones', 'Bohol', NULL),
    ('0701241000', 'Sikatuna', 'Bohol', NULL),
    ('0701242000', 'City of Tagbilaran', 'Bohol', NULL),
    ('0701243000', 'Talibon', 'Bohol', NULL),
    ('0701244000', 'Trinidad', 'Bohol', NULL),
    ('0701245000', 'Tubigon', 'Bohol', NULL),
    ('0701246000', 'Ubay', 'Bohol', NULL),
    ('0701247000', 'Valencia', 'Bohol', NULL),
    ('0701248000', 'Bien Unido', 'Bohol', NULL),
    ('0702201000', 'Alcantara', 'Cebu', NULL),
    ('0702202000', 'Alcoy', 'Cebu', NULL),
    ('0702203000', 'Alegria', 'Cebu', NULL),
    ('0702204000', 'Aloguinsan', 'Cebu', NULL),
    ('0702205000', 'Argao', 'Cebu', NULL),
    ('0702206000', 'Asturias', 'Cebu', NULL),
    ('0702207000', 'Badian', 'Cebu', NULL),
    ('0702208000', 'Balamban', 'Cebu', NULL),
    ('0702209000', 'Bantayan', 'Cebu', NULL),
    ('0702210000', 'Barili', 'Cebu', NULL),
    ('0702211000', 'City of Bogo', 'Cebu', NULL),
    ('0702212000', 'Boljoon', 'Cebu', NULL),
    ('0702213000', 'Borbon', 'Cebu', NULL),
    ('0702214000', 'City of Carcar', 'Cebu', NULL),
    ('0702215000', 'Carmen', 'Cebu', NULL),
    ('0702216000', 'Catmon', 'Cebu', NULL),
    ('0702218000', 'Compostela', 'Cebu', NULL),
    ('0702219000', 'Consolacion', 'Cebu', NULL),
    ('0702220000', 'Cordova', 'Cebu', NULL),
    ('0702221000', 'Daanbantayan', 'Cebu', NULL),
    ('0702222000', 'Dalaguete', 'Cebu', NULL),
    ('0702223000', 'Danao City', 'Cebu', NULL),
    ('0702224000', 'Dumanjug', 'Cebu', NULL),
    ('0702225000', 'Ginatilan', 'Cebu', NULL),
    ('0702227000', 'Liloan', 'Cebu', NULL),
    ('0702228000', 'Madridejos', 'Cebu', NULL),
    ('0702229000', 'Malabuyoc', 'Cebu', NULL),
    ('0702231000', 'Medellin', 'Cebu', NULL),
    ('0702232000', 'Minglanilla', 'Cebu', NULL),
    ('0702233000', 'Moalboal', 'Cebu', NULL),
    ('0702234000', 'City of Naga', 'Cebu', NULL),
    ('0702235000', 'Oslob', 'Cebu', NULL),
    ('0702236000', 'Pilar', 'Cebu', NULL),
    ('0702237000', 'Pinamungajan', 'Cebu', NULL),
    ('0702238000', 'Poro', 'Cebu', NULL),
    ('0702239000', 'Ronda', 'Cebu', NULL),
    ('0702240000', 'Samboan', 'Cebu', NULL),
    ('0702241000', 'San Fernando', 'Cebu', NULL),
    ('0702242000', 'San Francisco', 'Cebu', NULL),
    ('0702243000', 'San Remigio', 'Cebu', NULL),
    ('0702244000', 'Santa Fe', 'Cebu', NULL),
    ('0702245000', 'Santander', 'Cebu', NULL),
    ('0702246000', 'Sibonga', 'Cebu', NULL),
    ('0702247000', 'Sogod', 'Cebu', NULL),
    ('0702248000', 'Tabogon', 'Cebu', NULL),
    ('0702249000', 'Tabuelan', 'Cebu', NULL),
    ('0702250000', 'City of Talisay', 'Cebu', NULL),
    ('0702251000', 'City of Toledo', 'Cebu', NULL),
    ('0702252000', 'Tuburan', 'Cebu', NULL),
    ('0702253000', 'Tudela', 'Cebu', NULL),
    ('0730600000', 'City of Cebu', 'Region VII (Central Visayas)', 'Cebu'),
    ('0731100000', 'City of Lapu-Lapu', 'Region VII (Central Visayas)', 'Cebu'),
    ('0731300000', 'City of Mandaue', 'Region VII (Central Visayas)', 'Cebu'),
    ('0802601000', 'Arteche', 'Eastern Samar', NULL),
    ('0802602000', 'Balangiga', 'Eastern Samar', NULL),
    ('0802603000', 'Balangkayan', 'Eastern Samar', NULL),
    ('0802604000', 'City of Borongan', 'Eastern Samar', NULL),
    ('0802605000', 'Can-Avid', 'Eastern Samar', NULL),
    ('0802606000', 'Dolores', 'Eastern Samar', NULL),
    ('0802607000', 'General Macarthur', 'Eastern Samar', NULL),
    ('0802608000', 'Giporlos', 'Eastern Samar', NULL),
    ('0802609000', 'Guiuan', 'Eastern Samar', NULL),
    ('0802610000', 'Hernani', 'Eastern Samar', NULL),
    ('0802611000', 'Jipapad', 'Eastern Samar', NULL),
    ('0802612000', 'Lawaan', 'Eastern Samar', NULL),
    ('0802613000', 'Llorente', 'Eastern Samar', NULL),
    ('0802614000', 'Maslog', 'Eastern Samar', NULL),
    ('0802615000', 'Maydolong', 'Eastern Samar', NULL),
    ('0802616000', 'Mercedes', 'Eastern Samar', NULL),
    ('0802617000', 'Oras', 'Eastern Samar', NULL),
    ('0802618000', 'Quinapondan', 'Eastern Samar', NULL),
    ('0802619000', 'Salcedo', 'Eastern Samar', NULL),
    ('0802620000', 'San Julian', 'Eastern Samar', NULL),
    ('0802621000', 'San Policarpo', 'Eastern Samar', NULL),
    ('0802622000', 'Sulat', 'Eastern Samar', NULL),
    ('0802623000', 'Taft', 'Eastern Samar', NULL),
    ('0803701000', 'Abuyog', 'Leyte', NULL),
    ('0803702000', 'Alangalang', 'Leyte', NULL),
    ('0803703000', 'Albuera', 'Leyte', NULL),
    ('0803705000', 'Babatngon', 'Leyte', NULL),
    ('0803706000', 'Barugo', 'Leyte', NULL),
    ('0803707000', 'Bato', 'Leyte', NULL),
    ('0803708000', 'City of Baybay', 'Leyte', NULL),
    ('0803710000', 'Burauen', 'Leyte', NULL),
    ('0803713000', 'Calubian', 'Leyte', NULL),
    ('0803714000', 'Capoocan', 'Leyte', NULL),
    ('0803715000', 'Carigara', 'Leyte', NULL),
    ('0803717000', 'Dagami', 'Leyte', NULL),
    ('0803718000', 'Dulag', 'Leyte', NULL),
    ('0803719000', 'Hilongos', 'Leyte', NULL),
    ('0803720000', 'Hindang', 'Leyte', NULL),
    ('0803721000', 'Inopacan', 'Leyte', NULL),
    ('0803722000', 'Isabel', 'Leyte', NULL),
    ('0803723000', 'Jaro', 'Leyte', NULL),
    ('0803724000', 'Javier', 'Leyte', NULL),
    ('0803725000', 'Julita', 'Leyte', NULL),
    ('0803726000', 'Kananga', 'Leyte', NULL),
    ('0803728000', 'La Paz', 'Leyte', NULL),
    ('0803729000', 'Leyte', 'Leyte', NULL),
    ('0803730000', 'Macarthur', 'Leyte', NULL),
    ('0803731000', 'Mahaplag', 'Leyte', NULL),
    ('0803733000', 'Matag-Ob', 'Leyte', NULL),
    ('0803734000', 'Matalom', 'Leyte', NULL),
    ('0803735000', 'Mayorga', 'Leyte', NULL),
    ('0803736000', 'Merida', 'Leyte', NULL),
    ('0803738000', 'Ormoc City', 'Leyte', NULL),
    ('0803739000', 'Palo', 'Leyte', NULL),
    ('0803740000', 'Palompon', 'Leyte', NULL),
    ('0803741000', 'Pastrana', 'Leyte', NULL),
    ('0803742000', 'San Isidro', 'Leyte', NULL),
    ('0803743000', 'San Miguel', 'Leyte', NULL),
    ('0803744000', 'Santa Fe', 'Leyte', NULL),
    ('0803745000', 'Tabango', 'Leyte', NULL),
    ('0803746000', 'Tabontabon', 'Leyte', NULL),
    ('0803748000', 'Tanauan', 'Leyte', NULL),
    ('0803749000', 'Tolosa', 'Leyte', NULL),
    ('0803750000', 'Tunga', 'Leyte', NULL),
    ('0803751000', 'Villaba', 'Leyte', NULL),
    ('0804801000', 'Allen', 'Northern Samar', NULL),
    ('0804802000', 'Biri', 'Northern Samar', NULL),
    ('0804803000', 'Bobon', 'Northern Samar', NULL),
    ('0804804000', 'Capul', 'Northern Samar', NULL),
    ('0804805000', 'Catarman', 'Northern Samar', NULL),
    ('0804806000', 'Catubig', 'Northern Samar', NULL),
    ('0804807000', 'Gamay', 'Northern Samar', NULL),
    ('0804808000', 'Laoang', 'Northern Samar', NULL),
    ('0804809000', 'Lapinig', 'Northern Samar', NULL),
    ('0804810000', 'Las Navas', 'Northern Samar', NULL),
    ('0804811000', 'Lavezares', 'Northern Samar', NULL),
    ('0804812000', 'Mapanas', 'Northern Samar', NULL),
    ('0804813000', 'Mondragon', 'Northern Samar', NULL),
    ('0804814000', 'Palapag', 'Northern Samar', NULL),
    ('0804815000', 'Pambujan', 'Northern Samar', NULL),
    ('0804816000', 'Rosario', 'Northern Samar', NULL),
    ('0804817000', 'San Antonio', 'Northern Samar', NULL),
    ('0804818000', 'San Isidro', 'Northern Samar', NULL),
    ('0804819000', 'San Jose', 'Northern Samar', NULL),
    ('0804820000', 'San Roque', 'Northern Samar', NULL),
    ('0804821000', 'San Vicente', 'Northern Samar', NULL),
    ('0804822000', 'Silvino Lobos', 'Northern Samar', NULL),
    ('0804823000', 'Victoria', 'Northern Samar', NULL),
    ('0804824000', 'Lope De Vega', 'Northern Samar', NULL),
    ('0806001000', 'Almagro', 'Samar', NULL),
    ('0806002000', 'Basey', 'Samar', NULL),
    ('0806003000', 'City of Calbayog', 'Samar', NULL),
    ('0806004000', 'Calbiga', 'Samar', NULL),
    ('0806005000', 'City of Catbalogan', 'Samar', NULL),
    ('0806006000', 'Daram', 'Samar', NULL),
    ('0806007000', 'Gandara', 'Samar', NULL),
    ('0806008000', 'Hinabangan', 'Samar', NULL),
    ('0806009000', 'Jiabong', 'Samar', NULL),
    ('0806010000', 'Marabut', 'Samar', NULL),
    ('0806011000', 'Matuguinao', 'Samar', NULL),
    ('0806012000', 'Motiong', 'Samar', NULL),
    ('0806013000', 'Pinabacdao', 'Samar', NULL),
    ('0806014000', 'San Jose De Buan', 'Samar', NULL),
    ('0806015000', 'San Sebastian', 'Samar', NULL),
    ('0806016000', 'Santa Margarita', 'Samar', NULL),
    ('0806017000', 'Santa Rita', 'Samar', NULL),
    ('0806018000', 'Santo Niño', 'Samar', NULL),
    ('0806019000', 'Talalora', 'Samar', NULL),
    ('0806020000', 'Tarangnan', 'Samar', NULL),
    ('0806021000', 'Villareal', 'Samar', NULL),
    ('0806022000', 'Paranas', 'Samar', NULL),
    ('0806023000', 'Zumarraga', 'Samar', NULL),
    ('0806024000', 'Tagapul-An', 'Samar', NULL),
    ('0806025000', 'San Jorge', 'Samar', NULL),
    ('0806026000', 'Pagsanghan', 'Samar', NULL),
    ('0806401000', 'Anahawan', 'Southern Leyte', NULL),
    ('0806402000', 'Bontoc', 'Southern Leyte', NULL),
    ('0806403000', 'Hinunangan', 'Southern Leyte', NULL),
    ('0806404000', 'Hinundayan', 'Southern Leyte', NULL),
    ('0806405000', 'Libagon', 'Southern Leyte', NULL),
    ('0806406000', 'Liloan', 'Southern Leyte', NULL),
    ('0806407000', 'City of Maasin', 'Southern Leyte', NULL),
    ('0806408000', 'Macrohon', 'Southern Leyte', NULL),
    ('0806409000', 'Malitbog', 'Southern Leyte', NULL),
    ('0806410000', 'Padre Burgos', 'Southern Leyte', NULL),
    ('0806411000', 'Pintuyan', 'Southern Leyte', NULL),
    ('0806412000', 'Saint Bernard', 'Southern Leyte', NULL),
    ('0806413000', 'San Francisco', 'Southern Leyte', NULL),
    ('0806414000', 'San Juan', 'Southern Leyte', NULL),
    ('0806415000', 'San Ricardo', 'Southern Leyte', NULL),
    ('0806416000', 'Silago', 'Southern Leyte', NULL),
    ('0806417000', 'Sogod', 'Southern Leyte', NULL),
    ('0806418000', 'Tomas Oppus', 'Southern Leyte', NULL),
    ('0806419000', 'Limasawa', 'Southern Leyte', NULL),
    ('0807801000', 'Almeria', 'Biliran', NULL),
    ('0807802000', 'Biliran', 'Biliran', NULL),
    ('0807803000', 'Cabucgayan', 'Biliran', NULL),
    ('0807804000', 'Caibiran', 'Biliran', NULL),
    ('0807805000', 'Culaba', 'Biliran', NULL),
    ('0807806000', 'Kawayan', 'Biliran', NULL),
    ('0807807000', 'Maripipi', 'Biliran', NULL),
    ('0807808000', 'Naval', 'Biliran', NULL),
    ('0831600000', 'City of Tacloban', 'Region VIII (Eastern Visayas)', 'Leyte'),
    ('0906601000', 'Indanan', 'Sulu', NULL),
    ('0906602000', 'Jolo', 'Sulu', NULL),
    ('0906603000', 'Kalingalan Caluang', 'Sulu', NULL),
    ('0906604000', 'Luuk', 'Sulu', NULL),
    ('0906605000', 'Maimbung', 'Sulu', NULL),
    ('0906606000', 'Hadji Panglima Tahil', 'Sulu', NULL),
    ('0906607000', 'Old Panamao', 'Sulu', NULL),
    ('0906608000', 'Pangutaran', 'Sulu', NULL),
    ('0906609000', 'Parang', 'Sulu', NULL),
    ('0906610000', 'Pata', 'Sulu', NULL),
    ('0906611000', 'Patikul', 'Sulu', NULL),
    ('0906612000', 'Siasi', 'Sulu', NULL),
    ('0906613000', 'Talipao', 'Sulu', NULL),
    ('0906614000', 'Tapul', 'Sulu', NULL),
    ('0906615000', 'Tongkil', 'Sulu', NULL),
    ('0906616000', 'Panglima Estino', 'Sulu', NULL),
    ('0906617000', 'Lugus', 'Sulu', NULL),
    ('0906618000', 'Pandami', 'Sulu', NULL),
    ('0906619000', 'Omar', 'Sulu', NULL),
    ('0907201000', 'City of Dapitan', 'Zamboanga del Norte', NULL),
    ('0907202000', 'City of Dipolog', 'Zamboanga del Norte', NULL),
    ('0907203000', 'Katipunan', 'Zamboanga del Norte', NULL),
    ('0907204000', 'La Libertad', 'Zamboanga del Norte', NULL),
    ('0907205000', 'Labason', 'Zamboanga del Norte', NULL),
    ('0907206000', 'Liloy', 'Zamboanga del Norte', NULL),
    ('0907207000', 'Manukan', 'Zamboanga del Norte', NULL),
    ('0907208000', 'Mutia', 'Zamboanga del Norte', NULL),
    ('0907209000', 'Piñan', 'Zamboanga del Norte', NULL),
    ('0907210000', 'Polanco', 'Zamboanga del Norte', NULL),
    ('0907211000', 'Pres. Manuel A. Roxas', 'Zamboanga del Norte', NULL),
    ('0907212000', 'Rizal', 'Zamboanga del Norte', NULL),
    ('0907213000', 'Salug', 'Zamboanga del Norte', NULL),
    ('0907214000', 'Sergio Osmeña Sr.', 'Zamboanga del Norte', NULL),
    ('0907215000', 'Siayan', 'Zamboanga del Norte', NULL),
    ('0907216000', 'Sibuco', 'Zamboanga del Norte', NULL),
    ('0907217000', 'Sibutad', 'Zamboanga del Norte', NULL),
    ('0907218000', 'Sindangan', 'Zamboanga del Norte', NULL),
    ('0907219000', 'Siocon', 'Zamboanga del Norte', NULL),
    ('0907220000', 'Sirawai', 'Zamboanga del Norte', NULL),
    ('0907221000', 'Tampilisan', 'Zamboanga del Norte', NULL),
    ('0907222000', 'Jose Dalman', 'Zamboanga del Norte', NULL),
    ('0907223000', 'Gutalac', 'Zamboanga del Norte', NULL),
    ('0907224000', 'Baliguian', 'Zamboanga del Norte', NULL),
    ('0907225000', 'Godod', 'Zamboanga del Norte', NULL),
    ('0907226000', 'Leon T. Postigo', 'Zamboanga del Norte', NULL),
    ('0907227000', 'Kalawit', 'Zamboanga del Norte', NULL),
    ('0907302000', 'Aurora', 'Zamboanga del Sur', NULL),
    ('0907303000', 'Bayog', 'Zamboanga del Sur', NULL),
    ('0907305000', 'Dimataling', 'Zamboanga del Sur', NULL),
    ('0907306000', 'Dinas', 'Zamboanga del Sur', NULL),
    ('0907307000', 'Dumalinao', 'Zamboanga del Sur', NULL),
    ('0907308000', 'Dumingag', 'Zamboanga del Sur', NULL),
    ('0907311000', 'Kumalarang', 'Zamboanga del Sur', NULL),
    ('0907312000', 'Labangan', 'Zamboanga del Sur', NULL),
    ('0907313000', 'Lapuyan', 'Zamboanga del Sur', NULL),
    ('0907315000', 'Mahayag', 'Zamboanga del Sur', NULL),
    ('0907317000', 'Margosatubig', 'Zamboanga del Sur', NULL),
    ('0907318000', 'Midsalip', 'Zamboanga del Sur', NULL),
    ('0907319000', 'Molave', 'Zamboanga del Sur', NULL),
    ('0907322000', 'City of Pagadian', 'Zamboanga del Sur', NULL),
    ('0907323000', 'Ramon Magsaysay', 'Zamboanga del Sur', NULL),
    ('0907324000', 'San Miguel', 'Zamboanga del Sur', NULL),
    ('0907325000', 'San Pablo', 'Zamboanga del Sur', NULL),
    ('0907327000', 'Tabina', 'Zamboanga del Sur', NULL),
    ('0907328000', 'Tambulig', 'Zamboanga del Sur', NULL),
    ('0907330000', 'Tukuran', 'Zamboanga del Sur', NULL),
    ('0907333000', 'Lakewood', 'Zamboanga del Sur', NULL),
    ('0907337000', 'Josefina', 'Zamboanga del Sur', NULL),
    ('0907338000', 'Pitogo', 'Zamboanga del Sur', NULL),
    ('0907340000', 'Sominot', 'Zamboanga del Sur', NULL),
    ('0907341000', 'Vincenzo A. Sagun', 'Zamboanga del Sur', NULL),
    ('0907343000', 'Guipos', 'Zamboanga del Sur', NULL),
    ('0907344000', 'Tigbao', 'Zamboanga del Sur', NULL),
    ('0908301000', 'Alicia', 'Zamboanga Sibugay', NULL),
    ('0908302000', 'Buug', 'Zamboanga Sibugay', NULL),
    ('0908303000', 'Diplahan', 'Zamboanga Sibugay', NULL),
    ('0908304000', 'Imelda', 'Zamboanga Sibugay', NULL),
    ('0908305000', 'Ipil', 'Zamboanga Sibugay', NULL),
    ('0908306000', 'Kabasalan', 'Zamboanga Sibugay', NULL),
    ('0908307000', 'Mabuhay', 'Zamboanga Sibugay', NULL),
    ('0908308000', 'Malangas', 'Zamboanga Sibugay', NULL),
    ('0908309000', 'Naga', 'Zamboanga Sibugay', NULL),
    ('0908310000', 'Olutanga', 'Zamboanga Sibugay', NULL),
    ('0908311000', 'Payao', 'Zamboanga Sibugay', NULL),
    ('0908312000', 'Roseller Lim', 'Zamboanga Sibugay', NULL),
    ('0908313000', 'Siay', 'Zamboanga Sibugay', NULL),
    ('0908314000', 'Talusan', 'Zamboanga Sibugay', NULL),
    ('0908315000', 'Titay', 'Zamboanga Sibugay', NULL),
    ('0908316000', 'Tungawan', 'Zamboanga Sibugay', NULL),
    ('0931700000', 'City of Zamboanga', 'Region IX (Zamboanga Peninsula)', 'Zamboanga del Sur'),
    ('0990101000', 'City of Isabela', 'Region IX (Zamboanga Peninsula)', 'Basilan'),
    ('1001301000', 'Baungon', 'Bukidnon', NULL),
    ('1001302000', 'Damulog', 'Bukidnon', NULL),
    ('1001303000', 'Dangcagan', 'Bukidnon', NULL),
    ('1001304000', 'Don Carlos', 'Bukidnon', NULL),
    ('1001305000', 'Impasug-ong', 'Bukidnon', NULL),
    ('1001306000', 'Kadingilan', 'Bukidnon', NULL),
    ('1001307000', 'Kalilangan', 'Bukidnon', NULL),
    ('1001308000', 'Kibawe', 'Bukidnon', NULL),
    ('1001309000', 'Kitaotao', 'Bukidnon', NULL),
    ('1001310000', 'Lantapan', 'Bukidnon', NULL),
    ('1001311000', 'Libona', 'Bukidnon', NULL),
    ('1001312000', 'City of Malaybalay', 'Bukidnon', NULL),
    ('1001313000', 'Malitbog', 'Bukidnon', NULL),
    ('1001314000', 'Manolo Fortich', 'Bukidnon', NULL),
    ('1001315000', 'Maramag', 'Bukidnon', NULL),
    ('1001316000', 'Pangantucan', 'Bukidnon', NULL),
    ('1001317000', 'Quezon', 'Bukidnon', NULL),
    ('1001318000', 'San Fernando', 'Bukidnon', NULL),
    ('1001319000', 'Sumilao', 'Bukidnon', NULL),
    ('1001320000', 'Talakag', 'Bukidnon', NULL),
    ('1001321000', 'City of Valencia', 'Bukidnon', NULL),
    ('1001322000', 'Cabanglasan', 'Bukidnon', NULL),
    ('1001801000', 'Catarman', 'Camiguin', NULL),
    ('1001802000', 'Guinsiliban', 'Camiguin', NULL),
    ('1001803000', 'Mahinog', 'Camiguin', NULL),
    ('1001804000', 'Mambajao', 'Camiguin', NULL),
    ('1001805000', 'Sagay', 'Camiguin', NULL),
    ('1003501000', 'Bacolod', 'Lanao del Norte', NULL),
    ('1003502000', 'Baloi', 'Lanao del Norte', NULL),
    ('1003503000', 'Baroy', 'Lanao del Norte', NULL),
    ('1003505000', 'Kapatagan', 'Lanao del Norte', NULL),
    ('1003506000', 'Sultan Naga Dimaporo', 'Lanao del Norte', NULL),
    ('1003507000', 'Kauswagan', 'Lanao del Norte', NULL),
    ('1003508000', 'Kolambugan', 'Lanao del Norte', NULL),
    ('1003509000', 'Lala', 'Lanao del Norte', NULL),
    ('1003510000', 'Linamon', 'Lanao del Norte', NULL),
    ('1003511000', 'Magsaysay', 'Lanao del Norte', NULL),
    ('1003512000', 'Maigo', 'Lanao del Norte', NULL),
    ('1003513000', 'Matungao', 'Lanao del Norte', NULL),
    ('1003514000', 'Munai', 'Lanao del Norte', NULL),
    ('1003515000', 'Nunungan', 'Lanao del Norte', NULL),
    ('1003516000', 'Pantao Ragat', 'Lanao del Norte', NULL),
    ('1003517000', 'Poona Piagapo', 'Lanao del Norte', NULL),
    ('1003518000', 'Salvador', 'Lanao del Norte', NULL),
    ('1003519000', 'Sapad', 'Lanao del Norte', NULL),
    ('1003520000', 'Tagoloan', 'Lanao del Norte', NULL),
    ('1003521000', 'Tangcal', 'Lanao del Norte', NULL),
    ('1003522000', 'Tubod', 'Lanao del Norte', NULL),
    ('1003523000', 'Pantar', 'Lanao del Norte', NULL),
    ('1004201000', 'Aloran', 'Misamis Occidental', NULL),
    ('1004202000', 'Baliangao', 'Misamis Occidental', NULL),
    ('1004203000', 'Bonifacio', 'Misamis Occidental', NULL),
    ('1004204000', 'Calamba', 'Misamis Occidental', NULL),
    ('1004205000', 'Clarin', 'Misamis Occidental', NULL),
    ('1004206000', 'Concepcion', 'Misamis Occidental', NULL),
    ('1004207000', 'Jimenez', 'Misamis Occidental', NULL),
    ('1004208000', 'Lopez Jaena', 'Misamis Occidental', NULL),
    ('1004209000', 'City of Oroquieta', 'Misamis Occidental', NULL),
    ('1004210000', 'City of Ozamiz', 'Misamis Occidental', NULL),
    ('1004211000', 'Panaon', 'Misamis Occidental', NULL),
    ('1004212000', 'Plaridel', 'Misamis Occidental', NULL),
    ('1004213000', 'Sapang Dalaga', 'Misamis Occidental', NULL),
    ('1004214000', 'Sinacaban', 'Misamis Occidental', NULL),
    ('1004215000', 'City of Tangub', 'Misamis Occidental', NULL),
    ('1004216000', 'Tudela', 'Misamis Occidental', NULL),
    ('1004217000', 'Don Victoriano', 'Misamis Occidental', NULL),
    ('1004301000', 'Alubijid', 'Misamis Oriental', NULL),
    ('1004302000', 'Balingasag', 'Misamis Oriental', NULL),
    ('1004303000', 'Balingoan', 'Misamis Oriental', NULL),
    ('1004304000', 'Binuangan', 'Misamis Oriental', NULL),
    ('1004306000', 'Claveria', 'Misamis Oriental', NULL),
    ('1004307000', 'City of El Salvador', 'Misamis Oriental', NULL),
    ('1004308000', 'City of Gingoog', 'Misamis Oriental', NULL),
    ('1004309000', 'Gitagum', 'Misamis Oriental', NULL),
    ('1004310000', 'Initao', 'Misamis Oriental', NULL),
    ('1004311000', 'Jasaan', 'Misamis Oriental', NULL),
    ('1004312000', 'Kinoguitan', 'Misamis Oriental', NULL),
    ('1004313000', 'Lagonglong', 'Misamis Oriental', NULL),
    ('1004314000', 'Laguindingan', 'Misamis Oriental', NULL),
    ('1004315000', 'Libertad', 'Misamis Oriental', NULL),
    ('1004316000', 'Lugait', 'Misamis Oriental', NULL),
    ('1004317000', 'Magsaysay', 'Misamis Oriental', NULL),
    ('1004318000', 'Manticao', 'Misamis Oriental', NULL),
    ('1004319000', 'Medina', 'Misamis Oriental', NULL),
    ('1004320000', 'Naawan', 'Misamis Oriental', NULL),
    ('1004321000', 'Opol', 'Misamis Oriental', NULL),
    ('1004322000', 'Salay', 'Misamis Oriental', NULL),
    ('1004323000', 'Sugbongcogon', 'Misamis Oriental', NULL),
    ('1004324000', 'Tagoloan', 'Misamis Oriental', NULL),
    ('1004325000', 'Talisayan', 'Misamis Oriental', NULL),
    ('1004326000', 'Villanueva', 'Misamis Oriental', NULL),
    ('1030500000', 'City of Cagayan De Oro', 'Region X (Northern Mindanao)', 'Misamis Oriental'),
    ('1030900000', 'City of Iligan', 'Region X (Northern Mindanao)', 'Lanao del Norte'),
    ('1102301000', 'Asuncion', 'Davao del Norte', NULL),
    ('1102303000', 'Carmen', 'Davao del Norte', NULL),
    ('1102305000', 'Kapalong', 'Davao del Norte', NULL),
    ('1102314000', 'New Corella', 'Davao del Norte', NULL),
    ('1102315000', 'City of Panabo', 'Davao del Norte', NULL),
    ('1102317000', 'Island Garden City of Samal', 'Davao del Norte', NULL),
    ('1102318000', 'Santo Tomas', 'Davao del Norte', NULL),
    ('1102319000', 'City of Tagum', 'Davao del Norte', NULL),
    ('1102322000', 'Talaingod', 'Davao del Norte', NULL),
    ('1102323000', 'Braulio E. Dujali', 'Davao del Norte', NULL),
    ('1102324000', 'Sawata', 'Davao del Norte', NULL),
    ('1102401000', 'Bansalan', 'Davao del Sur', NULL),
    ('1102403000', 'City of Digos', 'Davao del Sur', NULL),
    ('1102404000', 'Hagonoy', 'Davao del Sur', NULL),
    ('1102406000', 'Kiblawan', 'Davao del Sur', NULL),
    ('1102407000', 'Magsaysay', 'Davao del Sur', NULL),
    ('1102408000', 'Malalag', 'Davao del Sur', NULL),
    ('1102410000', 'Matanao', 'Davao del Sur', NULL),
    ('1102411000', 'Padada', 'Davao del Sur', NULL),
    ('1102412000', 'Santa Cruz', 'Davao del Sur', NULL),
    ('1102414000', 'Sulop', 'Davao del Sur', NULL),
    ('1102501000', 'Baganga', 'Davao Oriental', NULL),
    ('1102502000', 'Banaybanay', 'Davao Oriental', NULL),
    ('1102503000', 'Boston', 'Davao Oriental', NULL),
    ('1102504000', 'Caraga', 'Davao Oriental', NULL),
    ('1102505000', 'Cateel', 'Davao Oriental', NULL),
    ('1102506000', 'Governor Generoso', 'Davao Oriental', NULL),
    ('1102507000', 'Lupon', 'Davao Oriental', NULL),
    ('1102508000', 'Manay', 'Davao Oriental', NULL),
    ('1102509000', 'City of Mati', 'Davao Oriental', NULL),
    ('1102510000', 'San Isidro', 'Davao Oriental', NULL),
    ('1102511000', 'Tarragona', 'Davao Oriental', NULL),
    ('1108201000', 'Compostela', 'Davao de Oro', NULL),
    ('1108202000', 'Laak', 'Davao de Oro', NULL),
    ('1108203000', 'Mabini', 'Davao de Oro', NULL),
    ('1108204000', 'Maco', 'Davao de Oro', NULL),
    ('1108205000', 'Maragusan', 'Davao de Oro', NULL),
    ('1108206000', 'Mawab', 'Davao de Oro', NULL),
    ('1108207000', 'Monkayo', 'Davao de Oro', NULL),
    ('1108208000', 'Montevista', 'Davao de Oro', NULL),
    ('1108209000', 'Nabunturan', 'Davao de Oro', NULL),
    ('1108210000', 'New Bataan', 'Davao de Oro', NULL),
    ('1108211000', 'Pantukan', 'Davao de Oro', NULL),
    ('1108601000', 'Don Marcelino', 'Davao Occidental', NULL),
    ('1108602000', 'Jose Abad Santos', 'Davao Occidental', NULL),
    ('1108603000', 'Malita', 'Davao Occidental', NULL),
    ('1108604000', 'Santa Maria', 'Davao Occidental', NULL),
    ('1108605000', 'Sarangani', 'Davao Occidental', NULL),
    ('1130700000', 'City of Davao', 'Region XI (Davao Region)', 'Davao del Sur'),
    ('1204701000', 'Alamada', 'Cotabato', NULL),
    ('1204702000', 'Carmen', 'Cotabato', NULL),
    ('1204703000', 'Kabacan', 'Cotabato', NULL),
    ('1204704000', 'City of Kidapawan', 'Cotabato', NULL),
    ('1204705000', 'Libungan', 'Cotabato', NULL),
    ('1204706000', 'Magpet', 'Cotabato', NULL),
    ('1204707000', 'Makilala', 'Cotabato', NULL),
    ('1204708000', 'Matalam', 'Cotabato', NULL),
    ('1204709000', 'Midsayap', 'Cotabato', NULL),
    ('1204710000', 'M''Lang', 'Cotabato', NULL),
    ('1204711000', 'Pigkawayan', 'Cotabato', NULL),
    ('1204712000', 'Pikit', 'Cotabato', NULL),
    ('1204713000', 'President Roxas', 'Cotabato', NULL),
    ('1204714000', 'Tulunan', 'Cotabato', NULL),
    ('1204715000', 'Antipas', 'Cotabato', NULL),
    ('1204716000', 'Banisilan', 'Cotabato', NULL),
    ('1204717000', 'Aleosan', 'Cotabato', NULL),
    ('1204718000', 'Arakan', 'Cotabato', NULL),
    ('1206302000', 'Banga', 'South Cotabato', NULL),
    ('1206306000', 'City of Koronadal', 'South Cotabato', NULL),
    ('1206311000', 'Norala', 'South Cotabato', NULL),
    ('1206312000', 'Polomolok', 'South Cotabato', NULL),
    ('1206313000', 'Surallah', 'South Cotabato', NULL),
    ('1206314000', 'Tampakan', 'South Cotabato', NULL),
    ('1206315000', 'Tantangan', 'South Cotabato', NULL),
    ('1206316000', 'T''Boli', 'South Cotabato', NULL),
    ('1206317000', 'Tupi', 'South Cotabato', NULL),
    ('1206318000', 'Santo Niño', 'South Cotabato', NULL),
    ('1206319000', 'Lake Sebu', 'South Cotabato', NULL),
    ('1206501000', 'Bagumbayan', 'Sultan Kudarat', NULL),
    ('1206502000', 'Columbio', 'Sultan Kudarat', NULL),
    ('1206503000', 'Esperanza', 'Sultan Kudarat', NULL),
    ('1206504000', 'Isulan', 'Sultan Kudarat', NULL),
    ('1206505000', 'Kalamansig', 'Sultan Kudarat', NULL),
    ('1206506000', 'Lebak', 'Sultan Kudarat', NULL),
    ('1206507000', 'Lutayan', 'Sultan Kudarat', NULL),
    ('1206508000', 'Lambayong', 'Sultan Kudarat', NULL),
    ('1206509000', 'Palimbang', 'Sultan Kudarat', NULL),
    ('1206510000', 'President Quirino', 'Sultan Kudarat', NULL),
    ('1206511000', 'City of Tacurong', 'Sultan Kudarat', NULL),
    ('1206512000', 'Sen. Ninoy Aquino', 'Sultan Kudarat', NULL),
    ('1208001000', 'Alabel', 'Sarangani', NULL),
    ('1208002000', 'Glan', 'Sarangani', NULL),
    ('1208003000', 'Kiamba', 'Sarangani', NULL),
    ('1208004000', 'Maasim', 'Sarangani', NULL),
    ('1208005000', 'Maitum', 'Sarangani', NULL),
    ('1208006000', 'Malapatan', 'Sarangani', NULL),
    ('1208007000', 'Malungon', 'Sarangani', NULL),
    ('1230800000', 'City of General Santos', 'Region XII (SOCCSKSARGEN)', 'South Cotabato'),
    ('1380100000', 'City of Caloocan', 'National Capital Region (NCR)', NULL),
    ('1380200000', 'City of Las Piñas', 'National Capital Region (NCR)', NULL),
    ('1380300000', 'City of Makati', 'National Capital Region (NCR)', NULL),
    ('1380400000', 'City of Malabon', 'National Capital Region (NCR)', NULL),
    ('1380500000', 'City of Mandaluyong', 'National Capital Region (NCR)', NULL),
    ('1380600000', 'City of Manila', 'National Capital Region (NCR)', NULL),
    ('1380700000', 'City of Marikina', 'National Capital Region (NCR)', NULL),
    ('1380800000', 'City of Muntinlupa', 'National Capital Region (NCR)', NULL),
    ('1380900000', 'City of Navotas', 'National Capital Region (NCR)', NULL),
    ('1381000000', 'City of Parañaque', 'National Capital Region (NCR)', NULL),
    ('1381100000', 'Pasay City', 'National Capital Region (NCR)', NULL),
    ('1381200000', 'City of Pasig', 'National Capital Region (NCR)', NULL),
    ('1381300000', 'Quezon City', 'National Capital Region (NCR)', NULL),
    ('1381400000', 'City of San Juan', 'National Capital Region (NCR)', NULL),
    ('1381500000', 'City of Taguig', 'National Capital Region (NCR)', NULL),
    ('1381600000', 'City of Valenzuela', 'National Capital Region (NCR)', NULL),
    ('1381701000', 'Pateros', 'National Capital Region (NCR)', NULL),
    ('1400101000', 'Bangued', 'Abra', NULL),
    ('1400102000', 'Boliney', 'Abra', NULL),
    ('1400103000', 'Bucay', 'Abra', NULL),
    ('1400104000', 'Bucloc', 'Abra', NULL),
    ('1400105000', 'Daguioman', 'Abra', NULL),
    ('1400106000', 'Danglas', 'Abra', NULL),
    ('1400107000', 'Dolores', 'Abra', NULL),
    ('1400108000', 'La Paz', 'Abra', NULL),
    ('1400109000', 'Lacub', 'Abra', NULL),
    ('1400110000', 'Lagangilang', 'Abra', NULL),
    ('1400111000', 'Lagayan', 'Abra', NULL),
    ('1400112000', 'Langiden', 'Abra', NULL),
    ('1400113000', 'Licuan-Baay', 'Abra', NULL),
    ('1400114000', 'Luba', 'Abra', NULL),
    ('1400115000', 'Malibcong', 'Abra', NULL),
    ('1400116000', 'Manabo', 'Abra', NULL),
    ('1400117000', 'Peñarrubia', 'Abra', NULL),
    ('1400118000', 'Pidigan', 'Abra', NULL),
    ('1400119000', 'Pilar', 'Abra', NULL),
    ('1400120000', 'Sallapadan', 'Abra', NULL),
    ('1400121000', 'San Isidro', 'Abra', NULL),
    ('1400122000', 'San Juan', 'Abra', NULL),
    ('1400123000', 'San Quintin', 'Abra', NULL),
    ('1400124000', 'Tayum', 'Abra', NULL),
    ('1400125000', 'Tineg', 'Abra', NULL),
    ('1400126000', 'Tubo', 'Abra', NULL),
    ('1400127000', 'Villaviciosa', 'Abra', NULL),
    ('1401101000', 'Atok', 'Benguet', NULL),
    ('1401103000', 'Bakun', 'Benguet', NULL),
    ('1401104000', 'Bokod', 'Benguet', NULL),
    ('1401105000', 'Buguias', 'Benguet', NULL),
    ('1401106000', 'Itogon', 'Benguet', NULL),
    ('1401107000', 'Kabayan', 'Benguet', NULL),
    ('1401108000', 'Kapangan', 'Benguet', NULL),
    ('1401109000', 'Kibungan', 'Benguet', NULL),
    ('1401110000', 'La Trinidad', 'Benguet', NULL),
    ('1401111000', 'Mankayan', 'Benguet', NULL),
    ('1401112000', 'Sablan', 'Benguet', NULL),
    ('1401113000', 'Tuba', 'Benguet', NULL),
    ('1401114000', 'Tublay', 'Benguet', NULL),
    ('1402701000', 'Banaue', 'Ifugao', NULL),
    ('1402702000', 'Hungduan', 'Ifugao', NULL),
    ('1402703000', 'Kiangan', 'Ifugao', NULL),
    ('1402704000', 'Lagawe', 'Ifugao', NULL),
    ('1402705000', 'Lamut', 'Ifugao', NULL),
    ('1402706000', 'Mayoyao', 'Ifugao', NULL),
    ('1402707000', 'Alfonso Lista', 'Ifugao', NULL),
    ('1402708000', 'Aguinaldo', 'Ifugao', NULL),
    ('1402709000', 'Hingyon', 'Ifugao', NULL),
    ('1402710000', 'Tinoc', 'Ifugao', NULL),
    ('1402711000', 'Asipulo', 'Ifugao', NULL),
    ('1403201000', 'Balbalan', 'Kalinga', NULL),
    ('1403206000', 'Lubuagan', 'Kalinga', NULL),
    ('1403208000', 'Pasil', 'Kalinga', NULL),
    ('1403209000', 'Pinukpuk', 'Kalinga', NULL),
    ('1403211000', 'Rizal', 'Kalinga', NULL),
    ('1403213000', 'City of Tabuk', 'Kalinga', NULL),
    ('1403214000', 'Tanudan', 'Kalinga', NULL),
    ('1403215000', 'Tinglayan', 'Kalinga', NULL),
    ('1404401000', 'Barlig', 'Mountain Province', NULL),
    ('1404402000', 'Bauko', 'Mountain Province', NULL),
    ('1404403000', 'Besao', 'Mountain Province', NULL),
    ('1404404000', 'Bontoc', 'Mountain Province', NULL),
    ('1404405000', 'Natonin', 'Mountain Province', NULL),
    ('1404406000', 'Paracelis', 'Mountain Province', NULL),
    ('1404407000', 'Sabangan', 'Mountain Province', NULL),
    ('1404408000', 'Sadanga', 'Mountain Province', NULL),
    ('1404409000', 'Sagada', 'Mountain Province', NULL),
    ('1404410000', 'Tadian', 'Mountain Province', NULL),
    ('1408101000', 'Calanasan', 'Apayao', NULL),
    ('1408102000', 'Conner', 'Apayao', NULL),
    ('1408103000', 'Flora', 'Apayao', NULL),
    ('1408104000', 'Kabugao', 'Apayao', NULL),
    ('1408105000', 'Luna', 'Apayao', NULL),
    ('1408106000', 'Pudtol', 'Apayao', NULL),
    ('1408107000', 'Santa Marcela', 'Apayao', NULL),
    ('1430300000', 'City of Baguio', 'Cordillera Administrative Region (CAR)', 'Benguet'),
    ('1600201000', 'Buenavista', 'Agusan del Norte', NULL),
    ('1600203000', 'City of Cabadbaran', 'Agusan del Norte', NULL),
    ('1600204000', 'Carmen', 'Agusan del Norte', NULL),
    ('1600205000', 'Jabonga', 'Agusan del Norte', NULL),
    ('1600206000', 'Kitcharao', 'Agusan del Norte', NULL),
    ('1600207000', 'Las Nieves', 'Agusan del Norte', NULL),
    ('1600208000', 'Magallanes', 'Agusan del Norte', NULL),
    ('1600209000', 'Nasipit', 'Agusan del Norte', NULL),
    ('1600210000', 'Santiago', 'Agusan del Norte', NULL),
    ('1600211000', 'Tubay', 'Agusan del Norte', NULL),
    ('1600212000', 'Remedios T. Romualdez', 'Agusan del Norte', NULL),
    ('1600301000', 'City of Bayugan', 'Agusan del Sur', NULL),
    ('1600302000', 'Bunawan', 'Agusan del Sur', NULL),
    ('1600303000', 'Esperanza', 'Agusan del Sur', NULL),
    ('1600304000', 'La Paz', 'Agusan del Sur', NULL),
    ('1600305000', 'Loreto', 'Agusan del Sur', NULL),
    ('1600306000', 'Prosperidad', 'Agusan del Sur', NULL),
    ('1600307000', 'Rosario', 'Agusan del Sur', NULL),
    ('1600308000', 'San Francisco', 'Agusan del Sur', NULL),
    ('1600309000', 'San Luis', 'Agusan del Sur', NULL),
    ('1600310000', 'Santa Josefa', 'Agusan del Sur', NULL),
    ('1600311000', 'Talacogon', 'Agusan del Sur', NULL),
    ('1600312000', 'Trento', 'Agusan del Sur', NULL),
    ('1600313000', 'Veruela', 'Agusan del Sur', NULL),
    ('1600314000', 'Sibagat', 'Agusan del Sur', NULL),
    ('1606701000', 'Alegria', 'Surigao del Norte', NULL),
    ('1606702000', 'Bacuag', 'Surigao del Norte', NULL),
    ('1606704000', 'Burgos', 'Surigao del Norte', NULL),
    ('1606706000', 'Claver', 'Surigao del Norte', NULL),
    ('1606707000', 'Dapa', 'Surigao del Norte', NULL),
    ('1606708000', 'Del Carmen', 'Surigao del Norte', NULL),
    ('1606710000', 'General Luna', 'Surigao del Norte', NULL),
    ('1606711000', 'Gigaquit', 'Surigao del Norte', NULL),
    ('1606714000', 'Mainit', 'Surigao del Norte', NULL),
    ('1606715000', 'Malimono', 'Surigao del Norte', NULL),
    ('1606716000', 'Pilar', 'Surigao del Norte', NULL),
    ('1606717000', 'Placer', 'Surigao del Norte', NULL),
    ('1606718000', 'San Benito', 'Surigao del Norte', NULL),
    ('1606719000', 'San Francisco', 'Surigao del Norte', NULL),
    ('1606720000', 'San Isidro', 'Surigao del Norte', NULL),
    ('1606721000', 'Santa Monica', 'Surigao del Norte', NULL),
    ('1606722000', 'Sison', 'Surigao del Norte', NULL),
    ('1606723000', 'Socorro', 'Surigao del Norte', NULL),
    ('1606724000', 'City of Surigao', 'Surigao del Norte', NULL),
    ('1606725000', 'Tagana-An', 'Surigao del Norte', NULL),
    ('1606727000', 'Tubod', 'Surigao del Norte', NULL),
    ('1606801000', 'Barobo', 'Surigao del Sur', NULL),
    ('1606802000', 'Bayabas', 'Surigao del Sur', NULL),
    ('1606803000', 'City of Bislig', 'Surigao del Sur', NULL),
    ('1606804000', 'Cagwait', 'Surigao del Sur', NULL),
    ('1606805000', 'Cantilan', 'Surigao del Sur', NULL),
    ('1606806000', 'Carmen', 'Surigao del Sur', NULL),
    ('1606807000', 'Carrascal', 'Surigao del Sur', NULL),
    ('1606808000', 'Cortes', 'Surigao del Sur', NULL),
    ('1606809000', 'Hinatuan', 'Surigao del Sur', NULL),
    ('1606810000', 'Lanuza', 'Surigao del Sur', NULL),
    ('1606811000', 'Lianga', 'Surigao del Sur', NULL),
    ('1606812000', 'Lingig', 'Surigao del Sur', NULL),
    ('1606813000', 'Madrid', 'Surigao del Sur', NULL),
    ('1606814000', 'Marihatag', 'Surigao del Sur', NULL),
    ('1606815000', 'San Agustin', 'Surigao del Sur', NULL),
    ('1606816000', 'San Miguel', 'Surigao del Sur', NULL),
    ('1606817000', 'Tagbina', 'Surigao del Sur', NULL),
    ('1606818000', 'Tago', 'Surigao del Sur', NULL),
    ('1606819000', 'City of Tandag', 'Surigao del Sur', NULL),
    ('1608501000', 'Basilisa', 'Dinagat Islands', NULL),
    ('1608502000', 'Cagdianao', 'Dinagat Islands', NULL),
    ('1608503000', 'Dinagat', 'Dinagat Islands', NULL),
    ('1608504000', 'Libjo', 'Dinagat Islands', NULL),
    ('1608505000', 'Loreto', 'Dinagat Islands', NULL),
    ('1608506000', 'San Jose', 'Dinagat Islands', NULL),
    ('1608507000', 'Tubajon', 'Dinagat Islands', NULL),
    ('1630400000', 'City of Butuan', 'Region XIII (Caraga)', 'Agusan del Norte'),
    ('1704001000', 'Boac', 'Marinduque', NULL),
    ('1704002000', 'Buenavista', 'Marinduque', NULL),
    ('1704003000', 'Gasan', 'Marinduque', NULL),
    ('1704004000', 'Mogpog', 'Marinduque', NULL),
    ('1704005000', 'Santa Cruz', 'Marinduque', NULL),
    ('1704006000', 'Torrijos', 'Marinduque', NULL),
    ('1705101000', 'Abra De Ilog', 'Occidental Mindoro', NULL),
    ('1705102000', 'Calintaan', 'Occidental Mindoro', NULL),
    ('1705103000', 'Looc', 'Occidental Mindoro', NULL),
    ('1705104000', 'Lubang', 'Occidental Mindoro', NULL),
    ('1705105000', 'Magsaysay', 'Occidental Mindoro', NULL),
    ('1705106000', 'Mamburao', 'Occidental Mindoro', NULL),
    ('1705107000', 'Paluan', 'Occidental Mindoro', NULL),
    ('1705108000', 'Rizal', 'Occidental Mindoro', NULL),
    ('1705109000', 'Sablayan', 'Occidental Mindoro', NULL),
    ('1705110000', 'San Jose', 'Occidental Mindoro', NULL),
    ('1705111000', 'Santa Cruz', 'Occidental Mindoro', NULL),
    ('1705201000', 'Baco', 'Oriental Mindoro', NULL),
    ('1705202000', 'Bansud', 'Oriental Mindoro', NULL),
    ('1705203000', 'Bongabong', 'Oriental Mindoro', NULL),
    ('1705204000', 'Bulalacao', 'Oriental Mindoro', NULL),
    ('1705205000', 'City of Calapan', 'Oriental Mindoro', NULL),
    ('1705206000', 'Gloria', 'Oriental Mindoro', NULL),
    ('1705207000', 'Mansalay', 'Oriental Mindoro', NULL),
    ('1705208000', 'Naujan', 'Oriental Mindoro', NULL),
    ('1705209000', 'Pinamalayan', 'Oriental Mindoro', NULL),
    ('1705210000', 'Pola', 'Oriental Mindoro', NULL),
    ('1705211000', 'Puerto Galera', 'Oriental Mindoro', NULL),
    ('1705212000', 'Roxas', 'Oriental Mindoro', NULL),
    ('1705213000', 'San Teodoro', 'Oriental Mindoro', NULL),
    ('1705214000', 'Socorro', 'Oriental Mindoro', NULL),
    ('1705215000', 'Victoria', 'Oriental Mindoro', NULL),
    ('1705301000', 'Aborlan', 'Palawan', NULL),
    ('1705302000', 'Agutaya', 'Palawan', NULL),
    ('1705303000', 'Araceli', 'Palawan', NULL),
    ('1705304000', 'Balabac', 'Palawan', NULL),
    ('1705305000', 'Bataraza', 'Palawan', NULL),
    ('1705306000', 'Brooke''s Point', 'Palawan', NULL),
    ('1705307000', 'Busuanga', 'Palawan', NULL),
    ('1705308000', 'Cagayancillo', 'Palawan', NULL),
    ('1705309000', 'Coron', 'Palawan', NULL),
    ('1705310000', 'Cuyo', 'Palawan', NULL),
    ('1705311000', 'Dumaran', 'Palawan', NULL),
    ('1705312000', 'El Nido', 'Palawan', NULL),
    ('1705313000', 'Linapacan', 'Palawan', NULL),
    ('1705314000', 'Magsaysay', 'Palawan', NULL),
    ('1705315000', 'Narra', 'Palawan', NULL),
    ('1705317000', 'Quezon', 'Palawan', NULL),
    ('1705318000', 'Roxas', 'Palawan', NULL),
    ('1705319000', 'San Vicente', 'Palawan', NULL),
    ('1705320000', 'Taytay', 'Palawan', NULL),
    ('1705321000', 'Kalayaan', 'Palawan', NULL),
    ('1705322000', 'Culion', 'Palawan', NULL),
    ('1705323000', 'Dr. Jose P. Rizal', 'Palawan', NULL),
    ('1705324000', 'Sofronio Española', 'Palawan', NULL),
    ('1705901000', 'Alcantara', 'Romblon', NULL),
    ('1705902000', 'Banton', 'Romblon', NULL),
    ('1705903000', 'Cajidiocan', 'Romblon', NULL),
    ('1705904000', 'Calatrava', 'Romblon', NULL),
    ('1705905000', 'Concepcion', 'Romblon', NULL),
    ('1705906000', 'Corcuera', 'Romblon', NULL),
    ('1705907000', 'Looc', 'Romblon', NULL),
    ('1705908000', 'Magdiwang', 'Romblon', NULL),
    ('1705909000', 'Odiongan', 'Romblon', NULL),
    ('1705910000', 'Romblon', 'Romblon', NULL),
    ('1705911000', 'San Agustin', 'Romblon', NULL),
    ('1705912000', 'San Andres', 'Romblon', NULL),
    ('1705913000', 'San Fernando', 'Romblon', NULL),
    ('1705914000', 'San Jose', 'Romblon', NULL),
    ('1705915000', 'Santa Fe', 'Romblon', NULL),
    ('1705916000', 'Ferrol', 'Romblon', NULL),
    ('1705917000', 'Santa Maria', 'Romblon', NULL),
    ('1731500000', 'City of Puerto Princesa', 'MIMAROPA Region', 'Palawan'),
    ('1804502000', 'City of Bago', 'Negros Occidental', NULL),
    ('1804503000', 'Binalbagan', 'Negros Occidental', NULL),
    ('1804504000', 'City of Cadiz', 'Negros Occidental', NULL),
    ('1804505000', 'Calatrava', 'Negros Occidental', NULL),
    ('1804506000', 'Candoni', 'Negros Occidental', NULL),
    ('1804507000', 'Cauayan', 'Negros Occidental', NULL),
    ('1804508000', 'Enrique B. Magalona', 'Negros Occidental', NULL),
    ('1804509000', 'City of Escalante', 'Negros Occidental', NULL),
    ('1804510000', 'City of Himamaylan', 'Negros Occidental', NULL),
    ('1804511000', 'Hinigaran', 'Negros Occidental', NULL),
    ('1804512000', 'Hinoba-an', 'Negros Occidental', NULL),
    ('1804513000', 'Ilog', 'Negros Occidental', NULL),
    ('1804514000', 'Isabela', 'Negros Occidental', NULL),
    ('1804515000', 'City of Kabankalan', 'Negros Occidental', NULL),
    ('1804516000', 'City of La Carlota', 'Negros Occidental', NULL),
    ('1804517000', 'La Castellana', 'Negros Occidental', NULL),
    ('1804518000', 'Manapla', 'Negros Occidental', NULL),
    ('1804519000', 'Moises Padilla', 'Negros Occidental', NULL),
    ('1804520000', 'Murcia', 'Negros Occidental', NULL),
    ('1804521000', 'Pontevedra', 'Negros Occidental', NULL),
    ('1804522000', 'Pulupandan', 'Negros Occidental', NULL),
    ('1804523000', 'City of Sagay', 'Negros Occidental', NULL),
    ('1804524000', 'City of San Carlos', 'Negros Occidental', NULL),
    ('1804525000', 'San Enrique', 'Negros Occidental', NULL),
    ('1804526000', 'City of Silay', 'Negros Occidental', NULL),
    ('1804527000', 'City of Sipalay', 'Negros Occidental', NULL),
    ('1804528000', 'City of Talisay', 'Negros Occidental', NULL),
    ('1804529000', 'Toboso', 'Negros Occidental', NULL),
    ('1804530000', 'Valladolid', 'Negros Occidental', NULL),
    ('1804531000', 'City of Victorias', 'Negros Occidental', NULL),
    ('1804532000', 'Salvador Benedicto', 'Negros Occidental', NULL),
    ('1804601000', 'Amlan', 'Negros Oriental', NULL),
    ('1804602000', 'Ayungon', 'Negros Oriental', NULL),
    ('1804603000', 'Bacong', 'Negros Oriental', NULL),
    ('1804604000', 'City of Bais', 'Negros Oriental', NULL),
    ('1804605000', 'Basay', 'Negros Oriental', NULL),
    ('1804606000', 'City of Bayawan', 'Negros Oriental', NULL),
    ('1804607000', 'Bindoy', 'Negros Oriental', NULL),
    ('1804608000', 'City of Canlaon', 'Negros Oriental', NULL),
    ('1804609000', 'Dauin', 'Negros Oriental', NULL),
    ('1804610000', 'City of Dumaguete', 'Negros Oriental', NULL),
    ('1804611000', 'City of Guihulngan', 'Negros Oriental', NULL),
    ('1804612000', 'Jimalalud', 'Negros Oriental', NULL),
    ('1804613000', 'La Libertad', 'Negros Oriental', NULL),
    ('1804614000', 'Mabinay', 'Negros Oriental', NULL),
    ('1804615000', 'Manjuyod', 'Negros Oriental', NULL),
    ('1804616000', 'Pamplona', 'Negros Oriental', NULL),
    ('1804617000', 'San Jose', 'Negros Oriental', NULL),
    ('1804618000', 'Santa Catalina', 'Negros Oriental', NULL),
    ('1804619000', 'Siaton', 'Negros Oriental', NULL),
    ('1804620000', 'Sibulan', 'Negros Oriental', NULL),
    ('1804621000', 'City of Tanjay', 'Negros Oriental', NULL),
    ('1804622000', 'Tayasan', 'Negros Oriental', NULL),
    ('1804623000', 'Valencia', 'Negros Oriental', NULL),
    ('1804624000', 'Vallehermoso', 'Negros Oriental', NULL),
    ('1804625000', 'Zamboanguita', 'Negros Oriental', NULL),
    ('1806101000', 'Enrique Villanueva', 'Siquijor', NULL),
    ('1806102000', 'Larena', 'Siquijor', NULL),
    ('1806103000', 'Lazi', 'Siquijor', NULL),
    ('1806104000', 'Maria', 'Siquijor', NULL),
    ('1806105000', 'San Juan', 'Siquijor', NULL),
    ('1806106000', 'Siquijor', 'Siquijor', NULL),
    ('1830200000', 'City of Bacolod', 'Negros Island Region (NIR)', 'Negros Occidental'),
    ('1900702000', 'City of Lamitan', 'Basilan', NULL),
    ('1900703000', 'Lantawan', 'Basilan', NULL),
    ('1900704000', 'Maluso', 'Basilan', NULL),
    ('1900705000', 'Sumisip', 'Basilan', NULL),
    ('1900706000', 'Tipo-Tipo', 'Basilan', NULL),
    ('1900707000', 'Tuburan', 'Basilan', NULL),
    ('1900708000', 'Akbar', 'Basilan', NULL),
    ('1900709000', 'Al-Barka', 'Basilan', NULL),
    ('1900710000', 'Hadji Mohammad Ajul', 'Basilan', NULL),
    ('1900711000', 'Ungkaya Pukan', 'Basilan', NULL),
    ('1900712000', 'Hadji Muhtamad', 'Basilan', NULL),
    ('1900713000', 'Tabuan-Lasa', 'Basilan', NULL),
    ('1903601000', 'Bacolod-Kalawi', 'Lanao del Sur', NULL),
    ('1903602000', 'Balabagan', 'Lanao del Sur', NULL),
    ('1903603000', 'Balindong', 'Lanao del Sur', NULL),
    ('1903604000', 'Bayang', 'Lanao del Sur', NULL),
    ('1903605000', 'Binidayan', 'Lanao del Sur', NULL),
    ('1903606000', 'Bubong', 'Lanao del Sur', NULL),
    ('1903607000', 'Butig', 'Lanao del Sur', NULL),
    ('1903609000', 'Ganassi', 'Lanao del Sur', NULL),
    ('1903610000', 'Kapai', 'Lanao del Sur', NULL),
    ('1903611000', 'Lumba-Bayabao', 'Lanao del Sur', NULL),
    ('1903612000', 'Lumbatan', 'Lanao del Sur', NULL),
    ('1903613000', 'Madalum', 'Lanao del Sur', NULL),
    ('1903614000', 'Madamba', 'Lanao del Sur', NULL),
    ('1903615000', 'Malabang', 'Lanao del Sur', NULL),
    ('1903616000', 'Marantao', 'Lanao del Sur', NULL),
    ('1903617000', 'City of Marawi', 'Lanao del Sur', NULL),
    ('1903618000', 'Masiu', 'Lanao del Sur', NULL),
    ('1903619000', 'Mulondo', 'Lanao del Sur', NULL),
    ('1903620000', 'Pagayawan', 'Lanao del Sur', NULL),
    ('1903621000', 'Piagapo', 'Lanao del Sur', NULL),
    ('1903622000', 'Poona Bayabao', 'Lanao del Sur', NULL),
    ('1903623000', 'Pualas', 'Lanao del Sur', NULL),
    ('1903624000', 'Ditsaan-Ramain', 'Lanao del Sur', NULL),
    ('1903625000', 'Saguiaran', 'Lanao del Sur', NULL),
    ('1903626000', 'Tamparan', 'Lanao del Sur', NULL),
    ('1903627000', 'Taraka', 'Lanao del Sur', NULL),
    ('1903628000', 'Tubaran', 'Lanao del Sur', NULL),
    ('1903629000', 'Tugaya', 'Lanao del Sur', NULL),
    ('1903630000', 'Wao', 'Lanao del Sur', NULL),
    ('1903631000', 'Marogong', 'Lanao del Sur', NULL),
    ('1903632000', 'Calanogas', 'Lanao del Sur', NULL),
    ('1903633000', 'Buadiposo-Buntong', 'Lanao del Sur', NULL),
    ('1903634000', 'Maguing', 'Lanao del Sur', NULL),
    ('1903635000', 'Picong', 'Lanao del Sur', NULL),
    ('1903636000', 'Lumbayanague', 'Lanao del Sur', NULL),
    ('1903637000', 'Amai Manabilang', 'Lanao del Sur', NULL),
    ('1903638000', 'Tagoloan II', 'Lanao del Sur', NULL),
    ('1903639000', 'Kapatagan', 'Lanao del Sur', NULL),
    ('1903640000', 'Sultan Dumalondong', 'Lanao del Sur', NULL),
    ('1903641000', 'Lumbaca-Unayan', 'Lanao del Sur', NULL),
    ('1907001000', 'Panglima Sugala', 'Tawi-Tawi', NULL),
    ('1907002000', 'Bongao', 'Tawi-Tawi', NULL),
    ('1907003000', 'Mapun', 'Tawi-Tawi', NULL),
    ('1907004000', 'Simunul', 'Tawi-Tawi', NULL),
    ('1907005000', 'Sitangkai', 'Tawi-Tawi', NULL),
    ('1907006000', 'South Ubian', 'Tawi-Tawi', NULL),
    ('1907007000', 'Tandubas', 'Tawi-Tawi', NULL),
    ('1907008000', 'Turtle Islands', 'Tawi-Tawi', NULL),
    ('1907009000', 'Languyan', 'Tawi-Tawi', NULL),
    ('1907010000', 'Sapa-Sapa', 'Tawi-Tawi', NULL),
    ('1907011000', 'Sibutu', 'Tawi-Tawi', NULL),
    ('1908701000', 'Barira', 'Maguindanao del Norte', NULL),
    ('1908702000', 'Buldon', 'Maguindanao del Norte', NULL),
    ('1908703000', 'City of Cotabato', 'Maguindanao del Norte', NULL),
    ('1908704000', 'Datu Blah T. Sinsuat', 'Maguindanao del Norte', NULL),
    ('1908705000', 'Datu Odin Sinsuat', 'Maguindanao del Norte', NULL),
    ('1908706000', 'Kabuntalan', 'Maguindanao del Norte', NULL),
    ('1908707000', 'Matanog', 'Maguindanao del Norte', NULL),
    ('1908708000', 'Northern Kabuntalan', 'Maguindanao del Norte', NULL),
    ('1908709000', 'Parang', 'Maguindanao del Norte', NULL),
    ('1908710000', 'Sultan Kudarat', 'Maguindanao del Norte', NULL),
    ('1908711000', 'Sultan Mastura', 'Maguindanao del Norte', NULL),
    ('1908712000', 'Talitay', 'Maguindanao del Norte', NULL),
    ('1908713000', 'Upi', 'Maguindanao del Norte', NULL),
    ('1908801000', 'Ampatuan', 'Maguindanao del Sur', NULL),
    ('1908802000', 'Buluan', 'Maguindanao del Sur', NULL),
    ('1908803000', 'Datu Abdullah Sangki', 'Maguindanao del Sur', NULL),
    ('1908804000', 'Datu Anggal Midtimbang', 'Maguindanao del Sur', NULL),
    ('1908805000', 'Datu Hoffer Ampatuan', 'Maguindanao del Sur', NULL),
    ('1908806000', 'Datu Paglas', 'Maguindanao del Sur', NULL),
    ('1908807000', 'Datu Piang', 'Maguindanao del Sur', NULL),
    ('1908808000', 'Datu Salibo', 'Maguindanao del Sur', NULL),
    ('1908809000', 'Datu Saudi Ampatuan', 'Maguindanao del Sur', NULL),
    ('1908810000', 'Datu Unsay', 'Maguindanao del Sur', NULL),
    ('1908811000', 'Gen. S.K. Pendatun', 'Maguindanao del Sur', NULL),
    ('1908812000', 'Guindulungan', 'Maguindanao del Sur', NULL),
    ('1908813000', 'Mamasapano', 'Maguindanao del Sur', NULL),
    ('1908814000', 'Mangudadatu', 'Maguindanao del Sur', NULL),
    ('1908815000', 'Pagagawan', 'Maguindanao del Sur', NULL),
    ('1908816000', 'Pagalungan', 'Maguindanao del Sur', NULL),
    ('1908817000', 'Paglat', 'Maguindanao del Sur', NULL),
    ('1908818000', 'Pandag', 'Maguindanao del Sur', NULL),
    ('1908819000', 'Rajah Buayan', 'Maguindanao del Sur', NULL),
    ('1908820000', 'Shariff Aguak', 'Maguindanao del Sur', NULL),
    ('1908821000', 'Shariff Saydona Mustapha', 'Maguindanao del Sur', NULL),
    ('1908822000', 'South Upi', 'Maguindanao del Sur', NULL),
    ('1908823000', 'Sultan Sa Barongis', 'Maguindanao del Sur', NULL),
    ('1908824000', 'Talayan', 'Maguindanao del Sur', NULL),
    ('1999901000', 'Kapalawan', 'BARMM (Special Geographic Area)', NULL),
    ('1999902000', 'Old Kaabakan', 'BARMM (Special Geographic Area)', NULL),
    ('1999903000', 'Kadayangan', 'BARMM (Special Geographic Area)', NULL),
    ('1999904000', 'Nabalawag', 'BARMM (Special Geographic Area)', NULL),
    ('1999905000', 'Pahamuddin', 'BARMM (Special Geographic Area)', NULL),
    ('1999906000', 'Malidegao', 'BARMM (Special Geographic Area)', NULL),
    ('1999907000', 'Ligawasan', 'BARMM (Special Geographic Area)', NULL),
    ('1999908000', 'Tugunan', 'BARMM (Special Geographic Area)', NULL);

-- Match existing codes first. Keep any duplicate legacy rows and their references.
UPDATE public.tbllocations l
SET location_code = 'psgc:' || p.code
FROM customer_origin_psgc p
WHERE l.location_code = p.code
  AND NOT EXISTS (
    SELECT 1 FROM public.tbllocations current WHERE current.location_code = 'psgc:' || p.code
  );

-- Reuse uncoded location IDs where the city/municipality and jurisdiction match.
-- The legacy seed called the municipality of Bulacan "Bulakan".
WITH candidates AS (
    SELECT p.code, l.id,
           row_number() OVER (PARTITION BY p.code ORDER BY l.id) AS code_rank,
           count(*) OVER (PARTITION BY l.id) AS candidate_count
    FROM customer_origin_psgc p
    JOIN public.tbllocations l
      ON lower(btrim(l.province)) IN (lower(p.jurisdiction), lower(p.geographic_province))
     AND (
        translate(regexp_replace(lower(btrim(l.city_municipality)), '^city of | city$', '', 'g'),
                  'áéíóúñü', 'aeiounu') =
        translate(regexp_replace(lower(p.name), '^city of | city$', '', 'g'), 'áéíóúñü', 'aeiounu')
        OR (p.code = '0301405000' AND lower(btrim(l.city_municipality)) = 'bulakan')
     )
    WHERE l.location_code IS NULL
      AND NOT EXISTS (
        SELECT 1 FROM public.tbllocations current WHERE current.location_code = 'psgc:' || p.code
      )
)
UPDATE public.tbllocations l
SET location_code = 'psgc:' || candidates.code
FROM candidates
WHERE l.id = candidates.id AND candidates.code_rank = 1 AND candidates.candidate_count = 1;

UPDATE public.tbllocations l
SET city_municipality = p.name, province = p.jurisdiction
FROM customer_origin_psgc p
WHERE l.location_code = 'psgc:' || p.code
  AND (l.city_municipality, l.province) IS DISTINCT FROM (p.name, p.jurisdiction);

INSERT INTO public.tbllocations (city_municipality, province, location_code)
SELECT p.name, p.jurisdiction, 'psgc:' || p.code
FROM customer_origin_psgc p
WHERE NOT EXISTS (
    SELECT 1 FROM public.tbllocations l WHERE l.location_code = 'psgc:' || p.code
)
ORDER BY p.code
ON CONFLICT (location_code) DO NOTHING;

-- Stop offering retired codes and preserve the historical location rows.
UPDATE public.tbllocations l
SET location_code = NULL
WHERE starts_with(l.location_code, 'psgc:')
  AND NOT EXISTS (SELECT 1 FROM customer_origin_psgc p WHERE l.location_code = 'psgc:' || p.code);
-- END CUSTOMER ORIGIN PSGC CATALOG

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

-- Customer notification read receipts use their existing booking and payment events.
CREATE TABLE IF NOT EXISTS public.tblcustomer_notification_reads (
    customer_id bigint NOT NULL REFERENCES public.tblcustomers(id) ON DELETE CASCADE,
    notification_key varchar(64) NOT NULL,
    read_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (customer_id, notification_key)
);

COMMIT;
