-- A card keeps its existing wire/backup field. Its concrete book IDs are FK-checked individually.
-- No changes to grants, bound devices, sessions, subject_catalog or book versions.
begin;
set local lock_timeout='3s';
lock table rev_lab.cards in share row exclusive mode;
create table rev_lab.card_subjects(
 card text not null references rev_lab.cards(id) on delete cascade,
 subject text not null references rev_lab.subject_catalog(code) check(subject<>'all'),
 primary key(card,subject)
);
alter table rev_lab.card_subjects enable row level security;
revoke all on rev_lab.card_subjects from public,anon,authenticated,service_role;
grant select,insert,delete on rev_lab.card_subjects to service_role;
-- Trigger covers issuance, single and bulk edits, assistant issuance and encrypted restore alike.
create function rev_lab.sync_card_subjects() returns trigger
language plpgsql security invoker set search_path=pg_catalog,rev_lab as $sync$
declare
 members text[]:=case when new.subject='all' then array['im','gyn'] else string_to_array(new.subject,'+') end;
begin
 if cardinality(members) not between 1 and 100 then raise check_violation;end if;
 if tg_op='UPDATE' then
   if new.subject=old.subject then return new;end if;
   delete from card_subjects where card=new.id;
 end if;
 insert into card_subjects(card,subject) select new.id,unnest(members);
 return new;
end;
$sync$;
revoke all on function rev_lab.sync_card_subjects() from public,anon,authenticated;
grant execute on function rev_lab.sync_card_subjects() to service_role;
create trigger sync_card_subjects after insert or update of subject on rev_lab.cards
 for each row execute function rev_lab.sync_card_subjects();
insert into rev_lab.card_subjects(card,subject)
 select id,unnest(case when subject='all' then array['im','gyn'] else array[subject] end) from rev_lab.cards;
alter table rev_lab.cards drop constraint cards_subject_check,
 add constraint cards_subject_check check(length(subject) between 1 and 1399);
-- Only change the existing membership guard, before any browser can be bound.
do $upgrade$
declare
 f regprocedure:='public.review_lab_api(text,jsonb)'::regprocedure;
 ddl text:=pg_get_functiondef(f);
 old_rule text:=$old$and not (c.subject='all' and arg->>'subject' in ('im','gyn'))$old$;
 new_rule text:=$new$and not (c.subject='all' and arg->>'subject' in ('im','gyn'))
      and not (strpos(c.subject,'+')>0 and exists(select from card_subjects cs where cs.card=c.id and cs.subject=arg->>'subject'))$new$;
begin
 if position(old_rule in ddl)=0 or (select md5(replace(prosrc,chr(13),'')) from pg_proc where oid=f) not in ('57cf3d7692bac6eff2ceb0d42f03eb6d','fe4042d03577198e4edd289d09b2f865')
 then raise exception 'Unexpected grant routine version';end if;
 execute replace(ddl,old_rule,new_rule);
end; $upgrade$;
commit;
