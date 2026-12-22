-- Run after 05-assist. The maintenance tool injects ONLY the two reviewed function
-- definitions from 02-api and 05-assist when upgrading an existing deployment.
-- A clean install already has the updated routines. Do not widen the checks first.
begin;
set local lock_timeout='3s';
-- refresh-reviewed-routines
do $verify$
begin
 if position('c.subject=''all'' and arg->>''subject'' in (''im'',''gyn'')' in
    (select prosrc from pg_proc where oid='public.review_lab_api(text,jsonb)'::regprocedure))=0
 or position('scopes <@ array[''im'',''gyn'',''gyn2'']' in
    (select prosrc from pg_proc where oid='public.review_lab_assist(text,jsonb)'::regprocedure))=0
 then raise exception 'Apply 06-gyn2 via tools/database.py: subject isolation not installed';end if;
end; $verify$;
alter table rev_lab.cards drop constraint cards_subject_check,
  add constraint cards_subject_check check(subject in ('im','gyn','gyn2','all'));
alter table rev_lab.releases drop constraint releases_subject_check,
  add constraint releases_subject_check check(subject in ('im','gyn','gyn2'));
alter table rev_lab.assistants drop constraint assistants_subjects_check,
  add constraint assistants_subjects_check check(cardinality(subjects) between 1 and 3 and subjects <@ array['im','gyn','gyn2']);
notify pgrst,'reload schema';
commit;
