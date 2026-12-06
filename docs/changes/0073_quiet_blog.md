# 0073 quiet blog (REQ-085)

Table `app.note_post` and the functions `note_list`, `note_get`, `note_save`, reached only through `public.server`. The site serves them at `/notes`
with the kit blog module (`@almash/kit/blog`, kit 0.13.4). Six hand-written starting posts (`src/features/notes/seeds.ts`); the notes job on the
tick adds new seeds and, when the server's own model is configured (`LLM_URL`), writes one post every three days after the kit's lint. No menu
item; one small footer link; posts are in `sitemap.xml`. Customer side only: nothing mentions cleaners joining or leads for cleaners (REQ-082).
