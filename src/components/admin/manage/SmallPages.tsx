import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Copy, Download, FolderOpen, Loader2, MapPin, Plus } from 'lucide-react';
import { FIREBASE_PROJECT_ID, signOutBureau } from '../../../firebase';
import { watchAdminEvents, type AdminEvent } from '../../../services/institutionUnitService';
import { getEffectiveLocalAppVersion } from '../../../services/appUpdateService';
import { listRosterPeople, setAccessPolicy, watchAccessPolicy, type AccessPolicy } from '../../../services/accessApproval';
import { saveOrShareFile } from '../../../services/files/fileService';
import {
  downloadBackupAsJsonFile,
  exportFullFirestoreBackup,
  importFullFirestoreBackup,
  parseVardiyaBackupJson,
  type VardiyaCloudBackupPayload,
} from '../../../services/firestoreMigrationService';
import { findMyProvince, provinceSettings } from '../../../services/location/locationService';
import { isCapacitorNative, isDesktopAdminOnlyMode } from '../../../services/platform/platformService';
import { cleanReportLabels } from '../../../services/reportLabelCleanup';
import { copyTextToClipboard } from '../../../services/share/shareService';
import { addSuperAdmin, removeSuperAdmin, watchSuperAdmins, type SuperAdmin } from '../../../services/superAdmins';
import { toISODate } from '../../../shiftEngine';
import { calculateSunTimes, isLightTheme, THEME_PRESETS } from '../../../themes';
import type { AppSettings, NoteItem, RefRecord } from '../../../types';
import { isPermissionDenied } from '../../../utils/permissionDenied';
import { DEFAULT_WEATHER_CITY, TURKISH_PROVINCES } from '../../../utils/weather';
import { DelegationHistoryCard } from '../../DelegationHistory';
import { DesktopBuildPanel } from '../../DesktopBuildPanel';
import { hasAppServer } from '../../../config/appConfig';
import { useApkDownload } from '../../../hooks/useApkDownload';
import { DeveloperFeedbackCard } from '../../DeveloperFeedbackCard';
import { accessErrorText, askConfirm, useAccounts } from '../accounts';
import { ACTIVITY_WORDS, buildActivity, type ActivityKind } from '../activity';
import { clock, stampTime } from '../tr';
import { Btn, Card, Empty, Field, H2, LinkBtn, Note, Notice, RadioCards, Row, SearchInput, Select, Sheet, Switch, TextArea, TextInput } from '../ui';
import { roleName } from './AdminsPage';
import type { PageProps } from './pages';

const Loading: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <p role="status" className="min-h-14 flex items-center gap-2.5 text-[15px] text-ya-sub">
    <Loader2 className="w-5 h-5 motion-safe:animate-spin" aria-hidden="true" /> {children}
  </p>
);

