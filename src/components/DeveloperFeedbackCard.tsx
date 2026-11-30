import React, { useEffect, useState } from 'react';
import {
  Bug,
  CheckCircle2,
  Clock,
  Inbox,
  Lightbulb,
  Loader2,
  Lock,
  MessageSquarePlus,
  Send,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  AppRoleMode,
  DeveloperFeedbackCategory,
  DeveloperFeedbackDoc,
  DeveloperFeedbackStatus,
} from '../types';
import { auth } from '../firebase';
import { API_ENDPOINTS, API_TIMEOUTS } from '../config/appConfig';
import { apiPostJson, formatFriendlyApiError } from '../services/api/apiClient';
import { getSafeDeviceSummary } from '../services/platform/platformService';
import { APP_VERSION_LABEL } from './DeveloperInfoModal';
import {
  deleteDeveloperFeedbackFromCloud,
  submitDeveloperFeedbackToCloud,
  subscribeToDeveloperFeedbacks,
  updateDeveloperFeedbackStatusInCloud,
} from '../services/institutionUnitService';

interface DeveloperFeedbackCardProps {
  isLight: boolean;
  appRole: AppRoleMode;
  senderDefaultName?: string;
  unitName?: string;
  isSuperAdmin?: boolean;
  showAdminInbox?: boolean;
  onTriggerToast?: (title: string, message: string) => void;
}

const CATEGORY_OPTIONS: Array<{
  id: DeveloperFeedbackCategory;
  label: string;
  hint: string;
  icon: React.ReactNode;
}> = [
  {
    id: 'feature',
    label: 'Özellik Ekleme',
    hint: 'Yeni bir işlev veya geliştirme isteği',
    icon: <Sparkles className="w-3.5 h-3.5 shrink-0" />,
  },
  {
    id: 'suggestion',
    label: 'Tavsiye / Öneri',
    hint: 'Kullanım veya tasarım iyileştirme önerisi',
    icon: <Lightbulb className="w-3.5 h-3.5 shrink-0" />,
  },
  {
    id: 'bug',
    label: 'Hata Bildirimi',
    hint: 'Karşılaştığınız teknik sorun veya aksaklık',
    icon: <Bug className="w-3.5 h-3.5 shrink-0" />,
  },
  {
    id: 'other',
    label: 'Diğer',
    hint: 'Genel görüş veya bilgi paylaşımı',
    icon: <MessageSquarePlus className="w-3.5 h-3.5 shrink-0" />,
  },
];

const CATEGORY_META: Record<
  DeveloperFeedbackCategory,
  { label: string; badgeClass: string }
> = {
  feature: {
    label: 'Özellik Ekleme',
    badgeClass: 'bg-sky-500/15 text-sky-500 border-sky-500/30',
  },
  suggestion: {
    label: 'Tavsiye / Öneri',
    badgeClass: 'bg-amber-500/15 text-amber-500 border-amber-500/30',
  },
  bug: {
    label: 'Hata Bildirimi',
    badgeClass: 'bg-rose-500/15 text-rose-500 border-rose-500/30',
  },
  other: {
    label: 'Diğer',
    badgeClass: 'bg-slate-500/15 text-slate-400 border-slate-500/30',
  },
};

const STATUS_META: Record<
  DeveloperFeedbackStatus,
  { label: string; badgeClass: string }
> = {
  NEW: {
    label: 'Yeni',
    badgeClass: 'bg-orange-500/15 text-orange-500 border-orange-500/30',
  },
  REVIEWED: {
    label: 'İncelendi',
    badgeClass: 'bg-sky-500/15 text-sky-500 border-sky-500/30',
  },
  RESOLVED: {
    label: 'Çözüldü',
    badgeClass: 'bg-emerald-500/15 text-emerald-500 border-emerald-500/30',
  },
};

function formatFeedbackDate(ts: unknown): string {
  if (!ts) return 'Az önce';
  try {
    let date: Date | null = null;
    if (typeof ts === 'object' && ts !== null && 'toDate' in ts) {
      date = (ts as { toDate: () => Date }).toDate();
    } else if (ts instanceof Date) {
      date = ts;
    }
    if (!date || Number.isNaN(date.getTime())) return 'Az önce';
    return new Intl.DateTimeFormat('tr-TR', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    }).format(date);
  } catch {
    return 'Az önce';
  }
}

