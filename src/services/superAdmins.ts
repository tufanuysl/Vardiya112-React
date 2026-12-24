// Ana yöneticinin eklediği süper yöneticiler. Kayıt `/admins/{e-posta}`; kurallar ve sunucu da aynı kaydı arar.
// Ekleme ve kaldırma yalnız ana yöneticide kalır; ana yönetici listede yer almaz ve kaldırılamaz.
import { collection, deleteDoc, doc, getDocFromServer, onSnapshot, serverTimestamp, setDoc, type Firestore } from 'firebase/firestore';
import { db } from '../firebase';
import { isRootSuperAdminEmail, setGrantedSuperAdminEmail } from '../utils/adminPermissions';

export interface SuperAdmin {
  email: string;
  name: string;
}

type Account = { email: string | null; emailVerified: boolean };

const cleanEmail = (email?: string | null) => (email || '').trim().toLowerCase();
const grantRef = (email: string, store: Firestore = db) => doc(store, 'admins', cleanEmail(email));
const needsGrant = (user: Account) => Boolean(user.email) && user.emailVerified && !isRootSuperAdminEmail(user.email);

/** Hesabın süper yönetici kaydını izler. Kurallar yayınlanmadıysa ya da kayıt yoksa `false` gelir. */
export function watchSuperGrant(user: Account, onValue: (granted: boolean) => void): () => void {
  const apply = (granted: boolean) => {
    setGrantedSuperAdminEmail(granted ? user.email : null);
    onValue(granted);
  };
  if (!needsGrant(user)) {
    apply(false);
    return () => {};
  }
  const stop = onSnapshot(grantRef(user.email!), (snap) => apply(snap.exists()), () => apply(false));
  return () => {
    stop();
    setGrantedSuperAdminEmail(null);
  };
}

/** Giriş anında bir kez okur; sonuç eşzamanlı yetki denetimlerinde de geçerli olur. */
export async function loadSuperGrant(user: Account): Promise<void> {
  if (!needsGrant(user)) return;
  const granted = await getDocFromServer(grantRef(user.email!)).then((snap) => snap.exists(), () => false);
  if (granted) setGrantedSuperAdminEmail(user.email);
}

export function watchSuperAdmins(onList: (list: SuperAdmin[]) => void, onError: (err: unknown) => void): () => void {
  return onSnapshot(
    collection(db, 'admins'),
    (snap) => onList(snap.docs.map((d) => ({ email: d.id, name: d.data().name || d.id })).sort((a, b) => a.name.localeCompare(b.name, 'tr'))),
    onError
  );
}

export async function addSuperAdmin(name: string, email: string, store?: Firestore): Promise<void> {
  const clean = cleanEmail(email);
  if (name.trim().length < 2) throw new Error('Ad soyad yaz.');
  if (!/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(clean)) throw new Error('Geçerli bir e-posta adresi yaz.');
  if (clean.endsWith('@vardiya112.app')) throw new Error('Kullanıcı adıyla açılan hesap olmaz. Google ya da doğrulanmış e-posta hesabı gerekir.');
  if (isRootSuperAdminEmail(clean)) throw new Error('Bu adres zaten ana yönetici.');
  await setDoc(grantRef(clean, store), { name: name.trim().slice(0, 100), createdAt: serverTimestamp() });
}

export function removeSuperAdmin(email: string, store?: Firestore): Promise<void> {
  return deleteDoc(grantRef(email, store));
}
