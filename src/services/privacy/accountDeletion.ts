import { deleteUser, EmailAuthProvider, reauthenticateWithCredential } from 'firebase/auth';
import { deleteDoc, doc, getDoc } from 'firebase/firestore';
import { auth, db, signOutBureau } from '../../firebase';
import { disableCalendarFeed, getCalendarFeedState } from '../calendar/calendarFeedService';
import { buildUserDeviceId } from '../deviceRegistryService';
import { deleteMyAvailability } from '../availabilityService';
import { deleteMyIdentityNumber } from '../identityNumbers';
import { isRootSuperAdminEmail } from '../../utils/adminPermissions';
import { ReloginNeededError, runAccountDeletion, type DeletionResult, type DeletionStep } from '../../utils/accountDeletion';

export { ReloginNeededError };

/** Giriş hesabı parolalı mı (kullanıcı adı hesapları da parolalıdır)? Google ile girenlerde yeniden giriş istenir. */
export const currentUserHasPassword = (): boolean =>
  Boolean(auth.currentUser?.providerData.some((p) => p.providerId === 'password'));

export const ADMIN_ACCOUNT_MESSAGE =
  'Bu hesap yönetici. Birimin onayları bu hesaba bağlı olduğu için buradan silinmez; önce ana yöneticiden yetkini kaldırmasını iste.';

/** Yönetici kaydı olan hesap silinmez (personel görünümünde olsa bile). Kayıt okunamazsa yönetici değildir. */
async function isAdminAccount(email: string): Promise<boolean> {
  const key = email.trim().toLowerCase();
  if (!key) return false;
  if (isRootSuperAdminEmail(key)) return true;
  const exists = (path: string) =>
    getDoc(doc(db, path, key))
      .then((snap) => snap.exists())
      .catch(() => false);
  const [admin, authorized] = await Promise.all([exists('admins'), exists('authorizedAdmins')]);
  return admin || authorized;
}

const authMessage = (err: unknown): Error => {
  const code = (err as { code?: string })?.code || '';
  if (code === 'auth/wrong-password' || code === 'auth/invalid-credential' || code === 'auth/invalid-login-credentials')
    return new Error('Parola yanlış. Yeniden dene.');
  if (code === 'auth/too-many-requests') return new Error('Çok fazla deneme oldu. Birkaç dakika sonra yeniden dene.');
  if (code === 'auth/requires-recent-login') return new ReloginNeededError();
  if (code === 'auth/network-request-failed') return new Error('İnternet bağlantısı yok. Bağlanınca yeniden dene.');
  return err instanceof Error ? err : new Error('Hesap silinemedi. Yeniden dene.');
};

/**
 * Hesabı ve kişiye ait kayıtları siler: T.C. kimlik numarası, müsait günler, aile sayfası, bu telefonun
 * cihaz kaydı, bekleyen erişim talebi, profil ve en son giriş hesabı. Birimin kayıtları (izin dilekçeleri ve onayları,
 * izin planı, çizelgedeki ad, takas geçmişi) kurumun kaydı olduğu için kalır.
 */
export async function deleteMyAccount({ password, securityUnitId }: { password: string; securityUnitId: string | null }): Promise<DeletionResult> {
  const user = auth.currentUser;
  if (!user) throw new Error('Önce giriş yap.');
  const uid = user.uid;
  if (await isAdminAccount(user.email || '')) throw new Error(ADMIN_ACCOUNT_MESSAGE);
  const steps: DeletionStep[] = [];
  if (securityUnitId) steps.push({ name: 'kimlik numarası', required: false, run: () => deleteMyIdentityNumber(securityUnitId) });
  // Profildeki birimi okur, o yüzden profilden önce silinir
  steps.push({ name: 'müsait günler', required: false, run: deleteMyAvailability });
  if (getCalendarFeedState().token) steps.push({ name: 'aile sayfası', required: false, run: disableCalendarFeed });
  const deviceId = buildUserDeviceId(uid);
  if (deviceId) steps.push({ name: 'cihaz kaydı', required: false, run: () => deleteDoc(doc(db, 'registeredDevices', deviceId)) });
  // Onaylanmış ya da reddedilmiş talebi kural kullanıcıya sildirmez; yalnız bekleyen talep silinir.
  steps.push({ name: 'erişim talebi', required: false, run: () => deleteDoc(doc(db, 'accessRequests', uid)) });
  steps.push({ name: 'profil', required: true, run: () => deleteDoc(doc(db, 'userProfiles', uid)) });

  const lastSignIn = Date.parse(user.metadata.lastSignInTime || '');
  try {
    const result = await runAccountDeletion({
      user: { hasPassword: currentUserHasPassword(), lastSignInAt: Number.isFinite(lastSignIn) ? lastSignIn : null },
      password,
      reauthenticate: async (pw) => {
        await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email || '', pw));
      },
      steps,
      deleteSignIn: () => deleteUser(user),
      forgetLocal: () => {
        try {
          localStorage.clear();
          sessionStorage.clear();
        } catch {
          // Tarayıcı izin vermezse kopyalar kalır; hesap yine silinmiştir.
        }
      },
      now: Date.now(),
    });
    // Telefon uygulamasının kendi oturumu da kapansın.
    await signOutBureau().catch(() => undefined);
    return result;
  } catch (err) {
    throw authMessage(err);
  }
}