export const DeveloperFeedbackCard: React.FC<DeveloperFeedbackCardProps> = ({
  isLight,
  appRole,
  senderDefaultName = '',
  unitName = '',
  isSuperAdmin = false,
  showAdminInbox = false,
  onTriggerToast,
}) => {
  const [category, setCategory] = useState<DeveloperFeedbackCategory>('suggestion');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [senderName, setSenderName] = useState(senderDefaultName);
  const [contactNote, setContactNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorText, setErrorText] = useState('');
  const [submittedRef, setSubmittedRef] = useState<string | null>(null);

  // Super Admin private feedback inbox
  const [inboxItems, setInboxItems] = useState<DeveloperFeedbackDoc[]>([]);
  const [inboxFilter, setInboxFilter] = useState<'ALL' | DeveloperFeedbackStatus>('ALL');
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  useEffect(() => {
    if (senderDefaultName && !senderName) {
      setSenderName(senderDefaultName);
    }
  }, [senderDefaultName, senderName]);

  useEffect(() => {
    if (!showAdminInbox || !isSuperAdmin) {
      setInboxItems([]);
      return;
    }
    const unsub = subscribeToDeveloperFeedbacks(
      (items) => setInboxItems(items),
      () => {
        // Ignore transient permission/offline listener errors
      }
    );
    return () => unsub();
  }, [showAdminInbox, isSuperAdmin]);

  const cardSurface = isLight
    ? 'bg-white border-slate-200/90 text-slate-900'
    : 'bg-[#0e1525]/90 border-slate-800/85 text-slate-100';
  const mutedText = isLight ? 'text-slate-500' : 'text-slate-400';
  const inputSurface = isLight
    ? 'bg-slate-50 border-slate-200 text-slate-900 placeholder:text-slate-400 focus:border-orange-500'
    : 'bg-[#080d18] border-slate-800 text-white placeholder:text-slate-500 focus:border-orange-500';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorText('');
    setSubmittedRef(null);

    const cleanSubject = subject.trim();
    const cleanMessage = message.trim();
    if (cleanSubject.length < 3) {
      setErrorText('Lütfen en az 3 karakterlik bir konu başlığı yazın.');
      return;
    }
    if (cleanMessage.length < 10) {
      setErrorText('Lütfen bildiriminizi en az 10 karakter olacak şekilde açıklayın.');
      return;
    }

    setSubmitting(true);
    try {
      const deviceInfo = getSafeDeviceSummary();

      const serverPromise = apiPostJson<{
        ok?: boolean;
        referenceId?: string;
        error?: string;
      }>(
        API_ENDPOINTS.DEVELOPER_FEEDBACK,
        {
          category,
          subject: cleanSubject,
          message: cleanMessage,
          senderName: senderName.trim(),
          contactNote: contactNote.trim(),
          appRole,
          unitName: unitName.trim(),
          appVersion: APP_VERSION_LABEL,
          deviceInfo,
        },
        { timeoutMs: API_TIMEOUTS.DEFAULT_MS }
      );

      const cloudPromise = auth.currentUser?.emailVerified
        ? submitDeveloperFeedbackToCloud({
            category,
            subject: cleanSubject,
            message: cleanMessage,
            senderName: senderName.trim(),
            contactNote: contactNote.trim(),
            appRole,
            unitName: unitName.trim(),
            appVersion: APP_VERSION_LABEL,
          }).catch(() => null)
        : Promise.resolve(null);

      const [serverRes, cloudId] = await Promise.allSettled([serverPromise, cloudPromise]);
      const serverSucceeded = serverRes.status === 'fulfilled' && Boolean(serverRes.value?.ok);
      const cloudSucceeded = cloudId.status === 'fulfilled' && Boolean(cloudId.value);

      if (!serverSucceeded && !cloudSucceeded) {
        const msg =
          serverRes.status === 'rejected'
            ? formatFriendlyApiError(serverRes.reason)
            : 'Bildirim şu anda gönderilemedi. Lütfen internet bağlantınızı kontrol edip tekrar deneyin.';
        setErrorText(msg);
        return;
      }

      const refCode =
        (serverRes.status === 'fulfilled' && serverRes.value?.referenceId) ||
        (cloudId.status === 'fulfilled' && cloudId.value ? cloudId.value.slice(0, 12).toUpperCase() : 'ALINDI');

      setSubmittedRef(refCode);
      setSubject('');
      setMessage('');
      setContactNote('');

      if (onTriggerToast) {
        onTriggerToast(
          'Geliştiriciye İletildi',
          'Bildiriminiz güvenli kanal üzerinden uygulama yöneticisine ulaştırıldı.'
        );
      }
    } catch (err) {
      setErrorText(
        err instanceof Error
          ? err.message
          : 'Bildirim gönderilirken bir hata oluştu.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleStatusChange = async (id: string, nextStatus: DeveloperFeedbackStatus) => {
    setUpdatingId(id);
    try {
      await updateDeveloperFeedbackStatusInCloud(id, nextStatus);
      if (onTriggerToast) {
        onTriggerToast('Durum Güncellendi', `Bildirim "${STATUS_META[nextStatus].label}" olarak işaretlendi.`);
      }
    } catch {
      if (onTriggerToast) {
        onTriggerToast('Hata', 'Bildirim durumu güncellenemedi.');
      }
    } finally {
      setUpdatingId(null);
    }
  };

  const handleDeleteFeedback = async (id: string) => {
    setUpdatingId(id);
    try {
      await deleteDeveloperFeedbackFromCloud(id);
      if (onTriggerToast) {
        onTriggerToast('Bildirim Silindi', 'Kayıt geliştirici kutusundan kaldırıldı.');
      }
    } catch {
      if (onTriggerToast) {
        onTriggerToast('Hata', 'Bildirim silinemedi.');
      }
    } finally {
      setUpdatingId(null);
    }
  };

  const newInboxCount = inboxItems.filter((item) => item.status === 'NEW').length;
  const filteredInbox =
    inboxFilter === 'ALL'
      ? inboxItems
      : inboxItems.filter((item) => item.status === inboxFilter);

  return (
    <div className="space-y-4">
      {/* FEEDBACK SUBMISSION CARD */}
      <section className={`p-4 sm:p-5 rounded-2xl border space-y-4 ${cardSurface}`}>
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                isLight ? 'bg-orange-500/12 text-orange-600' : 'bg-orange-500/15 text-orange-400'
              }`}
            >
              <MessageSquarePlus className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h4 className="text-sm font-bold leading-tight">
                Geliştiriciye Öneri, Özellik & Hata Bildirimi
              </h4>
              <p className={`text-xs mt-0.5 ${mutedText}`}>
                Uygulamaya eklenmesini istediğiniz özellikleri, tavsiyelerinizi veya hataları doğrudan iletin.
              </p>
            </div>
          </div>
        </div>

        {/* Privacy Notice — Developer email stays 100% hidden */}
        <div
          className={`px-3 py-2.5 rounded-xl border text-[11px] leading-relaxed flex items-start gap-2 ${
            isLight
              ? 'bg-slate-50 border-slate-200/90 text-slate-600'
              : 'bg-slate-900/70 border-slate-800 text-slate-300'
          }`}
        >
          <Lock className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
          <span>
            Yönetici e-posta adresi gizli tutulur. Bildiriminiz güvenli sunucu bağlantısı üzerinden
            doğrudan geliştirici e-postasına bildirim olarak iletilir.
          </span>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          {/* Category Selector */}
          <div className="space-y-1.5">
            <label className={`text-[11px] font-bold uppercase tracking-wider block ${mutedText}`}>
              Bildirim Türü
            </label>
            <div className="grid grid-cols-2 gap-2">
              {CATEGORY_OPTIONS.map((opt) => {
                const active = category === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setCategory(opt.id)}
                    className={`p-2.5 rounded-xl border text-left transition cursor-pointer flex items-center gap-2 ${
                      active
                        ? 'bg-gradient-to-r from-orange-600 to-amber-500 text-white border-orange-500 shadow-[0_0_16px_-6px_rgba(249,115,22,0.55)]'
                        : isLight
                        ? 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700'
                        : 'bg-[#080d18] hover:bg-slate-900 border-slate-800 text-slate-300'
                    }`}
                  >
                    {opt.icon}
                    <span className="text-xs font-bold truncate">{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Subject */}
          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <label
                htmlFor={`fb-subject-${appRole}`}
                className={`text-[11px] font-bold uppercase tracking-wider ${mutedText}`}
              >
                Konu Başlığı
              </label>
              <span className={`text-[10px] font-mono ${mutedText}`}>{subject.length}/120</span>
            </div>
            <input
              id={`fb-subject-${appRole}`}
              type="text"
              maxLength={120}
              required
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Örn: Nöbet çizelgesinde nöbet değişim özeti eklensin"
              className={`w-full h-10 px-3 rounded-xl border text-xs font-medium outline-none transition ${inputSurface}`}
            />
          </div>

          {/* Message */}
          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <label
                htmlFor={`fb-message-${appRole}`}
                className={`text-[11px] font-bold uppercase tracking-wider ${mutedText}`}
              >
                Detaylı Açıklama
              </label>
              <span className={`text-[10px] font-mono ${mutedText}`}>{message.length}/2000</span>
            </div>
            <textarea
              id={`fb-message-${appRole}`}
              rows={4}
              maxLength={2000}
              required
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Önerinizi, beklediğiniz davranışı veya karşılaştığınız hatanın adımlarını kısaca yazın..."
              className={`w-full p-3 rounded-xl border text-xs leading-relaxed outline-none resize-y min-h-[96px] transition ${inputSurface}`}
            />
          </div>

          {/* Optional Sender Name & Contact Note */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div className="space-y-1">
              <label
                htmlFor={`fb-name-${appRole}`}
                className={`text-[11px] font-semibold ${mutedText}`}
              >
                Ad Soyad / Unvan (İsteğe Bağlı)
              </label>
              <input
                id={`fb-name-${appRole}`}
                type="text"
                maxLength={80}
                value={senderName}
                onChange={(e) => setSenderName(e.target.value)}
                placeholder="İsteğe bağlı"
                className={`w-full h-9 px-3 rounded-xl border text-xs outline-none transition ${inputSurface}`}
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor={`fb-contact-${appRole}`}
                className={`text-[11px] font-semibold ${mutedText}`}
              >
                Geri Dönüş Notu (İsteğe Bağlı)
              </label>
              <input
                id={`fb-contact-${appRole}`}
                type="text"
                maxLength={100}
                value={contactNote}
                onChange={(e) => setContactNote(e.target.value)}
                placeholder="Örn: Kurum / iletişim notu"
                className={`w-full h-9 px-3 rounded-xl border text-xs outline-none transition ${inputSurface}`}
              />
            </div>
          </div>

          {errorText && (
            <div className="px-3 py-2 rounded-xl bg-rose-500/12 border border-rose-500/30 text-rose-500 text-xs font-semibold">
              {errorText}
            </div>
          )}

          {submittedRef && (
            <div className="px-3 py-2.5 rounded-xl bg-emerald-500/12 border border-emerald-500/30 text-emerald-500 text-xs font-semibold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>
                Bildiriminiz başarıyla geliştiriciye iletildi. Referans: <strong className="font-mono">{submittedRef}</strong>
              </span>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full h-10 px-4 rounded-xl bg-gradient-to-r from-orange-600 to-amber-500 hover:from-orange-500 hover:to-amber-400 disabled:opacity-55 text-white text-xs font-bold inline-flex items-center justify-center gap-2 shadow-[0_0_20px_-6px_rgba(249,115,22,0.6)] transition cursor-pointer"
          >
            {submitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Gönderiliyor...</span>
              </>
            ) : (
              <>
                <Send className="w-3.5 h-3.5" />
                <span>Geliştiriciye Bildirim Gönder</span>
              </>
            )}
          </button>
        </form>
      </section>

      {/* SUPER ADMIN ONLY: PRIVATE DEVELOPER FEEDBACK INBOX */}
      {showAdminInbox && isSuperAdmin && (
        <section className={`p-4 sm:p-5 rounded-2xl border space-y-3.5 ${cardSurface}`}>
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2.5 min-w-0">
              <div
                className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                  isLight ? 'bg-indigo-500/12 text-indigo-600' : 'bg-indigo-500/15 text-indigo-400'
                }`}
              >
                <Inbox className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h4 className="text-sm font-bold truncate">Geliştirici Bildirim Kutusu</h4>
                  {newInboxCount > 0 && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-orange-500 text-white">
                      {newInboxCount} Yeni
                    </span>
                  )}
                </div>
                <p className={`text-[11px] ${mutedText}`}>
                  Sadece uygulama geliştiricisi tarafından görüntülenir.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1">
              {(
                [
                  { id: 'ALL', label: 'Tümü' },
                  { id: 'NEW', label: 'Yeni' },
                  { id: 'REVIEWED', label: 'İncelendi' },
                  { id: 'RESOLVED', label: 'Çözüldü' },
                ] as const
              ).map((tab) => {
                const active = inboxFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setInboxFilter(tab.id)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition cursor-pointer ${
                      active
                        ? 'bg-orange-600 text-white'
                        : isLight
                        ? 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                        : 'bg-slate-900 text-slate-400 hover:bg-slate-800'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>

          {filteredInbox.length === 0 ? (
            <div
              className={`p-4 rounded-xl border text-center text-xs ${
                isLight
                  ? 'bg-slate-50 border-slate-200/80 text-slate-500'
                  : 'bg-[#080d18] border-slate-800 text-slate-400'
              }`}
            >
              Bu filtrede henüz kullanıcı bildirimi bulunmuyor.
            </div>
          ) : (
            <div className="space-y-2.5 max-h-[380px] overflow-y-auto pr-0.5">
              {filteredInbox.map((item) => {
                const cat = CATEGORY_META[item.category] || CATEGORY_META.other;
                const st = STATUS_META[item.status] || STATUS_META.NEW;
                const busy = updatingId === item.id;

                return (
                  <div
                    key={item.id}
                    className={`p-3.5 rounded-xl border space-y-2 ${
                      isLight
                        ? 'bg-slate-50/80 border-slate-200'
                        : 'bg-[#080d18] border-slate-800/90'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap mb-1">
                          <span className={`px-2 py-0.5 rounded-md border text-[10px] font-bold ${cat.badgeClass}`}>
                            {cat.label}
                          </span>
                          <span className={`px-2 py-0.5 rounded-md border text-[10px] font-bold ${st.badgeClass}`}>
                            {st.label}
                          </span>
                          <span className={`text-[10px] inline-flex items-center gap-1 ${mutedText}`}>
                            <Clock className="w-3 h-3" />
                            {formatFeedbackDate(item.createdAt)}
                          </span>
                        </div>
                        <div className="text-xs font-extrabold leading-snug">{item.subject}</div>
                      </div>

                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleDeleteFeedback(item.id)}
                        title="Bildirimi Sil"
                        className={`p-1.5 rounded-lg transition cursor-pointer shrink-0 disabled:opacity-40 ${
                          isLight
                            ? 'text-slate-400 hover:text-rose-600 hover:bg-rose-50'
                            : 'text-slate-500 hover:text-rose-400 hover:bg-rose-500/10'
                        }`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <p
                      className={`text-xs leading-relaxed whitespace-pre-wrap break-words ${
                        isLight ? 'text-slate-700' : 'text-slate-300'
                      }`}
                    >
                      {item.message}
                    </p>

                    <div
                      className={`pt-2 border-t flex items-center justify-between gap-2 flex-wrap text-[10.5px] ${
                        isLight ? 'border-slate-200/80 text-slate-500' : 'border-slate-800 text-slate-400'
                      }`}
                    >
                      <div className="truncate">
                        <strong className={isLight ? 'text-slate-700' : 'text-slate-200'}>
                          {item.senderName || 'Kullanıcı'}
                        </strong>{' '}
                        ({item.appRole === 'admin' ? 'Yönetici' : 'Personel'})
                        {item.unitName ? ` · ${item.unitName}` : ''}
                        {item.contactNote ? ` · İletişim: ${item.contactNote}` : ''}
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        {item.status !== 'REVIEWED' && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleStatusChange(item.id, 'REVIEWED')}
                            className="px-2 py-1 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 text-sky-500 font-bold transition cursor-pointer disabled:opacity-40"
                          >
                            İncelendi
                          </button>
                        )}
                        {item.status !== 'RESOLVED' && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleStatusChange(item.id, 'RESOLVED')}
                            className="px-2 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-500 font-bold transition cursor-pointer disabled:opacity-40"
                          >
                            Çözüldü
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}
    </div>
  );
};
