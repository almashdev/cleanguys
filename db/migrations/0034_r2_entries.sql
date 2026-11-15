-- R2 entries: the new staff actions on the door (each with its role) and the site's own calls on public.server,
-- including the kit's payment and signature flows, which reach their functions only through these names.

create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

-- What the pay page shows for a pay link: the amount, what it pays and the way back (the link is the key).
create function app.pay_view(p jsonb) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('reference', r.reference, 'reason', r.reason, 'amount_cents', r.amount_cents, 'status', r.status,
    'what', case when q.id is not null then 'deposit' when i.id is not null then 'invoice' end,
    'service', initcap(replace(coalesce(q.service_type, j.service_type, ''), '_', ' ')), 'job_number', j.job_number,
    'back', case when q.id is not null then '/q/' || q.view_token when i.id is not null then '/invoice/' || i.view_token end)
  from app.payment_request r left join public.cleanguys_quotes q on q.number = r.reference left join public.cleanguys_invoices i on i.number = r.reference
    left join public.cleanguys_jobs j on j.id = i.job_id
  where r.token_sha256 = p ->> 'token_sha256' $$;

select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $old$    when 'staff_do:todo_close' then return app.todo_close(p);$old$,
  $new$    when 'staff_read:quotes' then perform app.require_role('sales'); return app.quotes_list(p);
    when 'staff_read:quote' then perform app.require_role('sales'); return app.quote_get(p);
    when 'staff_read:quote_for_request' then perform app.require_role('sales'); return app.quote_for_request(p);
    when 'staff_do:quote_draft' then perform app.require_role('sales'); return app.quote_draft(p);
    when 'staff_do:quote_save' then perform app.require_role('sales'); return app.quote_save(p);
    when 'staff_do:quote_send' then perform app.require_role('sales'); return app.quote_send(p);
    when 'staff_do:quote_withdraw' then perform app.require_role('sales'); return app.quote_withdraw(p);
    when 'staff_do:quote_reopen' then perform app.require_role('sales'); return app.quote_reopen(p);
    when 'staff_do:quote_book_now' then perform app.require_role('sales'); return app.quote_book_now(p);
    when 'staff_read:jobs' then perform app.require_role('dispatch', 'finance', 'sales'); return app.jobs_list(p);
    when 'staff_read:job' then perform app.require_role('dispatch', 'finance', 'sales'); return app.job_get(p);
    when 'staff_do:job_schedule' then perform app.require_role('dispatch'); return app.job_schedule(p);
    when 'staff_do:invoice_make' then perform app.require_role('dispatch', 'finance'); return app.invoice_make(p);
    when 'staff_do:job_charge_add' then perform app.require_role('dispatch', 'finance'); return app.job_charge_add(p);
    when 'staff_do:job_change_decide' then perform app.require_role('dispatch'); return app.job_change_decide(p);
    when 'staff_do:job_cancel' then perform app.require_role('dispatch'); return app.job_cancel_staff(p);
    when 'staff_do:payment_manual' then perform app.require_role('finance'); return app.payment_manual(p);
    when 'staff_do:refund_ask' then perform app.require_role('finance'); return app.refund_ask(p);
    when 'staff_do:refund_decide' then perform app.require_role('finance'); return app.refund_decide(p);
    when 'staff_read:approvals' then perform app.require_role('finance'); return app.approvals_list(p);
    when 'staff_read:payments' then perform app.require_role('finance'); return app.payments_list(p);
    when 'admin_read:promos' then return app.promo_list(p);
    when 'admin_do:promo_save' then return app.promo_save(p);
    when 'staff_do:todo_close' then return app.todo_close(p);$new$);

