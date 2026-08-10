# CREATE_TEMPLATE.md

Practical guide for creating a **working** Railway marketplace template with the CLI.

This was written after shipping [`ghost-cms-v2`](https://railway.com/deploy/ghost-cms-v2). It documents the path that worked, and the failure modes that wasted hours.

Official docs (read these too):

- [Create a Template](https://docs.railway.com/templates/create)
- [CLI templates](https://docs.railway.com/cli/templates)
- [Infrastructure as Code](https://docs.railway.com/infrastructure-as-code)
- [Variables / reference syntax](https://docs.railway.com/variables)

CLI assumed: **Railway CLI ≥ 5.35**.

---

## Golden rule

**Do not publish a template from a project that has never successfully booted.**

Correct order:

1. Build a live project that deploys cleanly
2. Verify public URL / health / logs
3. `railway templates create` from that project
4. Clean the draft in the template editor
5. Publish with valid marketplace metadata

Templates clone project config. If the source project is broken, every one-click deploy will be broken.

---

## Recommended workflow (CLI)

### 0. Prep

```bash
railway whoami --json
railway --version

# Optional: agent skills / docs helpers
railway skills install
```

Install the TypeScript SDK **only if** you will use `.railway/railway.ts`:

```bash
npm init -y
npm install -D railway typescript
```

Without the `railway` npm package, `railway config plan|apply` fails with:

> Could not find Railway configuration support… Install the Railway TypeScript SDK

### 1. Create an empty linked project

```bash
railway init --name my-template-demo --workspace "<Workspace>" --json
railway status --json
```

Save from the JSON:

- `project.id`
- environment name (usually `production`)
- environment `id`

### 2. Provision with imperative CLI (preferred for reliability)

IaC is useful for documenting intent, but in practice **`railway add` + variables + domain + volume** is the reliable path for a first working stack.

#### Databases

```bash
railway add --database mysql --json     # or postgres / redis / mongo
railway service list --json
```

Managed DBs create connection variables automatically (`MYSQLHOST`, `MYSQLPASSWORD`, `DATABASE_URL`, etc.).

#### App service from Docker image

```bash
railway add --image ghost:6-alpine --service Ghost \
  --variables 'NODE_ENV=production' \
  --variables 'database__client=mysql' \
  --variables 'database__connection__host=${{MySQL.MYSQLHOST}}' \
  --variables 'database__connection__port=${{MySQL.MYSQLPORT}}' \
  --variables 'database__connection__database=${{MySQL.MYSQLDATABASE}}' \
  --variables 'database__connection__user=${{MySQL.MYSQLUSER}}' \
  --variables 'database__connection__password=${{MySQL.MYSQLPASSWORD}}' \
  --variables 'url=https://${{RAILWAY_PUBLIC_DOMAIN}}' \
  --json
```

#### App service from GitHub

```bash
railway add \
  --repo owner/repo \
  --branch main \
  --service App \
  --json
```

GitHub source needs Railway ↔ GitHub access. Prefer a **public** repo for public templates.

### 3. Wire variables correctly

Always prefer **reference variables**, not pasted secrets:

```text
${{MySQL.MYSQLHOST}}
${{MySQL.MYSQLPASSWORD}}
https://${{RAILWAY_PUBLIC_DOMAIN}}
http://${{api.RAILWAY_PRIVATE_DOMAIN}}:${{api.PORT}}
```

Generate secrets at template deploy time when needed:

```text
${{secret()}}
${{secret(32, "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789")}}
```

Set / inspect:

```bash
railway variable list --service Ghost --json
railway variable set KEY=value --service Ghost
# reference values must be quoted in shells:
railway variable set 'url=https://${{RAILWAY_PUBLIC_DOMAIN}}' --service Ghost
```

### 4. Attach volumes

Persistent paths **must** be volumes or data is lost on every deploy.

CLI quirk (CLI 5.35):

- Docs/examples show `railway volume add --service X --mount-path /data`
- Actual `volume add` help only accepts `-m/--mount-path`
- Service selector is on the **parent** command: `railway volume -s Ghost …`
- Even `railway volume -s Ghost add -m /path --json` can panic

**Reliable fallback — GraphQL via CLI:**

```bash
railway api \
  'mutation volumeCreate($input: VolumeCreateInput!) {
     volumeCreate(input: $input) { id name }
   }' \
  --variables '{
    "input": {
      "projectId": "<PROJECT_ID>",
      "environmentId": "<ENV_ID>",
      "serviceId": "<SERVICE_ID>",
      "mountPath": "/var/lib/ghost/content",
      "region": "europe-west4-drams3a"
    }
  }'
```

Verify:

```bash
railway volume list --json
railway environment config --json   # look for volumeMounts on the service
```

### 5. Public domain

Generate a Railway domain **before** (or immediately after) setting `url`-style vars that depend on it:

```bash
railway domain --service Ghost --port 2368 --json
```

Use the app’s real listen port. Many images are not on `$PORT`.

Confirm:

```bash
railway domain list --service Ghost --json
railway variable list --service Ghost --json | jq '."RAILWAY_PUBLIC_DOMAIN", .url'
```

### 6. Start command / boot ordering

If service A races service B (classic: app migrates before DB is ready):

- Add a start command that waits for TCP readiness, **or**
- Bake a wait script into a custom Dockerfile

Example pattern:

```bash
python3 - <<'PY' | railway environment edit --json --message "Wait for DB before boot"
import json, sys
cmd = r"""sh -c 'node -e "/* wait for host:port */" && node current/index.js'"""
json.dump({
  "services": {
    "<SERVICE_ID>": {
      "deploy": { "startCommand": cmd }
    }
  }
}, sys.stdout)
PY
```

Notes:

- `environment edit --json` reads the patch from **stdin**
- Prefer service IDs in JSON patches (names do not work there)
- Dot-path form:  
  `railway environment edit --service-config Ghost deploy.startCommand "…"`

### 7. Deploy and verify (mandatory)

```bash
railway redeploy --service Ghost --yes
railway deployment list --service Ghost --json
railway logs --service Ghost --lines 100
curl -sI "https://<domain>/" | head
```

Do **not** call the project done on `QUEUED` / `DEPLOYING`. Wait for `SUCCESS`, then check:

- Runtime logs show a clean boot
- HTTP returns the expected status (often `200`)
- Admin/setup paths work if applicable

Only then create the template.

### 8. Generate template draft from the live project

```bash
railway templates create --project <project-id-or-name> --environment production --json
```

Returns something like:

```json
{
  "id": "48a8b1ea-…",
  "code": "ryph_2",
  "status": "UNPUBLISHED",
  "editorUrl": "https://railway.com/workspace/templates/…"
}
```

Open `editorUrl` and clean the draft:

- Remove junk / debug TCP proxies
- Keep reference variables
- Confirm volumes + public networking
- Confirm start commands
- Do not bake personal secrets into the template

### 9. Write marketplace overview (`TEMPLATE.md`)

First publish **requires** a readme with these sections (exact-ish headings):

```markdown
# Deploy and Host <Product> on Railway

## About Hosting <Product>
…

## Common Use Cases
- …

## Dependencies for <Product> Hosting
- …

### Deployment Dependencies
- …

## Why Deploy <Product> on Railway?
…
```

Publish fails without them:

> `readme: Missing required sections: ## Why Deploy, ## Common Use Cases, ## Dependencies for, ### Deployment Dependencies`

Keep a short marketplace description (**≤ 75 characters**):

```text
Ghost 6 + MySQL with persistent content volume and HTTPS
```

### 10. Publish

```bash
railway templates publish <TEMPLATE_ID> \
  --category CMS \
  --description "Ghost 6 + MySQL with persistent content volume and HTTPS" \
  --readme-file TEMPLATE.md \
  --demo-project <PROJECT_ID> \
  --json
```

Valid categories:

`AI/ML`, `Analytics`, `Authentication`, `Automation`, `Blogs`, `Bots`, `CMS`, `Observability`, `Other`, `Starters`, `Storage`, `Queues`

Success looks like:

```json
{
  "status": "PUBLISHED",
  "code": "ghost-cms-v2",
  "url": "https://railway.com/deploy/ghost-cms-v2"
}
```

Update later with the same command / `railway templates update`.

---

## Using Infrastructure as Code (optional)

File: `.railway/railway.ts`

```ts
import {
  defineRailway,
  group,
  image,
  mysql,
  project,
  service,
  volume,
} from "railway/iac";

export default defineRailway(() => {
  const db = mysql("MySQL");
  const content = volume("ghost-volume", { sizeMB: 5000 });

  const ghost = service("Ghost", {
    source: image("ghost:6-alpine"),
    volumeMounts: { "/var/lib/ghost/content": content },
    env: {
      database__connection__host: db.env.MYSQLHOST,
      url: "https://${{RAILWAY_PUBLIC_DOMAIN}}",
    },
  });

  return project("ghost-cms-v2", {
    resources: [group("Ghost CMS", [ghost, db, content])],
  });
});
```

Commands:

```bash
railway config plan
railway config apply --yes          # only after reviewing the plan
railway config pull --force         # import live project → file
```

### IaC pitfalls learned the hard way

1. **SDK required** — install npm package `railway`.
2. **Partial applies** — `apply` can report success while a service exists only at project level with **no environment instance**. Symptoms:
   - `railway status` lists the service
   - `railway service list` / env config does not
   - `railway domain --service X` → `ServiceInstance not found`
   - next `plan` still wants to create the same service
3. **Orphan cleanup** — `railway service delete` only deletes environment instances. Project-level orphans need GraphQL:

   ```bash
   railway api \
     'mutation serviceDelete($id: String!) { serviceDelete(id: $id) }' \
     --var id=<SERVICE_ID>
   ```

4. **`config pull` is literal** — it may dump platform defaults, managed DB start commands, and incomplete groups. Clean the file before treating it as source of truth.
5. **Do not dual-manage** a service with both `railway.json` and `.railway/railway.ts`.

**Practical recommendation:** use IaC to *document* the finished stack (`config pull` + cleanup), but provision the first working project with imperative CLI.

---

## Verification checklist (before `templates create`)

- [ ] Every service has a successful latest deployment (`SUCCESS`)
- [ ] App HTTP path returns expected status
- [ ] DB stays private (no leftover public TCP proxy unless intentional)
- [ ] Volumes mounted on the correct paths
- [ ] Cross-service vars use `${{Service.VAR}}` references
- [ ] Public URL vars use `https://${{RAILWAY_PUBLIC_DOMAIN}}` (or custom domain)
- [ ] Start/wait logic handles cold DB boot
- [ ] No personal API keys committed as literals
- [ ] `railway logs` show a clean steady state (not crash loops)
- [ ] Replica count is intentional (many apps are single-instance)

---

## Troubleshooting playbook

### Service exists but won’t domain / deploy

Check for orphan project service without environment instance:

```bash
railway status --json
railway service list --json
railway environment config --json
```

Delete orphan via `railway api` `serviceDelete`, recreate with `railway add`.

### Volume CLI panics / ignores `--service`

Use `railway api` `volumeCreate` (see above). Then confirm mounts in `environment config`.

### App crashes with migration / lock errors

Often caused by **two concurrent first boots**. Fix once:

1. Stop crash-looping deploys
2. Unlock / repair DB state
3. Redeploy **one** instance

Example (temporary MySQL TCP proxy + docker client):

```bash
railway tcp-proxy create --port 3306 --service MySQL --json
# wait until syncStatus=ACTIVE
docker run --rm mysql:8.4 \
  mysql -h <proxy-host> -P <proxy-port> -uroot -p"$MYSQL_ROOT_PASSWORD" "$MYSQL_DATABASE" \
  -e "UPDATE migrations_lock SET locked=0;"
railway tcp-proxy delete <proxy-id> --service MySQL --yes
railway redeploy --service Ghost --yes
```

Always delete temporary DB public proxies afterward.

### SSH into services fails

```text
Host key verification failed
No registered SSH keys found
```

```bash
railway ssh keys add -k ~/.ssh/<key>.pub -n agent-key
# then retry; if host-key issues persist, prefer tcp-proxy / connect tunnel for DB work
```

### Publish rejected

| Error | Fix |
|-------|-----|
| description > 75 chars | Shorten `--description` |
| missing readme sections | Use the `TEMPLATE.md` skeleton above |
| wrong category | Use a value from the valid list |

### Healthchecks kill Ghost-like apps

Some apps redirect public paths to the canonical `url`. Railway healthchecks need a direct `200`. Prefer **no HTTP healthcheck** unless you have a path that returns 200 without redirects.

---

## Repo layout for a template project

Suggested files in the companion GitHub repo:

```text
.
├── CREATE_TEMPLATE.md      # this guide
├── TEMPLATE.md             # marketplace overview (required sections)
├── README.md               # human docs + deploy button
├── Dockerfile              # optional custom image / wait scripts
├── docker-compose.yml      # local smoke test
├── .railway/
│   └── railway.ts          # IaC mirror of the live stack
├── package.json            # railway + typescript if using IaC
└── scripts/                # wait-for-db, etc.
```

Deploy button:

```markdown
[![Deploy on Railway](https://railway.com/button.svg)](https://railway.com/deploy/<template-code>)
```

---

## Minimal end-to-end script shape

```bash
set -euo pipefail

railway init --name demo --workspace "$WS" --json
railway add --database mysql --json
railway add --image ghost:6-alpine --service Ghost \
  --variables 'database__client=mysql' \
  --variables 'database__connection__host=${{MySQL.MYSQLHOST}}' \
  --variables 'database__connection__port=${{MySQL.MYSQLPORT}}' \
  --variables 'database__connection__database=${{MySQL.MYSQLDATABASE}}' \
  --variables 'database__connection__user=${{MySQL.MYSQLUSER}}' \
  --variables 'database__connection__password=${{MySQL.MYSQLPASSWORD}}' \
  --variables 'url=https://${{RAILWAY_PUBLIC_DOMAIN}}' \
  --variables 'NODE_ENV=production' \
  --json

# volume via API if CLI is flaky
# start command via environment edit --json if boot races exist

railway domain --service Ghost --port 2368 --json

# poll deployments → SUCCESS, curl site, check logs

railway templates create --json
railway templates publish "$TEMPLATE_ID" \
  --category CMS \
  --description "Short description under 75 characters........" \
  --readme-file TEMPLATE.md \
  --demo-project "$PROJECT_ID" \
  --json
```

---

## What “good” looks like (Ghost example)

Working reference from this repo:

| Piece | Value |
|-------|--------|
| Live demo project | `ghost-cms-v2` |
| Template code | `ghost-cms-v2` |
| Marketplace URL | https://railway.com/deploy/ghost-cms-v2 |
| Site | public Railway domain, HTTP `200` |
| Admin | `/ghost` HTTP `200` |
| Data | MySQL private + volume `/var/lib/ghost/content` |
| Boot | wait-for-MySQL start command |

---

## Summary

1. **Ship a green live project first**
2. Prefer **CLI provisioning** over trusting a first-time IaC apply
3. Use **reference variables** and generate secrets with `${{secret()}}`
4. Attach volumes with API fallback when CLI misbehaves
5. Generate a domain and verify HTTP before templating
6. `templates create` → clean draft → `templates publish` with strict readme/description rules
7. Keep a cleaned `.railway/railway.ts` as documentation, not as the only provisioning path

If a step fails, fix the **live project** until it is healthy. Never paper over a broken demo by publishing anyway.
