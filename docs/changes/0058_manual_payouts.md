# 0058: payouts by hand

Owner rule 2026-11-24: cards run on Helcim only, and Helcim has no Connect, so nothing is paid out through a card processor. The kit's `sql/manual-payout.sql.tmpl`: a payout whose hold has passed becomes one Admin To do ("Pay out ... by e-Transfer"); marking it done records the payout as sent by hand. The tick runs `app.payouts_manual_todos()` (kit payments `queueManualPayouts`). Details: `docs/almash-port/carmacars-port-log.md` (2026-11-24 port, round 2).
