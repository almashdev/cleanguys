# 0148: self-healing clears old limits again (REQ-116)

- The step that removes old rate limit counts named a missing column and failed each time it ran. It now removes a count once its own window is over, so a limit that still counts stays.

Migration: db/migrations/0148_heal_old_limits.sql
Test: db/tests/99_self_heal_known_fix.sql. Rollback: none needed.
