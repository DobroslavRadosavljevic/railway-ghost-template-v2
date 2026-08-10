import {
  defineRailway,
  group,
  image,
  mysql,
  project,
  service,
  volume,
} from "railway/iac";

/**
 * Fully configured Ghost CMS on Railway.
 * Live reference project: ghost-cms-v2
 */
export default defineRailway(() => {
  const db = mysql("MySQL");

  const content = volume("ghost-volume", {
    sizeMB: 5000,
  });

  const ghost = service("Ghost", {
    source: image("ghost:6-alpine"),
    // Wait for MySQL before Ghost boots (avoids first-boot migration races).
    start:
      'sh -c \'node -e "const n=require(\\"net\\");const h=process.env.database__connection__host;const p=+(process.env.database__connection__port||3306);const t=Date.now();(function w(){const s=n.connect(p,h,()=>{s.end();console.log(\\"mysql ready\\");process.exit(0)});s.on(\\"error\\",()=>{if(Date.now()-t>120000)process.exit(1);setTimeout(w,2000)})})()" && node current/index.js\'',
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
      // Resend SMTP — set secrets in Railway Variables (do not commit API keys).
      // Required on Pro+ for outbound SMTP. See .env.example for local compose.
      mail__transport: "SMTP",
      mail__options__host: "smtp.resend.com",
      mail__options__port: "465",
      mail__options__secure: "true",
      mail__options__auth__user: "resend",
      // mail__from / mail__options__auth__pass: set in dashboard or CLI
    },
  });

  const stack = group("Ghost CMS", [ghost, db, content]);

  return project("ghost-cms-v2", {
    resources: [stack],
  });
});
