# 0155 A visitor who asks for a person after an automatic answer waits again (almash REQ-050)

- Before: the automatic answer closed the conversation. A tap on "Talk to a person" after it is no message, so no agent was given the chat and the ten minute To do never opened. Staff got the chat alert only.
- Now: the tap opens the conversation again from that moment. A person has the first ten minutes, then the Sales agent answers.
- SQL: `app.reply_watch_row` and `app._agent_chats_waiting`. No table changed.
- Test: `db/tests/99_zzz_chat_asks_person.sql`. Undo: a new migration that takes the added lines out.
