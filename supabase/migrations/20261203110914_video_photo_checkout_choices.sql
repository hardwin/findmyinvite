-- Retain previously issued quotes so an unpaid customer can switch back or finish an open checkout.
alter table public.video_invitation_orders add column photo_checkouts jsonb not null default '{}'::jsonb;
