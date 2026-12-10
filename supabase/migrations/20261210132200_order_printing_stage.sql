-- Keep 'print' as the existing stage displayed as «Разложен».
-- Add a separate «Печать» stage without modifying any order.
set local lock_timeout = '3s';

alter table public.orders
  drop constraint olivka_orders_stage_v2_check,
  add constraint olivka_orders_stage_v3_check
    check (stage in ('new','layout','approval','revisions','print','printing','fill','ship','cancelled'));
