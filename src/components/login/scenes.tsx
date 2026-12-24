import React from 'react';
import { AlarmClock, ArrowLeftRight, CalendarCheck, Check, Download, Lock, MapPin, Megaphone, Moon, Sofa, Sun, Sunrise, type LucideIcon } from 'lucide-react';

/** Giriş slaytlarındaki küçük uygulama parçaları. Adlar ve tarihler örnektir. */

const at = (seconds: number) => ({ '--i': seconds }) as React.CSSProperties;

const Panel: React.FC<{ children: React.ReactNode; className?: string }> = ({ children, className = '' }) => (
  <div className={`rounded-[20px] bg-ya-card text-ya-ink shadow-[0_18px_44px_rgba(3,10,34,.34)] ${className}`}>{children}</div>
);

const GROUPS: Array<{ word: string; Icon: LucideIcon; tone: string }> = [
  { word: 'İstirahat', Icon: Sofa, tone: 'bg-ya-hover text-ya-sub' },
  { word: 'Gece', Icon: Moon, tone: 'bg-ya-night text-ya-nightink' },
  { word: 'İstirahat', Icon: Sofa, tone: 'bg-ya-hover text-ya-sub' },
  { word: 'Çıkış', Icon: Sunrise, tone: 'bg-ya-hover text-ya-sub' },
  { word: 'Gündüz', Icon: Sun, tone: 'bg-ya-day text-ya-dayink' },
];

const OnDuty: React.FC = () => (
  <Panel className="p-4 flex flex-col gap-3.5">
    <div className="flex items-end justify-between gap-3">
      <span className="flex flex-col">
        <span className="text-[13px] text-ya-sub">Şu an nöbette</span>
        <span className="text-[34px] leading-none font-extrabold tracking-[-0.03em]">5. Grup</span>
      </span>
      <span className="gx-a text-[13px] leading-snug text-right text-ya-sub" style={at(0.5)}>
        Gündüz nöbeti
        <span className="block font-bold text-ya-ink">6 saat 40 dakika kaldı</span>
      </span>
    </div>
    <span className="block h-2 rounded-full bg-ya-select overflow-hidden">
      <span className="gx-a gx-grow block h-full w-[34%] rounded-full bg-ya-redbtn" style={at(0.35)} />
    </span>
    <span className="grid grid-cols-5 gap-1.5">
      {GROUPS.map(({ word, Icon, tone }, i) => (
        <span
          key={i}
          style={at(0.1 + i * 0.09)}
          className={`gx-a rounded-xl py-2 flex flex-col items-center gap-1 ${tone} ${i === 4 ? 'ring-2 ring-ya-redbtn' : ''}`}
        >
          <span className="text-sm font-extrabold leading-none">{i + 1}</span>
          <Icon className="w-[18px] h-[18px]" />
          <span className="text-[11px] leading-none font-semibold">{word}</span>
        </span>
      ))}
    </span>
  </Panel>
);

const DAY_NAMES = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'];
/** Ocak 2027 cuma günü başlar; döngü beş günde bir döner: gündüz, gece, üç gün boş. */
const dayTone = (day: number): string => {
  if (day >= 20 && day <= 22) return 'bg-ya-leave text-ya-leaveink font-bold';
  const step = (day + 1) % 5;
  return step === 0 ? 'bg-ya-day text-ya-dayink font-bold' : step === 1 ? 'bg-ya-night text-ya-nightink font-bold' : 'text-ya-sub';
};

const Month: React.FC = () => (
  <div className="flex flex-col gap-2.5">
    <Panel className="p-3.5">
      <span className="flex items-baseline justify-between pb-2">
        <span className="text-base font-bold">Ocak 2027</span>
        <span className="flex gap-2.5 text-[11px] text-ya-sub">
          {[
            ['Gündüz', 'bg-ya-day'],
            ['Gece', 'bg-ya-night'],
            ['İzin', 'bg-ya-leave'],
          ].map(([word, tone]) => (
            <span key={word} className="flex items-center gap-1">
              <span className={`w-2.5 h-2.5 rounded-[3px] ${tone}`} />
              {word}
            </span>
          ))}
        </span>
      </span>
      <span className="grid grid-cols-7 gap-1 text-center text-[12.5px]">
        {DAY_NAMES.map((name) => (
          <span key={name} className="text-[11px] text-ya-sub">
            {name}
          </span>
        ))}
        {Array.from({ length: 4 }, (_, i) => (
          <span key={`bos-${i}`} />
        ))}
        {Array.from({ length: 31 }, (_, i) => (
          <span key={i} style={at(i * 0.03)} className={`gx-a gx-pop h-[26px] rounded-lg grid place-items-center tabular-nums ${dayTone(i + 1)}`}>
            {i + 1}
          </span>
        ))}
      </span>
    </Panel>
    <span className="gx-a self-center rounded-full bg-ya-greenbtn text-white px-3.5 py-2 text-[13px] font-semibold flex items-center gap-2 shadow-[0_10px_24px_rgba(3,10,34,.3)]" style={at(1.4)}>
      <CalendarCheck className="w-[18px] h-[18px]" />
      Telefonunun takvimine eklendi
    </span>
  </div>
);

