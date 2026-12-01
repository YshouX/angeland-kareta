BEGIN;

-- A reception guest can have a customer record without a sign-in account.
-- The unique key and foreign key continue to protect linked accounts.
ALTER TABLE public.tblcustomers ALTER COLUMN user_id DROP NOT NULL;

INSERT INTO public.tbltourist_categories (category_name)
VALUES ('Walk-in visitor')
ON CONFLICT (category_name) DO NOTHING;

COMMIT;
