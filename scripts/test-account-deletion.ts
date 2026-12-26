import assert from 'node:assert/strict';
import { test } from 'node:test';
import { RECENT_SIGN_IN_MS, ReloginNeededError, runAccountDeletion, type DeletionPlan } from '../src/utils/accountDeletion';

const NOW = Date.parse('2026-12-26T10:00:00Z');

const plan = (over: Partial<DeletionPlan> = {}) => {
  const log: string[] = [];
  const p: DeletionPlan = {
    user: { hasPassword: true, lastSignInAt: NOW - 60 * 60 * 1000 },
    password: 'parola',
    reauthenticate: async () => void log.push('yeniden giriş'),
    steps: [
      { name: 'aile sayfası', required: false, run: async () => void log.push('aile sayfası') },
      { name: 'profil', required: true, run: async () => void log.push('profil') },
    ],
    deleteSignIn: async () => void log.push('giriş hesabı'),
    forgetLocal: () => void log.push('telefon'),
    now: NOW,
    ...over,
  };
  return { p, log };
};

test('Parolalı hesapta önce parola doğrulanır, kayıtlar silinir, en son giriş hesabı', async () => {
  const { p, log } = plan();
  assert.deepEqual(await runAccountDeletion(p), { skipped: [] });
  assert.deepEqual(log, ['yeniden giriş', 'aile sayfası', 'profil', 'giriş hesabı', 'telefon']);
});

test('Parola yazılmadan hiçbir şey silinmez', async () => {
  const { p, log } = plan({ password: '' });
  await assert.rejects(runAccountDeletion(p), /parolanı yaz/);
  assert.deepEqual(log, []);
});

test('Parola yanlışsa hiçbir kayıt silinmez', async () => {
  const { p, log } = plan({ reauthenticate: async () => Promise.reject(new Error('yanlış')) });
  await assert.rejects(runAccountDeletion(p), /yanlış/);
  assert.deepEqual(log, []);
});

test('Google ile giren eski oturumda yeniden giriş istenir, hiçbir şey silinmez', async () => {
  const { p, log } = plan({ user: { hasPassword: false, lastSignInAt: NOW - RECENT_SIGN_IN_MS - 1 }, password: '' });
  await assert.rejects(runAccountDeletion(p), ReloginNeededError);
  assert.deepEqual(log, []);
});

test('Google ile yeni girmişse parola sorulmadan silinir', async () => {
  const { p, log } = plan({ user: { hasPassword: false, lastSignInAt: NOW - 30 * 1000 }, password: '' });
  await runAccountDeletion(p);
  assert.deepEqual(log, ['aile sayfası', 'profil', 'giriş hesabı', 'telefon']);
});

test('İsteğe bağlı kayıt silinemezse atlanır ve söylenir', async () => {
  const { p, log } = plan();
  p.steps[0].run = async () => Promise.reject(new Error('izin yok'));
  assert.deepEqual(await runAccountDeletion(p), { skipped: ['aile sayfası'] });
  assert.deepEqual(log, ['yeniden giriş', 'profil', 'giriş hesabı', 'telefon']);
});

test('Profil silinemezse giriş hesabı silinmez', async () => {
  const { p, log } = plan();
  p.steps[1].run = async () => Promise.reject(new Error('izin yok'));
  await assert.rejects(runAccountDeletion(p), /izin yok/);
  assert.deepEqual(log, ['yeniden giriş', 'aile sayfası']);
});
