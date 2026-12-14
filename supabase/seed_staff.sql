-- Staff list.
insert into public.staff (email, name, can_release) values
  ('ross@creative-hut.com',  'Ross',  true),
  ('gerry@creative-hut.com', 'Gerry', true),
  ('niamh@creative-hut.com', 'Niamh', false),
  ('vince@creative-hut.com', 'Vince', false),
  ('rob@creative-hut.com',   'Rob',   false)
on conflict (email) do update set name = excluded.name, can_release = excluded.can_release;
