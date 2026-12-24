import React from 'react';
import { User } from 'firebase/auth';
import {
  AlertCircle,
  Bell,
  Check,
  Crown,
  Download,
  Eye,
  FileText,
  Megaphone,
  Paperclip,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import {
  AppSettings,
  AuthorizedAdminDoc,
  InstitutionUnitDoc,
  UnitAnnouncementDoc,
  UnitLeaveRequestDoc,
} from '../../types';
import { countInclusiveDays, isPersonBasedInstitutionUnit, trDateFormatter } from '../../shiftEngine';
import { parseAnnouncementMeta } from '../../services/institutionUnitService';
import { PreviewDocumentItem } from '../DocumentViewerModal';
import { canUserSignCurrentStage, getRequestStageMeta } from '../../utils/approvalWorkflow';

export interface PersonalInboxAnnouncementsModalProps {
  preview?: boolean;
  onDelegateRequest?: (request: UnitLeaveRequestDoc) => void;
  isOpen: boolean;
  onClose: () => void;
  isLight: boolean;
  isAdminBureauMode: boolean;
  activeUnit: InstitutionUnitDoc | null;
  settings: AppSettings;
  currentUser: User | null;
  myAdminDoc: AuthorizedAdminDoc | null;
  isSuperAdmin: boolean;
  isAuthorizedAdmin: boolean;
  activePersonnelIdentity: string;
  totalPersonnelInboxCount: number;
  userSupervisedGroups: number[];
  adminNonGroupAnnouncements: UnitAnnouncementDoc[];
  adminGroupChangeNotifications: UnitAnnouncementDoc[];
  personnelActionableRequests: UnitLeaveRequestDoc[];
  personnelGroupChangeNotifications: UnitAnnouncementDoc[];
  personnelVisibleRejectedRequests: UnitLeaveRequestDoc[];
  personnelVisibleAnnouncements: UnitAnnouncementDoc[];
  busyInboxApprovalId: string | null;
  inboxRejectingId: string | null;
  setInboxRejectingId: React.Dispatch<React.SetStateAction<string | null>>;
  inboxRejectReason: string;
  setInboxRejectReason: React.Dispatch<React.SetStateAction<string>>;
  adminAnnTitle: string;
  setAdminAnnTitle: React.Dispatch<React.SetStateAction<string>>;
  adminAnnContent: string;
  setAdminAnnContent: React.Dispatch<React.SetStateAction<string>>;
  adminAnnAttachName: string;
  setAdminAnnAttachName: React.Dispatch<React.SetStateAction<string>>;
  adminAnnAttachType: string;
  setAdminAnnAttachType: React.Dispatch<React.SetStateAction<string>>;
  adminAnnAttachDataUrl: string;
  setAdminAnnAttachDataUrl: React.Dispatch<React.SetStateAction<string>>;
  publishingAdminAnn: boolean;
  handleSelectAdminAnnouncementFile: (e: React.ChangeEvent<HTMLInputElement>) => void;
  handlePublishAdminAnnouncement: () => Promise<void>;
  handleDeleteAdminAnnouncement: (annId: string) => Promise<void>;
  handleDownloadAnnouncementAttachment: (ann: UnitAnnouncementDoc) => Promise<void>;
  handleQuickApproveFromPersonalInbox: (req: UnitLeaveRequestDoc) => Promise<void>;
  handleQuickRejectFromPersonalInbox: (req: UnitLeaveRequestDoc) => Promise<void>;
  handleDeletePersonalAnnouncement: (annId: string) => void;
  handleDeletePersonalRejectedRequest: (reqId: string) => void;
  handleClearAllPersonalNotifications: () => void;
  setPreviewDocument: React.Dispatch<React.SetStateAction<PreviewDocumentItem | null>>;
  setSelectedFormRequestModal: React.Dispatch<React.SetStateAction<UnitLeaveRequestDoc | null>>;
  knownUnits?: InstitutionUnitDoc[];
}

export const PersonalInboxAnnouncementsModal: React.FC<PersonalInboxAnnouncementsModalProps> = ({
  preview,
  onDelegateRequest,
  isOpen,
  onClose,
  isLight,
  isAdminBureauMode,
  knownUnits = [],
  activeUnit,
  settings,
  currentUser,
  myAdminDoc,
  isSuperAdmin,
  isAuthorizedAdmin,
  activePersonnelIdentity,
  totalPersonnelInboxCount,
  userSupervisedGroups,
  adminNonGroupAnnouncements,
  adminGroupChangeNotifications,
  personnelActionableRequests,
  personnelGroupChangeNotifications,
  personnelVisibleRejectedRequests,
  personnelVisibleAnnouncements,
  busyInboxApprovalId,
  inboxRejectingId,
  setInboxRejectingId,
  inboxRejectReason,
  setInboxRejectReason,
  adminAnnTitle,
  setAdminAnnTitle,
  adminAnnContent,
  setAdminAnnContent,
  adminAnnAttachName,
  setAdminAnnAttachName,
  adminAnnAttachType,
  setAdminAnnAttachType,
  adminAnnAttachDataUrl,
  setAdminAnnAttachDataUrl,
  publishingAdminAnn,
  handleSelectAdminAnnouncementFile,
  handlePublishAdminAnnouncement,
  handleDeleteAdminAnnouncement,
  handleDownloadAnnouncementAttachment,
  handleQuickApproveFromPersonalInbox,
  handleQuickRejectFromPersonalInbox,
  handleDeletePersonalAnnouncement,
  handleDeletePersonalRejectedRequest,
  handleClearAllPersonalNotifications,
  setPreviewDocument,
  setSelectedFormRequestModal,
}) => {
  if (!isOpen) return null;

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4 animate-fade-in"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-lg rounded-3xl border shadow-2xl overflow-hidden flex flex-col ${
          isLight
            ? 'bg-white border-slate-200 text-slate-900'
            : 'bg-[#111622] border-slate-800 text-white'
        }`}
      >
        {/* Header */}
        <div
          className={`px-5 py-4 border-b flex items-center justify-between gap-3 ${
            isLight ? 'border-slate-100 bg-amber-50/60' : 'border-slate-800/80 bg-amber-950/20'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center text-amber-400 shrink-0">
              {isAdminBureauMode ? (
                <Megaphone className="w-5 h-5" />
              ) : (
                <Bell className="w-5 h-5" />
              )}
            </div>
            <div className="min-w-0">
              <div className="text-[10px] font-black uppercase tracking-wider text-amber-500 truncate">
                {activeUnit?.name || settings.activeUnitName || 'Kurum Bildirimi'}
              </div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm sm:text-base font-black truncate">
                  {isAdminBureauMode
                    ? 'Kurum Duyurusu Ekle & Yönet'
                    : 'Bireysel Bildirim Kutusu'}
                </h3>
                {!isAdminBureauMode && totalPersonnelInboxCount > 0 && (
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-black shrink-0 ${
                      isLight
                        ? 'bg-amber-200/80 text-amber-900'
                        : 'bg-amber-500/20 text-amber-300'
                    }`}
                  >
                    {totalPersonnelInboxCount}
                  </span>
                )}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className={`w-8 h-8 rounded-xl flex items-center justify-center transition cursor-pointer shrink-0 ${
              isLight
                ? 'bg-slate-100 hover:bg-slate-200 text-slate-600'
                : 'bg-slate-800 hover:bg-slate-700 text-slate-300'
            }`}
            aria-label="Kapat"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-5 space-y-4 max-h-[75vh] overflow-y-auto">
          {/* ADMIN ANNOUNCEMENT CREATOR FORM */}
          {isAdminBureauMode && (
            <div
              className={`p-3.5 sm:p-4 rounded-2xl border space-y-3 ${
                isLight
                  ? 'bg-amber-50/50 border-amber-200/90'
                  : 'bg-slate-900/80 border-amber-500/30'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-black uppercase tracking-wide text-amber-500 flex items-center gap-1.5">
                  <Megaphone className="w-3.5 h-3.5" />
                  <span>Yeni Genel Duyuru Yayınla</span>
                </span>
                <span
                  className={`text-[10.5px] font-semibold ${
                    isLight ? 'text-slate-500' : 'text-slate-400'
                  }`}
                >
                  Sunucuya Kaydedilir · PDF Eklenebilir
                </span>
              </div>

              <div className="space-y-2.5">
                <div>
                  <label
                    className={`block text-[11px] font-extrabold mb-1 ${
                      isLight ? 'text-slate-700' : 'text-slate-300'
                    }`}
                  >
                    Duyuru Başlığı (İsteğe Bağlı)
                  </label>
                  <input
                    type="text"
                    value={adminAnnTitle}
                    onChange={(e) => setAdminAnnTitle(e.target.value)}
                    maxLength={140}
                    placeholder="Örn: Kasım Ayı Resmi Nöbet Çizelgesi ve Resmi Yazı"
                    className={`w-full h-9.5 px-3 rounded-xl border text-xs font-semibold outline-none transition ${
                      isLight
                        ? 'bg-white border-slate-300 text-slate-900 focus:border-amber-500'
                        : 'bg-slate-950 border-slate-700 text-white focus:border-amber-400'
                    }`}
                  />
                </div>

                <div>
                  <label
                    className={`block text-[11px] font-extrabold mb-1 ${
                      isLight ? 'text-slate-700' : 'text-slate-300'
                    }`}
                  >
                    Duyuru Metni
                  </label>
                  <textarea
                    rows={3}
                    value={adminAnnContent}
                    onChange={(e) => setAdminAnnContent(e.target.value)}
                    maxLength={1800}
                    placeholder="Tüm personellere bildirim olarak gösterilecek duyuru metnini buraya yazın..."
                    className={`w-full p-2.5 rounded-xl border text-xs font-semibold outline-none transition resize-none ${
                      isLight
                        ? 'bg-white border-slate-300 text-slate-900 focus:border-amber-500'
                        : 'bg-slate-950 border-slate-700 text-white focus:border-amber-400'
                    }`}
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                  <div className="flex items-center gap-2 flex-wrap min-w-0">
                    <label
                      className={`h-9 px-3 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer ${
                        isLight
                          ? 'bg-white hover:bg-slate-100 border-slate-300 text-slate-700'
                          : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-200'
                      }`}
                    >
                      <Paperclip className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                      <span>Resmi Yazı / PDF Ekle (Maks. 5 MB)</span>
                      <input
                        type="file"
                        accept=".pdf,application/pdf,image/*,.doc,.docx"
                        onChange={handleSelectAdminAnnouncementFile}
                        className="hidden"
                      />
                    </label>

                    {adminAnnAttachName && (
                      <div
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl border text-[11px] font-bold ${
                          isLight
                            ? 'bg-amber-100 border-amber-300 text-amber-900'
                            : 'bg-amber-950/50 border-amber-500/40 text-amber-200'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() =>
                            setPreviewDocument({
                              title: adminAnnTitle.trim() || 'Taslak Ekli Belge',
                              fileName: adminAnnAttachName,
                              mimeType: adminAnnAttachType,
                              dataUrl: adminAnnAttachDataUrl,
                            })
                          }
                          className="inline-flex items-center gap-1.5 min-w-0 hover:underline cursor-pointer"
                          title="Belgeyi Önizle"
                        >
                          <Eye className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                          <span className="max-w-[160px] truncate">{adminAnnAttachName}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setAdminAnnAttachName('');
                            setAdminAnnAttachType('');
                            setAdminAnnAttachDataUrl('');
                          }}
                          className="p-0.5 rounded hover:bg-black/10 cursor-pointer"
                          title="Eki Kaldır"
                          aria-label="Eki Kaldır"
                        >
                          <X className="w-3 h-3" aria-hidden="true" />
                        </button>
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    disabled={publishingAdminAnn || !adminAnnContent.trim()}
                    onClick={() => void handlePublishAdminAnnouncement()}
                    className="h-9 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-45 text-slate-950 text-xs font-black inline-flex items-center justify-center gap-1.5 transition cursor-pointer shrink-0 shadow-xs"
                  >
                    <Megaphone className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {publishingAdminAnn ? 'Yayınlanıyor...' : 'Duyuruyu Yayınla'}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* ADMIN LIST VS PERSONNEL INDIVIDUAL NOTIFICATION INBOX */}
          {isAdminBureauMode ? (
            <div className="space-y-3">
              {adminGroupChangeNotifications.length > 0 && (
                <div className="space-y-2">
                  <div className="text-xs font-extrabold text-purple-500">
                    🔄 Gönderilen Personel Grup Değişikliği Bildirimleri (
                    {adminGroupChangeNotifications.length})
                  </div>
                  {adminGroupChangeNotifications.map((ann) => (
                    <div
                      key={`adm_grp_${ann.id}`}
                      className={`p-3.5 rounded-2xl border space-y-1.5 transition ${
                        isLight
                          ? 'bg-purple-50/85 border-purple-300 text-slate-900'
                          : 'bg-purple-950/30 border-purple-500/40 text-slate-100'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                          <span className="px-2 py-0.5 rounded-lg text-[10px] font-black uppercase tracking-wider bg-purple-600 text-white shrink-0">
                            🔄 Grup Değişikliği
                          </span>
                          <span className="text-xs font-extrabold truncate">
                            Alıcı: {ann.attachmentName}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleDeleteAdminAnnouncement(ann.id)}
                          className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-500/15 transition cursor-pointer shrink-0"
                          title="Bildirimi Sil"
                          aria-label="Bildirimi Sil"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </div>
                      <div className="text-xs font-semibold leading-relaxed whitespace-pre-wrap break-words">
                        {ann.content}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div
                className={`text-xs font-extrabold ${
                  isLight ? 'text-slate-700' : 'text-slate-300'
                }`}
              >
                Yayınlanan Kurum Duyuruları ({adminNonGroupAnnouncements.length})
              </div>

              {adminNonGroupAnnouncements.length > 0 ? (
                adminNonGroupAnnouncements.map((ann) => (
                  <div
                    key={ann.id}
                    className={`p-3.5 sm:p-4 rounded-2xl border space-y-2 transition ${
                      isLight
                        ? 'bg-amber-50/70 border-amber-300 text-slate-900'
                        : 'bg-amber-950/25 border-amber-500/40 text-slate-100'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="text-xs font-extrabold truncate flex-1 min-w-0">
                        {ann.title || 'Resmi Kurum Duyurusu'}
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleDeleteAdminAnnouncement(ann.id)}
                        className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-500/15 transition cursor-pointer shrink-0"
                        title="Duyuruyu Tüm Personellerden Sil"
                        aria-label="Duyuruyu Tüm Personellerden Sil"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>

                    <div className="text-xs sm:text-sm font-semibold leading-relaxed whitespace-pre-wrap break-words">
                      {ann.content}
                    </div>

                    {ann.attachmentDataUrl && (
                      <div className="pt-1 flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setPreviewDocument({
                              title: ann.title || 'Resmi Kurum Duyurusu',
                              fileName: ann.attachmentName || 'resmi_yazi.pdf',
                              mimeType: ann.attachmentType,
                              dataUrl: ann.attachmentDataUrl!,
                            })
                          }
                          className={`flex-1 sm:flex-initial px-3 py-1.5 rounded-xl border text-xs font-bold inline-flex items-center justify-center gap-2 transition cursor-pointer ${
                            isLight
                              ? 'bg-amber-500 hover:bg-amber-600 border-amber-500 text-white shadow-2xs'
                              : 'bg-amber-500 hover:bg-amber-400 border-amber-400 text-slate-950'
                          }`}
                        >
                          <Eye className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate max-w-[200px]">
                            {ann.attachmentName || 'Resmi Yazı / PDF Dosyası'}
                          </span>
                          <span className="text-[10px] font-black uppercase tracking-wide opacity-90 shrink-0">
                            Görüntüle
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDownloadAnnouncementAttachment(ann)}
                          className={`px-2.5 py-1.5 rounded-xl border text-xs font-bold inline-flex items-center justify-center gap-1.5 transition cursor-pointer ${
                            isLight
                              ? 'bg-white hover:bg-amber-50 border-amber-300 text-amber-900'
                              : 'bg-slate-900 hover:bg-slate-800 border-amber-500/40 text-amber-200'
                          }`}
                          title="Dosyayı Cihaza İndir"
                        >
                          <Download className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                          <span>İndir</span>
                        </button>
                      </div>
                    )}
                  </div>
                ))
              ) : (
                <div
                  className={`p-5 rounded-2xl border text-center space-y-1.5 ${
                    isLight
                      ? 'bg-slate-50 border-slate-200 text-slate-600'
                      : 'bg-slate-900/60 border-slate-800 text-slate-400'
                  }`}
                >
                  <Bell className="w-6 h-6 mx-auto opacity-50" />
                  <div className="text-xs font-extrabold">
                    Aktif Genel Duyuru Bulunmuyor
                  </div>
                  <p className="text-[11px] leading-relaxed">
                    Yukarıdaki alandan yeni bir duyuru metni veya resmi yazı PDF dosyası
                    ekleyerek tüm personellere yayınlayabilirsiniz.
                  </p>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              {userSupervisedGroups.length > 0 && (
                <div
                  className={`p-3 rounded-2xl border flex items-center gap-2.5 ${
                    isLight
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                      : 'bg-emerald-950/30 border-emerald-500/35 text-emerald-200'
                  }`}
                >
                  <div className="w-8 h-8 rounded-xl bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center shrink-0">
                    <Crown className="w-4 h-4 text-emerald-500" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-black">
                      {isPersonBasedInstitutionUnit(activeUnit || settings)
                        ? 'Birim Sorumlusu Yetkiniz Aktif'
                        : `${userSupervisedGroups
                            .map((g) => settings.groupNames[g] || `${g + 1}. Grup`)
                            .join(', ')} Grup Sorumlusu (GS) Yetkiniz Aktif`}
                    </div>
                    <div className="text-[10.5px] opacity-80 leading-snug">
                      {isPersonBasedInstitutionUnit(activeUnit || settings)
                        ? 'Yönetici ekranına girmenize gerek kalmadan biriminizin izin ve nöbet değişimi taleplerini doğrudan bu bildirim kutusundan onaylayabilirsiniz.'
                        : 'Yönetici ekranına girmenize gerek kalmadan grubunuzun izin ve nöbet değişimi taleplerini doğrudan bu bildirim kutusundan onaylayabilirsiniz.'}
                    </div>
                  </div>
                </div>
              )}

              {totalPersonnelInboxCount > 0 ? (
                <>
                  <p
                    className={`text-[11px] font-medium ${
                      isLight ? 'text-slate-500' : 'text-slate-400'
                    }`}
                  >
                    Sildiğiniz bildirimler yalnızca sizin bireysel kutunuzdan kaldırılır.
                  </p>

                  {/* ACTIONABLE REQUESTS AWAITING THIS USER'S SIGNATURE (PARTNER / GS / BUREAU / DIRECTOR) */}
                  {personnelActionableRequests.length > 0 && (
                    <div className="space-y-2.5">
                      <div className="text-[11px] font-black uppercase tracking-wider text-emerald-500 flex items-center gap-1.5">
                        <ShieldCheck className="w-3.5 h-3.5" />
                        <span>
                          {userSupervisedGroups.length > 0
                            ? isPersonBasedInstitutionUnit(activeUnit || settings)
                              ? `Birim Sorumlusu & Değişim Onayınızı Bekleyen Talepler (${personnelActionableRequests.length})`
                              : `Grup Sorumlusu (GS) & Değişim Onayınızı Bekleyen Talepler (${personnelActionableRequests.length})`
                            : `Onayınızı & İmzanızı Bekleyen Formlar (${personnelActionableRequests.length})`}
                        </span>
                      </div>
                      {personnelActionableRequests.map((req) => {
                        const stageInfo = getRequestStageMeta(req);
                        const signerIdentity =
                          myAdminDoc?.name ||
                          activePersonnelIdentity ||
                          currentUser?.displayName ||
                          '';
                        const perm = canUserSignCurrentStage({
                          req,
                          workerName: signerIdentity,
                          myAdminDoc,
                          isSuperAdmin,
                          isAuthorizedAdmin,
                          isAdminPortal: false,
                          unit: activeUnit,
                          authUser: currentUser,
                          fallbackGroupMembers: settings.groupMembers,
                          fallbackGroupNames: settings.groupNames,
                          knownUnits,
                        });
                        const isBusyThis = busyInboxApprovalId === req.id;
                        const isRejectingThis = inboxRejectingId === req.id;
                        const groupLabel =
                          activeUnit?.groupNames?.[req.groupIdx] ||
                          settings.groupNames[req.groupIdx] ||
                          `${req.groupIdx + 1}. Grup`;

                        return (
                          <div
                            key={`act_${req.id}`}
                            className={`p-3.5 rounded-2xl border space-y-2.5 ${
                              isLight
                                ? 'bg-emerald-50/85 border-emerald-200 text-slate-900'
                                : 'bg-emerald-950/30 border-emerald-500/40 text-slate-100'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2 flex-wrap">
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className="text-xs font-extrabold">
                                    {req.personName}
                                  </span>
                                  <span
                                    className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold ${
                                      isLight
                                        ? 'bg-white border border-emerald-200 text-emerald-800'
                                        : 'bg-slate-900 border border-emerald-500/30 text-emerald-300'
                                    }`}
                                  >
                                    {groupLabel}
                                  </span>
                                  <span className="text-xs font-bold text-emerald-500">
                                    · {req.type}
                                  </span>
                                </div>
                                <div className="text-[11px] font-mono font-bold opacity-85 mt-0.5">
                                  {trDateFormatter(req.startDate)}
                                  {req.swapTargetDate
                                    ? ` ⇄ ${trDateFormatter(req.swapTargetDate)}`
                                    : req.endDate && req.endDate !== req.startDate
                                    ? ` – ${trDateFormatter(req.endDate)} (${countInclusiveDays(
                                        req.startDate,
                                        req.endDate
                                      )} Gün)`
                                    : ''}
                                  {req.swapWithPerson ? ` · Karşı: ${req.swapWithPerson}` : ''}
                                </div>
                                {req.desc && (
                                  <div
                                    className={`text-[11px] mt-1 leading-snug ${
                                      isLight ? 'text-slate-600' : 'text-slate-300'
                                    }`}
                                  >
                                    {req.desc}
                                  </div>
                                )}
                              </div>
                              <span
                                className={`px-2 py-0.5 rounded-md border text-[10px] font-bold shrink-0 ${stageInfo.colorClass}`}
                              >
                                {req.status !== 'PENDING_PARTNER'
                                  ? '👑 GS Onayı Bekliyor'
                                  : stageInfo.label}
                              </span>
                            </div>

                            {preview ? <div className="space-y-2">
                              <p className="text-xs font-semibold">Salt okunur önizleme. Onay ve ret işlemleri için vekâlet gerekir.</p>
                              {onDelegateRequest && (
                                <button type="button" className="w-full rounded-xl bg-emerald-700 text-white text-sm font-bold p-2"
                                  onClick={() => onDelegateRequest(req)}>
                                  Vekâlet ekranında aç
                                </button>
                              )}
                            </div> : <>
                            {isRejectingThis && (
                              <div className="space-y-2 pt-1">
                                <input
                                  type="text"
                                  value={inboxRejectReason}
                                  onChange={(e) => setInboxRejectReason(e.target.value)}
                                  maxLength={160}
                                  placeholder="Reddetme gerekçesi (isteğe bağlı)..."
                                  className={`w-full h-8.5 px-3 rounded-xl border text-xs font-medium outline-none ${
                                    isLight
                                      ? 'bg-white border-rose-300 text-slate-900'
                                      : 'bg-slate-950 border-rose-500/40 text-white'
                                  }`}
                                />
                                <div className="flex items-center justify-end gap-2">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setInboxRejectingId(null);
                                      setInboxRejectReason('');
                                    }}
                                    className="px-2.5 py-1 rounded-lg text-xs font-semibold opacity-75 cursor-pointer"
                                  >
                                    Vazgeç
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isBusyThis}
                                    onClick={() => void handleQuickRejectFromPersonalInbox(req)}
                                    className="px-3 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer"
                                  >
                                    {isBusyThis ? 'İşleniyor...' : 'Reddetmeyi Onayla'}
                                  </button>
                                </div>
                              </div>
                            )}

                            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                              <div className="flex items-center gap-1.5">
                                {!perm.isSelfBlocked && (
                                  <button
                                    type="button"
                                    disabled={isBusyThis}
                                    onClick={() => {
                                      if (isRejectingThis) {
                                        setInboxRejectingId(null);
                                        setInboxRejectReason('');
                                      } else {
                                        setInboxRejectingId(req.id);
                                        setInboxRejectReason('');
                                      }
                                    }}
                                    className={`px-2.5 py-1.5 rounded-xl border text-[11px] font-bold transition cursor-pointer ${
                                      isLight
                                        ? 'bg-white hover:bg-rose-50 border-rose-200 text-rose-600'
                                        : 'bg-rose-950/40 hover:bg-rose-900/50 border-rose-500/35 text-rose-300'
                                    }`}
                                  >
                                    Reddet
                                  </button>
                                )}
                                <button
                                  type="button"
                                  disabled={isBusyThis}
                                  onClick={() => {
                                    onClose();
                                    setSelectedFormRequestModal(req);
                                  }}
                                  className={`px-2.5 py-1.5 rounded-xl border text-[11px] font-bold inline-flex items-center gap-1 transition cursor-pointer ${
                                    isLight
                                      ? 'bg-white hover:bg-slate-100 border-slate-300 text-slate-700'
                                      : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-200'
                                  }`}
                                  title="Belgeyi incele ve imza çiz"
                                >
                                  <FileText className="w-3.5 h-3.5" />
                                  <span>Formu & İmzayı Gör</span>
                                </button>
                              </div>

                              <button
                                type="button"
                                disabled={isBusyThis}
                                onClick={() => void handleQuickApproveFromPersonalInbox(req)}
                                className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-extrabold inline-flex items-center gap-1.5 shadow-xs transition cursor-pointer"
                              >
                                <Check className="w-3.5 h-3.5" />
                                <span>
                                  {isBusyThis
                                    ? 'Onaylanıyor...'
                                    : perm.personalButtonLabel ||
                                      'GS Olarak Onayla (İdari Büroya İlet)'}
                                </span>
                              </button>
                            </div>
                            </>}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* TARGETED GROUP CHANGE NOTIFICATIONS FOR THIS PERSONNEL */}
                  {personnelGroupChangeNotifications.length > 0 && (
                    <div className="space-y-2">
                      <div className="text-[11px] font-black uppercase tracking-wider text-indigo-500 flex items-center gap-1.5">
                        <Bell className="w-3.5 h-3.5" />
                        <span>
                          Vardiya Grubu Değişikliği Bildirimleri ({personnelGroupChangeNotifications.length})
                        </span>
                      </div>
                      {personnelGroupChangeNotifications.map((ann) => (
                        <div
                          key={`grpchg_${ann.id}`}
                          className={`p-3.5 sm:p-4 rounded-2xl border space-y-2 transition ${
                            isLight
                              ? 'bg-indigo-50/80 border-indigo-200 text-slate-900'
                              : 'bg-indigo-950/30 border-indigo-500/40 text-slate-100'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                              <span className="px-2 py-0.5 rounded-lg text-[10px] font-black uppercase tracking-wider bg-indigo-600 text-white shrink-0">
                                🔄 Grup Değişikliği
                              </span>
                              <span className="text-xs font-extrabold truncate">
                                {ann.title || 'Vardiya Grubu Değişikliği Bildirimi'}
                              </span>
                            </div>
                            {!preview && (<button
                              type="button"
                              onClick={() => { handleDeletePersonalAnnouncement(ann.id); }}
                              className={`px-2 py-1 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 transition cursor-pointer shrink-0 ${
                                isLight
                                  ? 'text-rose-600 hover:bg-rose-100'
                                  : 'text-rose-400 hover:bg-rose-500/20'
                              }`}
                              title="Bu bildirimi sil"
                              aria-label="Bu bildirimi sil"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>Sil</span>
                            </button>)}
                          </div>
                          <div className="text-xs sm:text-sm font-semibold leading-relaxed whitespace-pre-wrap break-words">
                            {ann.content}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* REJECTED LEAVE / REPORT REQUEST NOTIFICATIONS */}
                  {personnelVisibleRejectedRequests.map((req) => {
                    const days = countInclusiveDays(req.startDate, req.endDate || req.startDate);
                    return (
                      <div
                        key={`rej_${req.id}`}
                        className={`p-3.5 sm:p-4 rounded-2xl border space-y-2 transition ${
                          isLight
                            ? 'bg-rose-50/75 border-rose-200 text-slate-900'
                            : 'bg-rose-950/25 border-rose-500/35 text-slate-100'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                            <span className="px-2 py-0.5 rounded-lg text-[10px] font-black uppercase tracking-wider bg-rose-600 text-white inline-flex items-center gap-1 shrink-0">
                              <AlertCircle className="w-3 h-3" />
                              <span>Talep Reddedildi</span>
                            </span>
                            <span className="text-xs font-extrabold text-rose-500 truncate">
                              {req.type} · {days} Gün
                            </span>
                          </div>
                          {!preview && (<button
                            type="button"
                            onClick={() => { handleDeletePersonalRejectedRequest(req.id); }}
                            className={`px-2 py-1 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 transition cursor-pointer shrink-0 ${
                              isLight
                                ? 'text-rose-600 hover:bg-rose-100'
                                : 'text-rose-400 hover:bg-rose-500/20'
                            }`}
                            title="Bu bildirimi sil"
                            aria-label="Bu bildirimi sil"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Sil</span>
                          </button>)}
                        </div>

                        <div className="text-xs font-mono font-bold tabular-nums">
                          {trDateFormatter(req.startDate)}
                          {req.endDate && req.endDate !== req.startDate
                            ? ` – ${trDateFormatter(req.endDate)}`
                            : ''}
                        </div>

                        {req.desc && (
                          <div
                            className={`text-xs leading-relaxed whitespace-pre-wrap break-words ${
                              isLight ? 'text-slate-700' : 'text-slate-300'
                            }`}
                          >
                            {req.desc}
                          </div>
                        )}
                        {req.rejectionReason && !req.desc?.includes(req.rejectionReason) && (
                          <div className={`text-xs leading-relaxed break-words ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
                            Sebep: {req.rejectionReason}
                          </div>
                        )}
                      </div>
                    );
                  })}

                  {/* GENERAL & INDIVIDUAL INSTITUTIONAL ANNOUNCEMENTS */}
                  {personnelVisibleAnnouncements.map((ann) => {
                    const annMeta = parseAnnouncementMeta(ann);
                    return (
                      <div
                        key={ann.id}
                        className={`p-3.5 sm:p-4 rounded-2xl border space-y-2 transition ${
                          annMeta.isPersonal
                            ? isLight
                              ? 'bg-indigo-50/70 border-indigo-200 text-slate-900'
                              : 'bg-indigo-950/35 border-indigo-500/40 text-slate-100'
                            : isLight
                            ? 'bg-amber-50/60 border-amber-200 text-slate-900'
                            : 'bg-slate-900/70 border-slate-700/80 text-slate-100'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-1.5 min-w-0 flex-1 flex-wrap">
                            <span
                              className={`px-2 py-0.5 rounded-lg text-[10px] font-black uppercase tracking-wider shrink-0 ${
                                annMeta.isPersonal
                                  ? isLight
                                    ? 'bg-indigo-200/90 text-indigo-900'
                                    : 'bg-indigo-500/25 text-indigo-200'
                                  : isLight
                                  ? 'bg-amber-200/80 text-amber-900'
                                  : 'bg-amber-500/20 text-amber-300'
                              }`}
                            >
                              {annMeta.isPersonal ? 'Bireysel Duyuru · Size Özel' : 'Kurum Duyurusu'}
                            </span>
                            <span className="text-xs font-extrabold truncate">
                              {ann.title || (annMeta.isPersonal ? 'Bireysel Duyuru' : 'Resmi Kurum Duyurusu')}
                            </span>
                          </div>

                          {!preview && (<button
                            type="button"
                            onClick={() => { handleDeletePersonalAnnouncement(ann.id); }}
                            className={`px-2 py-1 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 transition cursor-pointer shrink-0 ${
                              isLight
                                ? 'text-rose-600 hover:bg-rose-100'
                                : 'text-rose-400 hover:bg-rose-500/20'
                            }`}
                            title="Bu bildirimi sil"
                            aria-label="Bu bildirimi sil"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Sil</span>
                          </button>)}
                        </div>

                        <div className="text-xs sm:text-sm font-semibold leading-relaxed whitespace-pre-wrap break-words">
                          {ann.content}
                        </div>

                        {annMeta.hasFileAttachment && ann.attachmentDataUrl && (
                          <div className="pt-1 flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                setPreviewDocument({
                                  title: ann.title || 'Resmi Kurum Duyurusu',
                                  fileName: annMeta.cleanAttachmentName || 'resmi_yazi.pdf',
                                  mimeType: annMeta.cleanAttachmentType,
                                  dataUrl: ann.attachmentDataUrl!,
                                })
                              }
                              className={`flex-1 sm:flex-initial px-3 py-1.5 rounded-xl border text-xs font-bold inline-flex items-center justify-center gap-2 transition cursor-pointer ${
                                isLight
                                  ? 'bg-amber-500 hover:bg-amber-600 border-amber-500 text-white shadow-2xs'
                                  : 'bg-amber-500 hover:bg-amber-400 border-amber-400 text-slate-950'
                              }`}
                            >
                              <Eye className="w-3.5 h-3.5 shrink-0" />
                              <span className="truncate max-w-[200px]">
                                {annMeta.cleanAttachmentName || 'Resmi Yazı / PDF Dosyası'}
                              </span>
                              <span className="text-[10px] font-black uppercase tracking-wide opacity-90 shrink-0">
                                Görüntüle
                              </span>
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDownloadAnnouncementAttachment(ann)}
                              className={`px-2.5 py-1.5 rounded-xl border text-xs font-bold inline-flex items-center justify-center gap-1.5 transition cursor-pointer ${
                                isLight
                                  ? 'bg-white hover:bg-amber-50 border-amber-300 text-amber-900'
                                  : 'bg-slate-900 hover:bg-slate-800 border-amber-500/40 text-amber-200'
                              }`}
                              title="Dosyayı Cihaza İndir"
                            >
                              <Download className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                              <span>İndir</span>
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </>
              ) : (
                <div
                  className={`p-6 rounded-2xl border text-center space-y-1.5 ${
                    isLight
                      ? 'bg-slate-50 border-slate-200 text-slate-600'
                      : 'bg-slate-900/60 border-slate-800 text-slate-400'
                  }`}
                >
                  <Bell className="w-6 h-6 mx-auto opacity-50" />
                  <div className="text-xs font-extrabold">Bildirim Kutunuz Boş</div>
                  <p className="text-[11px] leading-relaxed">
                    Yeni bir kurum duyurusu veya izin/rapor talep bildirimi geldiğinde burada
                    görünecektir.
                  </p>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div
          className={`px-5 py-3 border-t flex items-center gap-2 ${
            !isAdminBureauMode && totalPersonnelInboxCount > 0
              ? 'justify-between'
              : 'justify-end'
          } ${
            isLight ? 'border-slate-100 bg-slate-50/60' : 'border-slate-800/80 bg-slate-950/40'
          }`}
        >
          {!preview && !isAdminBureauMode && totalPersonnelInboxCount > 0 && (
            <button
              type="button"
              onClick={handleClearAllPersonalNotifications}
              className={`px-3.5 py-2 rounded-xl border text-xs font-extrabold inline-flex items-center gap-1.5 transition cursor-pointer ${
                isLight
                  ? 'bg-rose-50 hover:bg-rose-100 border-rose-200 text-rose-700'
                  : 'bg-rose-950/40 hover:bg-rose-900/50 border-rose-500/35 text-rose-300'
              }`}
            >
              <Trash2 className="w-3.5 h-3.5 shrink-0" />
              <span>Tümünü Sil</span>
            </button>
          )}

          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black transition cursor-pointer"
          >
            Kapat
          </button>
        </div>
      </div>
    </div>
  );
};
