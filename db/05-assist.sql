-- Additive upgrade. Requires the existing 04-admin schema. Never recreates the namespace.
begin;
set local lock_timeout='3s';
create table if not exists rev_lab.assistants(
 id uuid primary key default gen_random_uuid(), name text not null unique check(length(name) between 1 and 24),
 login_hash text unique check(login_hash ~ '^[0-9a-f]{64}$'),
 subjects text[] not null check(cardinality(subjects) between 1 and 2 and subjects <@ array['im','gyn']),
 rights text[] not null check(rights <@ array['issue','reveal','freeze','unbind','extend']),
 quota int not null check(quota between 0 and 500), issued int not null default 0 check(issued>=0),
 expires timestamptz not null, enabled boolean not null default true, revision int not null default 1,
 check(enabled=(login_hash is not null)), check(('issue'=any(rights))=(quota>0)));
-- No consultant session can be used by the original staff RPCs, including on application rollback.
create table if not exists rev_lab.assist_sessions(
 token text primary key check(token ~ '^[0-9a-f]{64}$'), member uuid references rev_lab.assistants(id) not null,
 expires timestamptz not null);
create index if not exists assist_member on rev_lab.assist_sessions(member);
create table if not exists rev_lab.assist_log(
 seq bigint generated always as identity primary key, member uuid not null references rev_lab.assistants(id),
 action text not null, card text, at timestamptz not null default clock_timestamp());
alter table rev_lab.assistants enable row level security;
alter table rev_lab.assist_sessions enable row level security;
alter table rev_lab.assist_log enable row level security;
revoke all on rev_lab.assistants,rev_lab.assist_sessions,rev_lab.assist_log from public,anon,authenticated;
grant select,insert,update on rev_lab.assistants to service_role;
grant select,insert,delete on rev_lab.assist_sessions to service_role;
grant select,insert on rev_lab.assist_log to service_role;
grant usage on sequence rev_lab.assist_log_seq_seq to service_role;

create or replace function public.review_lab_assist(op text, arg jsonb) returns jsonb
language plpgsql security invoker set search_path=pg_catalog,rev_lab as $body$
declare
 a assistants%rowtype; c cards%rowtype; sk text:=arg->>'sk'; end_at timestamptz; ts timestamptz:=clock_timestamp();
 perms text[]; scopes text[]; cap int; stamp timestamptz; n int; credit int; r jsonb; ev jsonb; item jsonb; device_list jsonb;
 action text; actor uuid; cid text; gate text;
