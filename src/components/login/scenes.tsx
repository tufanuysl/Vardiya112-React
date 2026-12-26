import React from 'react';
import {
  AlarmClock,
  ArrowLeftRight,
  Bell,
  CalendarCheck,
  CalendarDays,
  Check,
  HandHelping,
  Link2,
  Moon,
  Sofa,
  Sun,
  Sunrise,
  type LucideIcon,
} from 'lucide-react';

/**
 * Giriş slaytlarındaki küçük uygulama parçaları. Adlar ve tarihler örnektir.
 * Yalnız uygulamada gerçekten çalışan özellikler anlatılır; bir özellik kalkarsa slaytı da değişir.
 */

const at = (seconds: number) => ({ '--i': seconds }) as React.CSSProperties;

const Panel: React.FC<{ children: React.ReactNode; className?: string }> = ({ children, className = '' }) => (
  <div className={`rounded-[20px] bg-ya-card text-ya-ink shadow-[0_14px_32px_rgba(3,10,34,.3)] ${className}`}>{children}</div>
);

/** Renkli karede simge */
const Tile: React.FC<{ Icon: LucideIcon; tone: string }> = ({ Icon, tone }) => (
  <span className={`w-10 h-10 rounded-[13px] grid place-items-center shrink-0 ${tone}`}>
    <Icon className="w-5 h-5" />
  </span>
);

const Lines: React.FC<{ title: string; note: string }> = ({ title, note }) => (
  <span className="flex-1 min-w-0 flex flex-col gap-0.5">
    <span className="text-[14.5px] font-bold leading-snug">{title}</span>
    <span className="text-[13px] leading-snug text-ya-sub">{note}</span>
  </span>
);

const Tick: React.FC<{ at: number }> = ({ at: when }) => (
  <span className="gx-a gx-pop w-6 h-6 rounded-full bg-ya-greenbtn text-white grid place-items-center shrink-0" style={at(when)}>
    <Check className="w-[15px] h-[15px]" strokeWidth={2.8} />
  </span>
);

/* 1. Kim nöbette */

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
      <span className="gx-a gx-grow block h-full w-[44%] rounded-full bg-ya-redbtn" style={at(0.35)} />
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

/* 2. Takvim ve fazla mesai */

const DAY_NAMES = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'];
/**
 * Ocak 2027 cuma günü başlar; döngü dört günde bir döner: gündüz, gece, iki gün boş. 21 ve 22 izinli.
 * 14 nöbet × 12 saat = 168; normal süre 18 iş günü × 8 = 144 (1 Ocak tatil). Fazlası 24 saat, izinle 3 gün.
 */
const dayTone = (day: number): string => {
  if (day === 21 || day === 22) return 'bg-ya-leave text-ya-leaveink font-bold';
  return day % 4 === 0 ? 'bg-ya-day text-ya-dayink font-bold' : day % 4 === 1 ? 'bg-ya-night text-ya-nightink font-bold' : 'text-ya-sub';
};
const WEEKS = Array.from({ length: 5 }, (_, w) => Array.from({ length: 7 }, (_, d) => w * 7 + d - 3));

const Month: React.FC = () => (
  <div className="flex flex-col gap-2.5">
    <Panel className="px-3.5 pt-3 pb-3.5">
      <span className="flex items-baseline justify-between pb-1.5">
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
      <span className="flex flex-col gap-1 text-center text-[12.5px]">
        <span className="grid grid-cols-7 gap-1 text-[11px] text-ya-sub">
          {DAY_NAMES.map((name) => (
            <span key={name}>{name}</span>
          ))}
        </span>
        {WEEKS.map((week, w) => (
          <span key={w} className="gx-a grid grid-cols-7 gap-1" style={at(w * 0.12)}>
            {week.map((day) =>
              day < 1 ? (
                <span key={day} />
              ) : (
                <span key={day} className={`h-[25px] rounded-lg grid place-items-center tabular-nums ${dayTone(day)}`}>
                  {day}
                </span>
              )
            )}
          </span>
        ))}
      </span>
    </Panel>
    <div className="gx-a" style={at(1)}>
      <Panel className="py-2.5 pl-4 pr-2.5 flex items-center justify-between gap-3">
        <span className="flex flex-col">
          <span className="text-[13px] leading-snug text-ya-sub">168 saat nöbet</span>
          <span className="text-[19px] leading-tight font-extrabold tracking-[-0.02em]">24 saat fazla</span>
        </span>
        <span className="gx-a gx-pop rounded-[13px] bg-ya-greenbtn text-white px-3.5 py-2.5 text-[15px] font-bold" style={at(1.5)}>
          3 gün izin
        </span>
      </Panel>
    </div>
  </div>
);

