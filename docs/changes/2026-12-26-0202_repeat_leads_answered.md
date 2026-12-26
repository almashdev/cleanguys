# 0202: a repeated message is answered when the first one is closed (REQ-001, REQ-050)

- A second message from the same person was read only while the first one waited. When the first was answered, lost or marked as spam, nobody saw the second. The Sales agent now takes it, the oldest first.
- One answer counts for every message the person sent before it.
- A lead that a salesperson has taken stays with that person, with its repeats.

Changes `app._agent_work` and `app.lead_repeats_answered`. An older image works with it.
