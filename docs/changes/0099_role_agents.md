# 0099: One agent for every staff role

REQ-050. Admin, Sales, Dispatch and Finance each get one agent. It is a staff account of its role that works through the same door as a person, with only the tools listed in `docs/agents/agents.json`. The kit (0.50.0) holds the rules in the database: preview first, no tool that moves money, records read before a message, off until an Admin switches it on.

- `app._agent_work(role)` lists what waits. Sales: live chats and new leads with no answer for 10 minutes, expired quotes, a daily check of quiet leads and requests with no draft. Dispatch: new dates clients ask for, problems crews report, jobs to schedule or with no company, a daily check of tomorrow's jobs, late jobs and missing photos. Finance: disputes to prepare, a daily check of finished jobs with no invoice. Admin: crew messages, a daily check of work nobody has. Test addresses and partner site jobs are left out.
- `app._agent_own` holds the tools the door lacks: our facts, live chat, an emailed answer to a lead (new email `client_lead_reply`), the answer to a date change without added hours, the answer to a crew's problem without damage, safety or extra work, dispute notes, crew messages, a To do for a person.
- An agent is not a person: no email, alert, digest, academy reminder or suspension for not opening the portal; not in the staff lists, the hub's staff count or the tip shares; never given a lead or a To do; never the owner of a lead. A visitor sees its answer as CleanGuys.
- The Agents page is in the staff portal, the Admin portal and the app.

Test: `db/tests/68_role_agents.sql`. Rollback: switch the agents off on the Agents page; the tables stay unused.

## For staff

- Agents is in the menu. Ask the agent of your role, and read what it did.
- A To do that starts with AG- comes from an agent: it says what it found and the one step left for you.
