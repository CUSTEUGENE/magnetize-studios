-- Dispatch photo for shipped Shop orders.
-- 1) Staff may upload the parcel photo to photos/dispatch/<outlet>/<order id>/<file>.jpg.
--    (Reading is already covered: staff of the outlet, and the customer who owns the order, by the existing policies,
--     because the outlet is the 2nd folder and the order id the 3rd, as for order photos.)
-- 2) A Shop delivery order cannot be set to 'collected' (shipped) without a dispatch photo.
--    The app enforces this too; this is the server-side guard so it cannot be skipped by mistake.

drop policy if exists "photos: staff uploads dispatch photos" on storage.objects;
create policy "photos: staff uploads dispatch photos" on storage.objects for insert to authenticated
  with check (bucket_id = 'photos' and (storage.foldername(name))[1] = 'dispatch' and public.can_outlet((storage.foldername(name))[2]));

create or replace function public.orders_need_dispatch_photo() returns trigger
language plpgsql as $$
begin
  if new.status = 'collected'
     and (tg_op = 'INSERT' or old.status is distinct from 'collected')
     and new.data->'fulfil'->>'method' = 'delivery'
     and coalesce(new.data->'ship'->>'photo', '') = '' then
    raise exception 'DISPATCH_PHOTO_REQUIRED' using errcode = 'P0001';
  end if;
  return new;
end $$;

drop trigger if exists orders_need_dispatch_photo on public.orders;
create trigger orders_need_dispatch_photo before insert or update on public.orders
  for each row execute function public.orders_need_dispatch_photo();