/** Yalnız ana yönetici ekler ve kaldırır. */
export const SupersPage: React.FC<PageProps> = ({ c }) => {
  const [list, setList] = useState<SuperAdmin[] | null>(null);
  const [unavailable, setUnavailable] = useState(false);
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  useEffect(() => watchSuperAdmins(setList, () => setUnavailable(true)), []);

  const guarded = async (task: () => Promise<void>) => {
    setError('');
    try {
      await task();
    } catch (err) {
      setError(isPermissionDenied(err) ? accessErrorText(err) : (err as Error)?.message || 'İnternetini kontrol edip yeniden dene.');
    }
  };
  const add = (e: React.FormEvent) => {
    e.preventDefault();
    askConfirm(
      c,
      {
        title: `${name.trim()} süper yönetici olsun mu?`,
        description: `${email.trim()} hesabı bütün illerde yetkili olacak.`,
        details: [
          'Bütün birimleri, personeli, izin ve raporları görür ve değiştirir',
          'Yönetici atar, hesap onaylar, uygulama güncellemesi yayınlar',
          'Süper yönetici ekleyemez ve kaldıramaz, başkası adına işlem yapamaz',
        ],
        confirmLabel: 'Süper yönetici yap',
        variant: 'warning',
      },
      () =>
        guarded(async () => {
          await addSuperAdmin(name, email);
          c.onTriggerToast('Süper yönetici eklendi', `${name.trim()} bu e-postayla girince yetkisi açılır.`);
          setName('');
          setEmail('');
          setAdding(false);
        })
    );
  };
  const remove = (admin: SuperAdmin) =>
    askConfirm(
      c,
      {
        title: `${admin.name} artık süper yönetici olmasın mı?`,
        description: 'Yetkisi hemen kapanır. Varsa öteki yönetici görevleri kalır.',
        confirmLabel: 'Yetkisini al',
        variant: 'danger',
      },
      () =>
        guarded(async () => {
          await removeSuperAdmin(admin.email);
          c.onTriggerToast('Yetkisi alındı', admin.name);
        })
    );

  if (unavailable) return <Notice>Süper yönetici listesi henüz kullanılamıyor. Yeni erişim kuralları yayınlanınca burası açılır.</Notice>;
  return (
    <div className="max-w-[720px] flex flex-col gap-3.5">
      <Note>Süper yöneticiler bütün illerde yetkilidir. Yalnız sen ekleyip kaldırabilirsin.</Note>
      {error && <Notice tone="error">{error}</Notice>}
      {list === null ? (
        <Loading>Liste yükleniyor</Loading>
      ) : list.length === 0 ? (
        !adding && <Empty>Şu an senden başka süper yönetici yok.</Empty>
      ) : (
        <Card>
          {list.map((admin) => (
            <Row
              key={admin.email}
              title={admin.name}
              note={admin.email}
              right={
                <LinkBtn className="text-ya-red" onClick={() => remove(admin)}>
                  Yetkisini al
                </LinkBtn>
              }
            />
          ))}
        </Card>
      )}
      {adding ? (
        <Card>
          <form onSubmit={add} className="p-4 flex flex-col gap-4">
            <Field label="Adı soyadı">
              <TextInput autoFocus required maxLength={100} autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} />
            </Field>
            <Field label="Giriş yaptığı e-posta">
              <TextInput type="email" required maxLength={120} autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} />
            </Field>
            <div className="flex gap-2.5">
              <Btn className="flex-1" onClick={() => setAdding(false)}>
                Vazgeç
              </Btn>
              <Btn type="submit" kind="green" className="flex-1">
                Devam et
              </Btn>
            </div>
          </form>
        </Card>
      ) : (
        <Btn kind="solid" className="self-start" icon={<Plus className="w-[18px] h-[18px]" aria-hidden="true" />} onClick={() => setAdding(true)}>
          Süper yönetici ekle
        </Btn>
      )}
    </div>
  );
};

