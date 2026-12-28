/**
 * Sharing the content board, research and money with one other person: signing in, inviting, and
 * keeping the mirror running. The screens read `getState()` and call the actions.
 */
import { liveQuery } from 'dexie';
import type { GoalsBackend } from '../api';
import { SHARED_TABLES } from '../core/sync';
import { DataError } from '../core/utils';
import type { GoalsDB } from '../data/database';
import type { SharedDB } from './cloud';
import { connectMirror, disconnectMirror, mirror, SHARING_META_KEY, type SharingMeta } from './mirror';

export type SharingPhase = 'signedOut' | 'signedIn' | 'sharing';

export type SharingPrompt =
  /** The code sent by email. */
  | { type: 'code'; email?: string; error?: string; submit: (code: string) => void; cancel: () => void }
  /** The session ran out and the email is needed again. */
  | { type: 'email'; error?: string; submit: (email: string) => void; cancel: () => void }
  | { type: 'message'; error: string; submit: () => void; cancel: () => void };

export interface SharingState {
  /** False until the first check is done. */
  ready: boolean;
  phase: SharingPhase;
  email?: string;
  prompt?: SharingPrompt;
  /** Invitations from other people waiting for an answer. */
  invites: { id: string; from: string }[];
  /** A space of ours not connected on this device, e.g. after signing in on a second one. */
  existing?: { realmId: string; partner: string };
  partner?: { email: string; accepted: boolean };
  sync: 'ok' | 'syncing' | 'offline' | 'error';
  /** Days of use left in the free trial, if the account is in one. */
  daysLeft?: number;
  expired?: boolean;
  /** The other person stopped sharing. Everything stayed on this device. */
  ended?: boolean;
}

export interface Sharing {
  getState: () => SharingState;
  subscribe: (listener: () => void) => () => void;
  /** Called when the other person's changes have reached this device. */
  onChange: (listener: () => void) => () => void;
  /** Call once at startup. Contacts nobody unless this device had signed in. */
  start: () => Promise<void>;
  signIn: (email: string) => Promise<void>;
  signOut: () => Promise<void>;
  /** Creates the shared space with this device's content board, and invites someone. */
  invite: (email: string) => Promise<void>;
  accept: (inviteId: string) => Promise<void>;
  reject: (inviteId: string) => Promise<void>;
  /** Connects this device to `existing`. */
  resume: () => Promise<void>;
  /** Ends sharing for both. Each keeps a copy of everything. */
  stop: () => Promise<void>;
  /** Puts `name` as the author of the shared cards this person added (those without one, or with `previous`). */
  signCards: (name: string, previous?: string) => Promise<void>;
  /** Asks the server for news, e.g. invitations. */
  refresh: () => Promise<void>;
  dismissEnded: () => void;
}

export interface SharingOptions {
  databaseUrl: string;
  name?: string;
}

interface Member {
  id: string;
  realmId: string;
  userId?: string;
  email?: string;
  accepted?: Date;
  rejected?: Date;
  invitedBy?: { name?: string; email?: string };
}

