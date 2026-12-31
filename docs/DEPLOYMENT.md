# Deployment

| Part | Runs on |
|---|---|
| Pages and API | Vercel, one deployment |
| Database, login, private files | Supabase |
| Releases | A push to `main` builds and deploys. If the build fails, the running version stays live |

## Local

```
npm install
npm run dev
```

Without Supabase settings the app uses a built-in database in `.data` and prepares it by itself.

## Production

1. Create a Supabase project and copy [.env.example](../.env.example) to `.env.local`. Fill in the four Supabase values. `DATABASE_URL` is the **transaction pooler** address, port 6543.
2. Create the tables, storage buckets and starting catalogue: `npm run db:setup`
3. Create an administrator: `npm run admin:create you@example.com`
4. Import the repository in Vercel and add the same variables there. `SUPABASE_SECRET_KEY` and `DATABASE_URL` are secrets and must never start with `NEXT_PUBLIC_`.
5. In Supabase, under **Authentication > URL Configuration**, set the site address and allow `https://YOUR-DOMAIN/**` as a redirect. Set the minimum password length to 10.
6. In Vercel, choose the function region nearest to the Supabase region.

`/api/health` answers `"backend":"supabase"` when the site is connected.

## Database changes

Migrations are numbered SQL files in `supabase/migrations`. Vercel runs the new ones before each build (`vercel-build` in `package.json`). Run them by hand with `npm run db:migrate`.

## Commands

| Command | Purpose |
|---|---|
| `npm run build`, `npm start` | Production build and server |
| `npm run typecheck`, `npm run lint` | Code checks |
| `npm test`, `npm run test:e2e` | Tests, on temporary databases |
| `npm run db:setup`, `npm run db:migrate` | Tables with or without the starting catalogue |
| `npm run admin:create` | Create or promote an administrator |

Never commit `.env.local`. If a secret is ever exposed, replace it in Supabase; deleting the file does not remove it from Git history.
