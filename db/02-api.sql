-- One call per check. No security definer, no public table access, no dynamic SQL.
begin;
-- Only pointers. Questions and indexes live in the private bucket, never in the grant tables.
create table if not exists rev_lab.releases(
 subject text not null check(subject in ('im','gyn')),
 version text not null check(version ~ '^[a-f0-9]{64}$'),
 active boolean not null default false, available boolean not null default true,
 published timestamptz not null default now(), primary key(subject,version), check(not active or available));
create unique index if not exists review_active_book on rev_lab.releases(subject) where active;
alter table rev_lab.releases enable row level security;
revoke all on rev_lab.releases from public, anon, authenticated;
grant select on rev_lab.releases to service_role;
-- Nullable for old encrypted backups; a first activation consumes the choice even when skipped.
alter table rev_lab.cards add column if not exists activated_once boolean;
-- Admin name request or unfreeze grants one replacement. Missing in old backups = not pending.
alter table rev_lab.cards add column if not exists rename_pending boolean;
create or replace function public.review_lab_api(op text, arg jsonb) returns jsonb
language plpgsql security invoker set search_path=pg_catalog,rev_lab as $body$
declare
 c rev_lab.cards%rowtype; d rev_lab.devices%rowtype; ts timestamptz:=clock_timestamp();
 hit_count int; result jsonb; item jsonb; cid text:=arg->>'id'; sk text:=arg->>'sk'; mk text:=arg->>'mk';
 minute_slot bigint:=floor(extract(epoch from ts)/60); detail text; batch jsonb; book_version text; activation_note text;
