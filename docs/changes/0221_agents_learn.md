# Agents learn from our people, never write over them, and the chat speaks first (platform REQ-145)

Before: an agent could write to a customer minutes after a person of ours had answered, and it repeated what a person had already corrected. The live chat waited for the visitor.

Now (0221, kit 0.121.2):

- For two hours after a person of ours wrote to a customer, by chat, email, text or on a job, no agent writes to that customer, until the customer writes again. What a person asked an agent to send still goes.
- Once a day each agent reads where a person answered after it and keeps up to three short rules for its next answers. A rule with a number, a name, a link, or a word about money, safety or a check is not kept, and the case itself is not stored. An Admin reads the rules on the Agents page and removes one there.
- The live chat says a line about the page after 45 seconds, then 2, 4 and 6 minutes after the one before, four in a visit. "No thanks" ends it. It stays silent in portals, on booking, signing and payment pages, and while somebody types. The lines are in `src/features/chat/nudges.ts`: they promise no price and no date.

Test: `db/tests/99_zzzzzzzzzzzzzz_agents_learn.sql`; the plan of the chat lines is tested in the kit.
