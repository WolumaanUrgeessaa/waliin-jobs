import { runSeed } from '../src/seed/run.js';

runSeed()
  .then(() => {
    process.exit(0);
  })
  .catch((err: unknown) => {
    console.error(err);
    process.exit(1);
  });
