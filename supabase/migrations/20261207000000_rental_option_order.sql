create function public.set_rental_option_order(
  listing_id uuid,
  ordered_room_ids uuid[],
  expected_room_ids uuid[]
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  current_room_ids uuid[];
begin
  if not public.is_admin() then
    raise exception 'Unauthorized' using errcode = '42501';
  end if;

  -- Keep membership and positions steady while validating and applying the move.
  lock table public.rental_options in share row exclusive mode;

  select array_agg(id order by sort_order, id) into current_room_ids
  from public.rental_options
  where property_id = listing_id;

  if current_room_ids is null
     or current_room_ids is distinct from expected_room_ids
     or not (ordered_room_ids @> current_room_ids and ordered_room_ids <@ current_room_ids)
     or cardinality(ordered_room_ids) is distinct from cardinality(current_room_ids) then
    raise exception 'Rental option order changed' using errcode = '40001';
  end if;

  update public.rental_options as room
  set sort_order = ordered.position - 1
  from unnest(ordered_room_ids) with ordinality as ordered(id, position)
  where room.property_id = listing_id and room.id = ordered.id
    and room.sort_order is distinct from ordered.position - 1;
end;
$$;

revoke execute on function public.set_rental_option_order(uuid, uuid[], uuid[]) from public, anon;
grant execute on function public.set_rental_option_order(uuid, uuid[], uuid[]) to authenticated;
