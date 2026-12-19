# Tick: To-Do Lists with User Accounts

A small to-do list web app built for the ATF AI Challenge warmup by team FLYEAN EmpowerHer Innovators.

**Live app:** https://flyean-warmup-todo.vercel.app/

## What was built
- Sign up, log in and log out with email and password. The session persists across refreshes.
- Signed-out visitors only see the login page. No list data is loaded or reachable.
- Create, rename and delete lists (with a confirmation step). Each list shows its open-item count.
- Add, edit, tick/untick and delete items. Done items are struck through and moved to the bottom.
- All data is stored on the server (Postgres), so it follows the user across browsers and devices.
- Extras: filter by All / Open / Done, "Clear completed", automatic dark mode, keyboard-friendly dialogs and labels.

## Stack and hosting
- Frontend: plain HTML, CSS and JavaScript (no build step)
- Auth and database: [Supabase](https://supabase.com) (email/password auth, Postgres)
- Security: Supabase hashes passwords; Row Level Security (see `schema.sql`) means a user can only read or change their own lists and items, even if they edit requests or URLs. All traffic is over HTTPS.
- Hosting: Vercel (static site, deployed from this repository)

## Test account
- Email: judge@flyean.test
- Password: Flyean

It has one list with a mix of done and open items.

## Run it locally
1. Create a free Supabase project.
2. In Supabase, open **SQL Editor**, paste the contents of `schema.sql` and run it.
3. In **Authentication > Sign In / Providers > User Signups**, turn **Confirm email** off (simplest for testing).
4. In **Project Settings > API Keys**, copy the Project URL and the publishable (or anon) key into `config.js`.
5. Serve the folder, for example:
   ```
   python3 -m http.server 8000
   ```
   then open http://localhost:8000
   
## Deploy
1. Push this folder to a public GitHub repository.
2. On Vercel or Netlify, import the repository. Framework: **Other**. Build command: none. Output directory: the repo root.
3. In Supabase **Authentication > URL Configuration**, set **Site URL** to your live URL.

## Secrets
`config.js` holds the Supabase URL and the publishable key. This key is meant to be public; the database is protected by Row Level Security. The secret / `service_role` key is never used and must never be committed.

## Known issues
- Email confirmation and password reset are not set up (confirmation is switched off for easier testing).
- Items are ordered by creation time; drag-and-drop reordering is not included.
