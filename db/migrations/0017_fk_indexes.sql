-- Every join foreign key has an index (from CarmaCars 2252_r36b_fk_indexes). The kit telephony template left these out.
create index phone_thread_tagged_brand on app.phone_thread (tagged_brand);
create index phone_call_thread on app.phone_call (thread_id);
create index phone_call_answered_by on app.phone_call (answered_by);
create index phone_call_matched_brand on app.phone_call (matched_brand);
create index phone_message_sent_by on app.phone_message (sent_by);
create index phone_note_thread on app.phone_note (thread_id);
create index phone_note_brand on app.phone_note (brand_id);
create index phone_note_author on app.phone_note (author);
create index phone_note_from_call on app.phone_note (from_call);

update app.schema_marker set version = 17, applied_at = now();
