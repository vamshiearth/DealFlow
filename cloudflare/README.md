# DealFlow on Cloudflare and Supabase

A second deployment, separate from the one on Netlify and Render. It lives on the `cloudflare` branch,
and pushing to that branch is the only thing that updates it.

```text
Browser -> Worker -> website files (frontend/dist)
                 -> container: the Java backend -> Supabase, schema "dealflow"
```

The container starts on the first request and stops after a quiet period, so the first visit
after a break has to wait for it. There is never more than one instance.

## Deploying

Every push to `cloudflare` runs `.github/workflows/cloudflare.yml`. It builds everything, tries the
container against a database set up like Supabase, and then deploys. It needs these repository secrets
(Settings → Secrets and variables → Actions):

| Secret | Where it comes from |
| --- | --- |
| `CLOUDFLARE_API_TOKEN` | Cloudflare → API tokens. Use the "Edit Cloudflare Workers" template and add **Containers: Edit** |
| `CLOUDFLARE_ACCOUNT_ID` | Cloudflare → Workers, on the right |
| `SUPABASE_DB_URL` | Supabase → Connect → **Session pooler**, with the password filled in |
| `DEMO_PASSWORD` | Optional, your choice. Adds one demo user per role with this password: `sales@`, `manager@`, `finance@`, `vp@` and `admin@dealflow.local` |

Containers need the Workers Paid plan. The app's database password and JWT key are made on the
first deploy and stored only as Worker secrets.

The three apps share one Supabase project. Each has its own schema and its own login, which cannot read the others.

`cloudflare/db/migrate.sh` runs the scripts in `database/` in order and remembers which ones it has run.

## Good to know

- Wrangler prints a notice that this way of scheduling containers is being replaced. It still works.
  Moving later is safe, because all data is in Supabase.
