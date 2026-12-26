# One page for a service in an area, no title twice (REQ-112, almash REQ-134)

Found by the review after 0179. No migration.

- `/get/<service>/in/<area>` and `/services/<service>/<area>` said the same. Now the first answers one permanent redirect to the second, also when it uses an everyday name, and only the second is in a sitemap file. Every other `/get` page stays. The service pages have their own files (`service-<n>.xml`).
- No two places share a title or a description any more. A few very long place names run over 60 characters.
- Scarborough and North York are areas of their own on every page, not parts of their nearest city.
- When the database cannot answer, the sitemap keeps its last good list. Before, it left the posts and service pages out.

Guide: none, no step changed. What's new: none, nothing changes for a person who is signed in.

Test: `src/lib/seo/grid.test.ts`, `tests/e2e/pages.spec.ts`. Undo: put the previous site version back.