select pg_temp.patch_fn('public.server(text, jsonb)'::regprocedure, $old$    when 'live_poll' then return app.live_poll(p);$old$,
  $new$    when 'live_poll' then return app.live_poll(p);
    when 'quote_view' then return app.quote_view(p);
    when 'quote_code' then return app.quote_code(p);
    when 'quote_accept_begin' then return app.quote_accept_begin(p);
    when 'quote_sign_link' then return app.quote_sign_link(p);
    when 'quote_decline' then return app.quote_decline(p);
    when 'deposit_begin' then return app.deposit_begin(p);
    when 'invoice_view' then return app.invoice_view(p);
    when 'invoice_pay_begin' then return app.invoice_pay_begin(p);
    when 'pay_view' then return app.pay_view(p);
    when 'client_account' then return app.client_account(p);
    when 'client_job' then return app.client_job(p);
    when 'client_document' then return app.client_document(p);
    when 'client_profile_save' then return app.client_profile_save(p);
    when 'client_delete' then return app.client_delete(p);
    when 'job_change_ask' then return app.job_change_ask(p);
    when 'job_cancel_client' then return app.job_cancel_client(p);
    when 'refund_result' then return app.refund_result(p);
    when 'job_quote_followups' then return app.job_quote_followups();
    when 'job_balance_chase' then return app.job_balance_chase();
    when 'job_staff_digest' then return app.job_staff_digest();
    when 'text_claim' then return app.text_claim(p);
    when 'text_result' then return app.text_result(p);
    when 'kit_payreq_facts' then return app.payreq_facts(p ->> 'p_token_sha256');
    when 'kit_payreq_attach' then perform app.payreq_attach((p ->> 'p_id')::uuid, p ->> 'p_intent'); return '{}'::jsonb;
    when 'kit_payreq_settle' then return app.payreq_settle((p ->> 'p_id')::uuid, p -> 'p_intent');
    when 'kit_payment_customer_set' then perform app.payment_customer_set((p ->> 'p_party')::uuid, p ->> 'p_customer'); return '{}'::jsonb;
    when 'kit_payment_event_once' then return to_jsonb(app.payment_event_once(p ->> 'p_id', p ->> 'p_type'));
    when 'kit_payment_intent_event' then return app.payment_intent_event(p -> 'p');
    when 'kit_refund_event' then return to_jsonb(app.refund_event(p -> 'p'));
    when 'kit_dispute_event' then perform app.dispute_event(p -> 'p'); return '{}'::jsonb;
    when 'kit_connect_account_sync' then return to_jsonb(app.connect_account_sync(p -> 'p'));
    when 'kit_payout_transfer_event' then perform app.payout_transfer_event(p -> 'p'); return '{}'::jsonb;
    when 'kit_agreement_current' then return app.agreement_current(p ->> 'p_kind');
    when 'kit_sign_request_create' then return to_jsonb(app.sign_request_create(null, p -> 'p'));
    when 'kit_sign_request_facts' then return app.sign_request_facts(p ->> 'p_token_sha256');
    when 'kit_sign_complete' then return app.sign_complete(p ->> 'p_token_sha256', p -> 'p');
    when 'kit_sign_certificate' then return app.sign_certificate((p ->> 'p_request')::uuid);
    when 'kit_document_add' then return to_jsonb(app.document_add(p -> 'p'));
    when 'kit_pdf_job_claim' then return app.pdf_job_claim(coalesce((p ->> 'p_limit')::integer, 5));
    when 'kit_pdf_job_done' then perform app.pdf_job_done((p ->> 'p_id')::uuid, (p ->> 'p_document')::uuid); return '{}'::jsonb;
    when 'kit_pdf_job_failed' then return to_jsonb(app.pdf_job_failed((p ->> 'p_id')::uuid, p ->> 'p_error'));$new$);

-- the lead page shows each request's quote (its status and a link), so Sales build it from there
select pg_temp.patch_fn('app.lead_get(jsonb)'::regprocedure, $old$'photos', q.photo_keys, 'created_at', q.created_at)$old$,
  $new$'photos', q.photo_keys, 'created_at', q.created_at, 'quote', (select jsonb_build_object('id', x.id, 'status', x.status, 'total_cents', x.total_cents) from public.cleanguys_quotes x where x.quote_request_id = q.id))$new$);

-- every function made since 0016 stays off the browser roles and the service role (the three entries only)
do $$
declare f text;
begin
  for f in select p.oid::regprocedure::text from pg_proc p where p.pronamespace = 'app'::regnamespace and p.prokind = 'f'
             and p.oid::regprocedure::text not in ('app.gsc_token()', 'app.gsc_token_set(text)') loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f);
  end loop;
end $$;
revoke all on all sequences in schema app from public, anon, authenticated;

update app.schema_marker set version = 34, applied_at = now();
