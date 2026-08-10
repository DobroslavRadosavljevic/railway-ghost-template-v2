# Ghost CMS on Railway

One-click / CLI template that deploys a **fully configured Ghost 6** publishing platform with MySQL, persistent content storage, private DB networking, and a public HTTPS domain.

## What gets deployed

| Service | Source | Purpose |
|---------|--------|---------|
| **Ghost** | `ghost:6-alpine` | CMS, admin (`/ghost`), Content API |
| **MySQL** | Railway MySQL | Production content database |
| **Volume** | `/var/lib/ghost/content` | Themes, images, and settings across deploys |

Ghost waits for MySQL to accept connections before starting, which avoids first-boot migration races.

## Deploy on Railway

### Option A — Marketplace template

[![Deploy on Railway](https://railway.com/button.svg)](https://railway.com/deploy/ghost-cms-v2)

### Option B — Railway CLI (this repo)

```bash
# From this directory (Railway CLI ≥ 5.35)
railway init --name ghost-cms
railway add --database mysql --json
railway add --image ghost:6-alpine --service Ghost --json
railway volume add --service Ghost --mount-path /var/lib/ghost/content --json

railway variable set \
  NODE_ENV=production \
  database__client=mysql \
  'database__connection__host=${{MySQL.MYSQLHOST}}' \
  'database__connection__port=${{MySQL.MYSQLPORT}}' \
  'database__connection__database=${{MySQL.MYSQLDATABASE}}' \
  'database__connection__user=${{MySQL.MYSQLUSER}}' \
  'database__connection__password=${{MySQL.MYSQLPASSWORD}}' \
  'url=https://${{RAILWAY_PUBLIC_DOMAIN}}' \
  server__host=0.0.0.0 \
  server__port=2368 \
  --service Ghost

railway domain --service Ghost --port 2368
railway redeploy --service Ghost --yes
```

Infrastructure as Code lives in [`.railway/railway.ts`](.railway/railway.ts). Apply with:

```bash
railway config plan
railway config apply   # after reviewing the plan
```

## After deploy

1. Open `https://<your-domain>/ghost`
2. Create the admin account and publication
3. Wire **Resend SMTP** for transactional email (Pro+ required for outbound SMTP):

```bash
railway variable set \
  mail__transport=SMTP \
  'mail__from=noreply@yourdomain.com' \
  mail__options__host=smtp.resend.com \
  mail__options__port=465 \
  mail__options__secure=true \
  mail__options__auth__user=resend \
  --service Ghost

printf '%s' 're_YOUR_API_KEY' | railway variable set mail__options__auth__pass --stdin --service Ghost
```

`mail__from` must use a domain verified in Resend. Bulk newsletters still need Mailgun in Ghost Admin.

## Local development

```bash
cp .env.example .env   # set Resend mail__from + mail__options__auth__pass
docker compose up --build
```

Then open http://localhost:2368/ghost. Mail vars are documented in `.env.example` and passed through `docker-compose.yml`.

## Notes

- Ghost requires **MySQL** in production (not Postgres).
- Keep a **single Ghost replica** unless you redesign sessions, media, and job queues for horizontal scale.
- Do not set an HTTP healthcheck path on Ghost by default — Ghost redirects many public paths to the canonical `url`, and Railway healthchecks need a direct `200`.
- Custom themes uploaded in admin persist on the content volume.

## Creating Railway templates

See [CREATE_TEMPLATE.md](CREATE_TEMPLATE.md) for the full CLI workflow, publish requirements, and pitfalls learned while shipping this template.

## License

MIT
