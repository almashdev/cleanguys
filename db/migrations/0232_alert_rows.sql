-- 0232_alert_rows: every alert, To do and notice opens the exact row it is about (platform REQ-156). See docs/changes.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void
language plpgsql as $$
declare
  d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then
    raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120);
  end if;
  execute replace(d, p_old, p_new);
end $$;

select pg_temp.patch_fn('app.refund_event(jsonb)'::regprocedure, $o$'/staff/payments'$o$, $n$'/staff/payments?on=' || v_id$n$);
select pg_temp.patch_fn('app.payment_notice()'::regprocedure, $o$'/staff/payments'$o$, $n$'/staff/payments?on=' || new.id$n$);
select pg_temp.patch_fn('app.refund_ask(jsonb)'::regprocedure, $o$'/staff/approvals'$o$, $n$'/staff/approvals?on=' || a.id$n$);
select pg_temp.patch_fn('app.job_cancel_do(cleanguys_jobs,text,text,integer)'::regprocedure, $o$'/staff/approvals'$o$, $n$'/staff/approvals' || coalesce('?on=' || (select a.id from app.refund_ask a where a.job_id = j.id and a.status = 'waiting' order by a.created_at desc limit 1), '')$n$);
select pg_temp.patch_fn('app.wl_site_save(jsonb)'::regprocedure, $o$'/admin/sites'$o$, $n$'/admin/sites?on=' || f.id$n$);
select pg_temp.patch_fn('app.series_set(uuid,text,text,text)'::regprocedure, $o$'/staff/schedule',
      json$o$, $n$'/staff/schedule?on=' || s.id,
      json$n$);
select pg_temp.patch_fn('app.job_staff_inactivity()'::regprocedure, $o$'/admin/staff-access'$o$, $n$'/admin/staff-access?on=' || s.id$n$);
select pg_temp.patch_fn('app.staff_restore_request(jsonb)'::regprocedure, $o$'/admin/staff-access'$o$, $n$'/admin/staff-access?on=' || s.id$n$);
select pg_temp.patch_fn('app.job_listings()'::regprocedure, $o$'/staff/listings'$o$, $n$'/staff/listings?on=' || r.id$n$);
select pg_temp.patch_fn('app.company_documents_job()'::regprocedure, $o$'/staff/company-documents'$o$, $n$'/staff/company-documents?on=' || d.id$n$);
select pg_temp.patch_fn('app._agent_handback(app.agent_item)'::regprocedure, $o$'/admin/agents'$o$, $n$'/admin/agents?on=' || p_item.id$n$);
select pg_temp.patch_fn('app._agent_handback(app.agent_item)'::regprocedure, $o$'/staff/agents'$o$, $n$'/staff/agents?on=' || p_item.id$n$);
select pg_temp.patch_fn('app.closed_link_todo(app.payment_request,bigint)'::regprocedure, $o$'/staff/payments'$o$, $n$'/staff/payments?on=' || r.intent_id$n$);
select pg_temp.patch_fn('app.sub_job_finish(uuid)'::regprocedure, $o$'/staff/payouts'$o$, $n$'/staff/payouts?on=' || s.id$n$);
select pg_temp.patch_fn('app.gift_send(app.gift_card,text)'::regprocedure, $o$'/staff/gift-cards'$o$, $n$'/staff/gift-cards?on=' || g.id$n$);
select pg_temp.patch_fn('app.gift_paid(text,uuid)'::regprocedure, $o$'/staff/gift-cards'$o$, $n$'/staff/gift-cards?on=' || g.id$n$);
select pg_temp.patch_fn('app.gift_payment_back()'::regprocedure, $o$'/staff/gift-cards'$o$, $n$'/staff/gift-cards?on=' || g.id$n$);
select pg_temp.patch_fn('app.gift_return(uuid,integer,text)'::regprocedure, $o$'/staff/gift-cards'$o$, $n$'/staff/gift-cards?on=' || g.id$n$);
select pg_temp.patch_fn('app.client_problem_add(jsonb)'::regprocedure, $o$j.fleet_id, '/staff/incidents');
  perform$o$, $n$j.fleet_id, '/staff/incidents?on=' || i.id);
  perform$n$);
select pg_temp.patch_fn('app.client_problem_add(jsonb)'::regprocedure, $o$'/staff/incidents',
    jsonb_$o$, $n$'/staff/incidents?on=' || i.id,
    jsonb_$n$);
select pg_temp.patch_fn('app.refund_todo(app.refund_ask,text,text)'::regprocedure, $o$'/staff/approvals'$o$, $n$'/staff/approvals?on=' || a.id$n$);
select pg_temp.patch_fn('app.job_credit_sync(uuid)'::regprocedure, $o$'/staff/approvals'$o$, $n$'/staff/approvals' || coalesce('?on=' || (select x.id from app.refund_ask x where x.job_id = p_job and x.status = 'waiting' order by x.created_at desc limit 1), '')$n$);
select pg_temp.patch_fn('app.etransfer_sent(jsonb)'::regprocedure, $o$'/staff/payments'$o$, $n$'/staff/payments?on=' || r.reference$n$);
select pg_temp.patch_fn('app._bank_todo(text,text,text)'::regprocedure, $o$'/staff/payments'$o$, $n$'/staff/payments' || case when p_ref = 'unproven' then '' else '?on=' || p_ref end$n$);
select pg_temp.patch_fn('app.deposit_quote_over()'::regprocedure, $o$'/staff/payments'$o$, $n$'/staff/payments' || coalesce('?on=' || (select y.id from app.payment y where y.reference = new.number order by y.created_at desc limit 1), '')$n$);
select pg_temp.patch_fn('app.deposit_rest_chase()'::regprocedure, $o$'/staff/payments'$o$, $n$'/staff/payments?on=' || q.number$n$);
select pg_temp.patch_fn('app.payment_fix(jsonb)'::regprocedure, $o$'/staff/payouts'$o$, $n$'/staff/payouts' || coalesce('?on=' || (select x.id from app.sub_payout x where x.job_id = k.job_id limit 1), '')$n$);

-- what is still open from before: the same rule, where the To do says which row it was made for
update app.todo t set url = split_part(t.url, '#', 1) || case when t.url like '%?%' then '&' else '?' end || 'on=' || split_part(t.source, ':', 2) || coalesce('#' || nullif(split_part(t.url, '#', 2), ''), '')
  from (values ('refund_late', '/staff/payments'), ('listing_renew', '/staff/listings'), ('refund', '/staff/approvals'), ('etransfer', '/staff/payments'), ('bank_receipt', '/staff/payments')) v(made_for, page)
 where t.done_at is null and t.url = v.page and split_part(t.source, ':', 1) = v.made_for and split_part(t.source, ':', 2) not in ('', 'unproven');

update app.schema_marker set version = 232, applied_at = now();