export const VisibilityPage: React.FC<PageProps> = ({ c }) => {
  const [policy, setPolicy] = useState<AccessPolicy>({ approvedOnly: true, provinceOnly: false });
  useEffect(() => watchAccessPolicy(setPolicy), []);
  const accounts = useAccounts(c);
  const { approvedOnly, provinceOnly } = policy;
  const cities = useMemo(() => new Set(c.allUnits.map((u) => u.city)).size, [c.allUnits]);
  const peopleCount = useMemo(() => listRosterPeople(c.allUnits).length, [c.allUnits]);
  const uid = c.currentUser?.uid || '';

  const apply = async (next: AccessPolicy, title: string, text: string) => {
    try {
      await setAccessPolicy(next, uid);
      c.onTriggerToast(title, text);
    } catch (err) {
      c.onTriggerToast('Ayar değiştirilemedi', accessErrorText(err));
    }
  };
  const toggleApproved = () =>
    askConfirm(
      c,
      approvedOnly
        ? {
            title: 'Çizelge herkese açılsın mı?',
            description: 'E-postasını doğrulayan herkes, onaylı olmasa da çizelgeyi görebilecek.',
            confirmLabel: 'Herkese aç',
            variant: 'warning',
          }
        : {
            title: 'Yalnız onaylı hesaplar görsün mü?',
            description: 'Onaysız hesaplar, sen onaylayana kadar çizelgeyi göremeyecek.',
            details: [
              `Çizelgedeki ${peopleCount} kişiden ${accounts.linkedCount} kişinin hesabı onaylı`,
              `${accounts.pending.length} kişi onay bekliyor`,
              'Uygulamasını güncellemeyen kişilerin talebi sana ulaşmaz',
            ],
            confirmLabel: 'Yalnız onaylılar görsün',
            variant: 'primary',
          },
      () =>
        apply(
          { approvedOnly: !approvedOnly, provinceOnly: false },
          approvedOnly ? 'Çizelge herkese açıldı' : 'Çizelge sınırlandı',
          approvedOnly ? 'Hesap onayı aranmıyor.' : 'Yalnız onaylı personel ve yöneticiler görür.'
        )
    );
  const toggleProvince = () =>
    askConfirm(
      c,
      provinceOnly
        ? {
            title: 'İller birbirini görsün mü?',
            description: 'Onaylı herkes bütün illerin çizelgesini görebilecek.',
            confirmLabel: 'İlleri birbirine aç',
            variant: 'warning',
          }
        : {
            title: 'Herkes yalnız kendi ilini görsün mü?',
            description: 'Personel bağlı olduğu ili, yöneticiler görevli oldukları illeri görecek.',
            details: ['Süper yöneticiler bütün illeri görmeye devam eder', 'Uygulamasını güncellemeyen kişiler çizelgeyi göremez'],
            confirmLabel: 'İlleri ayır',
            variant: 'primary',
          },
      () =>
        apply(
          { approvedOnly, provinceOnly: !provinceOnly },
          provinceOnly ? 'İller birbirini görüyor' : 'İller ayrıldı',
          provinceOnly ? 'Onaylı herkes bütün illeri görür.' : 'Herkes kendi ilini görür.'
        )
    );

  if (accounts.unavailable) return <Notice>Bu ayar henüz kullanılamıyor. Yeni erişim kuralları yayınlanınca burası açılır.</Notice>;
  return (
    <div className="max-w-[860px] flex flex-col gap-3.5">
      <Card>
        <Row
          title="Yalnız onaylı hesaplar görsün"
          note={approvedOnly ? 'Çizelgeyi onaylı personel ve yöneticiler görüyor.' : 'Şu an e-postasını doğrulayan herkes çizelgeyi görebiliyor. Açmadan önce bekleyen hesapları onayla.'}
          right={<Switch label="Yalnız onaylı hesaplar görsün" checked={approvedOnly} onChange={toggleApproved} />}
        />
        {approvedOnly && (cities > 1 || provinceOnly) && (
          <Row
            title="Herkes yalnız kendi ilini görsün"
            note={provinceOnly ? 'Personel kendi ilini, yöneticiler görevli oldukları illeri görüyor.' : 'Şu an onaylı herkes bütün illeri görebiliyor. Açmadan önce herkes uygulamayı güncellemiş olmalı.'}
            right={<Switch label="Herkes yalnız kendi ilini görsün" checked={provinceOnly} onChange={toggleProvince} />}
          />
        )}
      </Card>
      {accounts.pending.length > 0 && (
        <Btn className="self-start" onClick={() => c.navigateToSection('staff', 'accounts')}>
          Onay bekleyen {accounts.pending.length} hesabı aç
        </Btn>
      )}
    </div>
  );
};