/* 3. Takas bulucu */

const MATCHES: Array<{ who: string; short: string; when: string; rest: string; good: boolean }> = [
  { who: 'Elif Tan', short: 'ET', when: '10 Şubat, gece', rest: 'Dinlenme uygun', good: true },
  { who: 'Kaan Yurt', short: 'KY', when: '12 Şubat, gece', rest: 'Dinlenme uygun', good: true },
  { who: 'Murat Er', short: 'ME', when: '7 Şubat, gündüz', rest: 'Dinlenme kısa', good: false },
];

const Swap: React.FC = () => (
  <Panel className="p-3.5 flex flex-col gap-1">
    <span className="flex items-center gap-3 pb-2">
      <Tile Icon={ArrowLeftRight} tone="bg-ya-day text-ya-dayink" />
      <span className="flex-1 min-w-0 flex flex-col">
        <span className="text-[13px] leading-snug text-ya-sub">Vermek istediğin nöbet</span>
        <span className="text-[17px] leading-snug font-bold">6 Şubat, gündüz</span>
      </span>
    </span>
    {MATCHES.map(({ who, short, when, rest, good }, i) => (
      <span
        key={who}
        className={`gx-a rounded-[14px] px-2.5 py-2 flex items-center gap-2.5 ${i === 0 ? 'bg-ya-greensoft' : ''}`}
        style={at(0.35 + i * 0.35)}
      >
        <span className="w-9 h-9 rounded-full bg-ya-select grid place-items-center text-[13px] font-bold shrink-0">{short}</span>
        <span className="flex-1 min-w-0 flex flex-col">
          <span className="text-[14.5px] font-bold leading-snug">{who}</span>
          <span className="text-[13px] leading-snug text-ya-sub">{when}</span>
        </span>
        <span className={`text-[13px] font-semibold text-right ${good ? 'text-ya-green' : 'text-ya-red'}`}>{rest}</span>
      </span>
    ))}
    <span className="gx-a mt-1.5 min-h-11 rounded-[13px] bg-ya-pill text-ya-pillink grid place-items-center text-[15px] font-bold" style={at(1.7)}>
      Elif Tan ile takas iste
    </span>
  </Panel>
);

/* 4. İzin dilekçesi */

const Petition: React.FC = () => (
  <Panel className="p-3.5 flex flex-col gap-3">
    <span className="rounded-[13px] border border-ya-line bg-ya-bg px-3.5 pt-3 pb-2 flex flex-col">
      <span className="flex items-baseline justify-between gap-3">
        <span className="text-[17px] font-bold tracking-[-0.01em]">Yıllık izin</span>
        <span className="text-[13px] text-ya-sub">21 – 22 Ocak, 2 gün</span>
      </span>
      <span className="flex flex-col gap-1.5 pt-2.5">
        <span className="h-1.5 rounded-full bg-ya-select" />
        <span className="h-1.5 w-[86%] rounded-full bg-ya-select" />
        <span className="h-1.5 w-[42%] rounded-full bg-ya-select" />
      </span>
      <span className="self-end -mt-1.5 flex flex-col items-center">
        <svg viewBox="0 0 120 44" className="gx-sign w-[112px] h-[41px] text-ya-nightink" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" style={at(0.4)}>
          <path d="M6 33C14 13 23 3 27 8c4 6-13 25-9 27 5 2 13-19 19-18 5 1-5 15 0 15 6 0 9-13 14-13 4 0-3 12 2 12 6 0 9-21 16-25 5-2 4 5-1 13-4 7-6 14 0 13 9-2 18-16 26-15 5 1-6 12 1 12 5 0 11-5 19-10" />
        </svg>
        <span className="text-[13px] text-ya-sub leading-none">imzan</span>
      </span>
    </span>
    <span className="grid grid-cols-3">
      {['Grup sorumlusu', 'İdari büro', 'Kurum müdürü'].map((who, i) => (
        <span key={who} className="relative flex flex-col items-center gap-1.5 text-center">
          {i > 0 && <span className="absolute top-[11px] right-1/2 w-full h-0.5 bg-ya-line" />}
          <span className="relative z-[1] w-6 h-6 rounded-full border-2 border-ya-fieldline bg-ya-card grid place-items-center">
            <span className="absolute -inset-0.5 grid">
              <Tick at={1.5 + i * 0.5} />
            </span>
          </span>
          <span className="text-[12.5px] leading-tight font-semibold">{who}</span>
        </span>
      ))}
    </span>
    <span className="gx-a rounded-xl bg-ya-greensoft text-ya-green px-3 py-2.5 text-sm font-semibold flex items-center gap-2" style={at(3)}>
      <CalendarCheck className="w-[18px] h-[18px]" />
      Onaylandı, çizelgeye işlendi
    </span>
  </Panel>
);

