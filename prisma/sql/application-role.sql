-- Apply as the migration owner after provisioning the dedicated angeland_app LOGIN role through SQL.
BEGIN;

DO $$
DECLARE
    app oid;
    routine regprocedure;
BEGIN
    SELECT oid INTO app FROM pg_roles WHERE rolname = 'angeland_app' AND rolcanlogin
        AND NOT (rolsuper OR rolcreaterole OR rolcreatedb OR rolreplication OR rolbypassrls OR rolinherit);
    IF app IS NULL OR EXISTS (SELECT 1 FROM pg_auth_members WHERE member = app)
        OR EXISTS (SELECT 1 FROM pg_shdepend WHERE refclassid = 'pg_authid'::regclass AND refobjid = app AND deptype = 'o') THEN
        RAISE EXCEPTION 'angeland_app must be an unprivileged login with no memberships or ownership';
    END IF;

    -- PUBLIC normally permits temporary tables, even to a login with no direct grants.
    EXECUTE format('REVOKE CREATE, TEMPORARY ON DATABASE %I FROM PUBLIC', current_database());
    EXECUTE format('GRANT CONNECT ON DATABASE %I TO angeland_app', current_database());

    -- These are application routines. Leave PostgreSQL and extension routines alone.
    FOR routine IN SELECT oid::regprocedure FROM pg_proc
        WHERE pronamespace = 'public'::regnamespace AND starts_with(proname, 'angeland_')
    LOOP
        EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC', routine);
    END LOOP;
END $$;

REVOKE CREATE ON SCHEMA public FROM PUBLIC;
GRANT USAGE ON SCHEMA public TO angeland_app;
ALTER DEFAULT PRIVILEGES REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;

GRANT SELECT ON
    public.tblaudit_logs, public.tblauth_accounts, public.tblcustomer_auth_challenges,
    public.tblcustomer_auth_limits, public.tblcustomers, public.tblfacilities, public.tblfacility_conditions,
    public.tblfacility_rates, public.tbllocations, public.tblmedia_assets, public.tblmedia_placements,
    public.tblpublic_media_objects, public.tblpayment_proofs, public.tblpayments,
    public.tblreservation_change_requests, public.tblreservation_extensions, public.tblreservation_items,
    public.tblreservation_status_history, public.tblreservations, public.tblresort_settings,
    public.tblroles, public.tblstaff_profiles, public.tblstaff_roles, public.tbltourist_categories,
    public.tbluser_sessions, public.tblusers, public.tbladmin_notifications, public.tbladmin_notification_reads,
    public.tblcustomer_notification_reads, public.v_angeland_public_media
TO angeland_app;

GRANT INSERT ON
    public.tblaudit_logs, public.tblauth_accounts, public.tblcustomer_auth_challenges,
    public.tblcustomer_auth_limits, public.tblcustomers, public.tblfacilities, public.tblfacility_conditions,
    public.tblfacility_rates, public.tblmedia_assets, public.tblmedia_placements, public.tblpublic_media_objects,
    public.tblpayment_proofs, public.tblpayments, public.tblreservation_change_requests,
    public.tblreservation_extensions, public.tblreservation_items, public.tblreservation_status_history,
    public.tblreservations, public.tblresort_settings, public.tblroles, public.tblstaff_profiles, public.tblstaff_roles,
    public.tbluser_sessions, public.tblusers, public.tbladmin_notifications, public.tbladmin_notification_reads,
    public.tblcustomer_notification_reads
TO angeland_app;

GRANT DELETE ON public.tblcustomer_auth_challenges, public.tblcustomer_auth_limits,
    public.tblfacility_conditions, public.tblstaff_roles, public.tbluser_sessions TO angeland_app;

GRANT UPDATE (email, display_name, account_status, updated_at) ON public.tblusers TO angeland_app;
GRANT UPDATE (password_hash) ON public.tblauth_accounts TO angeland_app;
-- PostgreSQL requires UPDATE on one column for the session row lock in Google handoff.
GRANT UPDATE (expires_at) ON public.tbluser_sessions TO angeland_app;
GRANT UPDATE (code_hash, expires_at, attempts, verified_at) ON public.tblcustomer_auth_challenges TO angeland_app;
GRANT UPDATE (attempts, expires_at) ON public.tblcustomer_auth_limits TO angeland_app;
GRANT UPDATE (first_name, middle_name, last_name, suffix, contact_number, date_of_birth, origin_location_id, updated_at)
    ON public.tblcustomers TO angeland_app;
GRANT UPDATE (first_name, middle_name, last_name, suffix, contact_number, staff_status, must_change_password, temporary_password_expires_at)
    ON public.tblstaff_profiles TO angeland_app;
GRANT UPDATE (role_id, assigned_at, assigned_by) ON public.tblstaff_roles TO angeland_app;
GRANT UPDATE (role_name, description, permissions) ON public.tblroles TO angeland_app;
GRANT UPDATE (name, description, minimum_capacity, capacity, operational_status, facility_type, inclusions, resort_access, updated_at)
    ON public.tblfacilities TO angeland_app;
