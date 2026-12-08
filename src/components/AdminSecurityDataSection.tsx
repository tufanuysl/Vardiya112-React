import React, { useRef, useState } from 'react';
import { User } from 'firebase/auth';
import {
  CheckCircle2,
  Copy,
  Crown,
  Database,
  Download,
  Loader2,
  Lock,
  LogOut,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Upload,
  UserPlus,
  X,
} from 'lucide-react';
import {
  AdminAuthorityRole,
  AppSettings,
  AuthorizedAdminDoc,
  InstitutionType,
  InstitutionUnitDoc,
  NoteItem,
  RefRecord,
} from '../types';
import { toISODate } from '../shiftEngine';
import { saveOrShareFile } from '../services/files/fileService';
import { copyTextToClipboard } from '../services/share/shareService';
import { FIREBASE_PROJECT_ID } from '../firebase';
import {
  VardiyaCloudBackupPayload,
  downloadBackupAsJsonFile,
  exportFullFirestoreBackup,
  importFullFirestoreBackup,
  parseVardiyaBackupJson,
} from '../services/firestoreMigrationService';
import {
  ALL_UNITS_ADMIN_ROLES,
  canManageSubordinateAdmins,
  getInstitutionMeta,
  hasAllUnitsAdminAccess,
  isTestAdminRole,
  isUserSuperAdmin,
  sanitizeUnitCode,
  TEST_ADMIN_ASSIGNABLE_ROLES,
} from '../services/institutionUnitService';
import { ADMIN_ROLE_OPTIONS, getAdminRoleMeta } from '../utils/approvalWorkflow';
import { ConfirmDialogState } from './AdminConfirmDialog';

interface CategoryMetaItem {
  id: InstitutionType;
  label: string;
  emoji: string;
}

interface AdminSecurityDataSectionProps {
  isLight: boolean;
  initialSubTab?: 'security' | 'backup';
  currentUser: User | null;
  isSuperAdmin: boolean;
  myAdminDoc?: AuthorizedAdminDoc | null;
  allUnits: InstitutionUnitDoc[];
  allAuthorizedAdmins: AuthorizedAdminDoc[];
  allCategoryMetas: CategoryMetaItem[];
  newAdminEmail: string;
  newAdminName: string;
  newAdminInstType: InstitutionType | 'ALL';
  newAdminUnitCode: string;
  newAdminRole: AdminAuthorityRole;
  newAdminGroupIdx: number;
  savingNewAdmin: boolean;
  settings: AppSettings;
  refHistory: RefRecord[];
  notes: NoteItem[];
  resyncingServer: boolean;
  onChangeNewAdminEmail: (v: string) => void;
  onChangeNewAdminName: (v: string) => void;
  onChangeNewAdminInstType: (v: InstitutionType | 'ALL') => void;
  onChangeNewAdminUnitCode: (v: string) => void;
  onChangeNewAdminRole: (v: AdminAuthorityRole) => void;
  onChangeNewAdminGroupIdx: (v: number) => void;
  onAddAuthorizedAdmin: () => Promise<void>;
  onRemoveAuthorizedAdmin: (email: string) => Promise<void>;
  onSignOut: () => Promise<void>;
  onResyncFromServer?: () => Promise<void>;
  onUpdateSettings?: (s: AppSettings) => void;
  onSaveNotes?: (notes: NoteItem[], refs: RefRecord[]) => void;
  onResetAll?: () => void;
  onOpenConfirmDialog: (dialog: ConfirmDialogState) => void;
  onCloseConfirmDialog: () => void;
  onSetConfirmBusy: (busy: boolean) => void;
  onTriggerToast: (title: string, message: string) => void;
}

