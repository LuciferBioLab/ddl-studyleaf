-- Additive admin upgrade. Does not change student authentication, entitlements or current books.
begin;
set local lock_timeout='3s';
alter table rev_lab.cards add column if not exists sealed_code text;
create or replace function public.review_lab_manage(op text, arg jsonb) returns jsonb
language plpgsql security invoker set search_path=pg_catalog,rev_lab as $body$
declare
  data jsonb; result jsonb; n int; k int; mode text:=arg->>'action'; p jsonb:=arg->'patch';
  c rev_lab.cards%rowtype; i jsonb; ts timestamptz:=clock_timestamp(); staff_end timestamptz;
begin
  if current_user <> 'service_role' then raise insufficient_privilege; end if;
  select expires into staff_end from staff where token=arg->>'sk' and expires>ts;
  if not found then return '{"error":"admin"}'; end if;
  if op='list' then
    result:=public.review_lab_api('list',arg);
    return result||jsonb_build_object('staffTtl',greatest(0,floor(extract(epoch from staff_end-clock_timestamp())*1000)));
  elsif op='issue' then
    data:=arg->'rows'; n:=jsonb_array_length(data);
    if n is null or n not between 1 and 50 or exists(select from jsonb_array_elements(data) x where coalesce(x->>'sealed_code','') not like 'RL1.%') then return '{"error":"input"}'; end if;
    -- Reuse the original issuer; both writes are in this one transaction.
    result:=public.review_lab_api('issue',arg);
    if result->>'ok' is distinct from 'true' then return result; end if;
    update cards t set sealed_code=x.sealed_code from jsonb_to_recordset(data) x(id text,digest text,sealed_code text)
      where t.id=x.id and t.digest=x.digest and t.sealed_code is null;
    get diagnostics k=row_count;
    if k<>n then raise exception 'archive count mismatch'; end if;
    return result;
  elsif op='lookup' then
    data:=arg->'digests'; n:=jsonb_array_length(data);
    if n is null or n not between 1 and 100 then return '{"error":"input"}'; end if;
    select coalesce(jsonb_agg(to_jsonb(q) order by q.pos),'[]') into result from (
      select x.seq-1 as pos,t.id,t.subject,t.note,t.state,t.slots,t.swaps_left,t.until_at,t.created,t.visits,t.last_seen,t.rename_pending,
        (t.sealed_code is not null) as saved,(t.until_at is not null and t.until_at<=ts) as expired,
        (select coalesce(jsonb_agg(jsonb_build_object('id',v.id,'label',v.label,'seen',v.seen,'bound',v.bound) order by v.bound),'[]') from devices v where v.card=t.id) as devices
      from jsonb_array_elements_text(data) with ordinality x(digest,seq) join cards t on x.digest=t.digest
    ) q;
    return jsonb_build_object('rows',result);
  elsif op='reveal' then
    data:=arg->'ids'; n:=jsonb_array_length(data);
    if n is null or n not between 1 and 100 then return '{"error":"input"}'; end if;
    select coalesce(jsonb_agg(jsonb_build_object('id',t.id,'digest',t.digest,'box',t.sealed_code) order by x.seq),'[]') into result
      from jsonb_array_elements_text(data) with ordinality x(id,seq) join cards t on x.id=t.id where t.sealed_code is not null;
    return jsonb_build_object('entries',result);
  elsif op is distinct from 'bulk' then return '{"error":"input"}'; end if;
  data:=arg->'targets'; n:=jsonb_array_length(data);
  if n is null or n not between 1 and 100 or mode is null or mode not in ('edit','freeze','unfreeze','revoke','remember')
      or (select count(distinct a->>'id') from jsonb_array_elements(data) a)<>n then return '{"error":"input"}';end if;
  if mode='edit' and (p is null or jsonb_typeof(p)<>'object' or p='{}' or p-array['slots','subject','until','note','swaps_left']<>'{}') then return '{"error":"input"}';end if;
  -- Lock in deterministic order, then validate every row before changing any of them.
  perform t.id from cards t join jsonb_to_recordset(data) x(id text,digest text) on x.id=t.id and x.digest=t.digest order by t.id for update of t;
  get diagnostics k=row_count;
  if k<>n then return '{"error":"stale"}';end if;
  for i in select * from jsonb_array_elements(data) loop
    select * into strict c from cards where id=i->>'id';
    if c.state is distinct from i->>'state' or (mode<>'remember' and c.state='revoked') or
       (mode='freeze' and c.state<>'active') or (mode='unfreeze' and c.state<>'frozen') or
       (mode='remember' and (c.sealed_code is not null or coalesce(i->>'sealed_code','') not like 'RL1.%')) then return '{"error":"stale"}';end if;
    if mode='edit' and p?'slots' and (p->>'slots')::int < (select count(*) from devices where card=c.id) then return '{"error":"bound"}';end if;
  end loop;
  if mode='edit' then
    update cards t set subject=coalesce(p->>'subject',t.subject),note=coalesce(p->>'note',t.note),
      slots=coalesce((p->>'slots')::int,t.slots),swaps_left=coalesce((p->>'swaps_left')::int,t.swaps_left),
      until_at=case when p?'until' then (p->>'until')::timestamptz else t.until_at end
      from jsonb_to_recordset(data) x(id text) where t.id=x.id;
  elsif mode='remember' then
    update cards t set sealed_code=x.sealed_code from jsonb_to_recordset(data) x(id text,sealed_code text) where t.id=x.id;
  else
    update cards t set state=case mode when 'freeze' then 'frozen' when 'unfreeze' then 'active' else 'revoked' end,
      rename_pending=(mode='unfreeze')
      from jsonb_to_recordset(data) x(id text) where t.id=x.id;
    if mode in ('freeze','revoke') then
      update devices v set session_key=null,session_end=null from jsonb_to_recordset(data) x(id text) where v.card=x.id;
    end if;
  end if;
  insert into audit(card,event,label) select x.id,mode,'批量 · '||n::text from jsonb_to_recordset(data) x(id text);
  return jsonb_build_object('ok',true,'changed',n);
end;
$body$;
revoke all on function public.review_lab_manage(text,jsonb) from public,anon,authenticated;
grant execute on function public.review_lab_manage(text,jsonb) to service_role;
notify pgrst,'reload schema';
commit;
