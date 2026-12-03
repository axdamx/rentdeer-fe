alter table public.media_assets add column room_image_slot smallint;

-- Reserve slots for the first three existing photos and keep any legacy extras.
with ranked as (
  select id, row_number() over (
    partition by rental_option_id order by is_cover desc, sort_order, id
  ) as slot
  from public.media_assets
  where rental_option_id is not null
)
update public.media_assets as media
set room_image_slot = ranked.slot
from ranked
where media.id = ranked.id and ranked.slot <= 3;

alter table public.media_assets
  add constraint media_assets_room_image_slot_check
  check (room_image_slot is null or (rental_option_id is not null and room_image_slot between 1 and 3));

create unique index media_assets_room_slot_idx
  on public.media_assets(rental_option_id, room_image_slot)
  where room_image_slot is not null;

create function public.assign_room_image_slot()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  image_count integer;
  last_sort_order integer;
begin
  if tg_op = 'UPDATE' and new.rental_option_id is not distinct from old.rental_option_id then
    new.room_image_slot := old.room_image_slot;
    return new;
  end if;

  if new.rental_option_id is null then
    new.room_image_slot := null;
    return new;
  end if;

  -- Serialize writes to the same rental option, including concurrent admin uploads.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(new.rental_option_id::text, 0));

  select count(*), max(sort_order) into image_count, last_sort_order
  from public.media_assets
  where rental_option_id = new.rental_option_id;

  if image_count >= 3 then
    raise exception 'A rental option can have up to 3 images.'
      using errcode = '23514', constraint = 'media_assets_room_image_limit';
  end if;

  select slot into new.room_image_slot
  from pg_catalog.generate_series(1, 3) as slots(slot)
  where not exists (
    select 1 from public.media_assets
    where rental_option_id = new.rental_option_id and room_image_slot = slot
  )
  order by slot
  limit 1;

  new.is_cover := image_count = 0;
  new.sort_order := coalesce(last_sort_order, -1) + 1;
  new.created_by := coalesce(new.created_by, auth.uid());
  return new;
end;
$$;

create trigger assign_room_image_slot before insert or update of rental_option_id, room_image_slot
on public.media_assets for each row execute function public.assign_room_image_slot();
