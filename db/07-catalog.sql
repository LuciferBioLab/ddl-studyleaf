-- Subject registration is a local maintenance operation, never a public RPC.
begin;
set local lock_timeout='3s';
create table if not exists rev_lab.subject_catalog(
 code text primary key check(code in ('im','gyn','gyn2','all') or code ~ '^d[a-f0-9]{12}$'),
 name text unique not null check(name ~ '^[一-鿿A-Za-z][一-鿿A-Za-z0-9]{0,20}$' and name<>'全部科目')
);
alter table rev_lab.subject_catalog enable row level security;
revoke all on rev_lab.subject_catalog from public,anon,authenticated,service_role;
grant select on rev_lab.subject_catalog to service_role;
insert into rev_lab.subject_catalog(code,name) values ('im','内科学'),('gyn','妇产科学'),('gyn2','妇科2'),('all','原双科') on conflict(code) do nothing;
alter table rev_lab.cards drop constraint cards_subject_check,
 add constraint cards_subject_check foreign key(subject) references rev_lab.subject_catalog(code);
alter table rev_lab.releases drop constraint releases_subject_check,
 add constraint releases_subject_check foreign key(subject) references rev_lab.subject_catalog(code);
alter table rev_lab.releases drop constraint if exists releases_one_subject,
 add constraint releases_one_subject check(subject<>'all');
alter table rev_lab.assistants drop constraint assistants_subjects_check,
 add constraint assistants_subjects_check check(cardinality(subjects) between 1 and 100 and not ('all'=any(subjects)));
-- Amend only the staff scope predicate in the reviewed routine. No request data is used as SQL.
do $upgrade$
declare
 f regprocedure:='public.review_lab_assist(text,jsonb)'::regprocedure;
 old_rule text:=$old$cardinality(scopes) not between 1 and 3 or not (scopes <@ array['im','gyn','gyn2'])$old$;
 new_rule text:=$new$cardinality(scopes) not between 1 and 100 or not (scopes <@ array(select code from subject_catalog where code<>'all'))$new$;
 ddl text:=pg_get_functiondef(f);
begin
 if position(new_rule in ddl)=0 then
  if position(old_rule in ddl)=0 or (select md5(replace(prosrc,chr(13),'')) from pg_proc where oid=f)<>'0f0f631be3f8419cd6fd4ea589c03483'
  then raise exception 'Unexpected assistant version'; end if;
  execute replace(ddl,old_rule,new_rule);
 end if;
 if position('c.subject=''all'' and arg->>''subject'' in (''im'',''gyn'')' in
    (select prosrc from pg_proc where oid='public.review_lab_api(text,jsonb)'::regprocedure))=0
 then raise exception 'Legacy dual grants not isolated';end if;
end; $upgrade$;
create or replace function public.review_lab_catalog(op text,arg jsonb) returns jsonb
language plpgsql security invoker set search_path=pg_catalog,rev_lab as $body$
begin
 if current_user<>'service_role' or op is distinct from 'catalog' then raise insufficient_privilege;end if;
 return jsonb_build_object('subjects',(select coalesce(jsonb_object_agg(code,name),'{}'::jsonb) from subject_catalog where code ~ '^d[a-f0-9]{12}$'));
end;
$body$;
revoke all on function public.review_lab_catalog(text,jsonb) from public,anon,authenticated;
grant execute on function public.review_lab_catalog(text,jsonb) to service_role;
notify pgrst,'reload schema';
commit;
