import Dexie from 'dexie';
import { expect, it, vi } from 'vitest';
import { GoalsDB } from '../data/database';
import { createDexieBackend } from '../data/dexieBackend';
import { sharedKey } from '../sync/mirror';
import { createSharing } from '../sync/sharing';

/** Dexie Cloud without the cloud: one signed-in user with access to one space. */
vi.mock('../sync/cloud', async () => {
  const { default: Dexie } = await import('dexie');
  const subject = (value: unknown) => ({ value, subscribe: () => {} });
  class SharedDB extends Dexie {
    override cloud = {
      currentUser: subject({ isLoggedIn: true, userId: 'ana@x.com', email: 'ana@x.com', claims: {} }),
      syncState: subject({ phase: 'in-sync', status: 'connected' }),
      userInteraction: { subscribe: () => {} },
      sync: async () => {},
      login: async () => {},
    } as never;
    constructor() {
      super('fake_cloud');
      this.version(1).stores({ content: 'key, realmId', plans: 'key, realmId', planStates: 'key, realmId', realms: 'realmId', members: 'id, realmId, email', $syncState: '' });
    }
    get store() {
      return this;
    }
    accessible = async () => ['r1'];
  }
  return { SharedDB };
});

it('signs only the shared cards this person added, and corrects a wrong name', async () => {
  const db = new GoalsDB('sharing_local');
  const backend = createDexieBackend(db);
  await backend.initializeApp();
  const cloud = new Dexie('fake_cloud');
  cloud.version(1).stores({ content: 'key, realmId', plans: 'key, realmId', planStates: 'key, realmId', realms: 'realmId', members: 'id, realmId, email', $syncState: '' });
  const at = '2027-01-01T00:00:00.000Z';
  const card = (id: string, owner: string, extra = {}) => ({ key: sharedKey('r1', id), realmId: 'r1', id, owner, title: id, format: 'reel', stage: 'idea', order: 0, createdAt: at, updatedAt: at, ...extra });
  await cloud.table('content').bulkPut([card('mine', 'ana@x.com'), card('theirs', 'bea@x.com'), card('mine-for-bea', 'ana@x.com', { author: 'Bea' })]);
  await cloud.table('members').bulkPut([{ id: 'm1', realmId: 'r1', userId: 'ana@x.com', accepted: new Date() }, { id: 'm2', realmId: 'r1', email: 'bea@x.com', userId: 'bea@x.com', accepted: new Date() }]);

  const sharing = createSharing(db, backend, { databaseUrl: '' });
  await sharing.signIn('ana@x.com');
  await sharing.resume();
  expect(sharing.getState()).toMatchObject({ phase: 'sharing', partner: { email: 'bea@x.com', accepted: true } });
  const authors = async () => Object.fromEntries((await backend.listContent()).map((c) => [c.id, c.author]));
  expect(await authors()).toEqual({ mine: undefined, theirs: undefined, 'mine-for-bea': 'Bea' });

  await sharing.signCards('Eva');
  expect(await authors()).toEqual({ mine: 'Eva', theirs: undefined, 'mine-for-bea': 'Bea' });
  await sharing.signCards('Ana', 'Eva');
  expect(await authors()).toEqual({ mine: 'Ana', theirs: undefined, 'mine-for-bea': 'Bea' });
  await vi.waitFor(async () => expect(await cloud.table('content').get(sharedKey('r1', 'mine'))).toMatchObject({ author: 'Ana' }));
});
