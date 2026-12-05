BEGIN;

ALTER TABLE public.tblcustomer_auth_challenges
  DROP CONSTRAINT tblcustomer_auth_challenges_pkey,
  ADD CONSTRAINT tblcustomer_auth_challenges_pkey PRIMARY KEY (purpose, email, browser_hash);

COMMIT;