/** Remembers that this device signed in, to reconnect at the next start. */
const ACCOUNT_META_KEY = 'sharingAccount';
const TIMEOUT_MS = 15_000;
const RETRY_MS = 10_000;
const normal = (email?: string) => email?.trim().toLowerCase() ?? '';
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function createSharing(db: GoalsDB, backend: Pick<GoalsBackend, 'clearDemoData' | 'updateContent'>, { databaseUrl, name = 'goals_shared' }: SharingOptions): Sharing {
  let state: SharingState = { ready: false, phase: 'signedOut', invites: [], sync: 'ok' };
  const listeners = new Set<() => void>();
  const changeListeners = new Set<() => void>();
  const set = (patch: Partial<SharingState>) => {
    state = { ...state, ...patch };
    listeners.forEach((l) => l());
  };

  let cloud: SharedDB | undefined;
  let opening: Promise<SharedDB> | undefined;
  const open = () =>
    (opening ??= (async () => {
      const { SharedDB } = await import('./cloud');
      const c = new SharedDB(name, databaseUrl);
      await c.open();
      watch(c);
      cloud = c;
      return c;
    })().catch((e) => {
      opening = undefined;
      throw e;
    }));
  const need = () => {
    if (!cloud) throw new DataError('CONFLICT', 'Sign in first');
    return cloud;
  };

  const connected = async () => ((await db.meta.get(SHARING_META_KEY))?.value as SharingMeta | undefined)?.realmId;
  const me = (c: SharedDB) => {
    const user = c.cloud.currentUser.value;
    return { loggedIn: !!user.isLoggedIn, id: user.userId ?? '', email: normal(user.email ?? user.userId) };
  };
  const isMe = (c: SharedDB, m: Member) => (m.userId ? m.userId === me(c).id : normal(m.email) === me(c).email);
  const members = (c: SharedDB, realmId?: string) => (realmId ? c.members.where({ realmId }).toArray() : c.members.toArray()) as Promise<Member[]>;

  // ── Mirroring ────────────────────────────────────────────────────────────
  let timer: ReturnType<typeof setTimeout> | undefined;
  let running: Promise<void> | undefined;
  let again = false;
  let failed = false;

  const schedule = (ms = 100) => {
    clearTimeout(timer);
    timer = setTimeout(() => void run(), ms);
  };
  /** One round at a time, also across tabs. */
  const run = (): Promise<void> => {
    if (running) {
      again = true;
      return running;
    }
    running = (async () => {
      try {
        const locks = globalThis.navigator?.locks;
        await (locks ? locks.request(`${name}-mirror`, () => round()) : round());
        failed = false;
      } catch (e) {
        failed = true;
        console.warn('Sharing: could not sync, will retry', e);
        schedule(RETRY_MS);
      } finally {
        running = undefined;
        if (again) {
          again = false;
          schedule();
        }
      }
      await update();
    })();
    return running;
  };
  const round = async () => {
    const c = cloud;
    const realmId = await connected();
    if (!c || !realmId || !me(c).loggedIn) return;
    const result = await mirror(db, c.store, realmId, async () => (await c.accessible()).includes(realmId));
    if (result === 'changed') changeListeners.forEach((l) => l());
    if (result === 'gone') await checkEnded(c, realmId);
  };
  /** No access: over for good only if a complete answer from the server says so. */
  const checkEnded = async (c: SharedDB, realmId: string) => {
    const s = (await c.table('$syncState').get('syncState')) as { initiallySynced?: boolean; realms?: string[] } | undefined;
    if (!me(c).loggedIn || !s?.initiallySynced || !s.realms?.includes(me(c).id) || s.realms.includes(realmId)) return;
    if ((await connected()) !== realmId) return;
    await disconnectMirror(db);
    set({ ended: true });
  };

  // ── What the screens see ─────────────────────────────────────────────────
  const watch = (c: SharedDB) => {
    const onData = { next: () => schedule(), error: (e: unknown) => console.warn('Sharing:', e) };
    liveQuery(() => Promise.all([...SHARED_TABLES.map((t) => db.table(t).toArray()), db.meta.get(SHARING_META_KEY)])).subscribe(onData);
    liveQuery(() =>
      Promise.all([c.content.toArray(), c.members.toArray(), c.accessible()]),
    ).subscribe(onData);
    c.cloud.currentUser.subscribe(() => schedule());
    c.cloud.syncState.subscribe(() => void update());
    c.cloud.userInteraction.subscribe((ui) => set({ prompt: toPrompt(ui) }));
  };

  let lastEmail: string | undefined;
  const toPrompt = (ui: SharedDB['cloud']['userInteraction']['value']): SharingPrompt | undefined => {
    if (!ui) return undefined;
    const error = ui.alerts.find((a) => a.type === 'error')?.messageCode;
    const cancel = () => ui.onCancel();
    if (ui.type === 'otp') return { type: 'code', email: lastEmail, error, submit: (otp) => ui.onSubmit({ otp: otp.trim() }), cancel };
    if (ui.type === 'email') return { type: 'email', error, submit: (email) => ui.onSubmit({ email: (lastEmail = normal(email)) }), cancel };
    return { type: 'message', error: error ?? 'GENERIC_ERROR', submit: () => ui.onSubmit({}), cancel };
  };

  const update = async () => {
    const c = cloud;
    if (!c) return;
    const user = me(c);
    const [realmId, all, spaces] = await Promise.all([connected(), members(c), c.accessible()]);
    const partnerOf = (id: string) => {
      const other = all.filter((m) => m.realmId === id && !isMe(c, m) && !m.rejected).sort((a, b) => Number(!!b.accepted) - Number(!!a.accepted))[0];
      return other && { email: other.email ?? other.userId ?? '', accepted: !!other.accepted };
    };
    const license = c.cloud.currentUser.value.license;
    const sync = c.cloud.syncState.value;
    // One without anybody else is a leftover: the next invitation removes it.
    const unlinked = spaces.flatMap((id) => (id !== realmId && partnerOf(id) ? [{ realmId: id, partner: partnerOf(id)!.email }] : []))[0];
    set({
      ready: true,
      phase: !user.loggedIn ? 'signedOut' : realmId ? 'sharing' : 'signedIn',
      email: user.loggedIn ? user.email : undefined,
      invites: user.loggedIn
        ? all.filter((m) => m.realmId !== realmId && !spaces.includes(m.realmId) && isMe(c, m) && !m.accepted && !m.rejected).map((m) => ({ id: m.id, from: m.invitedBy?.email || m.invitedBy?.name || '' }))
        : [],
      existing: user.loggedIn && !realmId ? unlinked : undefined,
      partner: realmId ? partnerOf(realmId) : undefined,
      sync: failed || sync.phase === 'error' ? 'error' : sync.phase === 'offline' || sync.status === 'offline' ? 'offline' : sync.phase === 'in-sync' ? 'ok' : 'syncing',
      daysLeft: license?.type === 'eval' ? license.evalDaysLeft : undefined,
      expired: (license && license.status !== 'ok') || (!!sync.license && sync.license !== 'ok'),
    });
  };

  // ── Actions ──────────────────────────────────────────────────────────────
  const push = (c: SharedDB) => c.cloud.sync({ purpose: 'push', wait: true });
  const pull = (c: SharedDB) => c.cloud.sync({ purpose: 'pull', wait: true });
  const online = async (sync: Promise<void>) => {
    try {
      await sync;
    } catch (e) {
      throw new DataError('OFFLINE', 'Could not reach the server', e);
    }
  };
  const until = async (c: SharedDB, done: () => Promise<boolean>) => {
    const end = Date.now() + TIMEOUT_MS;
    for (let i = 0; !(await done()); i++) {
      if (Date.now() > end) throw new DataError('OFFLINE', 'The server did not answer');
      await wait(250);
      if (i % 8 === 7) await pull(c).catch(() => {});
    }
  };
  const connect = async (c: SharedDB, realmId: string) => {
    await until(c, async () => (await c.accessible()).includes(realmId));
    await online(pull(c));
    await backend.clearDemoData(); // the examples are not worth sharing
    await connectMirror(db, realmId);
    set({ ended: false });
    await run();
    changeListeners.forEach((l) => l());
  };
  /** Leaves a space. The other person loses access first, so nothing looks deleted to them. */
  const leave = async (c: SharedDB, realmId: string) => {
    const everyone = await members(c, realmId);
    const owned = (await c.realms.get(realmId))?.owner === me(c).id;
    if (!owned) {
      await c.members.bulkDelete(everyone.filter((m) => isMe(c, m)).map((m) => m.id));
      return online(push(c));
    }
    await c.members.bulkDelete(everyone.filter((m) => !isMe(c, m)).map((m) => m.id));
    await online(push(c));
    for (const t of [c.content, c.plans, c.planStates]) await t.where({ realmId }).delete();
    await c.realms.delete(realmId);
    await online(push(c));
  };
  const leaveAll = async (c: SharedDB) => {
    await disconnectMirror(db);
    await running;
    for (const realmId of await c.accessible()) await leave(c, realmId);
  };

  let busy = Promise.resolve();
  /** Actions run one after another, and the state is up to date when they finish. */
  const action = <A extends unknown[]>(fn: (...args: A) => Promise<void>) => (...args: A): Promise<void> => {
    const result = busy.then(() => fn(...args)).finally(update);
    busy = result.catch(() => {});
    return result;
  };

  return {
    getState: () => state,
    subscribe: (l) => (listeners.add(l), () => void listeners.delete(l)),
    onChange: (l) => (changeListeners.add(l), () => void changeListeners.delete(l)),
    start: action(async () => {
      if ((await db.meta.get(ACCOUNT_META_KEY)) || (await connected())) await open();
      else set({ ready: true });
    }),
    // Not an action: it stays open while the person looks for the code.
    signIn: async (email) => {
      const c = await open().catch((e) => {
        throw new DataError('OFFLINE', 'Could not load sharing', e);
      });
      lastEmail = normal(email);
      await c.cloud.login({ email: lastEmail, grant_type: 'otp' });
      if (!me(c).loggedIn) return;
      await db.meta.put({ key: ACCOUNT_META_KEY, value: true });
      await pull(c).catch(() => {});
      await update();
    },
    signOut: action(async () => {
      const c = need();
      await run();
      await push(c).catch(() => {});
      await disconnectMirror(db);
      await c.cloud.logout({ force: true });
      await db.meta.delete(ACCOUNT_META_KEY);
    }),
    invite: action(async (address) => {
      const c = need();
      const email = normal(address);
      if (!/^\S+@\S+\.\S+$/.test(email)) throw new DataError('VALIDATION', 'Invalid email', ['email: Invalid email']);
      if (email === me(c).email) throw new DataError('VALIDATION', 'That is your own email', ['email: Own email']);
      if (await connected()) throw new DataError('CONFLICT', 'Already sharing');
      await leaveAll(c); // leftovers of an earlier attempt
      const realmId = await c.realms.add({ name: 'Metas' } as never);
      const add = () => c.members.add({ realmId, email, invite: true, permissions: { manage: ['content'] } } as never);
      await add();
      await online(push(c));
      await until(c, async () => (await c.accessible()).includes(realmId));
      // The server has been seen to drop an invitation sent right after another space was deleted.
      await online(pull(c));
      if (!(await members(c, realmId)).some((m) => normal(m.email) === email)) {
        await add();
        await online(push(c));
      }
      await connect(c, realmId);
    }),
    accept: action(async (id) => {
      const c = need();
      const invite = (await c.members.get(id)) as Member | undefined;
      if (!invite) throw new DataError('NOT_FOUND', 'The invitation is no longer there');
      await leaveAll(c); // e.g. both invited each other
      await c.members.update(id, { accepted: new Date() });
      await online(push(c));
      await connect(c, invite.realmId);
    }),
    reject: action(async (id) => {
      const c = need();
      await c.members.update(id, { rejected: new Date() });
      await online(push(c));
    }),
    resume: action(async () => {
      const c = need();
      const realmId = state.existing?.realmId;
      if (realmId) await connect(c, realmId);
    }),
    stop: action(async () => {
      const c = need();
      await run(); // both keep the latest version
      await leaveAll(c);
    }),
    signCards: action(async (author, previous) => {
      const c = need();
      const realmId = await connected();
      if (!realmId) return;
      await run();
      const rows = await c.content.where({ realmId }).toArray();
      const mine = new Set(rows.filter((r) => r.owner === me(c).id).map((r) => r.id));
      for (const card of await db.content.toArray()) {
        if (mine.has(card.id) && (card.author ?? previous) === previous) await backend.updateContent(card.id, { author });
      }
      changeListeners.forEach((l) => l());
    }),
    refresh: async () => {
      if (cloud && me(cloud).loggedIn) await pull(cloud).catch(() => {});
      await update();
    },
    dismissEnded: () => set({ ended: false }),
  };
}