export const HistoryPage: React.FC<PageProps> = ({ c, wide }) => {
  const [kind, setKind] = useState<ActivityKind | 'ALL' | 'yetki' | 'vekalet'>('ALL');
  const [query, setQuery] = useState('');
  const [shown, setShown] = useState(40);
  const lock = c.uiContext.lockedGroupIdx;
  const list = useMemo(
    () =>
      buildActivity(
        lock === null ? c.activeUnitLeaveRequests : c.activeUnitLeaveRequests.filter((r) => r.groupIdx === lock),
        lock === null ? c.groupedCloudNotes : [],
        c.activeUnitAnnouncements
      ),
    [c.activeUnitLeaveRequests, c.groupedCloudNotes, c.activeUnitAnnouncements, lock]
  );
  const q = query.trim().toLocaleLowerCase('tr-TR');
  const found = list.filter((a) => (kind === 'ALL' || a.kind === kind) && (!q || `${a.who} ${a.what}`.toLocaleLowerCase('tr-TR').includes(q)));
  const kinds = (Object.keys(ACTIVITY_WORDS) as ActivityKind[]).filter((k) => list.some((a) => a.kind === k));

  return (
    <div className="flex flex-col gap-3.5">
      <div className="flex flex-wrap gap-2.5">
        <div className="w-full sm:w-[230px]">
          <Select aria-label="Hangi işlemler?" value={kind} onChange={(e) => setKind(e.target.value as typeof kind)}>
            <option value="ALL">Bütün işlemler</option>
            {kinds.map((k) => (
              <option key={k} value={k}>
                {ACTIVITY_WORDS[k]}
              </option>
            ))}
            {c.isSuperAdmin && <option value="yetki">Yetki değişiklikleri</option>}
            {c.isSuperAdmin && <option value="vekalet">Başkası adına yapılanlar</option>}
          </Select>
        </div>
        {kind !== 'yetki' && kind !== 'vekalet' && (
          <SearchInput className="flex-1 min-w-[200px] sm:max-w-[320px]" value={query} onChange={setQuery} placeholder="Ad ya da işlem ara" label="Geçmişte ara" />
        )}
      </div>
      {kind === 'yetki' ? (
        <AdminEventList />
      ) : kind === 'vekalet' && c.currentUser ? (
        <DelegationHistoryCard uid={c.currentUser.uid} units={c.allUnits} isLight={c.isLight} />
      ) : found.length === 0 ? (
        <Empty>{c.activeUnit ? 'Gösterilecek işlem yok.' : 'Geçmişi görmek için birim seç.'}</Empty>
      ) : (
        <Card>
          {wide && (
            <div aria-hidden="true" className="grid grid-cols-[170px_minmax(0,1fr)_minmax(0,2fr)] gap-4 px-4 py-2.5 text-[13.5px] text-ya-sub">
              <span>Ne zaman</span>
              <span>Kim</span>
              <span>Ne yaptı</span>
            </div>
          )}
          {found.slice(0, shown).map((a) =>
            wide ? (
              <div key={a.id} className="grid grid-cols-[170px_minmax(0,1fr)_minmax(0,2fr)] gap-4 items-center px-4 py-2 min-h-12 border-t border-ya-line text-[15px] leading-snug">
                <span className="text-ya-sub tabular-nums">{stampTime(a.at)}</span>
                <span className="font-semibold break-words">{a.who}</span>
                <span className="break-words">{a.what}</span>
              </div>
            ) : (
              <Row key={a.id} title={`${a.who}, ${a.what}`} note={stampTime(a.at)} />
            )
          )}
        </Card>
      )}
      {kind !== 'yetki' && kind !== 'vekalet' && found.length > shown && (
        <Btn className="self-start" onClick={() => setShown((n) => n + 40)}>
          Daha eskileri göster
        </Btn>
      )}
    </div>
  );
};

const AdminEventList: React.FC = () => {
  const [events, setEvents] = useState<AdminEvent[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => watchAdminEvents(setEvents, () => setFailed(true)), []);
  if (failed) return <Notice tone="error">Yetki değişiklikleri okunamadı. İnternetini kontrol edip sayfayı yeniden aç.</Notice>;
  if (!events) return <Loading>Yetki değişiklikleri yükleniyor</Loading>;
  if (events.length === 0) return <Empty>Henüz yetki değişikliği yok.</Empty>;
  const tasks = (list: AdminEvent['before']) =>
    (Array.isArray(list) ? list : []).map((t) => `${roleName(t.adminRole)}, ${t.city} ${t.unitCode || ''}`.trim()).join('; ') || 'görevi yok';
  return (
    <Card>
      {events.map((e, i) => (
        <details key={i} className="border-t border-ya-line first:border-t-0">
          <summary className="px-4 py-2.5 min-h-[58px] cursor-pointer list-none [&::-webkit-details-marker]:hidden flex flex-col justify-center gap-0.5 hover:bg-ya-hover">
            <span className="text-[15px] font-semibold leading-snug break-words">
              {e.target}: {e.action.toLocaleLowerCase('tr-TR')}
            </span>
            <span className="text-sm text-ya-sub break-words">
              {e.at ? stampTime(e.at.toDate()) : 'Az önce'}, {e.actor}
            </span>
          </summary>
          <div className="px-4 pb-3 text-[15px] leading-relaxed">
            <p>Önce: {tasks(e.before)}</p>
            <p>Sonra: {tasks(e.after)}</p>
          </div>
        </details>
      ))}
    </Card>
  );
};

