select test.suite('29 webhook retry');
-- audit finding 14: an event is claimed, applied, then marked done; a failure releases it so the provider's retry applies it
select test.eq('a new event is applied', public.server('kit_payment_event_claim', '{"p_id":"evt_retry_1","p_type":"payment_intent.succeeded"}') #>> '{}', 'apply');
select test.eq('a second delivery while the first is applying waits (non-2xx, retried later)', public.server('kit_payment_event_claim', '{"p_id":"evt_retry_1","p_type":"payment_intent.succeeded"}') #>> '{}', 'busy');
select public.server('kit_payment_event_release', '{"p_id":"evt_retry_1"}');
select test.eq('after a failure the retry applies it again', public.server('kit_payment_event_claim', '{"p_id":"evt_retry_1","p_type":"payment_intent.succeeded"}') #>> '{}', 'apply');
select test.eq('each try is counted', (select attempts from app.payment_event where id = 'evt_retry_1'), 2);
-- a claim left by a delivery that died (no release) expires after two minutes
update app.payment_event set claimed_at = now() - interval '3 minutes' where id = 'evt_retry_1';
select test.eq('a stale claim is taken over', public.server('kit_payment_event_claim', '{"p_id":"evt_retry_1","p_type":"payment_intent.succeeded"}') #>> '{}', 'apply');
select public.server('kit_payment_event_done', '{"p_id":"evt_retry_1"}');
select test.eq('an applied event is answered done and never applied twice', public.server('kit_payment_event_claim', '{"p_id":"evt_retry_1","p_type":"payment_intent.succeeded"}') #>> '{}', 'done');
select public.server('kit_payment_event_release', '{"p_id":"evt_retry_1"}');
select test.eq('a release after done changes nothing', public.server('kit_payment_event_claim', '{"p_id":"evt_retry_1","p_type":"payment_intent.succeeded"}') #>> '{}', 'done');
select test.throws('an event needs an id', $$select public.server('kit_payment_event_claim', '{"p_id":""}')$$, 'needs an id');
select test.eq('the old one-step call records the event as applied', (select public.server('kit_payment_event_once', '{"p_id":"evt_retry_2","p_type":"x"}') #>> '{}') || ':' || (public.server('kit_payment_event_claim', '{"p_id":"evt_retry_2","p_type":"x"}') #>> '{}'), 'true:done');
select test.eq('no browser role or the service role calls the new functions directly',
  (select count(*) from pg_proc p, unnest(array['anon', 'authenticated', 'service_role']) r
    where p.oid in ('app.payment_event_claim(text, text)'::regprocedure, 'app.payment_event_done(text)'::regprocedure, 'app.payment_event_release(text)'::regprocedure)
      and has_function_privilege(r, p.oid, 'execute')), 0::bigint);
