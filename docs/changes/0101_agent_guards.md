# 0101: Stricter rules for the agents

REQ-050. The limits of each agent are now in the database, not only in its brief. Every agent stays off until an Admin switches it on.

- The site sets every amount. An invoice is made only for a completed job with a signed quote, no invoice yet and nothing open on it. A draft quote is made only for a request that waits, from our price list. A message states no amount and promises no discount.
- Somebody who opted out of our email gets no follow-up. An answer to what they wrote to us still goes.
- Work that starts with a message from outside opens only the records of that contact. The live chat reads steps and dates only.
- A record is read before it is changed: that very record, in the same item.
- An agent closes a To do only when it is of its own role, open, not taken by a person, of a kind it can finish, and our records show that the work is done.
- Limits on each change: a lead's status moves forward only, three emails to a lead in 30 days, one offer at a time and three rounds for a job, one note a day to a company, one reminder a week, one dispute and one open damage claim for a job, a cap on a receipt (`agent_expense_max_cents`).
- The answer to a new date names the day the client asked for last, so an old answer cannot approve a new day.
- The kit's engine functions are replaced with their stricter versions (`_agent_call`, `agent_op`, `_agent_seed`, new `_agent_clean` and `_agent_opens`).
- Fixed on the way: a note on a job with no company failed for staff too (`app.live_bump` counted one topic twice).

Test: `db/tests/69_agent_guards.sql`, `db/tests/68_role_agents.sql`. Rollback: switch the agents off on the Agents page.

## For staff

- An agent now stops sooner and gives more work to a person. The To do says what is left.
- You can write a note on a job that has no company yet.
