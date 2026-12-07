-- Lotus Courtyard is ₹399 + GST; either photo workflow adds ₹99 + GST.
-- Preserve all historical quotes and keep the price check strict for the new ID.
do $$ declare old_check text; begin
 select pg_get_expr(conbin,conrelid) into strict old_check from pg_constraint
 where conrelid='public.video_invitation_orders'::regclass and conname='video_invitation_orders_total_paise_check';
 alter table public.video_invitation_orders drop constraint video_invitation_orders_total_paise_check;
 execute format('alter table public.video_invitation_orders add constraint video_invitation_orders_total_paise_check check (
  (template_id<>''film-lotus-courtyard-v1'' and (%s)) or
  (template_id=''film-lotus-courtyard-v1'' and not free_access and status<>''free'' and base_paise is not null and tax_bps is not null and tax_bps=1800 and tax_paise is not null and tax_paise=round(base_paise*0.18) and total_paise=base_paise+tax_paise and
   ((coalesce(photo_plan,''original'')=''original'' and base_paise=39900) or (photo_plan in (''diy'',''oneclick'') and base_paise=49800))))',old_check);
end $$;

create or replace function public.fmi_reserve_video_photo_plan(p_id uuid,p_owner uuid,p_template text,p_plan text)
returns setof public.video_invitation_orders language plpgsql security invoker set search_path='' as $$
declare
 v public.video_invitation_orders;
 base integer;
 price integer;
 tax integer;
begin
 if p_plan is null or p_plan not in ('original','diy','oneclick') then raise exception 'Unknown photo option'; end if;
 perform 1 from public.personalization_drafts
  where id=p_id and owner_id=p_owner and template_id=p_template and kind='video' and deleted_at is null for update;
 if not found then raise sqlstate 'PT404' using message='Save your invitation before checkout.'; end if;

 select * into v from public.video_invitation_orders where id=p_id for update;
 if found then
  if v.owner_id<>p_owner or v.template_id<>p_template then raise sqlstate 'PT404' using message='Invitation unavailable.'; end if;
  if v.photo_plan is not null then return next v; return; end if;
  if v.status<>'pending' or v.razorpay_order_id is not null or v.checkout_token is not null or v.free_access then
   if p_plan='original' and public.fmi_free_video(p_template) and not v.free_access then
    update public.video_invitation_orders set free_access=true where id=p_id returning * into v;
   end if;
   return next v; return;
  end if;
 end if;

 base := case when p_template='film-lotus-courtyard-v1' then 39900
              when public.fmi_free_video(p_template) then 0
              when p_template in ('film-oonjal-v1','film-were-next-v1') then 29900
              when p_template='film-anbil-avan-v1' and statement_timestamp()<timestamptz '2026-11-28 17:10:00+00' then 29900
              when p_template in ('wedding-bells-v1','film-anbil-avan-v1') then 69900
              else 49900 end;
 price := base + case when p_template='film-lotus-courtyard-v1' and p_plan in ('diy','oneclick') then 9900 when p_plan='diy' then 9900 when p_plan='oneclick' then 29900 else 0 end;
 tax := round(price*0.18);
 insert into public.video_invitation_orders(id,owner_id,template_id,photo_plan,status,free_access,unlocked_at,base_paise,tax_bps,tax_paise,total_paise)
 values(p_id,p_owner,p_template,p_plan,case when price=0 then 'free' else 'pending' end,price=0,
        case when price=0 then now() end,price,case when price=0 then 0 else 1800 end,tax,price+tax)
 on conflict(id) do update set photo_plan=excluded.photo_plan,status=excluded.status,free_access=excluded.free_access,
  unlocked_at=excluded.unlocked_at,base_paise=excluded.base_paise,tax_bps=excluded.tax_bps,tax_paise=excluded.tax_paise,total_paise=excluded.total_paise
  where video_invitation_orders.owner_id=p_owner and video_invitation_orders.template_id=p_template and video_invitation_orders.photo_plan is null
   and video_invitation_orders.status='pending' and video_invitation_orders.razorpay_order_id is null and video_invitation_orders.checkout_token is null and not video_invitation_orders.free_access
 returning * into v;
 if not found then raise sqlstate 'PT409' using message='Your checkout changed. Please reopen the invitation.'; end if;
 return next v;
end $$;
revoke all on function public.fmi_reserve_video_photo_plan(uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.fmi_reserve_video_photo_plan(uuid,uuid,text,text) to service_role;

insert into public.catalog_identity(kind,template_id,micro_description) values('video','film-lotus-courtyard-v1','Watercolour garden wedding') on conflict(kind,template_id) do nothing;
