import React, { useState } from 'react';
import { Copy, Mail } from 'lucide-react';
import type { AppRoleMode, DeveloperFeedbackCategory } from '../types';
import { CONTACT_EMAIL } from '../legal/privacyContact';
import { getSafeDeviceSummary, openMailApp } from '../services/platform/platformService';
import { copyTextToClipboard } from '../services/share/shareService';
import { APP_VERSION_LABEL } from './DeveloperInfoModal';

const CATEGORIES: Array<{ id: DeveloperFeedbackCategory; label: string }> = [
  { id: 'bug', label: 'Hata' },
  { id: 'suggestion', label: 'Öneri' },
  { id: 'feature', label: 'Yeni özellik' },
  { id: 'other', label: 'Diğer' },
];

/** Öneri ve hataları kişinin kendi posta uygulamasıyla yazdırır; uygulama sunucuya bir şey göndermez. */
export const DeveloperFeedbackCard: React.FC<{
  isLight: boolean;
  appRole: AppRoleMode;
  onTriggerToast?: (title: string, message: string) => void;
}> = ({ isLight, appRole, onTriggerToast }) => {
  const [category, setCategory] = useState<DeveloperFeedbackCategory>('bug');
  const [message, setMessage] = useState('');
  const [addDevice, setAddDevice] = useState(true);

  const deviceLine = `Sürüm ${window.__VARDIYA_OTA_ACTIVE__?.version || APP_VERSION_LABEL}, ${getSafeDeviceSummary()}`;
  const body = `${message.trim()}\n${addDevice ? `\n---\n${deviceLine}\n` : ''}`;
  const label = CATEGORIES.find((c) => c.id === category)?.label || 'Öneri';
  const muted = isLight ? 'text-slate-600' : 'text-slate-400';

  const writeMail = () => {
    if (!openMailApp(CONTACT_EMAIL, `Vardiya 112: ${label}`, body)) {
      onTriggerToast?.('Posta uygulaması açılamadı', `Metni kopyalayıp ${CONTACT_EMAIL} adresine gönderebilirsin.`);
    }
  };

  const copy = async () => {
    const ok = await copyTextToClipboard(`${CONTACT_EMAIL}\n\n${body}`);
    onTriggerToast?.(
      ok ? 'Adres ve metin kopyalandı' : 'Kopyalanamadı',
      ok ? 'Posta uygulamana yapıştırabilirsin.' : `Adres: ${CONTACT_EMAIL}`
    );
  };

  return (
    <section
      className={`p-4 sm:p-5 rounded-2xl border space-y-4 ${
        isLight ? 'bg-white border-slate-200 text-slate-900' : 'bg-slate-900/55 border-slate-800 text-slate-100'
      }`}
    >
      <div role="group" aria-label="Konu" className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {CATEGORIES.map((c) => (
          <button
            key={c.id}
            type="button"
            aria-pressed={category === c.id}
            onClick={() => setCategory(c.id)}
            className={`min-h-[44px] px-3 rounded-xl border text-sm font-semibold cursor-pointer ${
              category === c.id
                ? isLight
                  ? 'bg-slate-900 border-slate-900 text-white'
                  : 'bg-white border-white text-slate-900'
                : isLight
                ? 'bg-white border-slate-300 text-slate-700'
                : 'bg-slate-800 border-slate-700 text-slate-200'
            }`}
          >
            {c.label}
          </button>
        ))}
      </div>

      <div>
        <label htmlFor={`feedback-${appRole}`} className="text-sm font-bold">
          Ne yazmak istersin?
        </label>
        <textarea
          id={`feedback-${appRole}`}
          rows={5}
          maxLength={1500}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="Hata bildiriyorsan hangi sayfada, neye bastığında olduğunu yaz."
          className={`mt-2 w-full p-3 rounded-xl border text-sm leading-relaxed outline-none resize-y min-h-[120px] ${
            isLight
              ? 'bg-slate-50 border-slate-300 placeholder:text-slate-500 focus:border-slate-600'
              : 'bg-slate-950/60 border-slate-700 placeholder:text-slate-400 focus:border-slate-400'
          }`}
        />
      </div>

      <label className="flex items-start gap-3 min-h-[44px] cursor-pointer">
        <input
          type="checkbox"
          checked={addDevice}
          onChange={(e) => setAddDevice(e.target.checked)}
          className="mt-0.5 w-5 h-5 shrink-0"
        />
        <span className="min-w-0">
          <span className="block text-sm font-semibold">Sürüm ve cihaz bilgisini ekle</span>
          <span className={`block text-xs leading-snug mt-0.5 break-words ${muted}`}>{deviceLine}</span>
        </span>
      </label>

      <div className="flex flex-col sm:flex-row gap-2">
        <button
          type="button"
          onClick={writeMail}
          className="flex-1 min-h-[48px] px-4 rounded-xl bg-sky-700 hover:bg-sky-600 text-white text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
        >
          <Mail className="w-4 h-4 shrink-0" />
          E-posta uygulamasında aç
        </button>
        <button
          type="button"
          onClick={() => void copy()}
          className={`min-h-[48px] px-4 rounded-xl border text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer ${
            isLight ? 'bg-white border-slate-300 text-slate-800' : 'bg-slate-800 border-slate-700 text-white'
          }`}
        >
          <Copy className="w-4 h-4 shrink-0" />
          Metni kopyala
        </button>
      </div>
      <p className={`text-[13px] leading-snug ${muted}`}>
        E-posta {CONTACT_EMAIL} adresine kendi hesabından gider. Başka personelin adını ya da sağlık bilgisini yazma.
      </p>
    </section>
  );
};
