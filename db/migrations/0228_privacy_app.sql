-- 0228 The privacy policy says what the phone app and the crew portal handle (almash REQ-120, REQ-136): chat read by AI
-- services, the alert token, error reports, location at clock in and out, payout bank details, and how a crew company
-- deletes its account. A new version that waits for an Admin's approval in Settings, like every legal text.
insert into app.legal_text (slug, version, title, body_md)
select slug, version + 1, title, replace(replace(body_md, $o$## Your choices$o$, $n$## Chat, phone alerts and error reports

- **Chat.** What you write in the chat may be read by AI services run by Cloudflare and Anthropic to write an answer. The phone app asks you before your first words reach them. You can ask for a person instead.
- **Phone alerts.** When you turn alerts on, we keep the token your phone gives the app, so that alerts reach it. They travel through Google and Apple services. Turning alerts off removes it.
- **Error reports.** When something breaks on the site or in the app, the page and the error message are sent to us. The report names no account, and email addresses in it are hidden.

## Crew companies

- **Location.** When a crew clocks in or out of a job, or moves a job to its next step in the crew portal, the phone's location at that moment is saved with it, if the phone allows it. There is no tracking between those moments.
- **Payout bank details.** A company gives a bank account to be paid. The account number is stored encrypted and the portal shows only its last four digits.

## Your choices$n$), $o$## Deleting your account
$o$, $n$## Deleting your account

A crew company deletes its account from its account page, on the site or in the app, once no job is booked and no payout is on its way. Its contact details, documents and bank account are erased at once. Records of jobs, payouts and signed agreements are kept for tax law.

$n$)
  from app.legal_text where slug = 'privacy' and version = (select max(version) from app.legal_text where slug = 'privacy');
do $$ begin
  if not exists (select 1 from app.legal_text where slug = 'privacy' and version = (select max(version) from app.legal_text where slug = 'privacy')
                   and body_md like '%## Chat, phone alerts and error reports%' and body_md like '%## Crew companies%' and body_md like '%A crew company deletes its account%') then
    raise exception 'the privacy text has no part on the phone app';
  end if;
end $$;

update app.schema_marker set version = 228, applied_at = now();