export const AdminSecurityDataSection: React.FC<AdminSecurityDataSectionProps> = ({
  isLight,
  initialSubTab = 'security',
  currentUser,
  isSuperAdmin,
  myAdminDoc = null,
  allUnits,
  allAuthorizedAdmins,
  allCategoryMetas,
  newAdminEmail,
  newAdminName,
  newAdminInstType,
  newAdminUnitCode,
  newAdminRole,
  newAdminGroupIdx,
  savingNewAdmin,
  settings,
  refHistory,
  notes,
  resyncingServer,
  onChangeNewAdminEmail,
  onChangeNewAdminName,
  onChangeNewAdminInstType,
  onChangeNewAdminUnitCode,
  onChangeNewAdminRole,
  onChangeNewAdminGroupIdx,
  onAddAuthorizedAdmin,
  onRemoveAuthorizedAdmin,
  onSignOut,
  onResyncFromServer,
  onUpdateSettings,
  onSaveNotes,
  onResetAll,
  onOpenConfirmDialog,
  onCloseConfirmDialog,
  onSetConfirmBusy,
  onTriggerToast,
}) => {
  const [subTab, setSubTab] = useState<'security' | 'backup'>(initialSubTab);
  const [showJsonPaste, setShowJsonPaste] = useState(false);
  const [importJsonText, setImportJsonText] = useState('');
  const [showDangerZone, setShowDangerZone] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Super Admin Firestore Database Backup & Cross-Project Migration state
  const cloudBackupFileInputRef = useRef<HTMLInputElement | null>(null);
  const [migrationBusyText, setMigrationBusyText] = useState<string>('');
  const [pendingRestoreBackup, setPendingRestoreBackup] =
    useState<VardiyaCloudBackupPayload | null>(null);

  const handleExportCloudBackup = async () => {
    setMigrationBusyText('Bulut verileri taranıyor...');
    try {
      const backup = await exportFullFirestoreBackup((stage) => setMigrationBusyText(stage));
      const fileName = downloadBackupAsJsonFile(backup);
      onTriggerToast(
        'Yedek İndirildi',
        `${backup.counts.units} birim, ${backup.counts.rosterNotes} nöbet kaydı, ${backup.counts.leaveRequests} talep ve ${backup.counts.authorizedAdmins} yönetici ${fileName} dosyasına kaydedildi.`
      );
    } catch (err) {
      onTriggerToast(
        'Yedek Alınamadı',
        err instanceof Error ? err.message : 'Veritabanı yedeği indirilemedi.'
      );
    } finally {
      setMigrationBusyText('');
    }
  };

  const handleSelectCloudBackupFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseVardiyaBackupJson(text);
      setPendingRestoreBackup(parsed);
    } catch (err) {
      onTriggerToast(
        'Geçersiz Yedek Dosyası',
        err instanceof Error ? err.message : 'JSON yedek dosyası okunamadı.'
      );
    }
  };

  const handleConfirmRestoreCloudBackup = async () => {
    const backup = pendingRestoreBackup;
    if (!backup) return;
    setPendingRestoreBackup(null);
    setMigrationBusyText('Veriler aktif Firebase projesine aktarılıyor...');
    try {
      const result = await importFullFirestoreBackup(backup, (stage) =>
        setMigrationBusyText(stage)
      );
      const warnSuffix =
        result.warnings.length > 0 ? ` (${result.warnings.length} uyarı oluştu)` : '';
      onTriggerToast(
        'Veri Taşıma Tamamlandı',
        `${result.units} birim, ${result.rosterNotes} nöbet kaydı, ${result.leaveRequests} talep, ${result.announcements} duyuru ve ${result.authorizedAdmins} yetkili yönetici aktarıldı${warnSuffix}.`
      );
    } catch (err) {
      onTriggerToast(
        'Aktarım Başarısız',
        err instanceof Error ? err.message : 'Yedek geri yüklenemedi.'
      );
    } finally {
      setMigrationBusyText('');
    }
  };

  const isTestAdmin = isTestAdminRole(isSuperAdmin, myAdminDoc);
  const canManageAdmins = canManageSubordinateAdmins(isSuperAdmin, myAdminDoc);
  const isRoleAllUnits = ALL_UNITS_ADMIN_ROLES.has(newAdminRole);
  const isRoleUnitSupervisor = newAdminRole === 'UNIT_SUPERVISOR';
  const assignableRoleOptions = isSuperAdmin
    ? ADMIN_ROLE_OPTIONS
    : ADMIN_ROLE_OPTIONS.filter((opt) => TEST_ADMIN_ASSIGNABLE_ROLES.includes(opt.id));
  const lockedTestInstType =
    isTestAdmin && myAdminDoc?.institutionType && myAdminDoc.institutionType !== 'ALL'
      ? myAdminDoc.institutionType
      : null;
  const lockedTestUnitCode =
    isTestAdmin && myAdminDoc?.unitCode ? sanitizeUnitCode(myAdminDoc.unitCode) : '';
  const callerEmailLower = (currentUser?.email || '').trim().toLowerCase();

  const cardSurface = isLight
    ? 'bg-white border-slate-200/90'
    : 'bg-[#0e1525]/90 border-slate-800/85';
  const borderHairline = isLight ? 'border-slate-200/90' : 'border-slate-800/85';
  const mutedText = isLight ? 'text-slate-500' : 'text-slate-400';
  const labelClass = `block text-xs font-semibold mb-1.5 ${
    isLight ? 'text-slate-700' : 'text-slate-300'
  }`;
  const inputClass = `w-full h-10 px-3 rounded-xl border text-sm font-medium outline-none transition ${
    isLight
      ? 'bg-white border-slate-300 text-slate-900 placeholder:text-slate-400 focus:border-orange-500 focus:ring-2 focus:ring-orange-500/15'
      : 'bg-slate-900/90 border-slate-700 text-slate-100 placeholder:text-slate-500 focus:border-orange-400 focus:ring-2 focus:ring-orange-500/20'
  }`;

  const buildBackupPayload = () =>
    JSON.stringify(
      {
        version: '2.1',
        exportedAt: new Date().toISOString(),
        settings,
        refHistory,
        notes,
      },
      null,
      2
    );

  const handleDownloadBackup = async () => {
    const dataStr = buildBackupPayload();
    const fileName = `vardiya112_yedek_${toISODate(new Date())}.json`;

    const res = await saveOrShareFile({
      fileName,
      mimeType: 'application/json',
      textContent: dataStr,
      mode: 'download',
      title: 'Vardiya 112 Yedek',
      text: 'Vardiya 112 JSON Yedek Dosyası',
      dialogTitle: 'Yedek Dosyasını Kaydet / Paylaş',
    });

    if (res.ok) {
      if (res.method === 'capacitor-share' || res.method === 'web-share') {
        onTriggerToast('Yedek Paylaşıldı', fileName);
      } else if (res.method !== 'cancelled') {
        onTriggerToast('Yedek İndirildi', `${fileName} cihazınıza kaydedildi.`);
      }
    } else {
      onTriggerToast(
        'Yedek İndirilemedi',
        res.error || 'Dosya kaydedilemedi. Alternatif olarak "Panoya Kopyala" butonunu kullanabilirsiniz.'
      );
    }
  };

  const handleCopyBackup = async () => {
    const copied = await copyTextToClipboard(buildBackupPayload());
    if (copied) {
      onTriggerToast('Panoya Kopyalandı', 'JSON yedek içeriği panoya kopyalandı.');
    } else {
      onTriggerToast('Kopyalanamadı', 'Cihaz pano erişimine izin vermedi.');
    }
  };

  const applyBackupPayload = (rawJson: string) => {
    try {
      const parsed = JSON.parse(rawJson);
      if (!parsed || typeof parsed !== 'object' || !parsed.settings) {
        onTriggerToast('Geçersiz Yedek', 'Seçilen dosya geçerli bir Vardiya 112 yedeği değil.');
        return;
      }
      const nextSettings: AppSettings = {
        ...settings,
        ...parsed.settings,
        groupNames: Array.isArray(parsed.settings.groupNames)
          ? parsed.settings.groupNames
          : settings.groupNames,
        groupMembers: Array.isArray(parsed.settings.groupMembers)
          ? parsed.settings.groupMembers
          : settings.groupMembers,
      };
      const nextRefs: RefRecord[] = Array.isArray(parsed.refHistory)
        ? parsed.refHistory
        : refHistory;
      const nextNotes: NoteItem[] = Array.isArray(parsed.notes) ? parsed.notes : notes;

      onUpdateSettings?.(nextSettings);
      onSaveNotes?.(nextNotes, nextRefs);
      setImportJsonText('');
      setShowJsonPaste(false);
      onTriggerToast('Yedek Geri Yüklendi', 'Ayarlar ve kayıtlar başarıyla uygulandı.');
    } catch {
      onTriggerToast('Okuma Hatası', 'JSON yedek verisi okunamadı.');
    }
  };

  return (
    <div className="space-y-5 animate-fade-in">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-bold">Veri ve Güvenlik</h3>
          <p className={`text-xs mt-0.5 ${mutedText}`}>
            Yönetici yetkileri, oturum güvenliği, JSON yedekleme ve bulut senkronizasyonu.
          </p>
        </div>

        {/* Clean 2-tab internal switcher */}
        <div
          className={`grid grid-cols-2 p-1 rounded-xl border shrink-0 ${
            isLight ? 'bg-slate-100 border-slate-200' : 'bg-[#080d18] border-slate-800'
          }`}
        >
          <button
            type="button"
            onClick={() => setSubTab('security')}
            className={`h-9 px-3.5 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
              subTab === 'security'
                ? 'bg-gradient-to-r from-orange-600 to-amber-500 text-white shadow-[0_0_16px_-4px_rgba(249,115,22,0.5)]'
                : mutedText
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
            <span>Güvenlik ve Yetkiler</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('backup')}
            className={`h-9 px-3.5 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
              subTab === 'backup'
                ? 'bg-gradient-to-r from-orange-600 to-amber-500 text-white shadow-[0_0_16px_-4px_rgba(249,115,22,0.5)]'
                : mutedText
            }`}
          >
            <Database className="w-3.5 h-3.5 shrink-0" />
            <span>Yedekleme ve Veri</span>
          </button>
        </div>
      </div>

      {/* SUB-TAB 1: SECURITY & ADMIN PERMISSIONS */}
      {subTab === 'security' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          {/* Active Session Summary */}
          <section className={`xl:col-span-5 p-4 sm:p-5 rounded-2xl border space-y-4 ${cardSurface}`}>
            <div className="flex items-start justify-between gap-3 flex-wrap">
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${
                    isLight
                      ? 'bg-orange-50 border-orange-200 text-orange-600'
                      : 'bg-orange-500/12 border-orange-500/30 text-orange-400'
                  }`}
                >
                  <Lock className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-bold truncate">
                    {currentUser?.displayName || 'Yetkili Yönetici'}
                  </div>
                  <div className={`text-xs truncate ${mutedText}`}>
                    {currentUser?.email || 'Google OAuth oturumu doğrulandı'}
                  </div>
                </div>
              </div>

              <span
                className={`text-xs font-bold shrink-0 ${
                  isSuperAdmin
                    ? 'text-amber-500'
                    : isTestAdmin
                    ? 'text-cyan-400'
                    : 'text-emerald-500'
                }`}
              >
                {isSuperAdmin
                  ? 'Ana Yönetici'
                  : myAdminDoc?.adminRole
                  ? getAdminRoleMeta(myAdminDoc.adminRole).shortLabel
                  : 'Yetkili Kurum Admini'}
              </span>
            </div>

            <div
              className={`pt-3.5 border-t grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs ${borderHairline}`}
            >
              <div className="space-y-0.5">
                <div className={`text-[11px] font-medium ${mutedText}`}>Yetki Kapsamı</div>
                <div className="font-semibold flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                  <span>
                    {isSuperAdmin
                      ? 'Tüm 112 AÇM Birimleri + Yazılım Yetkileri (Ana Yönetici)'
                      : hasAllUnitsAdminAccess(false, myAdminDoc)
                      ? 'Tüm Kurumlar ve Birimler'
                      : myAdminDoc?.unitCode
                      ? `Kurum Kodu: ${myAdminDoc.unitCode}`
                      : myAdminDoc?.institutionType && myAdminDoc.institutionType !== 'ALL'
                      ? `Yalnızca ${getInstitutionMeta(myAdminDoc.institutionType).shortLabel} Birimi`
                      : 'Tüm 112 AÇM Birimleri'}
                  </span>
                </div>
              </div>
              <div className="space-y-0.5">
                <div className={`text-[11px] font-medium ${mutedText}`}>Kritik İşlem Koruması</div>
                <div className="font-semibold flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-orange-500 shrink-0" />
                  <span>Referans, grup ve kayıt silmede ikinci onay aktif</span>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() =>
                  onOpenConfirmDialog({
                    title: 'Yönetici Oturumunu Kapat',
                    description:
                      'Google yönetici oturumunuzdan çıkış yapılacak. Tekrar yönetim yapmak için yeniden giriş yapmanız gerekir.',
                    confirmLabel: 'Çıkış Yap',
                    variant: 'warning',
                    onConfirm: async () => {
                      onSetConfirmBusy(true);
                      try {
                        await onSignOut();
                        onCloseConfirmDialog();
                      } finally {
                        onSetConfirmBusy(false);
                      }
                    },
                  })
                }
                className={`h-9 px-3.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer ${
                  isLight
                    ? 'bg-rose-50 hover:bg-rose-100 border-rose-200 text-rose-700'
                    : 'bg-rose-950/40 hover:bg-rose-900/60 border-rose-500/30 text-rose-300'
                }`}
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Oturumu Kapat</span>
              </button>
            </div>
          </section>

          {/* Super Admin & Test Admin Authorized Admins Management */}
          {canManageAdmins && (
            <div className="xl:col-span-7 space-y-4">
              <div>
                <h4 className="text-sm font-bold">
                  {isSuperAdmin
                    ? 'Yetkili Kurum Adminleri & Birim Sınırları'
                    : 'Alt Statü Kurum Admini Ekleme (Test Admini)'}
                </h4>
                <p className={`text-xs mt-0.5 ${mutedText}`}>
                  {isSuperAdmin
                    ? 'Her admin yalnızca atandığı 112 AÇM kategorisine (ör. Güvenlik, İdari Büro, Çağrı Alıcı) veya kurum koduna erişebilir. Test Admini sistemi test edip kendi alt statüsünde Kurum Admini ekleyebilir; Ana Yönetici, Müdür ve İdari Büro yetkilerini değiştiremez.'
                    : 'Sistem özelliklerini test etmek için kendi alt statünüzde Kurum Admini veya Grup Sorumlusu ekleyebilirsiniz. Ana Yönetici, Kurum Müdürü, İdari Büro ve Kalite Koordinasyon yetkileri korumalıdır ve değiştirilemez.'}
                </p>
              </div>

              <div className={`p-4 sm:p-5 rounded-2xl border space-y-3.5 ${cardSurface}`}>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className={labelClass}>Google E-Posta Adresi</label>
                    <input
                      type="email"
                      value={newAdminEmail}
                      onChange={(e) => onChangeNewAdminEmail(e.target.value)}
                      placeholder="ornek@gmail.com"
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>Ad Soyad / Ünvan</label>
                    <input
                      type="text"
                      value={newAdminName}
                      onChange={(e) => onChangeNewAdminName(e.target.value)}
                      placeholder={
                        isTestAdmin
                          ? 'Örn: Test Kurum Admini'
                          : 'Örn: Ahmet Yılmaz (112 AÇM İdari Büro)'
                      }
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>
                      {isRoleUnitSupervisor
                        ? 'Sorumlu Olduğu Kurum / Birim (Zorunlu)'
                        : 'Yetkili Kurum / Birim Kapsamı'}
                    </label>
                    <select
                      value={
                        isRoleAllUnits
                          ? 'ALL'
                          : lockedTestInstType ||
                            (isRoleUnitSupervisor && newAdminInstType === 'ALL'
                              ? allCategoryMetas[0]?.id || 'GUVENLIK'
                              : newAdminInstType)
                      }
                      disabled={Boolean(lockedTestInstType) || isRoleAllUnits}
                      onChange={(e) =>
                        onChangeNewAdminInstType(e.target.value as InstitutionType | 'ALL')
                      }
                      className={`${inputClass} disabled:opacity-65`}
                    >
                      {!lockedTestInstType && !isRoleUnitSupervisor && (
                        <option value="ALL">Tüm Kurumlar (Tüm Birimler)</option>
                      )}
                      {allCategoryMetas
                        .filter((inst) => !lockedTestInstType || inst.id === lockedTestInstType)
                        .map((inst) => (
                          <option key={inst.id} value={inst.id}>
                            {inst.emoji} {inst.label}
                          </option>
                        ))}
                    </select>
                  </div>
                  <div>
                    <label className={labelClass}>
                      {isSuperAdmin
                        ? 'Yetki Rolü (Müdür / İdari Büro / Kalite / Kurum Sorumlusu / GS)'
                        : 'Alt Statü Yetki Rolü'}
                    </label>
                    <select
                      value={
                        assignableRoleOptions.some((o) => o.id === newAdminRole)
                          ? newAdminRole
                          : assignableRoleOptions[0]?.id || 'ADMIN'
                      }
                      onChange={(e) => {
                        const nextRole = e.target.value as AdminAuthorityRole;
                        onChangeNewAdminRole(nextRole);
                        if (ALL_UNITS_ADMIN_ROLES.has(nextRole)) {
                          onChangeNewAdminInstType('ALL');
                          onChangeNewAdminUnitCode('');
                        } else if (nextRole === 'UNIT_SUPERVISOR' && newAdminInstType === 'ALL') {
                          onChangeNewAdminInstType(allCategoryMetas[0]?.id || 'GUVENLIK');
                        }
                      }}
                      className={inputClass}
                    >
                      {assignableRoleOptions.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  {newAdminRole === 'GROUP_SUPERVISOR' ? (
                    <div>
                      <label className={labelClass}>Sorumlu Olduğu Nöbet Grubu (GS)</label>
                      <select
                        value={newAdminGroupIdx}
                        onChange={(e) => onChangeNewAdminGroupIdx(parseInt(e.target.value, 10))}
                        className={inputClass}
                      >
                        <option value={-1}>Tüm Gruplar</option>
                        {Array.from({ length: Math.max(5, settings.numGroups) }, (_, gIdx) => (
                          <option key={`gs-grp-${gIdx}`} value={gIdx}>
                            {settings.groupNames[gIdx] || `${gIdx + 1}. Grup`}
                          </option>
                        ))}
                      </select>
                    </div>
                  ) : (
                    <div>
                      <label className={labelClass}>Kurum Kodu (Opsiyonel)</label>
                      <input
                        type="text"
                        list="admin-unit-codes-list"
                        value={lockedTestUnitCode || newAdminUnitCode}
                        disabled={Boolean(lockedTestUnitCode)}
                        onChange={(e) =>
                          onChangeNewAdminUnitCode(
                            e.target.value ? sanitizeUnitCode(e.target.value) : ''
                          )
                        }
                        placeholder="Listeden seçin veya kurum kodu yazın..."
                        className={`${inputClass} font-mono uppercase disabled:opacity-65`}
                      />
                      <datalist id="admin-unit-codes-list">
                        {allUnits.map((u) => (
                          <option key={u.id} value={u.unitCode}>
                            {u.city} · {u.name}
                          </option>
                        ))}
                      </datalist>
                    </div>
                  )}
                  {newAdminRole === 'GROUP_SUPERVISOR' && (
                    <div className="sm:col-span-2">
                      <label className={labelClass}>Kurum Kodu (Opsiyonel)</label>
                      <input
                        type="text"
                        list="admin-unit-codes-list"
                        value={lockedTestUnitCode || newAdminUnitCode}
                        disabled={Boolean(lockedTestUnitCode)}
                        onChange={(e) =>
                          onChangeNewAdminUnitCode(
                            e.target.value ? sanitizeUnitCode(e.target.value) : ''
                          )
                        }
                        placeholder="Listeden seçin veya kurum kodu yazın..."
                        className={`${inputClass} font-mono uppercase disabled:opacity-65`}
                      />
                      <datalist id="admin-unit-codes-list">
                        {allUnits.map((u) => (
                          <option key={u.id} value={u.unitCode}>
                            {u.city} · {u.name}
                          </option>
                        ))}
                      </datalist>
                    </div>
                  )}
                </div>

                <p className={`text-[11px] leading-snug ${mutedText}`}>
                  <strong>{getAdminRoleMeta(newAdminRole).shortLabel}:</strong>{' '}
                  {getAdminRoleMeta(newAdminRole).description}
                </p>

                <div className="flex justify-end pt-1">
                  <button
                    type="button"
                    onClick={() => void onAddAuthorizedAdmin()}
                    disabled={savingNewAdmin || !newAdminEmail.trim()}
                    className="w-full sm:w-auto h-10 px-5 rounded-xl bg-gradient-to-r from-orange-600 to-amber-500 hover:from-orange-500 hover:to-amber-400 disabled:opacity-40 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer whitespace-nowrap"
                  >
                    <UserPlus className="w-4 h-4" />
                    <span>{savingNewAdmin ? 'Yetkilendiriliyor...' : 'Yetkili Olarak Kaydet'}</span>
                  </button>
                </div>
              </div>

              <div
                className={`rounded-2xl border divide-y overflow-hidden ${borderHairline} ${
                  isLight ? 'divide-slate-200 bg-white' : 'divide-slate-800/80 bg-[#0e1525]/90'
                }`}
              >
                {isSuperAdmin && (
                  <div className="p-3.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-sm font-bold flex items-center gap-2">
                        <Crown className="w-4 h-4 text-amber-400 shrink-0" />
                        <span>Ana Yönetici</span>
                      </div>
                      <div className={`text-xs mt-0.5 ${mutedText}`}>
                        Kurucu Yetkili · Tüm Kurumlar ve Tüm Onay Aşamaları
                      </div>
                    </div>
                  </div>
                )}

                {allAuthorizedAdmins.length === 0 ? (
                  <div className={`p-6 text-center text-xs ${mutedText}`}>
                    {isSuperAdmin
                      ? 'Henüz eklenmiş alt kurum yetkilisi bulunmuyor.'
                      : 'Henüz eklediğiniz alt statü kurum admini bulunmuyor.'}
                  </div>
                ) : (
                  allAuthorizedAdmins.map((adm) => {
                    const roleMeta = getAdminRoleMeta(adm.adminRole);
                    const canRemoveThis =
                      !isUserSuperAdmin(adm.email) &&
                      (isSuperAdmin ||
                        (isTestAdmin &&
                          adm.email.toLowerCase() !== callerEmailLower &&
                          (adm.addedByEmail || '').toLowerCase() === callerEmailLower &&
                          Boolean(adm.adminRole) &&
                          TEST_ADMIN_ASSIGNABLE_ROLES.includes(adm.adminRole!)));
                    return (
                    <div
                      key={adm.email}
                      className="p-3.5 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-semibold truncate">{adm.name}</span>
                          <span
                            className={`px-2 py-0.5 rounded-md border text-[10px] font-bold ${roleMeta.badgeClass}`}
                          >
                            {roleMeta.shortLabel}
                            {adm.adminRole === 'GROUP_SUPERVISOR' &&
                            typeof adm.assignedGroupIdx === 'number' &&
                            adm.assignedGroupIdx >= 0
                              ? ` · ${settings.groupNames[adm.assignedGroupIdx] || `${adm.assignedGroupIdx + 1}. Grup`}`
                              : ''}
                          </span>
                        </div>
                        <div className={`text-xs flex items-center gap-1.5 flex-wrap ${mutedText}`}>
                          <span className="font-mono">{adm.email}</span>
                          <span aria-hidden="true">·</span>
                          <span>
                            {adm.adminRole && ALL_UNITS_ADMIN_ROLES.has(adm.adminRole)
                              ? 'Tüm Kurumlar'
                              : adm.institutionType === 'ALL'
                              ? 'Tüm Kurumlar'
                              : getInstitutionMeta(adm.institutionType).shortLabel}
                          </span>
                          {adm.unitCode && !(adm.adminRole && ALL_UNITS_ADMIN_ROLES.has(adm.adminRole)) && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono">{adm.unitCode}</span>
                            </>
                          )}
                        </div>
                      </div>
                      {canRemoveThis && (
                        <button
                          type="button"
                          onClick={() =>
                            onOpenConfirmDialog({
                              title: 'Yetkiyi Kaldır',
                              description: `${adm.name} (${adm.email}) hesabının ${roleMeta.shortLabel} yetkisi iptal edilecek.`,
                              confirmLabel: 'Yetkiyi Kaldır',
                              variant: 'danger',
                              onConfirm: async () => {
                                onSetConfirmBusy(true);
                                try {
                                  await onRemoveAuthorizedAdmin(adm.email);
                                  onCloseConfirmDialog();
                                } finally {
                                  onSetConfirmBusy(false);
                                }
                              },
                            })
                          }
                          className={`w-9 h-9 rounded-xl border flex items-center justify-center transition cursor-pointer shrink-0 ${
                            isLight
                              ? 'bg-white hover:bg-rose-50 border-slate-200 text-rose-600'
                              : 'bg-slate-900 hover:bg-rose-950/60 border-slate-800 text-rose-400'
                          }`}
                          title="Yetkiyi Kaldır"
                          aria-label="Yetkiyi Kaldır"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  );
                  })
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* SUB-TAB 2: BACKUP, SYNC & DATA MANAGEMENT */}
      {subTab === 'backup' && (
        <div className="space-y-4">
          {/* Cloud Server Resync */}
          {onResyncFromServer && (
            <section
              className={`p-4 sm:p-5 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${cardSurface}`}
            >
              <div className="min-w-0">
                <div className="text-sm font-bold flex items-center gap-2">
                  <RefreshCw className="w-4 h-4 text-emerald-500 shrink-0" />
                  <span>Sunucu Senkronizasyonu</span>
                </div>
                <p className={`text-xs mt-0.5 ${mutedText}`}>
                  Buluttaki güncel kurum, vardiya, izin ve duyuru verilerini cihaza yeniden çekin.
                </p>
              </div>
              <button
                type="button"
                disabled={resyncingServer}
                onClick={() => void onResyncFromServer()}
                className="h-10 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center justify-center gap-2 transition cursor-pointer shrink-0 whitespace-nowrap"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${resyncingServer ? 'animate-spin' : ''}`} />
                <span>{resyncingServer ? 'Yenileniyor...' : 'Şimdi Senkronize Et'}</span>
              </button>
            </section>
          )}

          {/* Export & Restore Side-by-Side on Desktop/Tablet */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
          {/* Export JSON Backup */}
          <section className={`p-4 sm:p-5 rounded-2xl border space-y-3 ${cardSurface}`}>
            <div>
              <h4 className="text-sm font-bold">Veri Dışa Aktarma (JSON Yedek)</h4>
              <p className={`text-xs mt-0.5 ${mutedText}`}>
                Vardiya ayarlarınızı, referans geçmişinizi ve kayıtları JSON dosyası olarak
                indirin veya panoya kopyalayın.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => void handleDownloadBackup()}
                className="h-10 px-4 rounded-xl bg-gradient-to-r from-orange-600 to-amber-500 hover:from-orange-500 hover:to-amber-400 text-white text-xs font-bold flex items-center justify-center gap-2 transition cursor-pointer"
              >
                <Download className="w-4 h-4 shrink-0" />
                <span>JSON Yedek İndir</span>
              </button>
              <button
                type="button"
                onClick={() => void handleCopyBackup()}
                className={`h-10 px-4 rounded-xl border text-xs font-semibold flex items-center justify-center gap-2 transition cursor-pointer ${
                  isLight
                    ? 'bg-slate-50 hover:bg-slate-100 border-slate-300 text-slate-700'
                    : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-200'
                }`}
              >
                <Copy className="w-4 h-4 shrink-0" />
                <span>Panoya Kopyala</span>
              </button>
            </div>
          </section>

          {/* Restore JSON Backup */}
          <section className={`p-4 sm:p-5 rounded-2xl border space-y-3 ${cardSurface}`}>
            <div>
              <h4 className="text-sm font-bold">Yedekten Geri Yükle</h4>
              <p className={`text-xs mt-0.5 ${mutedText}`}>
                Daha önce aldığınız JSON yedek dosyasını seçerek veya içeriğini yapıştırarak
                uygulama ayarlarını geri yükleyin.
              </p>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                const reader = new FileReader();
                reader.onload = (ev) => {
                  const content = String(ev.target?.result || '');
                  if (content) applyBackupPayload(content);
                };
                reader.readAsText(file);
                e.target.value = '';
              }}
            />

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className={`flex-1 h-10 px-4 rounded-xl border text-xs font-semibold flex items-center justify-center gap-2 transition cursor-pointer ${
                  isLight
                    ? 'bg-slate-50 hover:bg-slate-100 border-slate-300 text-slate-700'
                    : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-200'
                }`}
              >
                <Upload className="w-4 h-4 text-orange-500 shrink-0" />
                <span>JSON Yedek Dosyası Seç</span>
              </button>
              <button
                type="button"
                onClick={() => setShowJsonPaste((v) => !v)}
                className={`h-10 px-4 rounded-xl border text-xs font-semibold transition cursor-pointer ${
                  isLight
                    ? 'bg-slate-50 hover:bg-slate-100 border-slate-300 text-slate-700'
                    : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-200'
                }`}
              >
                {showJsonPaste ? 'Metin Alanını Gizle' : 'JSON Yapıştır'}
              </button>
            </div>

            {showJsonPaste && (
              <div className="space-y-2 pt-1 animate-fade-in">
                <textarea
                  rows={4}
                  value={importJsonText}
                  onChange={(e) => setImportJsonText(e.target.value)}
                  placeholder='{"version":"2.1","settings":...}'
                  className={`w-full p-3 rounded-xl border text-xs font-mono outline-none resize-y ${
                    isLight
                      ? 'bg-white border-slate-300 text-slate-900'
                      : 'bg-slate-900 border-slate-700 text-slate-100'
                  }`}
                />
                <button
                  type="button"
                  disabled={!importJsonText.trim()}
                  onClick={() => applyBackupPayload(importJsonText)}
                  className="h-9 px-4 rounded-xl bg-orange-600 hover:bg-orange-500 disabled:opacity-40 text-white text-xs font-bold transition cursor-pointer"
                >
                  Yapıştırılan Yedeği Yükle
                </button>
              </div>
            )}
          </section>
          </div>

          {/* Super Admin Full Firestore Database Backup & Cross-Project Migration (Moved here from App Settings) */}
          {isSuperAdmin && (
            <section className={`p-4 sm:p-5 rounded-2xl border space-y-3 ${cardSurface}`}>
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <div className="flex items-center gap-2 min-w-0">
                  <Database className="w-4 h-4 text-sky-500 shrink-0" />
                  <div className="min-w-0">
                    <h4 className="text-sm font-bold">
                      Veritabanı Yedekleme ve Yeni Projeye Veri Taşıma
                    </h4>
                    <div className={`text-[11px] mt-0.5 ${mutedText}`}>
                      Aktif Firebase Projesi:{' '}
                      <span className="font-mono font-semibold">{FIREBASE_PROJECT_ID}</span>
                    </div>
                  </div>
                </div>
              </div>

              <p className={`text-xs leading-relaxed ${mutedText}`}>
                Yeni bir Firebase projesine geçmeden önce <strong>Tüm Verileri Yedekle</strong> ile
                tüm birimleri, personel listelerini, nöbet çizelgelerini, izin/değişim taleplerini,
                duyuruları ve yetkili adminleri tek JSON dosyası olarak indirin. Yeni proje
                bağlandıktan sonra <strong>Yedekten Geri Yükle</strong> ile aynı verileri tek tıkla
                aktarın.
              </p>

              <div className="flex items-center gap-2.5 flex-wrap">
                <button
                  type="button"
                  disabled={Boolean(migrationBusyText)}
                  onClick={() => void handleExportCloudBackup()}
                  className="h-10 px-4 rounded-xl bg-sky-600 hover:bg-sky-500 disabled:opacity-60 text-white text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer"
                >
                  {migrationBusyText ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Download className="w-3.5 h-3.5" />
                  )}
                  <span>1. Tüm Verileri Yedekle (JSON İndir)</span>
                </button>

                <input
                  ref={cloudBackupFileInputRef}
                  type="file"
                  accept="application/json,.json"
                  onChange={(e) => void handleSelectCloudBackupFile(e)}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={Boolean(migrationBusyText)}
                  onClick={() => cloudBackupFileInputRef.current?.click()}
                  className={`h-10 px-4 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer ${
                    isLight
                      ? 'bg-white hover:bg-slate-100 border-slate-300 text-slate-800'
                      : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-100'
                  }`}
                >
                  <Upload className="w-3.5 h-3.5 text-emerald-500" />
                  <span>2. Yedekten Geri Yükle (Aktar)</span>
                </button>
              </div>

              {migrationBusyText && (
                <div
                  className={`px-3 py-2 rounded-xl text-[11px] font-semibold flex items-center gap-2 ${
                    isLight
                      ? 'bg-sky-50 text-sky-800 border border-sky-200'
                      : 'bg-sky-500/10 text-sky-300 border border-sky-500/25'
                  }`}
                >
                  <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                  <span>{migrationBusyText}</span>
                </div>
              )}
            </section>
          )}

          {/* Guarded Local Cache Reset */}
          {onResetAll && (
            <section className="pt-1">
              <button
                type="button"
                onClick={() => setShowDangerZone((v) => !v)}
                className={`w-full py-2.5 px-3 rounded-xl text-xs font-semibold flex items-center justify-between transition cursor-pointer ${mutedText} hover:text-rose-400`}
              >
                <span>Yerel Cihaz Önbelleğini Sıfırla</span>
                <span>{showDangerZone ? 'Gizle ▲' : 'Göster ▼'}</span>
              </button>

              {showDangerZone && (
                <div
                  className={`mt-2 p-4 rounded-2xl border space-y-3 animate-fade-in ${
                    isLight
                      ? 'bg-rose-50/75 border-rose-200'
                      : 'bg-rose-950/20 border-rose-500/30'
                  }`}
                >
                  <p className={`text-xs leading-relaxed ${mutedText}`}>
                    Bu işlem yalnızca bu cihazdaki yerel önbellek ve oturum tercihlerini sıfırlar.
                    Sunucuda kayıtlı kurum, personel ve nöbet verileriniz silinmez.
                  </p>
                  <button
                    type="button"
                    onClick={() =>
                      onOpenConfirmDialog({
                        title: 'Cihaz Önbelleğini Sıfırla',
                        description:
                          'Bu cihazdaki yerel ayarlar ve oturum tercihleri temizlenecek. Sunucudaki kurum verileri korunur.',
                        confirmLabel: 'Evet, Sıfırla',
                        variant: 'danger',
                        onConfirm: () => {
                          onResetAll();
                          onCloseConfirmDialog();
                        },
                      })
                    }
                    className="w-full h-10 px-4 rounded-xl border border-rose-500/40 text-rose-500 hover:bg-rose-500/10 text-xs font-bold inline-flex items-center justify-center gap-2 transition cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                    <span>Cihaz Verilerini Sıfırla</span>
                  </button>
                </div>
              )}
            </section>
          )}
        </div>
      )}

      {/* EXPLICIT CONFIRMATION DIALOG BEFORE RESTORING FIRESTORE BACKUP */}
      {isSuperAdmin && pendingRestoreBackup && (
        <div
          className="fixed inset-0 z-[130] flex items-center justify-center p-4 bg-slate-950/75"
          role="dialog"
          aria-modal="true"
          aria-labelledby="restore-confirm-title"
        >
          <div
            className={`w-full max-w-md rounded-2xl border shadow-2xl overflow-hidden ${
              isLight
                ? 'bg-white border-slate-200 text-slate-900'
                : 'bg-[#0e1525] border-slate-700 text-slate-100'
            }`}
          >
            <div
              className={`px-4 py-3 border-b flex items-center justify-between gap-2 ${
                isLight ? 'border-slate-200' : 'border-slate-800'
              }`}
            >
              <div className="flex items-center gap-2">
                <Database className="w-4 h-4 text-sky-500 shrink-0" />
                <h4 id="restore-confirm-title" className="text-sm font-extrabold">
                  Veritabanı Geri Yükleme Onayı
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setPendingRestoreBackup(null)}
                aria-label="Kapat"
                className={`w-7 h-7 rounded-lg flex items-center justify-center cursor-pointer ${
                  isLight ? 'hover:bg-slate-100 text-slate-500' : 'hover:bg-slate-800 text-slate-400'
                }`}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-3 text-xs leading-relaxed">
              <p>
                Aşağıdaki yedek içeriği aktif{' '}
                <strong className="font-mono">{FIREBASE_PROJECT_ID}</strong> projesine
                aktarılacaktır:
              </p>
              <ul
                className={`space-y-1 p-3 rounded-xl border text-[11.5px] ${
                  isLight
                    ? 'bg-slate-50 border-slate-200 text-slate-700'
                    : 'bg-[#090f1d] border-slate-800 text-slate-300'
                }`}
              >
                <li>
                  • Kaynak Proje:{' '}
                  <strong className="font-mono">{pendingRestoreBackup.sourceProjectId}</strong>
                </li>
                <li>
                  • Kurum Birimi: <strong>{pendingRestoreBackup.counts.units}</strong>
                </li>
                <li>
                  • Yetkili Yönetici:{' '}
                  <strong>{pendingRestoreBackup.counts.authorizedAdmins}</strong>
                </li>
                <li>
                  • Nöbet / İzin Kaydı:{' '}
                  <strong>{pendingRestoreBackup.counts.rosterNotes}</strong>
                </li>
                <li>
                  • Onay / İzin Talebi:{' '}
                  <strong>{pendingRestoreBackup.counts.leaveRequests}</strong>
                </li>
                <li>
                  • Duyuru ve Ekler:{' '}
                  <strong>{pendingRestoreBackup.counts.announcements}</strong>
                </li>
              </ul>
            </div>

            <div
              className={`px-4 py-3 border-t flex items-center justify-end gap-2 ${
                isLight ? 'border-slate-200 bg-slate-50/70' : 'border-slate-800 bg-[#090f1d]/70'
              }`}
            >
              <button
                type="button"
                onClick={() => setPendingRestoreBackup(null)}
                className={`h-9 px-3.5 rounded-xl border text-xs font-semibold cursor-pointer ${
                  isLight
                    ? 'bg-white hover:bg-slate-100 border-slate-300 text-slate-700'
                    : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-200'
                }`}
              >
                İptal
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmRestoreCloudBackup()}
                className="h-9 px-4 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-extrabold cursor-pointer"
              >
                Onayla ve Aktar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