begin
 if current_user <> 'service_role' then raise insufficient_privilege; end if;
 if op in ('team_list','team_create','team_update','team_disable','team_rotate') then
   if not exists(select from staff where token=sk and expires>ts) then return '{"error":"admin"}'; end if;
   if op='team_list' then
     select coalesce(jsonb_agg(to_jsonb(t) order by t.enabled desc,t.name),'[]') into r from (
       select m.name,m.id,m.subjects,m.rights,m.quota,m.issued,m.expires,m.enabled,m.revision from assistants m
     ) t;
     select coalesce(jsonb_agg(to_jsonb(t)-'seq' order by t.seq desc),'[]') into ev from (
       select l.seq,l.at,l.action,l.card,m.name from assist_log l join assistants m on m.id=l.member order by l.seq desc limit 60
     ) t;
     return jsonb_build_object('members',r,'events',ev,'ttl',(select floor(extract(epoch from (expires-ts))*1000) from staff where token=sk));
   end if;
   if op in ('team_create','team_update') then
     scopes:=array(select jsonb_array_elements_text(arg->'subjects'));
     perms:=array(select jsonb_array_elements_text(arg->'rights'));
     stamp:=(arg->>'expires')::timestamptz; cap:=(arg->>'quota')::int;
     if stamp is null or stamp<=ts or stamp>ts+interval '366 days' or cap is null or cap not between 0 and 500
        or cardinality(scopes) not between 1 and 3 or not (scopes <@ array['im','gyn','gyn2'])
        or not (perms <@ array['issue','reveal','freeze','unbind','extend']) or ('issue'=any(perms))<>(cap>0)
        then return '{"error":"input"}';end if;
   end if;
   if op='team_create' then
     insert into assistants(name,login_hash,subjects,rights,quota,expires)
       values(arg->>'name',arg->>'proof',scopes,perms,cap,stamp) on conflict do nothing returning * into a;
     if not found then return '{"error":"duplicate"}';end if;
   else
     select * into a from assistants where id=(arg->>'id')::uuid for update;
     if not found or a.revision is distinct from (arg->>'revision')::int then return '{"error":"stale"}';end if;
     if op='team_update' then
       if cap>0 and cap<a.issued then return '{"error":"quota"}';end if;
       -- Extending an expired assignment must not silently reactivate the old login code.
       if a.expires<=clock_timestamp() then a.enabled:=false;a.login_hash:=null;end if;
       update assistants set subjects=scopes,rights=perms,quota=cap,expires=stamp,revision=revision+1,
         enabled=a.enabled,login_hash=a.login_hash where id=a.id returning * into a;
     elsif op='team_disable' then
       update assistants set enabled=false,login_hash=null,revision=revision+1 where id=a.id returning * into a;
     else
       if a.expires<=clock_timestamp() then return '{"error":"renew"}';end if;
       update assistants set enabled=true,login_hash=arg->>'proof',revision=revision+1 where id=a.id returning * into a;
     end if;
     delete from assist_sessions where member=a.id;
   end if;
   insert into assist_log(member,action) values(a.id,substr(op,6));
   return jsonb_build_object('member',jsonb_build_object('id',a.id,'name',a.name,'subjects',a.subjects,'rights',a.rights,
           'issued',a.issued,'quota',a.quota,'enabled',a.enabled,'expires',a.expires,'revision',a.revision));
 end if;
 if op='assist_login' then
   gate:='assist:'||(arg->>'lim');
   insert into limits as t(k,until_at,n) values(gate,ts+interval '5 min',1)
    on conflict(k) do update set n=case when t.until_at<=ts then 1 else t.n+1 end,
    until_at=case when t.until_at<=ts then ts+interval '5 min' else t.until_at end returning t.n into n;
   if n>16 then return '{"error":"limit"}';end if;
   select * into a from assistants where name=arg->>'name' and login_hash=arg->>'proof' for update;
   if not found or not a.enabled or a.expires<=clock_timestamp() then return '{"error":"assist_login"}';end if;
   delete from assist_sessions where expires<=ts;
   end_at:=least(a.expires,ts+interval '2 hours');
   insert into assist_sessions(token,member,expires) values(sk,a.id,end_at);
   insert into assist_log(member,action) values(a.id,'login');
 else
   if op='assist_bye' then delete from assist_sessions where token=sk; return '{"ok":true}'; end if;
   -- Lock the member first, then re-read the session. A concurrent disable, scope change or
   -- credential reset invalidates every previous session before the next action can proceed.
   select s.member into actor from assist_sessions s where s.token=sk;
   if actor is null then return '{"error":"assist"}';end if;
   select * into a from assistants where id=actor for update;
   select s.expires into end_at from assist_sessions s where token=sk and s.member=actor;
   ts:=clock_timestamp();
   if not found or a.enabled is not true or a.expires<=ts or end_at<=ts then return '{"error":"assist"}';end if;
 end if;
 if op in ('assist_login','assist_me') then
   return jsonb_build_object('name',a.name,'subjects',a.subjects,'rights',a.rights,'quota',a.quota,'issued',a.issued,
     'expires',a.expires,'ttl',greatest(0,floor(extract(epoch from least(end_at,a.expires)-clock_timestamp())*1000)));
 end if;
 if op is null or op not in ('assist_find','assist_issue','assist_reveal','assist_unbind','assist_reset','assist_extend','assist_freeze','assist_unfreeze') then return '{"error":"denied"}';end if;
 action:=substr(op,8);
 if action<>'find' and not (case action when 'reset' then 'unbind' when 'unfreeze' then 'freeze' else action end = any(a.rights)) then return '{"error":"denied"}';end if;
 if action='issue' then
   item:=arg->'row';stamp:=(item->>'until')::timestamptz;
   if a.issued>=a.quota or (item->>'subject'=any(a.subjects)) is not true or stamp is null or stamp<=ts or stamp>a.expires
     or coalesce(item->>'sealed_code','') not like 'RL1.%' then return '{"error":"denied"}';end if;
   insert into cards(id,digest,subject,slots,until_at,sealed_code) values(item->>'id',item->>'digest',item->>'subject',3,stamp,item->>'sealed_code') returning id into cid;
   update assistants set issued=issued+1 where id=a.id;
   r:='{"ok":true}';
 else
   if action='find' then
     select * into c from cards t where t.subject=any(a.subjects) and (t.id=arg->>'id' or t.digest=arg->>'digest');
   else
     select * into c from cards t where t.id=arg->>'id' and t.subject=any(a.subjects) for update;
   end if;
   if not found then return '{"error":"missing"}';end if;
   cid:=c.id;
   if action='find' then
     if 'unbind'=any(a.rights) then
       select coalesce(jsonb_agg(jsonb_build_object('id',v.id,'label',v.label,'bound',v.bound) order by v.bound),'[]') into device_list from devices v where v.card=cid;
     end if;
     r:=jsonb_strip_nulls(jsonb_build_object('id',cid,'subject',c.subject,'state',c.state,'slots',c.slots,'swaps_left',c.swaps_left,
         'until_at',c.until_at,'bound',(select count(*) from devices where card=cid),'devices',device_list,'saved',c.sealed_code is not null));
   elsif c.state='revoked' then return '{"error":"revoked"}';
   elsif action='reveal' then
     if c.sealed_code is null then return '{"error":"missing"}';end if;
     r:=jsonb_build_object('entries',jsonb_build_array(jsonb_build_object('id',cid,'digest',c.digest,'box',c.sealed_code)));
   elsif action='extend' then
     stamp:=(arg->>'until')::timestamptz;
     if stamp is null or stamp<=greatest(ts,c.until_at) or stamp>a.expires or c.until_at is null then return '{"error":"denied"}';end if;
     update cards set until_at=stamp where id=cid;
   elsif action in ('freeze','unfreeze') then
     if (action='freeze' and c.state<>'active') or (action='unfreeze' and c.state<>'frozen') then return '{"error":"stale"}';end if;
     update cards set state=case action when 'freeze' then 'frozen' else 'active' end,rename_pending=(action='unfreeze') where id=cid;
     if action='freeze' then update devices set session_key=null,session_end=null where card=cid;end if;
   elsif action in ('reset','unbind') then
     if action='unbind' then credit:=1; else select count(*) into credit from devices where card=cid;end if;
     if credit<1 then return '{"error":"missing"}';end if;
     if c.swaps_left<credit then return '{"error":"exhausted"}';end if;
     delete from devices where card=cid and (action='reset' or id=(arg->>'device')::uuid);
     if not found then return '{"error":"missing"}';end if;
     update cards set swaps_left=swaps_left-credit where id=cid;
   else return '{"error":"denied"}';end if;
 end if;
 insert into assist_log(member,action,card) values(a.id,action,cid);
 if action not in ('find','reveal') then insert into audit(card,event,label) values(cid,action,'协管 · '||a.name);end if;
 return coalesce(r,'{"ok":true}'::jsonb);
end;
$body$;
revoke all on function public.review_lab_assist(text,jsonb) from public,anon,authenticated;
grant execute on function public.review_lab_assist(text,jsonb) to service_role;
notify pgrst,'reload schema';
commit;