/* 5. Hatırlatmalar */

const Reminders: React.FC = () => (
  <div className="flex flex-col gap-2.5">
    <div className="gx-a gx-drop" style={at(0.1)}>
      <Panel className="px-3.5 py-3 flex items-center gap-3">
        <Tile Icon={AlarmClock} tone="bg-ya-day text-ya-dayink" />
        <Lines title="Nöbet alarmı" note="Bir saat önce çalar" />
        <span className="text-[26px] leading-none font-extrabold tabular-nums tracking-[-0.02em]">07.00</span>
      </Panel>
    </div>
    <div className="gx-a gx-drop" style={at(0.55)}>
      <Panel className="px-3.5 py-3 flex items-center gap-3">
        <Tile Icon={Bell} tone="bg-ya-night text-ya-nightink" />
        <Lines title="Yarın gündüz nöbetin var" note="Akşamdan haber gelir" />
      </Panel>
    </div>
    <div className="flex items-center gap-3">
      {/* Kol saati; her iki görünümde de siyah ekranlıdır */}
      <div className="gx-a gx-pop relative shrink-0 w-[118px] h-[134px] grid place-items-center" style={at(1.1)}>
        <span className="absolute inset-y-0 left-1/2 -translate-x-1/2 w-[62px] rounded-[14px] bg-slate-700" />
        <span className="absolute right-[1px] top-1/2 -translate-y-1/2 w-2 h-6 rounded-r-md bg-slate-500" />
        <span className="relative w-[106px] h-[104px] rounded-[28px] border-[3px] border-slate-500 bg-slate-950 text-white flex flex-col items-center justify-center gap-1 text-center">
          <span className="w-2 h-2 rounded-full bg-ya-redbtn" />
          <span className="text-[14px] leading-[1.15] font-bold">
            Nöbetin
            <br />
            başladı
          </span>
          <span className="text-[12px] leading-tight text-slate-300">20.00’de bitiyor</span>
        </span>
      </div>
      <div className="gx-a gx-drop flex-1 min-w-0" style={at(1.5)}>
        <Panel className="px-3.5 py-3 flex flex-col gap-1.5">
          <span className="text-[14.5px] font-bold leading-snug">Haftanın özeti</span>
          <span className="flex gap-1">
            {['G', '', 'A', '', '', 'G', 'A'].map((shift, d) => (
              <span
                key={d}
                className={`flex-1 h-[22px] rounded-md grid place-items-center text-[11px] font-bold ${
                  shift === 'G' ? 'bg-ya-day text-ya-dayink' : shift === 'A' ? 'bg-ya-night text-ya-nightink' : 'bg-ya-hover'
                }`}
              >
                {shift}
              </span>
            ))}
          </span>
          <span className="text-[13px] leading-snug text-ya-sub">Her pazar akşamı</span>
        </Panel>
      </div>
    </div>
  </div>
);

/* 6. Aile sayfası */

const Family: React.FC = () => (
  <div className="flex flex-col gap-2.5">
    <div className="gx-a gx-drop self-end max-w-[250px] rounded-[18px] rounded-br-md bg-ya-greenbtn text-white px-3.5 py-2.5 flex flex-col gap-1.5 shadow-[0_10px_24px_rgba(3,10,34,.28)]" style={at(0.1)}>
      <span className="text-[14.5px] leading-snug">Nöbette miyim, buradan bakabilirsin</span>
      <span className="flex items-center gap-1.5 text-[13px] font-semibold underline underline-offset-2">
        <Link2 className="w-4 h-4 shrink-0" />
        Nöbet durumu
      </span>
    </div>
    <div className="gx-a" style={at(0.8)}>
      <Panel className="p-4 flex flex-col gap-3">
        <span className="flex items-center gap-3">
          <span className="w-12 h-12 rounded-full bg-ya-night text-ya-nightink grid place-items-center shrink-0">
            <Moon className="w-6 h-6" />
          </span>
          <span className="flex flex-col">
            <span className="text-[21px] leading-tight font-extrabold tracking-[-0.02em]">Şu an nöbette</span>
            <span className="text-[14px] leading-snug text-ya-sub">Yarın 08.00’de bitiyor</span>
          </span>
        </span>
        <span className="gx-a rounded-xl bg-ya-hover px-3 py-2.5 flex items-center gap-2.5 text-[14px] leading-snug" style={at(1.3)}>
          <CalendarDays className="w-[18px] h-[18px] shrink-0 text-ya-sub" />
          <span>
            Sıradaki nöbet <b>10 Şubat, gündüz</b>
          </span>
        </span>
      </Panel>
    </div>
    <span className="gx-a self-start max-w-[250px] rounded-[18px] rounded-bl-md bg-ya-card text-ya-ink px-3.5 py-2.5 text-[14.5px] leading-snug shadow-[0_10px_24px_rgba(3,10,34,.28)]" style={at(2.1)}>
      Tamam, yarın kahvaltıda görüşürüz
    </span>
  </div>
);

