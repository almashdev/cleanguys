-- 0227_alerts_clear: every alert opens the page it is about and reads clearly (platform REQ-156). See docs/changes/2027-01-01-0227_alerts_clear.md.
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

-- a tap on the phone opens the quote, the invoice or the request the alert is about, not only the start of the account
select pg_temp.patch_fn('app.push_on_email()'::regprocedure, $o$v_url := '/account/jobs/' || v_job; end if;$o$,
  $n$v_url := '/account/jobs/' || v_job;
  else v_url := coalesce(substring(coalesce(new.vars ->> 'quote_url', new.vars ->> 'pay_url', new.vars ->> 'request_url', new.vars ->> 'url') from '^https?://[^/]+(/(?:q|invoice|my-request|account)/[^?#]+)'), v_url); end if;$n$);

-- every date and time a person reads: "January 2, 2:05 pm", never "Jan 02 14:05"
select pg_temp.patch_fn('app.heal_signals(timestamp with time zone)'::regprocedure, $o$'Mon DD HH24:MI'$o$, $n$'FMMonth FMDD, FMHH12:MI am'$n$);
select pg_temp.patch_fn('app.heal_escalate(uuid,text,timestamp with time zone)'::regprocedure, $o$'Mon DD HH24:MI'$o$, $n$'FMMonth FMDD, FMHH12:MI am'$n$);
select pg_temp.patch_fn('app.bank_receipt_ai_due()'::regprocedure, $o$'Mon FMDD HH24:MI'$o$, $n$'Mon FMDD, FMHH12:MI am'$n$);

update app.schema_marker set version = 227, applied_at = now();
