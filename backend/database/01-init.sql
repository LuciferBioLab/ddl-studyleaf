-- Only a fresh dedicated namespace; no changes to existing tables, roles or policies.
begin;
create schema rev_lab;
revoke all on schema rev_lab from public, anon, authenticated;
grant usage on schema rev_lab to service_role;
create table rev_lab.cards(
 id text primary key check(id ~ '^[A-F0-9]{12}$'), digest text unique not null check(digest ~ '^[0-9a-f]{64}$'),
 subject text not null check(subject in ('im','gyn','all')), note text not null default '' check(length(note)<=64),
 slots smallint not null default 3 check(slots between 1 and 3), until_at timestamptz,
 state text not null default 'active' check(state in ('active','frozen','revoked')),
 created timestamptz not null default now(), visits bigint not null default 0, last_seen timestamptz);
create table rev_lab.devices(
 card text references rev_lab.cards on delete cascade, mark text not null check(mark ~ '^[a-f0-9]{64}$'),
 id uuid unique not null default gen_random_uuid(), label text not null check(length(label)<=32),
 bound timestamptz not null default now(), seen timestamptz not null default now(),
 session_key text unique, session_end timestamptz, span bigint, hits int not null default 0,
 primary key(card,mark));
create table rev_lab.staff(token text primary key, expires timestamptz not null);
create table rev_lab.limits(k text primary key,until_at timestamptz not null,n int not null);
create table rev_lab.audit(id bigint generated always as identity primary key, card text, event text not null, label text, at timestamptz not null default now());
create table rev_lab.usage(id int primary key check(id=1), sampled timestamptz not null default now(), data jsonb not null);
create index rev_lab_event_time on rev_lab.audit(at desc);
create index rev_lab_card_time on rev_lab.cards(created desc,id);
alter table rev_lab.cards enable row level security;
alter table rev_lab.devices enable row level security;
alter table rev_lab.staff enable row level security;
alter table rev_lab.limits enable row level security;
alter table rev_lab.audit enable row level security;
alter table rev_lab.usage enable row level security;
revoke all on all tables in schema rev_lab from public,anon,authenticated;
grant select,insert,update,delete on rev_lab.cards,rev_lab.devices,rev_lab.limits,rev_lab.staff to service_role;
grant select,insert,delete on rev_lab.audit to service_role;
grant select on rev_lab.usage to service_role;
grant usage on all sequences in schema rev_lab to service_role;
insert into storage.buckets(id,name,public,created_at,updated_at) values ('review-lab-private','review-lab-private',false,now(),now());
commit;