/* 7. Yönetim */

const ROSTER = ['Ali Can', 'Selin Ak', 'Kaan Yurt'];

const Manager: React.FC = () => (
  <div className="flex flex-col gap-2.5">
    <div className="gx-a gx-drop" style={at(0.1)}>
      <Panel className="pl-3.5 pr-2.5 py-2.5 flex items-center gap-3">
        <Lines title="Elif Tan izin istiyor" note="21 – 22 Ocak, yıllık izin" />
        <span className="relative grid shrink-0">
          <span className="min-h-10 px-3.5 rounded-xl bg-ya-pill text-ya-pillink grid place-items-center text-sm font-bold">Onayla</span>
          <span className="gx-a gx-pop absolute inset-0 rounded-xl bg-ya-greenbtn text-white grid place-items-center" style={at(1.3)}>
            <Check className="w-5 h-5" strokeWidth={2.8} />
          </span>
        </span>
      </Panel>
    </div>
    <div className="gx-a gx-drop" style={at(0.45)}>
      <Panel className="px-3.5 py-2.5 flex items-center gap-3">
        <Tile Icon={HandHelping} tone="bg-ya-redsoft text-ya-red" />
        <Lines title="Boş nöbet, 16 Ocak gece" note="O gün 3 kişi müsait" />
      </Panel>
    </div>
    <Panel className="p-3.5">
      <span className="flex flex-col gap-1 text-center text-[11px]">
        <span className="grid grid-cols-[72px_repeat(8,minmax(0,1fr))] gap-1 items-center">
          <span className="text-left font-bold text-[13px]">Çizelge</span>
          {Array.from({ length: 8 }, (_, d) => (
            <span key={d} className="text-ya-sub tabular-nums">
              {d + 1}
            </span>
          ))}
        </span>
        {ROSTER.map((name, r) => (
          <span key={name} className="gx-a grid grid-cols-[72px_repeat(8,minmax(0,1fr))] gap-1 items-center" style={at(0.8 + r * 0.15)}>
            <span className="text-left text-[12.5px] font-semibold">{name}</span>
            {Array.from({ length: 8 }, (_, d) => {
              const step = (d + 5 - r) % 5;
              return (
                <span
                  key={d}
                  className={`h-[22px] rounded-md grid place-items-center font-bold ${
                    step === 0 ? 'bg-ya-day text-ya-dayink' : step === 1 ? 'bg-ya-night text-ya-nightink' : 'bg-ya-hover'
                  }`}
                >
                  {step === 0 ? 'G' : step === 1 ? 'A' : ''}
                </span>
              );
            })}
          </span>
        ))}
      </span>
    </Panel>
  </div>
);

export const SLIDES: Array<{ title: string; text: string; Scene: React.FC }> = [
  {
    title: 'Kim nöbette, hemen gör',
    text: 'Grupların o anki durumu ve nöbetin bitmesine kalan süre açılış ekranında.',
    Scene: OnDuty,
  },
  {
    title: 'Takvimin fazla mesaini de sayar',
    text: 'Nöbetlerin ve izinlerin hazır. O ay kaç saat fazla çalıştığını ve karşılığını görürsün.',
    Scene: Month,
  },
  {
    title: 'Takasını uygulama bulsun',
    text: 'Vermek istediğin nöbeti seç. İki tarafın dinlenmesine bakar, uygun olanları sıralar.',
    Scene: Swap,
  },
  {
    title: 'İzin dilekçen telefonunda',
    text: 'Günü seç, parmağınla imzala, gönder. Talebin kimde bekliyor görürsün.',
    Scene: Petition,
  },
  {
    title: 'Nöbetini sana hatırlatır',
    text: 'İstersen nöbetten önce alarm çalar, akşamdan haber gelir, akıllı saatine kart düşer.',
    Scene: Reminders,
  },
  {
    title: 'Ailen de merakta kalmasın',
    text: 'Bağlantıyı gönder, uygulama kurmadan baksınlar. İstediğin an kapatırsın.',
    Scene: Family,
  },
  {
    title: 'Yönetim tek ekranda',
    text: 'Bekleyen onaylar, boş nöbetler ve çizelge aynı panelde. Telefonda da bilgisayarda da açılır.',
    Scene: Manager,
  },
];
