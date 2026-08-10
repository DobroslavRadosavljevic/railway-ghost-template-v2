import {
  defineRailway,
  github,
  group,
  mysql,
  project,
  service,
  volume,
} from "railway/iac";

/**
 * Fully configured Ghost CMS on Railway:
 * - Ghost 6 via this repo's Dockerfile (MySQL readiness wait)
 * - Managed MySQL
 * - Persistent content volume at /var/lib/ghost/content
 * - Public URL wired to Railway's generated domain
 */
export default defineRailway(() => {
  const db = mysql("MySQL");

  const content = volume("ghost-content", {
    sizeMB: 5120,
  });

  const ghost = service("Ghost", {
    source: github("DobroslavRadosavljevic/railway-ghost-template-v2", {
      branch: "main",
    }),
    volumeMounts: {
      "/var/lib/ghost/content": content,
    },
    env: {
      NODE_ENV: "production",
      database__client: "mysql",
      database__connection__host: db.env.MYSQLHOST,
      database__connection__port: db.env.MYSQLPORT,
      database__connection__database: db.env.MYSQLDATABASE,
      database__connection__user: db.env.MYSQLUSER,
      database__connection__password: db.env.MYSQLPASSWORD,
      url: "https://${{RAILWAY_PUBLIC_DOMAIN}}",
      server__host: "0.0.0.0",
      server__port: "2368",
    },
  });

  const stack = group("Ghost CMS", [ghost, db, content]);

  return project("ghost-cms", {
    resources: [stack],
  });
});
