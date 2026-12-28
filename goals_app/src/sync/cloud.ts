/**
 * The shared space's database: a local copy that Dexie Cloud keeps in sync. Loaded on demand, so
 * the app doesn't run it nor contact its server for people who don't share.
 */
import Dexie, { type Table } from 'dexie';
import dexieCloud, { type DexieCloudTable } from 'dexie-cloud-addon';
import type { SharedRow, SharedStore } from './mirror';

export class SharedDB extends Dexie {
  content!: Table<SharedRow, string>;
  /** No longer shared (see core/sync); kept so that stopping also removes what is left of them. */
  plans!: Table<SharedRow, string>;
  planStates!: Table<SharedRow, string>;
  declare realms: DexieCloudTable<{ realmId: string; name: string; owner: string }, 'realmId'>;

  constructor(name: string, databaseUrl: string) {
    super(name, { addons: [dexieCloud] });
    this.version(1).stores({
      content: 'key, realmId',
      plans: 'key, realmId',
      planStates: 'key, realmId',
      realms: '@realmId',
      members: '@id, realmId, email',
      roles: '[realmId+name]',
    });
    this.cloud.configure({ databaseUrl, customLoginGui: true, nameSuffix: false, tryUseServiceWorker: false, socialAuth: false });
  }

  get store(): SharedStore {
    return this as unknown as SharedStore;
  }

  /**
   * The spaces the server lets this person use. It is stored together with the data it gives access
   * to, so inside a transaction it says whether missing records were deleted or just taken away.
   */
  async accessible(): Promise<string[]> {
    const state = (await this.table('$syncState').get('syncState')) as { realms?: string[] } | undefined;
    return (state?.realms ?? []).filter((id) => id !== 'rlm-public' && id !== this.cloud.currentUserId);
  }
}
