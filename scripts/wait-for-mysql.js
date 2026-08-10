#!/usr/bin/env node
/**
 * Wait until MySQL accepts TCP connections before Ghost boots.
 * Prevents first-boot migration failures when Ghost starts before MySQL is ready.
 */
const net = require("net");

const host = process.env.database__connection__host || process.env.MYSQLHOST;
const port = Number(
  process.env.database__connection__port || process.env.MYSQLPORT || 3306
);
const timeoutMs = Number(process.env.MYSQL_WAIT_TIMEOUT_MS || 120000);
const intervalMs = Number(process.env.MYSQL_WAIT_INTERVAL_MS || 2000);

if (!host) {
  console.error(
    "[wait-for-mysql] Missing database__connection__host (or MYSQLHOST)"
  );
  process.exit(1);
}

const started = Date.now();

function attempt() {
  const socket = net.connect({ host, port }, () => {
    socket.end();
    const elapsed = ((Date.now() - started) / 1000).toFixed(1);
    console.log(
      `[wait-for-mysql] MySQL is ready at ${host}:${port} (waited ${elapsed}s)`
    );
    process.exit(0);
  });

  socket.on("error", () => {
    socket.destroy();
    if (Date.now() - started >= timeoutMs) {
      console.error(
        `[wait-for-mysql] Timed out after ${timeoutMs}ms waiting for ${host}:${port}`
      );
      process.exit(1);
    }
    setTimeout(attempt, intervalMs);
  });
}

console.log(`[wait-for-mysql] Waiting for MySQL at ${host}:${port} ...`);
attempt();
