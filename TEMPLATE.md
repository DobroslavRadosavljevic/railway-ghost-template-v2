# Deploy and Host Ghost CMS on Railway

Run Ghost 6 on Railway with MySQL 8, persistent content storage, private networking, and a Railway public domain.

## About Hosting Ghost CMS

Ghost is an open-source publishing platform for blogs, newsletters, and membership sites. This template provisions:

- `Ghost`: official `ghost:6-alpine` image on port `2368`, with a MySQL readiness wait before boot
- `MySQL`: Railway-managed MySQL on private networking
- Persistent Ghost content volume at `/var/lib/ghost/content`
- `url` wired to `https://${{RAILWAY_PUBLIC_DOMAIN}}`

## Dependencies

- Ghost stores posts and members in MySQL
- Uploaded media and themes live on the Ghost content volume
- Optional SMTP for member auth and newsletters

## After you deploy

1. Open the Ghost public URL and complete first-admin setup at `/ghost`
2. Add SMTP variables if you need members or newsletters
3. Keep Ghost as a single instance unless you redesign storage and queues for scale

## Why deploy Ghost CMS on Railway?

Railway hosts the full stack — Ghost, MySQL, volumes, HTTPS — so you can publish without managing servers.
