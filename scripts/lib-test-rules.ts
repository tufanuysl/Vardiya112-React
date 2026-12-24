/**
 * Kural sınamalarının ortak başlangıcı. Yayındaki kurallar ana yöneticiyi yalnız e-posta özetiyle tanır;
 * sınamadaki uydurma ana yönetici aynı yoldan tanınsın diye özet bellekte değiştirilir, dosyaya dokunulmaz.
 * adminPermissions.ts adresi yüklenirken okuduğu için bu dosya ilk import olmalıdır.
 */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

export const TEST_ROOT_EMAIL = 'superadmin@vardiya112.test';
process.env.SUPER_ADMIN_EMAIL = TEST_ROOT_EMAIL;

export function testRules(file: 'firestore.rules' | 'storage.rules' = 'firestore.rules'): string {
  const digest = createHash('sha256').update(`vardiya112-root-v1:${TEST_ROOT_EMAIL}`).digest('hex');
  const rules = readFileSync(resolve(process.cwd(), file), 'utf8');
  const patched = rules.replace(/== '[0-9a-f]{64}'/, `== '${digest}'`);
  if (patched === rules) throw new Error(`${file} içinde ana yönetici özeti bulunamadı.`);
  return patched;
}
