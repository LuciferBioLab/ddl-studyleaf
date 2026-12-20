-- Apply after 01b-swaps. Change only the upper bound; do not rewrite existing grants.
begin;
set local lock_timeout = '2s';
alter table rev_lab.cards
  drop constraint cards_slots_check,
  add constraint cards_slots_check check (slots between 1 and 99);
commit;
