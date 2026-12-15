import React, { useEffect, useState } from 'react';
import {
  Bug,
  CheckCircle2,
  Lightbulb,
  Loader2,
  Mail,
  MessageSquarePlus,
  Send,
  Sparkles,
} from 'lucide-react';
import { AppRoleMode, DeveloperFeedbackCategory } from '../types';
import { API_ENDPOINTS, API_TIMEOUTS } from '../config/appConfig';
import { apiPostJson, formatFriendlyApiError } from '../services/api/apiClient';
import { getSafeDeviceSummary } from '../services/platform/platformService';
import { APP_VERSION_LABEL } from './DeveloperInfoModal';

interface DeveloperFeedbackCardProps {
  isLight: boolean;
  appRole: AppRoleMode;
  senderDefaultName?: string;
  unitName?: string;
  compact?: boolean;
  onTriggerToast?: (title: string, message: string) => void;
}

const CATEGORY_OPTIONS: Array<{
  id: DeveloperFeedbackCategory;
  label: string;
  icon: React.ReactNode;
}> = [
  {
    id: 'feature',
    label: 'Özellik Ekleme',
    icon: <Sparkles className="w-3.5 h-3.5 shrink-0" />,
  },
  {
    id: 'suggestion',
    label: 'Tavsiye / Öneri',
    icon: <Lightbulb className="w-3.5 h-3.5 shrink-0" />,
  },
  {
    id: 'bug',
    label: 'Hata Bildirimi',
    icon: <Bug className="w-3.5 h-3.5 shrink-0" />,
  },
  {
    id: 'other',
    label: 'Diğer',
    icon: <MessageSquarePlus className="w-3.5 h-3.5 shrink-0" />,
  },
];

export const DeveloperFeedbackCard: React.FC<DeveloperFeedbackCardProps> = ({
  isLight,
  appRole,
  senderDefaultName = '',
  unitName = '',
  compact = false,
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

  useEffect(() => {
    if (senderDefaultName && !senderName) {
      setSenderName(senderDefaultName);
    }
  }, [senderDefaultName, senderName]);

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
      const serverRes = await apiPostJson<{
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
          appVersion:
            (typeof window !== 'undefined' && window.__VARDIYA_OTA_ACTIVE__?.version) ||
            APP_VERSION_LABEL,
          deviceInfo,
        },
        { timeoutMs: API_TIMEOUTS.DEFAULT_MS }
      );

      if (!serverRes?.ok) {
        setErrorText(
          serverRes?.error ||
            'Bildirim şu anda gönderilemedi. Lütfen internet bağlantınızı kontrol edip tekrar deneyin.'
        );
        return;
      }

      const refCode = serverRes.referenceId || 'ALINDI';
      setSubmittedRef(refCode);
      setSubject('');
      setMessage('');
      setContactNote('');

      if (onTriggerToast) {
        onTriggerToast(
          'E-Posta İletildi',
          'Bildiriminiz doğrudan geliştirici e-postasına gönderildi.'
        );
      }
    } catch (err) {
      setErrorText(formatFriendlyApiError(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className={`${compact ? 'p-4' : 'p-4 sm:p-5'} rounded-2xl border space-y-3.5 ${cardSurface}`}>
      <div className="flex items-center gap-2.5 min-w-0">
        <div
          className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
            isLight ? 'bg-orange-500/12 text-orange-600' : 'bg-orange-500/15 text-orange-400'
          }`}
        >
          <Mail className="w-4 h-4" />
        </div>
        <div className="min-w-0">
          <h4 className="text-sm font-bold leading-tight">
            Geliştiriciye Öneri & Hata Bildirimi
          </h4>
          <p className={`text-[11px] mt-0.5 ${mutedText}`}>
            Bildiriminiz doğrudan geliştirici e-postasına iletilir.
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-3">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
          {CATEGORY_OPTIONS.map((opt) => {
            const active = category === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setCategory(opt.id)}
                className={`h-9 px-2.5 rounded-xl border text-left transition cursor-pointer flex items-center justify-center gap-1.5 whitespace-nowrap ${
                  active
                    ? 'bg-orange-600 text-white border-orange-500'
                    : isLight
                    ? 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700'
                    : 'bg-[#080d18] hover:bg-slate-900 border-slate-800 text-slate-300'
                }`}
              >
                {opt.icon}
                <span className="text-[11px] font-semibold truncate">{opt.label}</span>
              </button>
            );
          })}
        </div>

        <div className="space-y-1">
          <div className="flex items-center justify-between">
            <label
              htmlFor={`fb-subject-${appRole}`}
              className={`text-[11px] font-semibold ${mutedText}`}
            >
              Konu Başlığı
            </label>
            <span className={`text-[10px] font-mono tabular-nums ${mutedText}`}>{subject.length}/120</span>
          </div>
          <input
            id={`fb-subject-${appRole}`}
            type="text"
            maxLength={120}
            required
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder="Örn: Nöbet çizelgesinde özet satırı eklensin"
            className={`w-full h-9.5 px-3 rounded-xl border text-xs font-medium outline-none transition ${inputSurface}`}
          />
        </div>

        <div className="space-y-1">
          <div className="flex items-center justify-between">
            <label
              htmlFor={`fb-message-${appRole}`}
              className={`text-[11px] font-semibold ${mutedText}`}
            >
              Açıklama
            </label>
            <span className={`text-[10px] font-mono tabular-nums ${mutedText}`}>{message.length}/2000</span>
          </div>
          <textarea
            id={`fb-message-${appRole}`}
            rows={compact ? 3 : 4}
            maxLength={2000}
            required
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Önerinizi veya karşılaştığınız hatayı kısaca yazın..."
            className={`w-full p-2.5 rounded-xl border text-xs leading-relaxed outline-none resize-y min-h-[78px] transition ${inputSurface}`}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <input
            id={`fb-name-${appRole}`}
            type="text"
            maxLength={80}
            value={senderName}
            onChange={(e) => setSenderName(e.target.value)}
            placeholder="Ad Soyad (İsteğe bağlı)"
            className={`w-full h-9 px-3 rounded-xl border text-xs outline-none transition ${inputSurface}`}
          />
          <input
            id={`fb-contact-${appRole}`}
            type="text"
            maxLength={100}
            value={contactNote}
            onChange={(e) => setContactNote(e.target.value)}
            placeholder="Geri dönüş notu (İsteğe bağlı)"
            className={`w-full h-9 px-3 rounded-xl border text-xs outline-none transition ${inputSurface}`}
          />
        </div>

        {errorText && (
          <div className="px-3 py-2 rounded-xl bg-rose-500/12 border border-rose-500/30 text-rose-500 text-xs font-semibold">
            {errorText}
          </div>
        )}

        {submittedRef && (
          <div className="px-3 py-2 rounded-xl bg-emerald-500/12 border border-emerald-500/30 text-emerald-500 text-xs font-semibold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>
              E-posta ile iletildi. Referans: <strong className="font-mono">{submittedRef}</strong>
            </span>
          </div>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="w-full h-9.5 px-4 rounded-xl bg-orange-600 hover:bg-orange-500 disabled:opacity-55 text-white text-xs font-bold inline-flex items-center justify-center gap-2 transition cursor-pointer"
        >
          {submitting ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>Gönderiliyor...</span>
            </>
          ) : (
            <>
              <Send className="w-3.5 h-3.5" />
              <span>E-Posta Olarak Gönder</span>
            </>
          )}
        </button>
      </form>
    </section>
  );
};
