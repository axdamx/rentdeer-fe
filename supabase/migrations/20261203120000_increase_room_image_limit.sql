alter table public.media_assets
  drop constraint media_assets_room_image_slot_check,
  add constraint media_assets_room_image_slot_check
    check (room_image_slot is null or (rental_option_id is not null and room_image_slot between 1 and 6));

-- Storage needs SELECT as well as DELETE for photo removal and upload cleanup.
create policy "Admins read listing media objects"
on storage.objects for select to authenticated
using (bucket_id = 'listing-media' and public.is_admin());

create or replace function public.assign_room_image_slot()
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

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(new.rental_option_id::text, 0));

  select count(*), max(sort_order) into image_count, last_sort_order
  from public.media_assets
  where rental_option_id = new.rental_option_id;

  if image_count >= 6 then
    raise exception 'A room can have up to 6 photos.'
      using errcode = '23514', constraint = 'media_assets_room_image_limit';
  end if;

  select slot into new.room_image_slot
  from pg_catalog.generate_series(1, 6) as slots(slot)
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