begin
 if current_user <> 'service_role' then raise insufficient_privilege; end if;
 if op in ('login','activate') then
   -- Students may share one campus IP. Partition only recognized codes, never arbitrary input.
   -- Keep the same per-IP bucket for all unknown codes and the original admin login limit.
   if op='activate' then
     select * into c from cards where digest=arg->>'digest' for update;
   end if;
   insert into limits as t(k,until_at,n) values (op || ':' || (arg->>'lim') || coalesce(':'||c.id,''),ts+interval '5 min',1)
    on conflict(k) do update set n=case when t.until_at<=ts then 1 else t.n+1 end,
    until_at=case when t.until_at<=ts then ts+interval '5 min' else t.until_at end returning t.n into hit_count;
   if hit_count > (case when op='login' then 12 else 36 end) then return '{"error":"limit"}'; end if;
   if random()<0.06 then delete from limits where until_at<ts; delete from staff where expires<ts; delete from audit where at<ts-interval '90 days'; end if;
   if op='login' then
     if (arg->>'approved') is distinct from 'yes' then return '{"error":"login"}';end if;
     insert into limits(k,until_at,n) values('otp:'||(arg->>'ticket'),ts+interval '10 min',1) on conflict do nothing;
     if not found then return '{"error":"login"}'; end if;
     insert into staff(token,expires) values (sk,ts+interval '2 hours');
     return '{"ok":true}';
   end if;
   -- The card row is already locked above, so concurrent bindings still serialize.
   if c.id is null then return '{"error":"code"}'; end if;
 elsif op in ('check','logout','name') then
   -- A short, signed card hint saves the first lookup, never the revocation/expiry checks.
   if op='check' and arg->>'fast_card' is not null then
     cid:=arg->>'fast_card';
   else
     select card into cid from devices where session_key=sk and mark=mk and session_end>ts;
     if not found then return '{"error":"session"}';end if;
   end if;
   select * into c from cards where id=cid for update;
   if not found then return '{"error":"session"}';end if;
   select * into d from devices where session_key=sk and mark=mk and session_end>clock_timestamp() and card=c.id for update;
   if not found then return '{"error":"session"}';end if;
 else
   if not exists(select 1 from staff where token=sk and expires>ts) then return '{"error":"admin"}';end if;
   if op='probe' then
     return jsonb_build_object('version',(select version from releases where subject=arg->>'subject' and active));
   end if;
   if op='staff_check' then return '{"ok":true}'; end if;
   if op='bye' then delete from staff where token=sk;return '{"ok":true}';end if;
   if op='request_name' then
     if coalesce(jsonb_array_length(arg->'ids'),0) not between 1 and 500 then return '{"error":"input"}'; end if;
     with chosen as (
       select t.id from cards t where t.id in (select jsonb_array_elements_text(arg->'ids'))
       and t.state='active' and (t.until_at is null or t.until_at>ts) and t.rename_pending is not true
       and exists(select from devices v where v.card=t.id) order by t.id for update of t
     ), changed as (
       update cards t set rename_pending=true from chosen q where t.id=q.id returning t.id
     ) insert into audit(card,event) select id,'request_name' from changed;
     get diagnostics hit_count=row_count;
     return jsonb_build_object('changed',hit_count);
   end if;
   if op='issue' then
     batch:=arg->'rows'; if jsonb_array_length(batch) not between 1 and 50 then return '{"error":"count"}';end if;
     insert into cards(id,digest,subject,note,slots,until_at)
        select x.id,x.digest,x.subject,x.note,x.slots,x.until from jsonb_to_recordset(batch) x(id text,digest text,subject text,note text,slots int,until timestamptz);
     insert into audit(event,label) values ('issue',jsonb_array_length(batch)::text);return '{"ok":true}';
   elsif op='list' then
     select jsonb_build_object('total',count(*),'active',count(*) filter(where state='active' and (until_at is null or until_at>ts)),
      'devices',(select count(*) from devices),'hits',coalesce(sum(visits),0), 'usage',(select to_jsonb(u) from usage u where id=1),
      'recent',(select coalesce(jsonb_agg(to_jsonb(a)),'[]') from (select card,event,label,at from audit order by at desc limit 25) a)) into result from cards;
     select coalesce(jsonb_agg(to_jsonb(x)),'[]') into batch from (
       select t.id,t.subject,t.note,t.state,t.slots,t.swaps_left,t.until_at,t.created,t.visits,t.last_seen,t.rename_pending,
         (t.until_at is not null and t.until_at<=ts) as expired,
         (select coalesce(jsonb_agg(jsonb_build_object('id',v.id,'label',v.label,'seen',v.seen,'bound',v.bound) order by v.bound),'[]') from devices v where v.card=t.id) as devices,
         count(*) over() as matches from cards t
         -- One sort key per license, using only browsers still bound. A revisit never moves a row.
         left join (select v.card,max(v.bound) as bound_at from devices v
                    where arg->>'bindingOrder' in ('newest','oldest') group by v.card) b on b.card=t.id
         where strpos(lower(t.id||' '||t.note),lower(coalesce(arg->>'query','')))>0
           and (coalesce(arg->>'bindingOrder','all')='all' or b.bound_at is not null)
         order by case when arg->>'bindingOrder'='newest' then b.bound_at end desc,
                  case when arg->>'bindingOrder'='oldest' then b.bound_at end asc,
                  t.created desc,t.id offset (arg->>'skip')::int limit 30) x;
     return result||jsonb_build_object('rows',batch);
   elsif op='export' then
     select coalesce(jsonb_agg(to_jsonb(x)),'[]') into batch from (select t.id,t.subject,t.note,t.slots,t.swaps_left,t.until_at,t.state,t.visits,t.created,(select count(*) from devices v where v.card=t.id) as bound from cards t order by t.id limit 3001) x;
     if jsonb_array_length(batch)>3000 then return '{"error":"large"}';end if;
     return jsonb_build_object('rows',batch);
   elsif op='backup' then
     if (select count(*) from cards)>750 then return '{"error":"large"}';end if;
     select jsonb_build_object('v',1,'time',ts,'cards',coalesce(jsonb_agg(to_jsonb(t)),'[]'),
       'devices',(select coalesce(jsonb_agg(to_jsonb(v)-'session_key'-'session_end'-'span'-'hits'),'[]') from devices v),
       'events',(select coalesce(jsonb_agg(to_jsonb(a)),'[]') from (select card,event,label,at from audit order by at desc limit 250) a)) into result from cards t;
     return result;
   elsif op='restore' then
     if (arg->'data'->>'v') is distinct from '1' then return '{"error":"backup"}';end if;
     -- Insert only missing licenses. Never overwrite an existing revocation, or resurrect an old session.
     with restored as (insert into cards select * from jsonb_populate_recordset(null::cards,arg->'data'->'cards') on conflict do nothing returning id)
       select coalesce(jsonb_agg(id),'[]') into batch from restored;
     insert into devices(card,mark,id,label,bound,seen) select x.card,x.mark,x.id,x.label,x.bound,x.seen from jsonb_populate_recordset(null::devices,arg->'data'->'devices') x where batch ? x.card;
     insert into audit(card,event,label,at) select x.card,x.event,x.label,x.at from jsonb_to_recordset(arg->'data'->'events') x(card text,event text,label text,at timestamptz) where batch ? x.card;
     insert into audit(event,label) values('restore',jsonb_array_length(batch)::text);
     return jsonb_build_object('restored',jsonb_array_length(batch));
   end if;
   select * into c from cards where id=cid for update;
   if not found then return '{"error":"missing"}';end if;
   if c.state='revoked' then return '{"error":"revoked"}';end if;
   if op='edit' then
     if (arg->>'slots')::int < (select count(*) from devices where card=cid) then return '{"error":"bound"}';end if;
     update cards set subject=arg->>'subject', slots=(arg->>'slots')::int,note=arg->>'note',until_at=(arg->>'until')::timestamptz where id=cid;
   elsif op in ('freeze','unfreeze','revoke') then
     if op='unfreeze' and c.state<>'frozen' then return '{"error":"stale"}';end if;
     update cards set state=case op when 'freeze' then 'frozen' when 'unfreeze' then 'active' else 'revoked' end,
       rename_pending=(op='unfreeze') where id=cid;
     if op<>'unfreeze' then update devices set session_key=null,session_end=null where card=cid;end if;
   elsif op='unbind' then
     if c.swaps_left<1 then return '{"error":"exhausted"}'; end if;
     delete from devices where card=cid and id=(arg->>'device')::uuid returning label into detail;
     if not found then return '{"error":"missing"}';end if;
     update cards set swaps_left=swaps_left-1 where id=cid;
   elsif op='review' then
     detail:=c.swaps_left::text||' → '||(arg->>'allowance');
     update cards set swaps_left=(arg->>'allowance')::int where id=cid;
   elsif op='reset' then
     select count(*) into hit_count from devices where card=cid;
     if hit_count=0 then return '{"error":"missing"}';end if;
     if c.swaps_left<hit_count then return '{"error":"exhausted"}'; end if;
     delete from devices where card=cid;
     update cards set swaps_left=swaps_left-hit_count where id=cid;
     detail:=hit_count::text;
   else return '{"error":"input"}';end if;
   insert into audit(card,event,label) values(cid,op,detail);return '{"ok":true}';
 end if;
   -- 'all' means exactly the original two subjects, never future releases.
   if arg->>'subject' is not null and c.subject<>arg->>'subject'
      and not (c.subject='all' and arg->>'subject' in ('im','gyn')) then return '{"error":"subject"}';end if;
   if op='logout' then update devices set session_key=null,session_end=null where id=d.id;return '{"ok":true}'; end if;
 ts:=clock_timestamp();
 if c.state<>'active' then return jsonb_build_object('error',c.state);end if;
 if c.until_at<=ts then return '{"error":"expired"}';end if;
 -- A live session changes only its own pending name. No binding or session rotation.
 if op='name' then
   if c.rename_pending is not true then return '{"error":"not_pending"}';end if;
   activation_note:=btrim(arg->>'nickname');
   if coalesce(length(activation_note),0) not between 1 and 32 then return '{"error":"rename_required"}';end if;
   update cards set activated_once=true,rename_pending=false,note=activation_note where id=c.id;
   insert into audit(card,event) values(c.id,'named');
   return jsonb_build_object('ok',true,'card',c.id);
 end if;
 if op='check' and c.rename_pending is true and (arg->>'count') is distinct from 'no' then
   return '{"error":"profile_required"}';
 end if;
 if op='activate' then
   select * into d from devices where card=c.id and mark=mk;
   if not found then
     select count(*) into hit_count from devices where card=c.id;
     if hit_count>=c.slots then return '{"error":"full"}';end if;
   end if;
   -- The card is locked. Validate the name before allocating a device or renewing its session.
   if c.rename_pending is true then
     activation_note:=btrim(arg->>'nickname');
     if coalesce(length(activation_note),0) not between 1 and 32 then return '{"error":"rename_required"}';end if;
   end if;
   if d.id is null then
     if c.rename_pending is not true and c.activated_once is not true and hit_count=0 and c.note='' and c.visits=0 and c.last_seen is null
        and length(btrim(arg->>'nickname')) between 1 and 32
        and not exists(select from audit a where a.card=c.id and a.event in ('bind','again','unbind','reset')) then
       activation_note:=btrim(arg->>'nickname');
     end if;
     insert into devices(card,mark,label) values (c.id,mk,arg->>'label') returning * into d;
     insert into audit(card,event,label) values(c.id,'bind',d.label);
   else insert into audit(card,event,label) values(c.id,'again',d.label);end if;
   if c.activated_once is not true or c.rename_pending is true then
     update cards set activated_once=true,rename_pending=false,note=coalesce(activation_note,note) where id=c.id;
   end if;
   update devices set session_key=sk,session_end=ts+interval '365 days',seen=ts where id=d.id;
 else
   if d.span=minute_slot and d.hits>=100 then return '{"error":"limit"}';end if;
   update devices set seen=ts,session_end=ts+interval '365 days',span=minute_slot,hits=case when span=minute_slot then hits+1 else 1 end where id=d.id;
   if arg->>'count'='yes' then update cards set visits=visits+1,last_seen=ts where id=c.id;end if;
 end if;
 if arg->>'subject' is not null then
   select version into book_version from releases where subject=arg->>'subject' and available and
      (case when arg->>'version' is null then active else version=arg->>'version' end);
   if arg->>'version' is not null and book_version is null then return '{"error":"missing"}';end if;
 end if;
 return jsonb_build_object('card',c.id,'version',book_version,'subject',c.subject,'until',c.until_at,'slots',c.slots,'label',d.label);
end;
$body$;
revoke all on function public.review_lab_api(text,jsonb) from public,anon,authenticated;
grant execute on function public.review_lab_api(text,jsonb) to service_role;
notify pgrst,'reload schema';
commit;
