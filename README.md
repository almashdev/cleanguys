# cleanguys

This is a [Next.js](https://nextjs.org) project bootstrapped with [v0](https://v0.app).

## Built with v0

This repository is linked to a [v0](https://v0.app) project. You can continue developing by visiting the link below -- start new chats to make changes, and v0 will push commits directly to this repo. Every merge to `main` will automatically deploy.

[Continue working on v0 →](https://v0.app/chat/projects/prj_Ii8ji70bzKtC5VmORWLtzKRDZETz)

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

## Learn More

To learn more, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.
- [v0 Documentation](https://v0.app/docs) - learn about v0 and how to use it.

<a href="https://v0.app/chat/api/kiro/clone/almashdev/cleanguys" alt="Open in Kiro"><img src="https://pdgvvgmkdvyeydso.public.blob.vercel-storage.com/open%20in%20kiro.svg?sanitize=true" /></a>

## Admin sign-in

- Admin: `/admin`. Sign in with a Supabase Auth email and password. Only users listed in `admin_users` get in. The check runs in the Admin layout, in every Admin route handler (`lib/admin-guard.ts`) and again by RLS (`supabase/migrations/004_admin_users.sql`).
- Add an Admin: create the user in Supabase (Authentication > Users > Add user), then run in the SQL editor: `insert into admin_users (user_id) select id from auth.users where email = '<their email>';`
- Checks: `npm test`, `npm run typecheck`, and `PG_URL=postgresql://postgres@127.0.0.1:5432 npm run test:db` (fresh database from the migrations, RLS tests).
- `ADMIN_EMAIL` and `ADMIN_PASSWORD` are no longer used and can be removed from the Vercel env vars.