GRANT UPDATE (effective_to) ON public.tblfacility_rates TO angeland_app;
GRANT UPDATE (facility_id, starts_on, ends_on, advisory, restrict_booking) ON public.tblfacility_conditions TO angeland_app;
GRANT UPDATE (public_name, public_description, public_address, contact_phone, contact_email, booking_policy_text, website_copy, updated_by, updated_at)
    ON public.tblresort_settings TO angeland_app;
GRANT UPDATE (published_asset_id, published_alt_text, display_order, facility_cover, updated_at, updated_by)
    ON public.tblmedia_placements TO angeland_app;
GRANT UPDATE (reservation_status, booked_start_at, booked_end_at, guest_count, confirmed_at, checked_in_at,
    cancelled_at, cancellation_reason, schedule_revision, updated_at) ON public.tblreservations TO angeland_app;
GRANT UPDATE (facility_id, unit_rate_at_booking, rate_unit, blocking_period) ON public.tblreservation_items TO angeland_app;
GRANT UPDATE (request_status, requested_start_at, requested_end_at, requested_guest_count, requested_facility_id, replaced_item_id,
    request_reason, revision, reviewed_at, reviewed_by, review_reason) ON public.tblreservation_change_requests TO angeland_app;
GRANT UPDATE (extension_status, requested_end_at, additional_hours, extension_amount, request_reason, revision, approved_at)
    ON public.tblreservation_extensions TO angeland_app;
GRANT UPDATE (amount, payment_type, payment_status, provider_checkout_id, reference_number,
    payment_date, verified_at, verified_by, rejection_reason) ON public.tblpayments TO angeland_app;

GRANT USAGE ON SEQUENCE
    public.tblaudit_logs_id_seq, public.tblauth_accounts_id_seq, public.tblcustomers_id_seq,
    public.tblfacilities_id_seq, public.tblfacility_conditions_id_seq, public.tblfacility_rates_id_seq,
    public.tblmedia_assets_id_seq, public.tblmedia_placements_id_seq, public.tblpayments_id_seq,
    public.tblreservation_change_requests_id_seq, public.tblreservation_extensions_id_seq,
    public.tblreservation_items_id_seq, public.tblreservation_status_history_id_seq,
    public.tblreservations_id_seq, public.tblroles_id_seq, public.tblstaff_profiles_id_seq,
    public.tblstaff_roles_id_seq, public.tbluser_sessions_id_seq, public.tblusers_id_seq, public.tbladmin_notifications_id_seq
TO angeland_app;

GRANT EXECUTE ON FUNCTION
    public.angeland_require_admin(bigint), public.angeland_require_permission(bigint, text),
    public.angeland_audit_actor_role(bigint), public.angeland_blocking_period(text, timestamptz, timestamptz),
    public.angeland_review_reservation_extension(bigint, bigint, varchar, text),
    public.angeland_review_reservation_request(bigint, bigint, varchar, text),
    public.angeland_submit_reservation_request(bigint, bigint, varchar, timestamptz, timestamptz, integer, text)
TO angeland_app;

DO $$
BEGIN
    IF has_database_privilege('angeland_app', current_database(), 'CREATE,TEMPORARY') OR EXISTS (
        SELECT 1 FROM pg_namespace WHERE has_schema_privilege('angeland_app', oid, 'CREATE')
    ) THEN
        RAISE EXCEPTION 'angeland_app has an effective object creation grant';
    END IF;

    -- Fail closed on extra PUBLIC table/column grants or callable privileged routines in app schemas.
    IF EXISTS (
        SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
        CROSS JOIN LATERAL aclexplode(c.relacl) a
        WHERE n.nspname NOT LIKE 'pg_%' AND n.nspname <> 'information_schema'
            AND has_schema_privilege('angeland_app', n.oid, 'USAGE') AND a.grantee = 0
    ) OR EXISTS (
        SELECT 1 FROM pg_attribute c JOIN pg_class t ON t.oid = c.attrelid JOIN pg_namespace n ON n.oid = t.relnamespace
        CROSS JOIN LATERAL aclexplode(c.attacl) a
        WHERE n.nspname NOT LIKE 'pg_%' AND n.nspname <> 'information_schema'
            AND has_schema_privilege('angeland_app', n.oid, 'USAGE') AND a.grantee = 0
    ) OR EXISTS (
        SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
        WHERE n.nspname NOT LIKE 'pg_%' AND n.nspname <> 'information_schema' AND p.prosecdef
            AND has_schema_privilege('angeland_app', n.oid, 'USAGE') AND has_function_privilege('angeland_app', p.oid, 'EXECUTE')
    ) THEN
        RAISE EXCEPTION 'Review inherited PUBLIC grants or callable security-definer routines before using angeland_app';
    END IF;
END $$;

COMMIT;
