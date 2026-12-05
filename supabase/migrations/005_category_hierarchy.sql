-- =============================================================
-- Migration 005: Category hierarchy (parent groups + subcategories)
-- Run once, in full, in the Supabase SQL Editor.
-- =============================================================

-- 1. Add hierarchy + ordering columns
alter table categories add column if not exists parent_id uuid references categories(id) on delete cascade;
alter table categories add column if not exists sort_order integer not null default 0;

create index if not exists idx_categories_parent_id on categories (parent_id);

-- 2. Seed the new taxonomy: 9 parent groups + subcategories each

-- Food & Drinks
with grp as (
  insert into categories (name, icon, sort_order) values ('Food & Drinks', 'utensils', 10)
  returning id
)
insert into categories (name, icon, parent_id, sort_order)
select v.name, v.icon, grp.id, v.ord from grp, (values
  ('Restaurant',         'utensils-crossed', 1),
  ('Groceries',          'shopping-cart',    2),
  ('Cafe & Coffee',      'coffee',           3),
  ('Bar & Drinks',       'beer',             4),
  ('Snacks & Delivery',  'pizza',            5),
  ('Others',             'tag',              6)
) as v(name, icon, ord);

-- Home & Bills
with grp as (
  insert into categories (name, icon, sort_order) values ('Home & Bills', 'home', 20)
  returning id
)
insert into categories (name, icon, parent_id, sort_order)
select v.name, v.icon, grp.id, v.ord from grp, (values
  ('Rent',                    'key',              1),
  ('Utilities',                'lightbulb',        2),
  ('Internet & Phone',         'wifi',             3),
  ('Household Supplies',       'shopping-basket',  4),
  ('Maintenance & Repairs',    'wrench',           5),
  ('Others',                   'tag',              6)
) as v(name, icon, ord);

-- Transportation
with grp as (
  insert into categories (name, icon, sort_order) values ('Transportation', 'car', 30)
  returning id
)
insert into categories (name, icon, parent_id, sort_order)
select v.name, v.icon, grp.id, v.ord from grp, (values
  ('Taxi & Ride-share',  'car-taxi-front',  1),
  ('Public Transit',     'bus',             2),
  ('Fuel',               'fuel',            3),
  ('Parking & Tolls',    'parking-circle',  4),
  ('Flights',            'plane-takeoff',   5),
  ('Others',             'tag',             6)
) as v(name, icon, ord);

-- Entertainment
with grp as (
  insert into categories (name, icon, sort_order) values ('Entertainment', 'clapperboard', 40)
  returning id
)
insert into categories (name, icon, parent_id, sort_order)
select v.name, v.icon, grp.id, v.ord from grp, (values
  ('Movies',             'film',          1),
  ('Games',              'gamepad-2',     2),
  ('Music & Concerts',   'music',         3),
  ('Sports & Fitness',   'dumbbell',      4),
  ('Events & Parties',   'party-popper',  5),
  ('Others',             'tag',           6)
) as v(name, icon, ord);

-- Shopping
with grp as (
  insert into categories (name, icon, sort_order) values ('Shopping', 'shopping-bag', 50)
  returning id
)
insert into categories (name, icon, parent_id, sort_order)
select v.name, v.icon, grp.id, v.ord from grp, (values
  ('Clothing',                 'shirt',       1),
  ('Electronics',              'smartphone',  2),
  ('Gifts',                    'gift',        3),
  ('Beauty & Personal Care',   'sparkles',    4),
  ('Others',                   'tag',         5)
) as v(name, icon, ord);

-- Health
with grp as (
  insert into categories (name, icon, sort_order) values ('Health', 'heart-pulse', 60)
  returning id
)
insert into categories (name, icon, parent_id, sort_order)
select v.name, v.icon, grp.id, v.ord from grp, (values
  ('Doctor & Clinic',       'stethoscope',  1),
  ('Pharmacy & Medicine',   'pill',         2),
  ('Fitness & Gym',         'dumbbell',     3),
  ('Others',                'tag',          4)
) as v(name, icon, ord);

