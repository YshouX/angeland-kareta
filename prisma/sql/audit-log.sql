BEGIN;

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

COMMIT;
