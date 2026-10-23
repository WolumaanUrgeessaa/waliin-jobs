import type { SourceType } from '../../generated/prisma/client.js';
import { apiAdapter } from './api.js';
import { csvAdapter } from './csv.js';
import { htmlAdapter } from './html.js';
import { manualAdapter } from './manual.js';
import { rssAdapter } from './rss.js';
import type { SourceAdapter } from '../types.js';

const adapters = new Map<SourceType, SourceAdapter>([
  ['API', apiAdapter],
  ['RSS', rssAdapter],
  ['CSV', csvAdapter],
  ['HTML', htmlAdapter],
  ['MANUAL', manualAdapter],
]);

export function getAdapter(sourceType: SourceType): SourceAdapter {
  const adapter = adapters.get(sourceType);
  if (!adapter) {
    throw new Error(`Adapter for source type ${sourceType} is not implemented yet`);
  }
  return adapter;
}