export const BackupPage: React.FC<PageProps> = ({ c }) => {
  const file = useRef<HTMLInputElement>(null);
  const cloudFile = useRef<HTMLInputElement>(null);
  const [pasting, setPasting] = useState(false);
  const [text, setText] = useState('');
  const [cloudBusy, setCloudBusy] = useState('');
  const [restore, setRestore] = useState<VardiyaCloudBackupPayload | null>(null);
  const [cleaning, setCleaning] = useState(false);
  const toast = c.onTriggerToast;
  const errorText = (err: unknown, fallback: string) => (err instanceof Error ? err.message : fallback);

  const payload = () =>
    JSON.stringify({ version: '2.1', exportedAt: new Date().toISOString(), settings: c.settings, refHistory: c.refHistory, notes: c.notes }, null, 2);
  const download = async () => {
    const fileName = `vardiya112_yedek_${toISODate(new Date())}.json`;
    const res = await saveOrShareFile({
      fileName,
      mimeType: 'application/json',
      textContent: payload(),
      mode: 'download',
      title: 'Vardiya 112 yedeği',
      text: 'Vardiya 112 yedek dosyası',
      dialogTitle: 'Yedeği kaydet',
    });
    if (!res.ok) toast('Yedek indirilemedi', res.error || 'Bunun yerine Kopyala düğmesini kullanabilirsin.');
    else if (res.method !== 'cancelled') toast('Yedek hazır', fileName);
  };
  const apply = (raw: string) => {
    let parsed: { settings?: Partial<AppSettings>; refHistory?: RefRecord[]; notes?: NoteItem[] } | null = null;
    try {
      parsed = JSON.parse(raw);
    } catch {
      /* aşağıda bildirilir */
    }
    if (!parsed?.settings || typeof parsed.settings !== 'object') {
      toast('Yedek açılamadı', 'Bu dosya bir Vardiya 112 yedeği değil.');
      return;
    }
    const { settings, refHistory, notes } = parsed;
    askConfirm(
      c,
      {
        title: 'Yedek geri yüklensin mi?',
        description: 'Bu cihazdaki ayarlar ve kayıtlar yedektekilerle değişir.',
        confirmLabel: 'Geri yükle',
        variant: 'warning',
      },
      async () => {
        c.onUpdateSettings?.({
          ...c.settings,
          ...settings,
          groupNames: Array.isArray(settings.groupNames) ? settings.groupNames : c.settings.groupNames,
          groupMembers: Array.isArray(settings.groupMembers) ? settings.groupMembers : c.settings.groupMembers,
        });
        c.onSaveNotes?.(Array.isArray(notes) ? notes : c.notes, Array.isArray(refHistory) ? refHistory : c.refHistory);
        setText('');
        setPasting(false);
        toast('Yedek geri yüklendi', 'Ayarlar ve kayıtlar yerine kondu.');
      }
    );
  };

  const exportAll = async () => {
    setCloudBusy('Veriler okunuyor');
    try {
      const backup = await exportFullFirestoreBackup(setCloudBusy);
      const name = downloadBackupAsJsonFile(backup);
      toast('Yedek indirildi', `${backup.counts.units} birim, ${backup.counts.rosterNotes} çizelge kaydı, ${backup.counts.leaveRequests} talep. Dosya: ${name}`);
    } catch (err) {
      toast('Yedek alınamadı', errorText(err, 'Yeniden dene.'));
    } finally {
      setCloudBusy('');
    }
  };
  const importAll = async () => {
    if (!restore) return;
    const backup = restore;
    setRestore(null);
    setCloudBusy('Veriler yazılıyor');
    try {
      const r = await importFullFirestoreBackup(backup, setCloudBusy);
      toast(
        'Veriler aktarıldı',
        `${r.units} birim, ${r.rosterNotes} çizelge kaydı, ${r.leaveRequests} talep, ${r.announcements} duyuru, ${r.authorizedAdmins} yönetici${
          r.warnings.length ? `. ${r.warnings.length} uyarı var` : ''
        }.`
      );
    } catch (err) {
      toast('Veriler aktarılamadı', errorText(err, 'Yeniden dene.'));
    } finally {
      setCloudBusy('');
    }
  };
  const hideReports = async () => {
    const ids = c.allUnits.map((u) => u.id);
    const uid = c.currentUser?.uid || '';
    if (ids.length === 0) return toast('Birim listesi yüklenmedi', 'İnternetini kontrol et, liste gelince yeniden dene.');
    setCleaning(true);
    try {
      const count = await cleanReportLabels(ids, uid);
      if (count === 0) return toast('Düzeltilecek kayıt yok', 'Ortak çizelgede rapor bilgisi görünmüyor.');
      askConfirm(
        c,
        {
          title: 'Rapor bilgisi gizlensin mi?',
          description: `${count} eski kayıt ortak çizelgede “İzinli” olarak görünecek. Rapor açıklamasını yalnız yetkili yöneticiler ve kişinin kendisi görecek.`,
          confirmLabel: 'Gizle',
          variant: 'primary',
        },
        async () => {
          try {
            await cleanReportLabels(ids, uid, { apply: true });
            toast('Rapor bilgisi gizlendi', `${count} kayıt düzeltildi.`);
          } catch {
            toast('Bazı kayıtlar düzeltilemedi', 'Yeniden dene; kalan kayıtlardan devam eder.');
          }
        }
      );
    } catch {
      toast('Kayıtlar okunamadı', 'İnternetini kontrol edip yeniden dene.');
    } finally {
      setCleaning(false);
    }
  };
  const readFile = async (e: React.ChangeEvent<HTMLInputElement>, use: (content: string) => void) => {
    const chosen = e.target.files?.[0];
    e.target.value = '';
    if (!chosen) return;
    try {
      use(await chosen.text());
    } catch (err) {
      toast('Yedek açılamadı', errorText(err, 'Bu dosya bir Vardiya 112 yedeği değil.'));
    }
  };

  return (
    <div className="max-w-[860px] flex flex-col gap-6">
      <section className="flex flex-col gap-3">
        <H2>Bu cihazdaki yedek</H2>
        <Note>Vardiya ayarların ve gördüğün çizelge kayıtları tek dosyaya yazılır.</Note>
        <div className="flex flex-wrap gap-2.5">
          <Btn kind="solid" icon={<Download className="w-[18px] h-[18px]" aria-hidden="true" />} onClick={() => void download()}>
            Yedek indir
          </Btn>
          <Btn
            icon={<Copy className="w-[18px] h-[18px]" aria-hidden="true" />}
            onClick={async () => ((await copyTextToClipboard(payload())) ? toast('Yedek kopyalandı', 'Bir yere yapıştırıp sakla.') : toast('Kopyalanamadı', 'Cihaz izin vermedi.'))}
          >
            Kopyala
          </Btn>
          {!c.isReadOnlyPreviewMode && (
            <>
              <Btn icon={<FolderOpen className="w-[18px] h-[18px]" aria-hidden="true" />} onClick={() => file.current?.click()}>
                Yedekten geri yükle
              </Btn>
              <Btn kind="ghost" aria-expanded={pasting} onClick={() => setPasting((v) => !v)}>
                Yapıştırarak yükle
              </Btn>
            </>
          )}
        </div>
        <input ref={file} type="file" className="hidden" accept=".json,application/json" onChange={(e) => void readFile(e, apply)} />
        {pasting && (
          <div className="flex flex-col gap-2.5">
            <Field label="Kopyaladığın yedek">
              <TextArea rows={4} value={text} onChange={(e) => setText(e.target.value)} />
            </Field>
            <Btn className="self-start" disabled={!text.trim()} onClick={() => apply(text)}>
              Bu yedeği yükle
            </Btn>
          </div>
        )}
      </section>

      {c.isSuperAdmin && !c.isReadOnlyPreviewMode && (
        <section className="flex flex-col gap-3">
          <H2>Bütün veriler</H2>
          <Note>Bütün birimler, çizelgeler, talepler, duyurular ve yöneticiler tek dosyaya yazılır. Başka sunucuya geçerken bu dosyayı orada geri yüklersin. Dosyada kişisel bilgiler var, güvenli yerde sakla.</Note>
          <div className="flex flex-wrap gap-2.5">
            <Btn busy={Boolean(cloudBusy)} icon={<Download className="w-[18px] h-[18px]" aria-hidden="true" />} onClick={() => void exportAll()}>
              Bütün verileri indir
            </Btn>
            <Btn kind="danger" disabled={Boolean(cloudBusy)} onClick={() => cloudFile.current?.click()}>
              Bütün verileri geri yükle
            </Btn>
          </div>
          <input
            ref={cloudFile}
            type="file"
            className="hidden"
            accept=".json,application/json"
            onChange={(e) =>
              void readFile(e, (content) => {
                try {
                  setRestore(parseVardiyaBackupJson(content));
                } catch (err) {
                  toast('Yedek açılamadı', errorText(err, 'Bu dosya bir Vardiya 112 yedeği değil.'));
                }
              })
            }
          />
          {cloudBusy && <Loading>{cloudBusy}</Loading>}
        </section>
      )}

      <section className="flex flex-col gap-3">
        <H2>Bakım</H2>
        <Card>
          {c.handleResync && (
            <Row title={c.resyncingServer ? 'Veriler yenileniyor' : 'Verileri sunucudan yenile'} note="Birim, izin ve duyuruları yeniden indirir" onClick={() => !c.resyncingServer && void c.handleResync!()} />
          )}
          {c.isSuperAdmin && !c.isReadOnlyPreviewMode && (
            <Row title={cleaning ? 'Kayıtlar taranıyor' : 'Eski rapor bilgilerini gizle'} note="Ortak çizelgedeki rapor yazıları “İzinli” olur" onClick={() => !cleaning && void hideReports()} />
          )}
          {c.onResetAll && (
            <Row
              title={<span className="text-ya-red">Bu cihazdaki verileri sıfırla</span>}
              note="Sunucudaki çizelge ve kayıtlar silinmez"
              onClick={() =>
                askConfirm(
                  c,
                  {
                    title: 'Bu cihaz sıfırlansın mı?',
                    description: 'Cihazdaki ayarlar ve tercihler silinir. Sunucudaki çizelge, izin ve personel kayıtları kalır.',
                    confirmLabel: 'Cihazı sıfırla',
                    variant: 'danger',
                  },
                  async () => c.onResetAll!()
                )
              }
            />
          )}
        </Card>
      </section>

      {restore && (
        <Sheet
          isLight={c.isLight}
          title="Bütün veriler geri yüklensin mi?"
          onClose={() => setRestore(null)}
          footer={
            <div className="flex gap-2.5 sm:justify-end">
              <Btn className="flex-1 sm:flex-none" onClick={() => setRestore(null)}>
                Vazgeç
              </Btn>
              <Btn kind="dangerSolid" className="flex-1 sm:flex-none" onClick={() => void importAll()}>
                Geri yükle
              </Btn>
            </div>
          }
        >
          <p className="text-[15px] leading-relaxed">Yedekteki kayıtlar bu sunucuya yazılır ve aynı kayıtların üzerine geçer.</p>
          <Card>
            <Row dense title="Yedeğin alındığı sunucu" right={restore.sourceProjectId || 'bilinmiyor'} />
            <Row dense title="Yazılacak sunucu" right={FIREBASE_PROJECT_ID} />
            <Row dense title="Birim" right={restore.counts.units} />
            <Row dense title="Çizelge kaydı" right={restore.counts.rosterNotes} />
            <Row dense title="Talep" right={restore.counts.leaveRequests} />
            <Row dense title="Yönetici" right={restore.counts.authorizedAdmins} />
          </Card>
        </Sheet>
      )}
    </div>
  );
};

