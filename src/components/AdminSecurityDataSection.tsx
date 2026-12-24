import React, { useEffect, useMemo, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import {
  Copy,
  Database,
  Download,
  EyeOff,
  History,
  Loader2,
  Lock,
  LogOut,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Upload,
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
  UnitLeaveRequestDoc,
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
import { cleanReportLabels } from '../services/reportLabelCleanup';
import { getActiveAdminAssignmentId } from '../services/institutionUnitService';
import { getAdminRoleMeta } from '../utils/approvalWorkflow';
import { ConfirmDialogState } from './AdminConfirmDialog';
import { DelegationHistoryCard } from './DelegationHistory';
import { SuperAdminSection } from './SuperAdminSection';
import { isRootSuperAdminEmail } from '../utils/adminPermissions';
import {
  AdminHierarchyAssignmentPanel,
  resolveAdminUiContext,
} from './AdminHierarchyAssignmentPanel';

interface CategoryMetaItem {
  id: InstitutionType;
  label: string;
  emoji: string;
}

interface AdminSecurityDataSectionProps {
  isLight: boolean;
  initialSubTab?: 'security' | 'history' | 'backup';
  currentUser: User | null;
  isSuperAdmin: boolean;
  myAdminDoc?: AuthorizedAdminDoc | null;
  activeUnit?: InstitutionUnitDoc | null;
  activeUnitLeaveRequests?: UnitLeaveRequestDoc[];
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
  onSwitchAssignment?: (assignmentId: string) => void;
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
  activeUnit = null,
  activeUnitLeaveRequests = [],
  allUnits,
  allAuthorizedAdmins,
  settings,
  refHistory,
  notes,
  resyncingServer,
  onSwitchAssignment,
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
  // Vekâlet ve süper yönetici listesi yalnız ana yöneticidedir.
  const isRoot = isSuperAdmin && isRootSuperAdminEmail(currentUser?.email);
  const uiContext = useMemo(
    () =>
      resolveAdminUiContext({
        isSuperAdmin,
        userEmail: currentUser?.email,
        userUid: currentUser?.uid,
        myAdminDoc,
        activeUnit,
        allUnits,
        activeAssignmentId: getActiveAdminAssignmentId(),
      }),
    [isSuperAdmin, currentUser?.email, currentUser?.uid, myAdminDoc, activeUnit, allUnits]
  );

  const canManageAdmins = uiContext.canManageAdmins;

  const [subTab, setSubTab] = useState<'security' | 'history' | 'backup'>(() => {
    if (initialSubTab === 'security' && !canManageAdmins) return 'history';
    return initialSubTab;
  });

  useEffect(() => {
    if (initialSubTab === 'security' && !canManageAdmins) {
      setSubTab('history');
    } else {
      setSubTab(initialSubTab);
    }
  }, [initialSubTab, canManageAdmins]);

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

  const [cleaningReports, setCleaningReports] = useState(false);
  const handleCleanReportLabels = async () => {
    const unitIds = allUnits.map((u) => u.id);
    const uid = currentUser?.uid || '';
    if (unitIds.length === 0) {
      onTriggerToast('Kurum listesi yüklenmedi', 'İnternetini kontrol et, liste gelince yeniden dene.');
      return;
    }
    setCleaningReports(true);
    try {
      const count = await cleanReportLabels(unitIds, uid);
      if (count === 0) {
        onTriggerToast('Temizlenecek kayıt yok', 'Ortak çizelgede rapor bilgisi görünmüyor.');
        return;
      }
      onOpenConfirmDialog({
        title: 'Rapor bilgisi gizlensin mi?',
        description: `${count} eski kayıt ortak çizelgede “İzinli” olarak görünecek. Rapor açıklamasını yalnız yetkili yöneticiler ve kişinin kendisi görecek.`,
        confirmLabel: 'Gizle',
        variant: 'primary',
        onConfirm: async () => {
          onSetConfirmBusy(true);
          try {
            await cleanReportLabels(unitIds, uid, { apply: true });
            onTriggerToast('Rapor bilgisi gizlendi', `${count} kayıt düzeltildi.`);
          } catch {
            onTriggerToast('Bazı kayıtlar düzeltilemedi', 'İnternetini kontrol edip yeniden dene; kalan kayıtlardan devam eder.');
          } finally {
            onSetConfirmBusy(false);
            onCloseConfirmDialog();
          }
        },
      });
    } catch {
      onTriggerToast('Kayıtlar okunamadı', 'İnternetini kontrol edip yeniden dene.');
    } finally {
      setCleaningReports(false);
    }
  };

  const cardSurface = isLight
    ? 'bg-white border-slate-200 text-slate-900 shadow-xs'
    : 'bg-[#0F172A] border-slate-800 text-slate-100';
  const innerSurface = isLight
    ? 'bg-slate-50 border-slate-200/90'
    : 'bg-[#090D16] border-slate-800/90';
  const mutedText = isLight ? 'text-slate-500' : 'text-slate-400';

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
    <div className="space-y-3 sm:space-y-5 animate-fade-in">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 sm:gap-3">
        <div className="min-w-0">
          <h2 className="font-display text-base sm:text-2xl font-bold tracking-tight leading-tight">
            {subTab === 'security'
              ? 'Yönetici Atamaları ve Yetki Devri'
              : subTab === 'history'
              ? 'Yetki ve İşlem Geçmişi'
              : 'Yedekleme ve Veri Yönetimi'}
          </h2>
          <p className={`hidden sm:block text-sm mt-1 ${mutedText}`}>
            Hiyerarşik yönetici atamaları, çoklu görev kapsamı, efektif izin matrisi ve veri yedekleme.
          </p>
        </div>

        {/* Role-filtered sub-tab switcher */}
        <div
          className={`grid ${
            canManageAdmins ? 'grid-cols-3' : 'grid-cols-2'
          } sm:flex p-1 rounded-xl border shrink-0 gap-1 ${
            isLight ? 'bg-slate-100 border-slate-200' : 'bg-[#090D16] border-slate-800'
          }`}
        >
          {canManageAdmins && (
            <button
              type="button"
              onClick={() => setSubTab('security')}
              className={`min-h-[36px] sm:min-h-[38px] px-1.5 sm:px-3.5 rounded-lg text-[11px] sm:text-xs font-semibold inline-flex items-center justify-center gap-1 sm:gap-1.5 transition-colors cursor-pointer text-center leading-tight ${
                subTab === 'security'
                  ? 'bg-rose-600 text-white'
                  : isLight
                  ? 'text-slate-600 hover:text-slate-900'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5 shrink-0 hidden sm:block" />
              <span className="truncate">Yönetici Atamaları</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setSubTab('history')}
            className={`min-h-[36px] sm:min-h-[38px] px-1.5 sm:px-3.5 rounded-lg text-[11px] sm:text-xs font-semibold inline-flex items-center justify-center gap-1 sm:gap-1.5 transition-colors cursor-pointer text-center leading-tight ${
              subTab === 'history'
                ? 'bg-rose-600 text-white'
                : isLight
                ? 'text-slate-600 hover:text-slate-900'
                : 'text-slate-400 hover:text-slate-100'
            }`}
          >
            <History className="w-3.5 h-3.5 shrink-0 hidden sm:block" />
            <span className="truncate">Yetki &amp; Geçmiş</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('backup')}
            className={`min-h-[36px] sm:min-h-[38px] px-1.5 sm:px-3.5 rounded-lg text-[11px] sm:text-xs font-semibold inline-flex items-center justify-center gap-1 sm:gap-1.5 transition-colors cursor-pointer text-center leading-tight ${
              subTab === 'backup'
                ? 'bg-rose-600 text-white'
                : isLight
                ? 'text-slate-600 hover:text-slate-900'
                : 'text-slate-400 hover:text-slate-100'
            }`}
          >
            <Database className="w-3.5 h-3.5 shrink-0 hidden sm:block" />
            <span className="truncate">Yedekleme ve Veri</span>
          </button>
        </div>
      </div>

      {/* SUB-TAB 1: HIERARCHICAL ADMIN ASSIGNMENTS */}
      {subTab === 'security' && isRoot && (
        <SuperAdminSection
          isLight={isLight}
          onOpenConfirmDialog={onOpenConfirmDialog}
          onCloseConfirmDialog={onCloseConfirmDialog}
          onSetConfirmBusy={onSetConfirmBusy}
          onTriggerToast={onTriggerToast}
        />
      )}
      {subTab === 'security' && canManageAdmins && (
        <AdminHierarchyAssignmentPanel
          mode="assignments"
          isSuperAdmin={isSuperAdmin}
          userEmail={currentUser?.email}
          userUid={currentUser?.uid}
          myAdminDoc={myAdminDoc}
          activeUnit={activeUnit}
          allUnits={allUnits}
          authorizedAdmins={allAuthorizedAdmins}
          cloudLeaveRequests={activeUnitLeaveRequests}
          onSwitchAssignment={onSwitchAssignment}
          onShowToast={(msg) => onTriggerToast('Yönetici Ataması', msg)}
          isLight={isLight}
        />
      )}

      {/* SUB-TAB 2: PERMISSIONS & AUDIT HISTORY + SESSION CARD */}
      {subTab === 'history' && (
        <div className="space-y-5">
          <section className={`p-4 sm:p-5 rounded-2xl border space-y-3 ${cardSurface}`}>
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${
                    isLight
                      ? 'bg-rose-50 border-rose-200 text-rose-600'
                      : 'bg-rose-500/15 border-rose-500/35 text-rose-400'
                  }`}
                >
                  <Lock className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-bold truncate">
                    {currentUser?.displayName || 'Yetkili Yönetici'}
                  </div>
                  <div className={`text-xs truncate ${mutedText}`}>
                    {currentUser?.email || 'Google OAuth oturumu doğrulandı'} ·{' '}
                    {isSuperAdmin
                      ? 'Süper Yönetici'
                      : myAdminDoc?.adminRole
                      ? getAdminRoleMeta(myAdminDoc.adminRole).shortLabel
                      : uiContext.tierMeta.label}
                  </div>
                </div>
              </div>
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
                className={`min-h-[40px] px-3.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                  isLight
                    ? 'bg-rose-50 hover:bg-rose-100 border-rose-200 text-rose-600'
                    : 'bg-rose-950/35 hover:bg-rose-900/50 border-rose-500/35 text-rose-400'
                }`}
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Oturumu Kapat</span>
              </button>
            </div>
          </section>

          {isSuperAdmin && currentUser && (
            <DelegationHistoryCard uid={currentUser.uid} units={allUnits} isLight={isLight} />
          )}

          <AdminHierarchyAssignmentPanel
            mode="history"
            isSuperAdmin={isSuperAdmin}
            userEmail={currentUser?.email}
            userUid={currentUser?.uid}
            myAdminDoc={myAdminDoc}
            activeUnit={activeUnit}
            allUnits={allUnits}
            authorizedAdmins={allAuthorizedAdmins}
            cloudLeaveRequests={activeUnitLeaveRequests}
            onSwitchAssignment={onSwitchAssignment}
            onShowToast={(msg) => onTriggerToast('Yetki Kapsamı', msg)}
            isLight={isLight}
          />
        </div>
      )}

      {/* SUB-TAB 3: BACKUP, SYNC & DATA MANAGEMENT */}
      {subTab === 'backup' && (
        <div className="space-y-4">
          {/* Cloud Server Resync */}
          {onResyncFromServer && (
            <section
              className={`p-4 sm:p-5 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${cardSurface}`}
            >
              <div className="min-w-0">
                <div className="font-display text-sm sm:text-base font-bold flex items-center gap-2">
                  <RefreshCw className="w-4 h-4 text-emerald-500 shrink-0" />
                  <span>Sunucu Senkronizasyonu</span>
                </div>
                <p className={`text-xs mt-1 ${mutedText}`}>
                  Buluttaki güncel kurum, vardiya, izin ve duyuru verilerini cihaza yeniden çekin.
                </p>
              </div>
              <button
                type="button"
                disabled={resyncingServer}
                onClick={() => void onResyncFromServer()}
                className="min-h-[44px] sm:min-h-[40px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer shrink-0 whitespace-nowrap"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${resyncingServer ? 'animate-spin' : ''}`} />
                <span>{resyncingServer ? 'Veriler yenileniyor' : 'Verileri yenile'}</span>
              </button>
            </section>
          )}

          {isSuperAdmin && (
            <section
              className={`p-4 sm:p-5 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${cardSurface}`}
            >
              <div className="min-w-0">
                <div className="font-display text-sm sm:text-base font-bold flex items-center gap-2">
                  <EyeOff className="w-4 h-4 shrink-0" />
                  <span>Eski rapor kayıtlarını gizle</span>
                </div>
                <p className={`text-xs mt-1 ${isLight ? 'text-slate-600' : 'text-slate-300'}`}>
                  Ortak çizelgedeki “Raporlu” yazıları “İzinli” olur. Açıklama yetkililerde kalır.
                </p>
              </div>
              <button
                type="button"
                disabled={cleaningReports}
                onClick={() => void handleCleanReportLabels()}
                className="min-h-[44px] sm:min-h-[40px] px-4 rounded-xl bg-sky-700 hover:bg-sky-600 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center justify-center transition-colors cursor-pointer shrink-0 whitespace-nowrap"
              >
                {cleaningReports ? 'Kayıtlar taranıyor' : 'Kayıtları tara'}
              </button>
            </section>
          )}

          {/* Export & Restore Side-by-Side on Desktop/Tablet */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
            {/* Export JSON Backup */}
            <section className={`p-4 sm:p-5 rounded-2xl border space-y-3.5 ${cardSurface}`}>
              <div>
                <h3 className="font-display text-sm sm:text-base font-bold">
                  Veri Dışa Aktarma (JSON Yedek)
                </h3>
                <p className={`text-xs mt-1 ${mutedText}`}>
                  Vardiya ayarlarınızı, referans geçmişinizi ve kayıtları JSON dosyası olarak
                  indirin veya panoya kopyalayın.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => void handleDownloadBackup()}
                  className="min-h-[44px] sm:min-h-[40px] px-4 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <Download className="w-4 h-4 shrink-0" />
                  <span>JSON Yedek İndir</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleCopyBackup()}
                  className={`min-h-[44px] sm:min-h-[40px] px-4 rounded-xl border text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                    isLight
                      ? 'bg-slate-50 hover:bg-slate-100 border-slate-300 text-slate-700'
                      : 'bg-[#090D16] hover:bg-slate-800 border-slate-700 text-slate-200'
                  }`}
                >
                  <Copy className="w-4 h-4 shrink-0" />
                  <span>Panoya Kopyala</span>
                </button>
              </div>
            </section>

            {/* Restore JSON Backup */}
            <section className={`p-4 sm:p-5 rounded-2xl border space-y-3.5 ${cardSurface}`}>
              <div>
                <h3 className="font-display text-sm sm:text-base font-bold">Yedekten Geri Yükle</h3>
                <p className={`text-xs mt-1 ${mutedText}`}>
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

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className={`flex-1 min-h-[44px] sm:min-h-[40px] px-4 rounded-xl border text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                    isLight
                      ? 'bg-slate-50 hover:bg-slate-100 border-slate-300 text-slate-700'
                      : 'bg-[#090D16] hover:bg-slate-800 border-slate-700 text-slate-200'
                  }`}
                >
                  <Upload className="w-4 h-4 text-rose-500 shrink-0" />
                  <span>JSON Yedek Dosyası Seç</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowJsonPaste((v) => !v)}
                  className={`min-h-[44px] sm:min-h-[40px] px-4 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                    isLight
                      ? 'bg-slate-50 hover:bg-slate-100 border-slate-300 text-slate-700'
                      : 'bg-[#090D16] hover:bg-slate-800 border-slate-700 text-slate-200'
                  }`}
                >
                  {showJsonPaste ? 'Metin Alanını Gizle' : 'JSON Yapıştır'}
                </button>
              </div>

              {showJsonPaste && (
                <div className="space-y-2.5 pt-1 animate-fade-in">
                  <textarea
                    rows={4}
                    value={importJsonText}
                    onChange={(e) => setImportJsonText(e.target.value)}
                    placeholder='{"version":"2.1","settings":...}'
                    className={`w-full p-3 rounded-xl border text-xs font-mono outline-none resize-y transition-colors ${
                      isLight
                        ? 'bg-white border-slate-300 text-slate-900 focus:border-rose-500'
                        : 'bg-[#090D16] border-slate-700 text-slate-100 focus:border-rose-500'
                    }`}
                  />
                  <button
                    type="button"
                    disabled={!importJsonText.trim()}
                    onClick={() => applyBackupPayload(importJsonText)}
                    className="min-h-[40px] px-4 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-40 text-white text-xs font-semibold transition-colors cursor-pointer"
                  >
                    Yapıştırılan Yedeği Yükle
                  </button>
                </div>
              )}
            </section>
          </div>

          {/* Super Admin Full Firestore Database Backup & Cross-Project Migration */}
          {isSuperAdmin && (
            <section className={`p-4 sm:p-5 rounded-2xl border space-y-3.5 ${cardSurface}`}>
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <div className="flex items-center gap-2.5 min-w-0">
                  <Database className="w-4 h-4 text-sky-500 shrink-0" />
                  <div className="min-w-0">
                    <h3 className="font-display text-sm sm:text-base font-bold">
                      Veritabanı Yedekleme ve Yeni Projeye Veri Taşıma
                    </h3>
                    <div className={`text-xs mt-0.5 ${mutedText}`}>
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
                  className="min-h-[44px] sm:min-h-[40px] px-4 rounded-xl bg-sky-600 hover:bg-sky-500 disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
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
                  className={`min-h-[44px] sm:min-h-[40px] px-4 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                    isLight
                      ? 'bg-white hover:bg-slate-100 border-slate-300 text-slate-800'
                      : 'bg-[#090D16] hover:bg-slate-800 border-slate-700 text-slate-100'
                  }`}
                >
                  <Upload className="w-3.5 h-3.5 text-emerald-500" />
                  <span>2. Yedekten Geri Yükle (Aktar)</span>
                </button>
              </div>

              {migrationBusyText && (
                <div
                  className={`px-3.5 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-2 ${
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

          {/* Guarded Local Cache Reset — Tehlikeli Bölge */}
          {onResetAll && (
            <section
              className={`rounded-2xl border overflow-hidden ${
                isLight
                  ? 'bg-rose-50/45 border-rose-200'
                  : 'bg-rose-950/15 border-rose-500/35'
              }`}
            >
              <button
                type="button"
                onClick={() => setShowDangerZone((v) => !v)}
                className="w-full min-h-[48px] py-3 px-4 text-xs sm:text-[13px] font-semibold flex items-center justify-between gap-2 transition-colors cursor-pointer text-rose-500 hover:text-rose-400"
              >
                <span>Tehlikeli Bölge · Yerel Cihaz Önbelleğini Sıfırla</span>
                <span className="text-[11px] font-mono">{showDangerZone ? 'Gizle ▲' : 'Göster ▼'}</span>
              </button>

              {showDangerZone && (
                <div
                  className={`px-4 pb-4 pt-3 border-t space-y-3 animate-fade-in ${
                    isLight ? 'border-rose-200/80' : 'border-rose-500/25'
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
                    className={`w-full sm:w-auto min-h-[44px] sm:min-h-[40px] px-4 rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                      isLight
                        ? 'bg-white hover:bg-rose-50 border-rose-300 text-rose-600'
                        : 'bg-rose-950/40 hover:bg-rose-900/55 border-rose-500/45 text-rose-300'
                    }`}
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
          className="fixed inset-0 z-[130] flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="restore-confirm-title"
        >
          <div
            className={`w-full max-w-md rounded-2xl border shadow-2xl overflow-hidden ${
              isLight
                ? 'bg-white border-slate-200 text-slate-900'
                : 'bg-[#0F172A] border-slate-800 text-slate-100'
            }`}
          >
            <div
              className={`px-5 py-3.5 border-b flex items-center justify-between gap-2 ${
                isLight ? 'border-slate-200' : 'border-slate-800'
              }`}
            >
              <div className="flex items-center gap-2">
                <Database className="w-4 h-4 text-sky-500 shrink-0" />
                <h4 id="restore-confirm-title" className="font-display text-sm font-bold">
                  Veritabanı Geri Yükleme Onayı
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setPendingRestoreBackup(null)}
                aria-label="Kapat"
                className={`w-8 h-8 rounded-lg flex items-center justify-center cursor-pointer ${
                  isLight ? 'hover:bg-slate-100 text-slate-500' : 'hover:bg-slate-800 text-slate-400'
                }`}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-3 text-xs leading-relaxed">
              <p>
                Aşağıdaki yedek içeriği aktif{' '}
                <strong className="font-mono">{FIREBASE_PROJECT_ID}</strong> projesine
                aktarılacaktır:
              </p>
              <ul className={`space-y-1.5 p-3.5 rounded-xl border text-xs ${innerSurface}`}>
                <li>
                  • Kaynak Proje:{' '}
                  <strong className="font-mono">{pendingRestoreBackup.sourceProjectId}</strong>
                </li>
                <li>
                  • Kurum Birimi:{' '}
                  <strong className="font-mono tabular-nums">
                    {pendingRestoreBackup.counts.units}
                  </strong>
                </li>
                <li>
                  • Yetkili Yönetici:{' '}
                  <strong className="font-mono tabular-nums">
                    {pendingRestoreBackup.counts.authorizedAdmins}
                  </strong>
                </li>
                <li>
                  • Nöbet / İzin Kaydı:{' '}
                  <strong className="font-mono tabular-nums">
                    {pendingRestoreBackup.counts.rosterNotes}
                  </strong>
                </li>
                <li>
                  • Onay / İzin Talebi:{' '}
                  <strong className="font-mono tabular-nums">
                    {pendingRestoreBackup.counts.leaveRequests}
                  </strong>
                </li>
                <li>
                  • Duyuru ve Ekler:{' '}
                  <strong className="font-mono tabular-nums">
                    {pendingRestoreBackup.counts.announcements}
                  </strong>
                </li>
              </ul>
            </div>

            <div
              className={`px-5 py-3.5 border-t flex items-center justify-end gap-2.5 ${
                isLight ? 'border-slate-200 bg-slate-50' : 'border-slate-800 bg-[#090D16]/70'
              }`}
            >
              <button
                type="button"
                onClick={() => setPendingRestoreBackup(null)}
                className={`min-h-[40px] px-4 rounded-xl border text-xs font-semibold cursor-pointer ${
                  isLight
                    ? 'bg-white hover:bg-slate-100 border-slate-300 text-slate-700'
                    : 'bg-[#0F172A] hover:bg-slate-800 border-slate-700 text-slate-200'
                }`}
              >
                İptal
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmRestoreCloudBackup()}
                className="min-h-[40px] px-4 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold cursor-pointer"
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
