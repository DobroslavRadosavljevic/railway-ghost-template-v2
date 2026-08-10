# Production Ghost CMS for Railway.
# Waits for MySQL before starting so first-boot migrations do not race the DB.
FROM ghost:6-alpine

USER root
COPY scripts/wait-for-mysql.js /usr/local/bin/wait-for-mysql.js
RUN chmod 755 /usr/local/bin/wait-for-mysql.js

USER node

# Preserve Ghost's docker-entrypoint.sh; replace only the default CMD.
CMD ["sh", "-c", "node /usr/local/bin/wait-for-mysql.js && node current/index.js"]
