-- Administrator-only replacement credits. Lock the upper limit independently of application code.
begin;
alter table rev_lab.cards add column if not exists swaps_left smallint not null default 2;
alter table rev_lab.cards drop constraint if exists cards_swaps_left_check,drop constraint if exists cards_slots_check;
alter table rev_lab.cards add constraint cards_swaps_left_check check(swaps_left between 0 and 99), add constraint cards_slots_check check(slots between 1 and 3);
commit;
