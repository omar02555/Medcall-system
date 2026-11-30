-- MEDCALL Initial Partner Clubs Seed
-- Seeds the two initial MEDCALL partner clubs explicitly defined in the project scope.
-- Optional fields remain NULL so no placeholder or fabricated business details are introduced.

insert into public.clubs (club_name, club_code, status)
values
  ('نادي هليوبوليس (Heliopolis Club)', 'HELIOPOLIS', 'ACTIVE'),
  ('نادي زد الرياضي (ZED Sports Club)', 'ZED', 'ACTIVE')
on conflict (club_code) do nothing;
