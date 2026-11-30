import { DBSchema, IDBPDatabase, openDB } from 'idb';
import { LayerImage } from '../models/layerImage';

export type Side = 'left' | 'right';

export interface TrialResponse {
  left: string;
  right: string;
  choice: string;
  side: Side;
  ms: number;
  rotated: boolean;
  repeatOf?: number;
}

export interface AbTestSession {
  testHash: string;
  session: number;
  startedAt: string;
  complete: boolean;
  trials: TrialResponse[];
}

interface PrerenderedResult {
  key: string;
  result: LayerImage;
}

interface AbTestSchema extends DBSchema {
  results: { key: string; value: PrerenderedResult };
  sessions: { key: [string, number]; value: AbTestSession };
}

const DATABASE_NAME = 'terrain-ab-test';
const DATABASE_VERSION = 1;

export class AbTestStore {
  private database?: Promise<IDBPDatabase<AbTestSchema>>;

  async hasResult(key: string) {
    const database = await this.open();
    return (await database.getKey('results', key)) !== undefined;
  }

  async loadResult(key: string) {
    const database = await this.open();
    return (await database.get('results', key))?.result;
  }

  async saveResult(key: string, result: LayerImage) {
    const database = await this.open();
    await database.put('results', { key, result });
  }

  async listSessions(testHash: string) {
    const database = await this.open();
    const sessions = await database.getAll('sessions');
    return sessions
      .filter((session) => session.testHash === testHash)
      .sort((a, b) => a.session - b.session);
  }

  async saveSession(session: AbTestSession) {
    const database = await this.open();
    await database.put('sessions', session);
  }

  private open() {
    this.database ??= openDB<AbTestSchema>(DATABASE_NAME, DATABASE_VERSION, {
      upgrade(database) {
        database.createObjectStore('results', { keyPath: 'key' });
        database.createObjectStore('sessions', { keyPath: ['testHash', 'session'] });
      },
    });
    return this.database;
  }
}