-- Travel & Trips
with grp as (
  insert into categories (name, icon, sort_order) values ('Travel & Trips', 'plane', 70)
  returning id
)
insert into categories (name, icon, parent_id, sort_order)
select v.name, v.icon, grp.id, v.ord from grp, (values
  ('Accommodation',        'hotel',    1),
  ('Transport (trip)',     'luggage',  2),
  ('Tours & Activities',   'map-pin',  3),
  ('Others',               'tag',      4)
) as v(name, icon, ord);

-- Family & Pets
with grp as (
  insert into categories (name, icon, sort_order) values ('Family & Pets', 'users', 80)
  returning id
)
insert into categories (name, icon, parent_id, sort_order)
select v.name, v.icon, grp.id, v.ord from grp, (values
  ('Kids',        'baby',             1),
  ('Pets',        'dog',              2),
  ('Education',   'graduation-cap',   3),
  ('Others',      'tag',              4)
) as v(name, icon, ord);

-- Work & Finance
with grp as (
  insert into categories (name, icon, sort_order) values ('Work & Finance', 'briefcase', 90)
  returning id
)
insert into categories (name, icon, parent_id, sort_order)
select v.name, v.icon, grp.id, v.ord from grp, (values
  ('Bank Fees & Charges',  'landmark',  1),
  ('Subscriptions',        'receipt',   2),
  ('Office Supplies',      'printer',   3),
  ('Others',               'tag',       4)
) as v(name, icon, ord);

-- 3. Remap existing expenses off the 6 legacy categories onto the new taxonomy,
--    then delete the legacy rows (safe once nothing references them).
--    Mapping: Dinner -> Food & Drinks/Restaurant, Groceries -> Food & Drinks/Groceries,
--    Transport -> Transportation/Taxi & Ride-share, Rent & bills -> Home & Bills/Others,
--    Entertainment -> Entertainment/Others, Other -> Work & Finance/Others.

update expenses set category_id = (
  select c.id from categories c
  join categories p on p.id = c.parent_id
  where p.name = 'Food & Drinks' and c.name = 'Restaurant'
)
where category_id = (select id from categories where name = 'Dinner' and is_default = true and parent_id is null);

update expenses set category_id = (
  select c.id from categories c
  join categories p on p.id = c.parent_id
  where p.name = 'Food & Drinks' and c.name = 'Groceries'
)
where category_id = (select id from categories where name = 'Groceries' and is_default = true and parent_id is null);

update expenses set category_id = (
  select c.id from categories c
  join categories p on p.id = c.parent_id
  where p.name = 'Transportation' and c.name = 'Taxi & Ride-share'
)
where category_id = (select id from categories where name = 'Transport' and is_default = true and parent_id is null);

update expenses set category_id = (
  select c.id from categories c
  join categories p on p.id = c.parent_id
  where p.name = 'Home & Bills' and c.name = 'Others'
)
where category_id = (select id from categories where name = 'Rent & bills' and is_default = true and parent_id is null);

update expenses set category_id = (
  select c.id from categories c
  join categories p on p.id = c.parent_id
  where p.name = 'Entertainment' and c.name = 'Others'
)
where category_id = (select id from categories where name = 'Entertainment' and is_default = true and parent_id is null);

update expenses set category_id = (
  select c.id from categories c
  join categories p on p.id = c.parent_id
  where p.name = 'Work & Finance' and c.name = 'Others'
)
where category_id = (select id from categories where name = 'Other' and is_default = true and parent_id is null);

delete from categories
where name in ('Dinner', 'Groceries', 'Transport', 'Rent & bills', 'Entertainment', 'Other')
  and is_default = true
  and parent_id is null;

-- 4. Drop the now-unused is_default column (superseded by sort_order)
alter table categories drop column if exists is_default;

-- 5. Tighten insert RLS: ordinary signed-in users may add leaf subcategories
--    but not new top-level groups (which are now curated reference data)
drop policy if exists "Signed-in users can add categories" on categories;

create policy "Signed-in users can add leaf categories"
  on categories for insert
  with check (auth.uid() is not null and parent_id is not null);
