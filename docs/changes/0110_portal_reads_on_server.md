# 0110: client and crew pages read through the server

- The crew pages read jobs, photos, messages and hours on the server, with the columns a crew needs. The browser roles keep one grant: the public service list.
- A crew takes the same steps on the website as in the app: on the way, started (with a before photo), completed (with an after photo).
- A refused step, photo or message now says why on the job page. The "in progress" photo button is gone: the server never accepted it.

Test: db/tests/01_rls.sql; src/server/legacy-portal.test.ts.
