import 'dotenv/config';
import { Client } from 'pg';

const connectionString = process.env.DATABASE_URL;
if (!connectionString) throw new Error('DATABASE_URL is not configured');

const target = new URL(connectionString);
const database = target.pathname.slice(1).split('?')[0];
const localHosts = new Set(['localhost', '127.0.0.1', '::1']);
const allowedDatabases = new Set(['waliin_jobs', 'waliin_jobs_test']);

if (target.protocol !== 'postgresql:' || !localHosts.has(target.hostname) || !allowedDatabases.has(database)) {
  throw new Error('Refusing to query: DATABASE_URL is not an approved local development database target');
}

const client = new Client({ connectionString, connectionTimeoutMillis: 5000, query_timeout: 5000 });
try {
  await client.connect();
  const result = await client.query<{
    database: string;
    username: string;
    serverAddress: string | null;
    serverPort: number | null;
  }>(
    'SELECT current_database() AS database, current_user AS username, inet_server_addr()::text AS "serverAddress", inet_server_port() AS "serverPort"',
  );
  console.log(JSON.stringify({
    configuredHost: target.hostname,
    configuredPort: target.port || '5432',
    ...result.rows[0],
  }));
} finally {
  await client.end().catch(() => undefined);
}