const Request: React.FC = () => (
  <Panel className="p-4">
    <span className="flex items-baseline justify-between gap-3">
      <span className="text-[19px] font-bold tracking-[-0.01em]">Yıllık izin</span>
      <span className="text-[13px] text-ya-sub">20 – 22 Ocak, 3 gün</span>
    </span>
    <span className="flex flex-col pt-3.5">
      {['Grup sorumlusu', 'Kalite ve idari büro', 'Kurum müdürü'].map((who, i) => (
        <span key={who} className="flex gap-3">
          <span className="flex flex-col items-center">
            <span className="w-6 h-6 rounded-full border-2 border-ya-fieldline grid place-items-center">
              <span className="gx-a gx-pop w-6 h-6 -m-0.5 rounded-full bg-ya-greenbtn text-white grid place-items-center" style={at(0.5 + i * 0.75)}>
                <Check className="w-[15px] h-[15px]" strokeWidth={2.8} />
              </span>
            </span>
            <span className="w-0.5 h-3.5 bg-ya-line" />
          </span>
          <span className="flex-1 flex justify-between gap-3 text-sm leading-6">
            <span className="font-semibold">{who}</span>
            <span className="gx-a text-[13px] text-ya-sub" style={at(0.6 + i * 0.75)}>
              onayladı
            </span>
          </span>
        </span>
      ))}
    </span>
    <span className="gx-a rounded-xl bg-ya-greensoft text-ya-green px-3 py-2.5 text-sm font-semibold flex items-center gap-2" style={at(2.7)}>
      <CalendarCheck className="w-[18px] h-[18px]" />
      Çizelgeye işlendi
    </span>
  </Panel>
);

const NEWS: Array<{ Icon: LucideIcon; tone: string; title: string; note: string }> = [
  { Icon: AlarmClock, tone: 'bg-ya-day text-ya-dayink', title: 'Yarın gündüz nöbetin var', note: '09.00’da başlıyor, alarmın kurulu' },
  { Icon: ArrowLeftRight, tone: 'bg-ya-night text-ya-nightink', title: 'Ayşe Kaya seninle takas istiyor', note: '28 Aralık ve 30 Aralık' },
  { Icon: Megaphone, tone: 'bg-ya-greensoft text-ya-green', title: 'Yeni duyuru: Telsiz eğitimi', note: '5 Ocak 10.00, toplantı odası' },
];

const News: React.FC = () => (
  <div className="flex flex-col gap-2.5">
    {NEWS.map(({ Icon, tone, title, note }, i) => (
      <div key={title} className="gx-a gx-drop" style={at(0.1 + i * 0.7)}>
        <Panel className="p-3 flex items-center gap-3">
          <span className={`w-11 h-11 rounded-[14px] grid place-items-center shrink-0 ${tone}`}>
            <Icon className="w-[22px] h-[22px]" />
          </span>
          <span className="min-w-0 flex flex-col gap-0.5">
            <span className="text-[14.5px] font-bold leading-snug">{title}</span>
            <span className="text-[13px] leading-snug text-ya-sub">{note}</span>
          </span>
        </Panel>
      </div>
    ))}
  </div>
);

const ROSTER = ['Ali Can', 'Elif Tan', 'Murat Er', 'Selin Ak', 'Kaan Yurt'];

