# 0209: one To do, not two, when an agent checks a To do nobody has (platform REQ-145)

The Admin agent looks each day at To dos that sit with nobody. It may only look, so it always handed back, and each hand back opened a second To do about the first. Now what it found is written at the top of the first To do, and each To do is looked at once. The second To dos that were open are closed, with their text moved over. Companies and leads that nobody has still open a To do.

Changes `app._agent_handback` and `app._agent_work`. After a rollback the older image still works.
