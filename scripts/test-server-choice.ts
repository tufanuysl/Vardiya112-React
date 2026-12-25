// bun test ./scripts/test-server-choice.ts
// Telefon kabuğunda sunucu çağrıları yeni sunucu sağlıklıysa ona, değilse eski sunucuya gider.
import { beforeEach, expect, test } from 'bun:test';

const store = new Map<string, string>();
let healthBody: unknown = null;
let healthOk = true;
let fetchFails = false;

(globalThis as any).localStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
  removeItem: (k: string) => void store.delete(k),
};
(globalThis as any).window = { location: { hostname: 'vardiya112-695298772500.europe-west1.run.app', protocol: 'https:' } };
(globalThis as any).fetch = async (url: string) => {
  if (fetchFails) throw new TypeError('network');
  expect(url).toBe('https://vardiya112-210334845324.europe-west1.run.app/api/health');
  return { ok: healthOk, json: async () => healthBody };
};

const load = async () => import(`../src/config/appConfig.ts?${Math.random()}`);

beforeEach(() => {
  store.clear();
  healthOk = true;
  fetchFails = false;
  healthBody = { ok: true, services: { firestoreAdminReady: true } };
});

test('İlk açılışta eski sunucu, sağlık denetimi geçince yeni sunucu', async () => {
  const cfg = await load();
  expect(cfg.resolveApiBaseUrl(false)).toBe('');
  await cfg.refreshServerChoice();
  expect(cfg.resolveApiBaseUrl(false)).toBe('https://vardiya112-210334845324.europe-west1.run.app');
  expect(store.get('vardiya112.serverChoice.v1')).toBe('new');
});

test('Yeni sunucu Firestore erişemiyorsa eski sunucuda kalır', async () => {
  healthBody = { ok: true, services: { firestoreAdminReady: false } };
  const cfg = await load();
  await cfg.refreshServerChoice();
  expect(cfg.resolveApiBaseUrl(false)).toBe('');
});

test('Yeni sunucu kapanınca bir sonraki açılışta eski sunucuya döner', async () => {
  store.set('vardiya112.serverChoice.v1', 'new');
  fetchFails = true;
  const cfg = await load();
  expect(cfg.resolveApiBaseUrl(false)).toBe('https://vardiya112-210334845324.europe-west1.run.app');
  await cfg.refreshServerChoice();
  expect(cfg.resolveApiBaseUrl(false)).toBe('');
  expect(store.get('vardiya112.serverChoice.v1')).toBe('old');
});