const Manager: React.FC = () => (
  <div className="flex flex-col gap-2.5">
    <Panel className="p-3 flex items-center gap-3">
      <span className="gx-a gx-pop w-11 h-11 rounded-[14px] grid place-items-center shrink-0 bg-ya-redsoft text-ya-red text-lg font-extrabold" style={at(0.2)}>
        3
      </span>
      <span className="flex flex-col gap-0.5">
        <span className="text-[14.5px] font-bold leading-snug">Talep onayını bekliyor</span>
        <span className="text-[13px] leading-snug text-ya-sub">İki izin, bir nöbet takası</span>
      </span>
    </Panel>
    <Panel className="p-3.5">
      <span className="grid grid-cols-[72px_repeat(8,minmax(0,1fr))] gap-1 text-center text-[11px] items-center">
        <span className="text-left font-bold text-[13px]">Çizelge</span>
        {Array.from({ length: 8 }, (_, d) => (
          <span key={d} className="text-ya-sub tabular-nums">
            {d + 1}
          </span>
        ))}
        {ROSTER.map((name, r) => (
          <React.Fragment key={name}>
            <span className="text-left text-[12.5px] font-semibold truncate">{name}</span>
            {Array.from({ length: 8 }, (_, d) => {
              const step = (d + 5 - r) % 5;
              return (
                <span
                  key={d}
                  style={at(0.35 + d * 0.08 + r * 0.05)}
                  className={`gx-a gx-pop h-[22px] rounded-md grid place-items-center font-bold ${
                    step === 0 ? 'bg-ya-day text-ya-dayink' : step === 1 ? 'bg-ya-night text-ya-nightink' : 'bg-ya-hover'
                  }`}
                >
                  {step === 0 ? 'G' : step === 1 ? 'A' : ''}
                </span>
              );
            })}
          </React.Fragment>
        ))}
      </span>
    </Panel>
  </div>
);

const PRIVACY: Array<{ Icon: LucideIcon; title: string; note: string }> = [
  { Icon: Lock, title: 'Çizelge', note: 'Giriş yapmayan göremez' },
  { Icon: MapPin, title: 'Konumun', note: 'Sen izin vermeden kullanılmaz' },
  { Icon: Download, title: 'Verilerin', note: 'Kopyasını indir ya da silinmesini iste' },
];

const Privacy: React.FC = () => (
  <Panel className="py-1.5">
    {PRIVACY.map(({ Icon, title, note }, i) => (
      <span key={title} className="gx-a px-4 py-3 flex items-center gap-3.5 border-t border-ya-line first:border-t-0" style={at(0.1 + i * 0.3)}>
        <Icon className="w-6 h-6 shrink-0" />
        <span className="flex-1 min-w-0 flex flex-col gap-0.5">
          <span className="text-[15px] font-bold leading-snug">{title}</span>
          <span className="text-[13px] leading-snug text-ya-sub">{note}</span>
        </span>
        <span className="gx-a gx-pop w-6 h-6 rounded-full bg-ya-greenbtn text-white grid place-items-center shrink-0" style={at(0.45 + i * 0.3)}>
          <Check className="w-[15px] h-[15px]" strokeWidth={2.8} />
        </span>
      </span>
    ))}
  </Panel>
);

export const SLIDES: Array<{ title: string; text: string; Scene: React.FC }> = [
  {
    title: 'Kim nöbette, hemen gör',
    text: 'Grupların o anki durumu ve nöbetin bitmesine kalan süre açılış ekranında.',
    Scene: OnDuty,
  },
  {
    title: 'Nöbetlerin takviminde',
    text: 'Gündüz, gece ve izin günlerin ay ay hazır. İstersen telefonunun takvimine de eklersin.',
    Scene: Month,
  },
  {
    title: 'İznini ve takasını buradan iste',
    text: 'Talebinin kimde beklediğini görürsün. Son onay verilince çizelgeye işlenir.',
    Scene: Request,
  },
  {
    title: 'Nöbetini unutma',
    text: 'Nöbetten önce alarm kurabilir, akşamdan haber alabilirsin. Takas teklifleri ve duyurular da sana düşer.',
    Scene: News,
  },
  {
    title: 'Yönetim de burada',
    text: 'Çizelge, personel, onaylar ve duyurular tek panelde. Telefonda da bilgisayarda da açılır.',
    Scene: Manager,
  },
  {
    title: 'Bilgilerinde söz senin',
    text: 'Hangi bilginin neden tutulduğunu girişte okursun, izinlerini istediğin zaman geri alırsın.',
    Scene: Privacy,
  },
];
