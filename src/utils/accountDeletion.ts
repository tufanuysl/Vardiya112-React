/**
 * Hesap silmenin sırası. Firebase'e bağlı değildir; adımlar dışarıdan verilir (sınanabilsin diye).
 *
 * Sıra önemlidir: kişisel kayıtlar oturum açıkken silinir, en son giriş hesabı silinir. Giriş hesabı
 * silinemezse (oturum eski) kayıtlara dokunulmadan durulur; kullanıcı yeniden girip tekrar dener.
 */

/** Firebase hesabı silmek için son birkaç dakikada girilmiş olmayı ister; biraz pay bırakılır. */
export const RECENT_SIGN_IN_MS = 4 * 60 * 1000;

export class ReloginNeededError extends Error {
  constructor() {
    super('Güvenlik için çıkış yapıp yeniden giriş yap, sonra hemen buradan tekrar dene.');
    this.name = 'ReloginNeededError';
  }
}

export interface DeletionUser {
  /** Parolayla açılan hesaplarda parola burada yeniden sorulur */
  hasPassword: boolean;
  lastSignInAt: number | null;
}

export const isRecentSignIn = (user: DeletionUser, now: number): boolean =>
  user.lastSignInAt !== null && now - user.lastSignInAt >= 0 && now - user.lastSignInAt < RECENT_SIGN_IN_MS;

export interface DeletionStep {
  /** Kullanıcıya gösterilmez; sınama ve kayıt için */
  name: string;
  /** Silinemezse hesap silmeyi durdurur mu? */
  required: boolean;
  run: () => Promise<void>;
}

export interface DeletionPlan {
  user: DeletionUser;
  /** Parolalı hesapta kullanıcının yazdığı parola */
  password: string;
  reauthenticate: (password: string) => Promise<void>;
  /** Kişisel kayıtlar, sırayla */
  steps: DeletionStep[];
  deleteSignIn: () => Promise<void>;
  /** Telefonda kalan kopyalar */
  forgetLocal: () => void;
  now: number;
}

export interface DeletionResult {
  /** Silinemeyen ama hesabı durdurmayan kayıtlar */
  skipped: string[];
}

export async function runAccountDeletion(plan: DeletionPlan): Promise<DeletionResult> {
  if (plan.user.hasPassword) {
    if (!plan.password) throw new Error('Devam etmek için parolanı yaz.');
    await plan.reauthenticate(plan.password);
  } else if (!isRecentSignIn(plan.user, plan.now)) {
    throw new ReloginNeededError();
  }
  const skipped: string[] = [];
  for (const step of plan.steps) {
    try {
      await step.run();
    } catch (err) {
      if (step.required) throw err;
      skipped.push(step.name);
    }
  }
  await plan.deleteSignIn();
  plan.forgetLocal();
  return { skipped };
}