export const canDownloadApp = () => !isCapacitorNative();

export const DownloadPage: React.FC<PageProps> = ({ c }) => {
  const apk = useApkDownload();
  const android = !isDesktopAdminOnlyMode() && (
    <Row
      title="Android telefon"
      note={apk.message ? <span role="status" className={apk.failed ? 'font-semibold text-ya-red' : ''}>{apk.message}</span> : 'Kurulum dosyası (APK)'}
      right={
        <Btn aria-label="Android uygulamasını indir" busy={apk.busy} icon={<Download className="w-[18px] h-[18px]" aria-hidden="true" />} onClick={() => void apk.start()}>
          İndir
        </Btn>
      }
    />
  );
  return (
    <div className="max-w-[860px]">
      {c.isSuperAdmin && hasAppServer() ? (
        <DesktopBuildPanel mode="list" isLight={c.isLight} onTriggerToast={c.onTriggerToast}>
          {android}
        </DesktopBuildPanel>
      ) : (
        <Card>{android}</Card>
      )}
    </div>
  );
};

export const AppearancePage: React.FC<PageProps> = ({ c }) => {
  const { settings } = c;
  const [locating, setLocating] = useState(false);
  const [writing, setWriting] = useState(false);
  const sun = calculateSunTimes(new Date(), settings.autoThemeLat, settings.autoThemeLng);
  const update = (patch: Partial<AppSettings>) => c.onUpdateSettings?.({ ...settings, ...patch });
  const locate = async () => {
    setLocating(true);
    try {
      const found = await findMyProvince();
      update(found);
      c.onTriggerToast('Konum bulundu', `${found.weatherCity} seçildi.`);
    } catch (err) {
      c.onTriggerToast('Konum alınamadı', err instanceof Error ? err.message : 'İli listeden seçebilirsin.');
    } finally {
      setLocating(false);
    }
  };
  const light = isLightTheme(settings.theme);

  return (
    <div className="max-w-[860px] flex flex-col gap-6">
      <section className="flex flex-col gap-3">
        <RadioCards
          label="Görünüm"
          className="grid gap-2.5 md:grid-cols-3"
          value={settings.autoThemeEnabled ? 'auto' : settings.theme || 'dark'}
          options={[
            ...THEME_PRESETS.map((t) => ({ id: t.id as string, title: isLightTheme(t.id) ? 'Açık' : 'Koyu', note: isLightTheme(t.id) ? 'Hep açık renk' : 'Hep koyu renk' })),
            { id: 'auto', title: 'Gün ışığına göre', note: `Bugün ${clock(sun.sunsetText)} olunca koyulaşır` },
          ]}
          onChange={(id) =>
            id === 'auto'
              ? update({
                  autoThemeEnabled: true,
                  autoThemeDay: settings.autoThemeDay || (light ? settings.theme : 'light'),
                  autoThemeNight: settings.autoThemeNight || (light ? 'dark' : settings.theme),
                })
              : update({ theme: id as AppSettings['theme'], autoThemeEnabled: false })
          }
        />
      </section>

      <section className="flex flex-col gap-3">
        <Field label="Bulunduğun il" hint="Hava durumu ve gün ışığı bu ile göre hesaplanır.">
          <span className="flex gap-2.5 max-w-[460px]">
            <Select
              value={settings.weatherCity || DEFAULT_WEATHER_CITY}
              onChange={(e) => {
                update(provinceSettings(e.target.value));
                c.onTriggerToast('İl değişti', `${e.target.value} seçildi.`);
              }}
            >
              {TURKISH_PROVINCES.map((p) => (
                <option key={p.plate} value={p.name}>
                  {p.name}
                </option>
              ))}
            </Select>
            <Btn className="shrink-0" busy={locating} icon={<MapPin className="w-[18px] h-[18px]" aria-hidden="true" />} onClick={() => void locate()}>
              Konumdan bul
            </Btn>
          </span>
        </Field>
      </section>

      <section className="flex flex-col gap-3">
        <Card>
          <Row title="Öneri ya da hata bildir" note="Kendi e-posta uygulamanda açılır" right={<Btn onClick={() => setWriting(true)}>Yaz</Btn>} />
          {c.onOpenFirstLaunchScreen && !c.isReadOnlyPreviewMode && (
            <Row title="Giriş ekranı" note="Yönetici ve personel girişi arasında seçim yap" right={<Btn onClick={c.onOpenFirstLaunchScreen}>Aç</Btn>} />
          )}
          <Row
            title={c.adminName}
            note={c.currentUser?.email}
            right={
              !c.isReadOnlyPreviewMode && (
                <Btn
                  kind="danger"
                  onClick={() =>
                    askConfirm(
                      c,
                      {
                        title: 'Oturum kapatılsın mı?',
                        description: 'Yönetici paneline dönmek için yeniden giriş yapman gerekir.',
                        confirmLabel: 'Oturumu kapat',
                        variant: 'warning',
                      },
                      () => signOutBureau()
                    )
                  }
                >
                  Oturumu kapat
                </Btn>
              )
            }
          />
        </Card>
        <p className="text-sm text-ya-sub">Vardiya 112, sürüm {c.appUpdate?.localVersion || getEffectiveLocalAppVersion()}</p>
      </section>
      {writing && (
        <Sheet title="Öneri ya da hata bildir" isLight={c.isLight} onClose={() => setWriting(false)}>
          <DeveloperFeedbackCard isLight={c.isLight} appRole="admin" onTriggerToast={c.onTriggerToast} />
        </Sheet>
      )}
    </div>
  );
};
