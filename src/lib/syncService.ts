import { NetworkError, postJson } from './apiConfig';
import { markSynced, readSyncBatch } from './registerDatabase';
import { getValidToken } from './stationAuth';

const batchSize = 200;

export type PushResult =
  | { status: 'done' }                // everything that was waiting is on the server
  | { status: 'offline' }             // no connection or server down: try again later
  | { status: 'access-lost' };        // the server no longer accepts this PC

// sends the changes that are waiting in this PC's queue, oldest batches first; safe to call at any time and more than once
export async function pushPendingChanges(stationName: string): Promise<PushResult> {
  for (;;) {
    const batch = await readSyncBatch(stationName, batchSize);
    if (!batch.length) return { status: 'done' };

    const tokenResult = await getValidToken();
    if (tokenResult.status !== 'ok') return tokenResult;

    try {
      const { httpStatus } = await postJson('/api/sync/push', {
        records: batch.map(({ recordId, store, value, deleted, updatedAt }) => ({ recordId, store, value, deleted, updatedAt })),
      }, tokenResult.token);
      if (httpStatus === 401) return { status: 'access-lost' };
      if (httpStatus !== 200) return { status: 'offline' };       // a server problem; the queue is kept
    } catch (error) {
      if (error instanceof NetworkError) return { status: 'offline' };
      throw error;
    }
    await markSynced(batch);
  }
}
