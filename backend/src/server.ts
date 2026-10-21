import { createServer } from 'node:http';
import { app } from './app.js';
import { env } from './config/env.js';
import { logger } from './lib/logger.js';
import { closePrisma } from './lib/prisma.js';
import { closeQueues } from './lib/queues.js';
import { closeRedis } from './lib/redis.js';

const server = createServer(app);

server.listen(env.API_PORT, () => {
  logger.info({ port: env.API_PORT, nodeEnv: env.NODE_ENV }, 'Waliin-Jobs API listening');
});

function shutdown(signal: string): void {
  logger.info({ signal }, 'shutdown initiated');
  server.close(() => {
    void Promise.allSettled([closePrisma(), closeRedis(), closeQueues()]).then(() => {
      process.exit(0);
    });
  });
  setTimeout(() => {
    logger.error('shutdown timed out, forcing exit');
    process.exit(1);
  }, 10_000).unref();
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

process.on('unhandledRejection', (reason) => {
  logger.error({ err: reason }, 'unhandled promise rejection');
});
