import { isWeekendOrOfficialHoliday } from './turkishHolidays';

export interface CanvasRosterDay {
  dayNum: number;
  isoDate: string;
  weekdayUpper: string;
  isWeekend: boolean;
  isToday: boolean;
}

export interface CanvasRosterRow {
  rowKey: string;
  siraNo: number;
  groupIdx?: number;
  displayLabel: string;
  subLabel?: string; // Optional second line (e.g., T.C. Kimlik No for Security personnel)
  roleColor: 'leader' | 'deputy' | 'member';
  isLastInGroup: boolean;
  isCurrentUser: boolean;
}

export interface CanvasRosterCell {
  code: string;
  variant: 'normal' | 'swap-in' | 'swap-out' | 'leave' | 'note' | 'cleared' | 'extra' | 'shift24';
  customBg?: string;
  boldText?: boolean;
  isOfficialHoliday?: boolean;
}

export interface OfficialFooterNoteItem {
  bg: string | null;
  text: string;
}

export function getDefaultOfficialFooterNotes(shiftHoursNote: string): OfficialFooterNoteItem[] {
  return [
    {
      bg: '#FF0000',
      text: 'Kırmızı renk ile yazılanlar; "Grup Sorumlusu" olanları belirtir. Herhangi bir nedenden dolayı grup sorumlusunun gelmemesi halinde, yerine gelen kişi grup sorumluluğu görevini yerine getirir.',
    },
    {
      bg: '#4472C4',
      text: 'Mavi renk ile yazılanlar; "Grup Sorumlusu Yardımcısı" olanları belirtir. Herhangi bir nedenden dolayı grup sorumlusu yardımcısının gelmemesi halinde, yerine gelen kişi grup sorumlusu yardımcılığı görevini yerine getirir.',
    },
    {
      bg: '#FFC000',
      text: 'Sarı renk; personel eksikliği durumunda göreve gelebilecek kişileri ifade eder.',
    },
    {
      bg: null,
      text: `Personel giriş saatlerine riayet edecektir. (${shiftHoursNote})`,
    },
    {
      bg: null,
      text: 'Personel vardiya devir-teslim etmeden görevi bırakmayacaktır.',
    },
    {
      bg: null,
      text: 'İzin alan ya da herhangi bir nedenle gelemeyen personelin yerine vardiyalar idarece yeniden düzenlenir.',
    },
    {
      bg: null,
      text: 'Grup Sorumluları; vaka ihbarının önemine binayen Çağrı Merkezi müdürünü bilgilendirir.',
    },
  ];
}

export function getDefaultSecurityFooterNotes(
  preparerName = 'Talha GÖKDAŞ',
  shiftHoursLine = 'SABAH giriş 09:00 çıkış 18:00 AKŞAM giriş 18:00 çıkış 09:00'
): OfficialFooterNoteItem[] {
  const contactName = (preparerName || 'Talha GÖKDAŞ').trim();
  const cleanHours = (shiftHoursLine || '').trim();
  return [
    {
      bg: '#00B0F0',
      text: 'Mavi renk; Yıllık izin gününü ifade eder.',
    },
    {
      bg: null,
      text: `Kullanılmak istenen yıllık izin günleri; her ayın sonunda, yeni ayın nöbet çizelgesi oluşturulurken personelce ${contactName}'a bildirilecek ve bu doğrultuda çizelge oluşturulacaktır.`,
    },
    {
      bg: '#F4B400',
      text: 'Turuncu renk; Personel eksikliği durumunda AKŞAM veya SABAH göreve gelecek kişiyi ifade eder.',
    },
    {
      bg: null,
      text: cleanHours
        ? `Personel giriş saatlerine riayet edecektir. ${cleanHours}`
        : 'Personel giriş saatlerine riayet edecektir.',
    },
    {
      bg: null,
      text: 'Personel vardiya devir-teslim etmeden görevi bırakmayacaktır.',
    },
    {
      bg: null,
      text: 'İzin alan ya da herhangi bir nedenle gelemeyen personelin yerine nöbetler idarece yeniden düzenlenir.',
    },
  ];
}

export function getDefaultTechnicalFooterNotes(): OfficialFooterNoteItem[] {
  return [
    {
      bg: null,
      text: 'Personel giriş saatlerine riayet edecektir.',
    },
    {
      bg: null,
      text: 'Personel vardiya devir-teslim etmeden görevi bırakmayacaktır.',
    },
    {
      bg: null,
      text: 'İzin alan ya da herhangi bir nedenle gelemeyen personelin yerine vardiyalar idarece yeniden düzenlenir.',
    },
    {
      bg: '#FFC000',
      text: 'Personel eksikliği durumunda göreve gelecek kişiyi ifade eder.',
    },
    {
      bg: 'RT',
      text: 'Resmi Tatil.',
    },
  ];
}

export interface CanvasRosterStyleOptions {
  tableTheme?: 'classic' | 'modern' | 'dark' | 'contrast';
  highlightWeekends?: boolean;
  zebraGroups?: boolean;
  colorizeShiftCodes?: boolean;
  highlightToday?: boolean;
  boldGroupDividers?: boolean;
  showLegend?: boolean;
  showTotalsColumn?: boolean;
  rowDensity?: 'compact' | 'normal' | 'comfortable';
}

export interface OfficialExportMeta {
  templateVariant?: 'standard' | 'security' | 'technical';
  provinceName: string; // e.g. "KÜTAHYA" -> renders "KÜTAHYA VALİLİĞİ"
  institutionTitle: string; // e.g. "112 ACİL ÇAĞRI MERKEZİ MÜDÜRLÜĞÜ"
  unitSubtitle?: string; // e.g. "KORUMA VE GÜVENLİK GÖREVLİSİ"
  monthUpper: string; // e.g. "ARALIK"
  year: number; // e.g. 2026
  month: number; // 1-12
  customScheduleTitle?: string; // optional override for schedule title line
  shiftHoursNote: string; // e.g. "S(09:00-19:00) - A(19:00-09:00)"
  mesaiHoursLabel?: string; // e.g. "M: 08:30-17:30" (used in technical template)
  morningHoursLabel?: string; // e.g. "S: 09:00-19:00" (used in technical template)
  nightHoursLabel?: string; // e.g. "A: 19:00-09:00" (used in technical template)
  preparerHeading?: string; // e.g. "HAZIRLAYAN" or "Hazırlayan"
  preparerDate?: string; // e.g. "..../11/2026"
  preparerName: string; // e.g. "Ebru TURGUT", "Talha GÖKDAŞ", or "Samet TAŞ"
  preparerTitle: string; // e.g. "VHKİ", "Koruma ve Güvenlik Görevlisi", or "Tekniker"
  reviewerHeading?: string; // e.g. "KONTROL EDEN" or "Kontrol Eden"
  reviewerDate?: string; // e.g. "....../11/2026"
  reviewerName?: string; // e.g. "Ebru TURGUT" or "Özgür CEYRAN"
  reviewerTitle?: string; // e.g. "Veri Hazırlama ve Kontrol İşletmeni" or "Mühendis"
  approverHeading?: string; // e.g. "ONAYLAYAN" or "Onaylayan"
  approverDate?: string; // e.g. "..../11/2026"
  approverName: string; // e.g. "Tamer YİĞİT"
  approverTitle: string; // e.g. "İl 112 Acil Çağrı ve\nKoordinasyon Müdürü" or "112 AÇM Müdürü"
  footerNotes?: OfficialFooterNoteItem[]; // custom below-table explanation/rule lines
}

export interface RenderRosterCanvasParams {
  title: string;
  subtitle: string;
  days: CanvasRosterDay[];
  rows: CanvasRosterRow[];
  getCell: (row: CanvasRosterRow, dayIdx: number) => CanvasRosterCell;
  getRowTotals?: (row: CanvasRosterRow) => { shifts: number; hours: number };
  styleOptions?: CanvasRosterStyleOptions;
  legendText: string;
  officialMeta?: OfficialExportMeta;
}

// Cached logo images so repeated exports are instantaneous
let cachedKutahyaLogo: HTMLImageElement | null = null;
let cached112BadgeLogo: HTMLImageElement | null = null;
let logosLoadPromise: Promise<void> | null = null;

function loadImageSafe(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    try {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = src;
    } catch {
      resolve(null);
    }
  });
}

export function preloadOfficialExportLogos(): Promise<HTMLImageElement | null> {
  if (cachedKutahyaLogo && cached112BadgeLogo) return Promise.resolve(cachedKutahyaLogo);
  if (!logosLoadPromise) {
    logosLoadPromise = Promise.all([
      loadImageSafe('/assets/kutahya-valilik-logo.png').then((img) => {
        if (img) cachedKutahyaLogo = img;
      }),
      loadImageSafe('/assets/official-112-badge.png').then((img) => {
        if (img) cached112BadgeLogo = img;
      }),
    ]).then(() => undefined);
  }
  return logosLoadPromise.then(() => cachedKutahyaLogo);
}

function fitText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let trimmed = text;
  while (trimmed.length > 1 && ctx.measureText(`${trimmed}…`).width > maxWidth) {
    trimmed = trimmed.slice(0, -1);
  }
  return `${trimmed}…`;
}

function wrapTextLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length === 0) return [''];
  const lines: string[] = [];
  let current = words[0];
  for (let i = 1; i < words.length; i++) {
    const candidate = `${current} ${words[i]}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = words[i];
    }
  }
  lines.push(current);
  return lines;
}

function normalizeCityTR(city: string): string {
  return (city || '')
    .trim()
    .replace(/\s+valiliği$/i, '')
    .replace(/\s+valiligi$/i, '')
    .trim();
}

function isKutahyaProvince(city: string): boolean {
  const clean = normalizeCityTR(city).toLocaleLowerCase('tr-TR');
  return !clean || clean === 'kütahya' || clean === 'kutahya';
}

function computeDefaultSignatureDate(year: number, month: number, dots = '....'): string {
  // Schedules for month M are prepared in month M-1 (e.g., Aralık 2026 -> ....../11/2026)
  let prevM = month - 1;
  let prevY = year;
  if (prevM < 1) {
    prevM = 12;
    prevY = year - 1;
  }
  return `${dots}/${String(prevM).padStart(2, '0')}/${prevY}`;
}

function toTurkishTitleCaseWeekday(upper: string): string {
  const map: Record<string, string> = {
    PAZARTESİ: 'Pazartesi',
    PAZARTESI: 'Pazartesi',
    SALI: 'Salı',
    ÇARŞAMBA: 'Çarşamba',
    CARSAMBA: 'Çarşamba',
    PERŞEMBE: 'Perşembe',
    PERSEMBE: 'Perşembe',
    CUMA: 'Cuma',
    CUMARTESİ: 'Cumartesi',
    CUMARTESI: 'Cumartesi',
    PAZAR: 'Pazar',
  };
  const key = (upper || '').trim().toLocaleUpperCase('tr-TR');
  if (map[key]) return map[key];
  if (!key) return '';
  return key.charAt(0) + key.slice(1).toLocaleLowerCase('tr-TR');
}

function drawUnderlinedCenteredText(
  ctx: CanvasRenderingContext2D,
  text: string,
  cx: number,
  cy: number,
  underlineOffset = 8,
  lineWidth = 1.2
) {
  ctx.fillText(text, cx, cy);
  const w = ctx.measureText(text).width;
  ctx.save();
  ctx.strokeStyle = '#000000';
  ctx.lineWidth = lineWidth;
  ctx.beginPath();
  ctx.moveTo(cx - w / 2, cy + underlineOffset);
  ctx.lineTo(cx + w / 2, cy + underlineOffset);
  ctx.stroke();
  ctx.restore();
}

/**
 * Draws the official red rounded-square "112 ACİL ÇAĞRI" emblem using the preloaded official
 * artifact image (falling back to crisp vector paths if unavailable).
 */
function drawOfficial112Badge(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  fontFamily: string
) {
  if (cached112BadgeLogo) {
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.24)';
    ctx.shadowBlur = 7;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 2.5;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    const aspect =
      cached112BadgeLogo.naturalWidth / Math.max(1, cached112BadgeLogo.naturalHeight);
    let drawW = size;
    let drawH = size / aspect;
    if (drawH > size) {
      drawH = size;
      drawW = size * aspect;
    }
    const dx = x + (size - drawW) / 2;
    const dy = y + (size - drawH) / 2;
    ctx.drawImage(cached112BadgeLogo, dx, dy, drawW, drawH);
    ctx.restore();
    return;
  }

  ctx.save();
  // Soft drop shadow matching the official PDF
  ctx.shadowColor = 'rgba(0, 0, 0, 0.28)';
  ctx.shadowBlur = 7;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 2.5;

  const r = size * 0.14;
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + size - r, y);
  ctx.quadraticCurveTo(x + size, y, x + size, y + r);
  ctx.lineTo(x + size, y + size - r);
  ctx.quadraticCurveTo(x + size, y + size, x + size - r, y + size);
  ctx.lineTo(x + r, y + size);
  ctx.quadraticCurveTo(x, y + size, x, y + size - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
  ctx.fillStyle = '#E30613';
  ctx.fill();
  ctx.restore();

  ctx.save();
  // White bold "112" across top 60%
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `900 ${Math.round(size * 0.44)}px "Arial Black", Impact, ${fontFamily}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('112', x + size / 2, y + size * 0.34, size * 0.86);

  // Inner white bottom label band with rounded bottom corners
  const pad = size * 0.065;
  const bandX = x + pad;
  const bandY = y + size * 0.62;
  const bandW = size - pad * 2;
  const bandH = size - pad - (bandY - y);
  const br = size * 0.09;

  ctx.beginPath();
  ctx.moveTo(bandX, bandY);
  ctx.lineTo(bandX + bandW, bandY);
  ctx.lineTo(bandX + bandW, bandY + bandH - br);
  ctx.quadraticCurveTo(bandX + bandW, bandY + bandH, bandX + bandW - br, bandY + bandH);
  ctx.lineTo(bandX + br, bandY + bandH);
  ctx.quadraticCurveTo(bandX, bandY + bandH, bandX, bandY + bandH - br);
  ctx.closePath();
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();

  // "ACİL" and "ÇAĞRI" inside white band
  ctx.fillStyle = '#E30613';
  ctx.font = `900 ${Math.round(size * 0.175)}px ${fontFamily}`;
  ctx.fillText('ACİL', x + size / 2, bandY + bandH * 0.36);

  ctx.font = `800 ${Math.round(size * 0.115)}px ${fontFamily}`;
  ctx.fillText('ÇAĞRI', x + size / 2, bandY + bandH * 0.76);
  ctx.restore();
}

/**
 * Draws either the exact Kütahya Valiliği crest image or a clean vector T.C. Valilik oval seal
 * for any other Turkish province.
 */
function drawOfficialValilikLogo(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  provinceUpper: string,
  fontFamily: string
) {
  if (isKutahyaProvince(provinceUpper) && cachedKutahyaLogo) {
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    const aspect = cachedKutahyaLogo.naturalWidth / Math.max(1, cachedKutahyaLogo.naturalHeight);
    let drawW = w;
    let drawH = w / aspect;
    if (drawH > h) {
      drawH = h;
      drawW = h * aspect;
    }
    const dx = x + (w - drawW) / 2;
    const dy = y + (h - drawH) / 2;
    ctx.drawImage(cachedKutahyaLogo, dx, dy, drawW, drawH);
    ctx.restore();
    return;
  }

  // Vector fallback T.C. Valilik oval seal
  const cx = x + w / 2;
  const cy = y + h / 2;
  const rx = w * 0.45;
  const ry = h * 0.48;

  ctx.save();
  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = '#8B814C';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Crescent & star near top
  ctx.fillStyle = '#8B814C';
  ctx.beginPath();
  ctx.arc(cx - 2, cy - ry * 0.52, 6.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(cx + 0.3, cy - ry * 0.52, 5.0, 0, Math.PI * 2);
  ctx.fill();

  // Small 5-point star dot
  ctx.fillStyle = '#8B814C';
  ctx.beginPath();
  ctx.arc(cx + 5.5, cy - ry * 0.52, 1.8, 0, Math.PI * 2);
  ctx.fill();

  // T.C. + Province label
  ctx.fillStyle = '#756C3D';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `800 10px ${fontFamily}`;
  ctx.fillText('T.C.', cx, cy + 2);

  ctx.font = `800 6.8px ${fontFamily}`;
  const shortProv = fitText(ctx, provinceUpper || 'VALİLİK', rx * 1.65);
  ctx.fillText(shortProv, cx, cy + 14);
  ctx.font = `700 6.2px ${fontFamily}`;
  ctx.fillText('VALİLİĞİ', cx, cy + 23);
  ctx.restore();
}

interface MergedCellRun {
  startIdx: number;
  endIdx: number;
  kind: 'leave-purple' | 'leave-navy' | 'single';
  label: string;
  cell: CanvasRosterCell;
}

function resolveLeaveMeta(code: string): {
  key: string;
  kind: 'leave-purple' | 'leave-navy';
  shortLabel: string;
  wideLabel: string;
} {
  const upper = (code || '').trim().toLocaleUpperCase('tr-TR');
  if (upper.includes('ÜCR') || upper.includes('UCR')) {
    return {
      key: 'UCRETSIZ',
      kind: 'leave-navy',
      shortLabel: 'ÜCR.İZ',
      wideLabel: 'ÜCRETSİZ İZİN',
    };
  }
  if (upper.includes('İDAR') || upper.includes('IDAR')) {
    return {
      key: 'IDARI',
      kind: 'leave-purple',
      shortLabel: 'İDARİ',
      wideLabel: 'İDARİ İZİN',
    };
  }
  if (upper.includes('RAPOR') || upper === 'RPR') {
    return {
      key: 'RAPOR',
      kind: 'leave-purple',
      shortLabel: 'RAPOR',
      wideLabel: 'RAPORLU',
    };
  }
  return {
    key: 'IZINLI',
    kind: 'leave-purple',
    shortLabel: 'İZİNLİ',
    wideLabel: 'İZİNLİ',
  };
}

function buildRowRuns(
  row: CanvasRosterRow,
  days: CanvasRosterDay[],
  getCell: (row: CanvasRosterRow, dayIdx: number) => CanvasRosterCell
): MergedCellRun[] {
  const cells = days.map((_, dIdx) => getCell(row, dIdx));
  const runs: MergedCellRun[] = [];
  let i = 0;
  while (i < cells.length) {
    const c = cells[i];
    if (c.variant === 'leave' && !c.customBg) {
      const meta = resolveLeaveMeta(c.code);
      let j = i;
      while (j + 1 < cells.length) {
        const nxt = cells[j + 1];
        if (nxt.variant === 'leave' && !nxt.customBg && resolveLeaveMeta(nxt.code).key === meta.key) {
          j++;
        } else {
          break;
        }
      }
      const span = j - i + 1;
      runs.push({
        startIdx: i,
        endIdx: j,
        kind: meta.kind,
        label: span >= 3 ? meta.wideLabel : meta.shortLabel,
        cell: c,
      });
      i = j + 1;
    } else {
      runs.push({
        startIdx: i,
        endIdx: i,
        kind: 'single',
        label: c.code,
        cell: c,
      });
      i++;
    }
  }
  return runs;
}

/**
 * Renders the shift roster in the exact official T.C. Valilik / 112 Acil Çağrı Merkezi Müdürlüğü
 * A4 Landscape layout (logos, 4-line centered heading, crisp black-bordered table with merged
 * purple/navy leave bars & golden-yellow standby cells, 7-row color-coded legend, and
 * HAZIRLAYAN / ONAYLAYAN signature blocks).
 */
export function renderRosterToCanvas(params: RenderRosterCanvasParams): HTMLCanvasElement {
  const { days, rows, getCell, getRowTotals, styleOptions, officialMeta } = params;

  const fontFamily = 'Arial, "Helvetica Neue", Helvetica, "Segoe UI", sans-serif';
  const isSecurityTemplate = officialMeta?.templateVariant === 'security';
  const isTechnicalTemplate = officialMeta?.templateVariant === 'technical';

  const showTotalsColumn = Boolean(styleOptions?.showTotalsColumn);
  const showLegend = styleOptions?.showLegend ?? true;

  // Resolve official header & signature text
  const provinceClean = normalizeCityTR(officialMeta?.provinceName || 'KÜTAHYA');
  const provinceUpper = (provinceClean || 'KÜTAHYA').toLocaleUpperCase('tr-TR');
  const institutionUpper = (
    officialMeta?.institutionTitle?.trim() || '112 ACİL ÇAĞRI MERKEZİ MÜDÜRLÜĞÜ'
  ).toLocaleUpperCase('tr-TR');
  const unitSubtitleUpper = (
    officialMeta?.unitSubtitle?.trim() || 'KORUMA VE GÜVENLİK GÖREVLİSİ'
  ).toLocaleUpperCase('tr-TR');

  const now = new Date();
  const effYear = officialMeta?.year || now.getFullYear();
  const effMonth = officialMeta?.month || now.getMonth() + 1;
  const effMonthUpper = (officialMeta?.monthUpper || '').trim().toLocaleUpperCase('tr-TR');
  const scheduleLine =
    officialMeta?.customScheduleTitle?.trim()
      ? officialMeta.customScheduleTitle.trim().toLocaleUpperCase('tr-TR')
      : effMonthUpper
      ? `${effMonthUpper} (${effYear}) NÖBET ÇİZELGESİ`
      : params.title.toLocaleUpperCase('tr-TR');

  const techMonthLine = effMonthUpper ? `${effMonthUpper} (${effYear})` : `${effYear}`;
  const techScheduleLine = officialMeta?.customScheduleTitle?.trim()
    ? officialMeta.customScheduleTitle.trim().toLocaleUpperCase('tr-TR')
    : 'NÖBET ÇİZELGESİ';

  const shiftHoursNote =
    officialMeta?.shiftHoursNote?.trim() || 'S(09:00-19:00) - A(19:00-09:00)';
  const mesaiHoursLabel = (officialMeta?.mesaiHoursLabel || 'M: 08:30-17:30').trim();
  const morningHoursLabel = (officialMeta?.morningHoursLabel || 'S: 09:00-19:00').trim();
  const nightHoursLabel = (officialMeta?.nightHoursLabel || 'A: 19:00-09:00').trim();

  const defaultSigDate = computeDefaultSignatureDate(
    effYear,
    effMonth,
    isSecurityTemplate ? '......' : '....'
  );
  const preparerDate = (
    officialMeta?.preparerDate !== undefined
      ? officialMeta.preparerDate
      : isTechnicalTemplate
      ? ''
      : defaultSigDate
  ).trim();
  const preparerHeading = (
    officialMeta?.preparerHeading || (isTechnicalTemplate ? 'Hazırlayan' : 'HAZIRLAYAN')
  ).trim();
  const preparerName = (
    officialMeta?.preparerName ||
    (isTechnicalTemplate ? 'Samet TAŞ' : isSecurityTemplate ? 'Talha GÖKDAŞ' : 'Ebru TURGUT')
  ).trim();
  const preparerTitleLines = (
    officialMeta?.preparerTitle ||
    (isTechnicalTemplate
      ? 'Tekniker'
      : isSecurityTemplate
      ? 'Koruma ve Güvenlik Görevlisi'
      : 'VHKİ')
  )
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean);

  const reviewerHeading = (
    officialMeta?.reviewerHeading || (isTechnicalTemplate ? 'Kontrol Eden' : 'KONTROL EDEN')
  ).trim();
  const reviewerDate = (
    officialMeta?.reviewerDate !== undefined
      ? officialMeta.reviewerDate
      : isTechnicalTemplate
      ? ''
      : defaultSigDate
  ).trim();
  const reviewerName = (
    officialMeta?.reviewerName || (isTechnicalTemplate ? 'Özgür CEYRAN' : 'Ebru TURGUT')
  ).trim();
  const reviewerTitleLines = (
    officialMeta?.reviewerTitle ||
    (isTechnicalTemplate ? 'Mühendis' : 'Veri Hazırlama ve Kontrol İşletmeni')
  )
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean);

  const approverHeading = (
    officialMeta?.approverHeading || (isTechnicalTemplate ? 'Onaylayan' : 'ONAYLAYAN')
  ).trim();
  const approverDate = (officialMeta?.approverDate || defaultSigDate).trim();
  const approverName = (officialMeta?.approverName || 'Tamer YİĞİT').trim();
  const approverTitleLines = (
    officialMeta?.approverTitle ||
    (isTechnicalTemplate
      ? '112 AÇM Müdürü'
      : isSecurityTemplate
      ? '112 Acil Çağrı Merkezi Müdürü'
      : 'İl 112 Acil Çağrı ve\nKoordinasyon Müdürü')
  )
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean);

  // Page layout geometry (A4 Landscape logical canvas: 1684 x 1191 baseline)
  const pageW = 1684;
  const marginX = isTechnicalTemplate ? 90 : isSecurityTemplate ? 86 : 118;
  const marginTop = isTechnicalTemplate ? 46 : isSecurityTemplate ? 42 : 52;
  const marginBottom = 42;
  const tableW = pageW - marginX * 2;

  const headerBannerH = isTechnicalTemplate ? 132 : isSecurityTemplate ? 132 : 104;
  const siraColW = isTechnicalTemplate ? 48 : isSecurityTemplate ? 44 : 36;
  const nameColW = isTechnicalTemplate ? 216 : isSecurityTemplate ? 212 : 248;
  const totalColW = showTotalsColumn ? 62 : 0;
  const dayAreaW = tableW - siraColW - nameColW - totalColW;
  const dayColW = dayAreaW / Math.max(1, days.length);

  const numHeaderH = isTechnicalTemplate ? 26 : 22;
  const weekdayHeaderH = isTechnicalTemplate ? 98 : isSecurityTemplate ? 92 : 78;
  const tableHeaderH = numHeaderH + weekdayHeaderH;

  // Row height: clean airy single-line rows for Technical Team, taller two-line for Security, compact for 112
  const rowH = isTechnicalTemplate
    ? rows.length <= 8
      ? 38
      : rows.length <= 14
      ? 30
      : rows.length <= 22
      ? 24
      : 20
    : isSecurityTemplate
    ? rows.length <= 8
      ? 38
      : rows.length <= 14
      ? 32
      : rows.length <= 22
      ? 26
      : 22
    : rows.length <= 18
    ? 23
    : rows.length <= 26
    ? 21
    : rows.length <= 32
    ? 19.5
    : 18;

  const tableH = tableHeaderH + rows.length * rowH;

  // Pre-measure legend block height using a tiny scratch canvas
  const scratch = document.createElement('canvas').getContext('2d');
  const legendItems: OfficialFooterNoteItem[] = Array.isArray(officialMeta?.footerNotes)
    ? officialMeta.footerNotes
        .map((it) => ({
          bg: it.bg && typeof it.bg === 'string' && it.bg.trim() ? it.bg.trim() : null,
          text: String(it.text || '').trim(),
        }))
        .filter((it) => it.text.length > 0)
    : isTechnicalTemplate
    ? getDefaultTechnicalFooterNotes()
    : isSecurityTemplate
    ? getDefaultSecurityFooterNotes(preparerName)
    : getDefaultOfficialFooterNotes(shiftHoursNote);

  const legendBarW = dayAreaW + totalColW;
  const legendFontSize = isTechnicalTemplate ? 12.5 : isSecurityTemplate ? 11.5 : 11;
  const legendLineH = isTechnicalTemplate ? 19 : isSecurityTemplate ? 16 : 14.5;
  const legendRowGap = isTechnicalTemplate ? 8 : isSecurityTemplate ? 11 : 0;
  const measuredLegendRows = legendItems.map((item) => {
    let lines = [item.text];
    if (scratch) {
      scratch.font = `${isTechnicalTemplate ? '600' : '700'} ${legendFontSize}px ${fontFamily}`;
      lines = wrapTextLines(scratch, item.text, legendBarW - 14);
    }
    const padV = isTechnicalTemplate
      ? 3
      : item.bg
      ? isSecurityTemplate
        ? 7
        : 5
      : isSecurityTemplate
      ? 4
      : 2.5;
    const h = Math.max(
      isTechnicalTemplate
        ? 23
        : item.bg
        ? isSecurityTemplate
          ? 27
          : 21
        : isSecurityTemplate
        ? 21
        : 17,
      lines.length * legendLineH + padV * 2
    );
    return { ...item, lines, h, padV };
  });

  const techHoursStripH = isTechnicalTemplate ? 64 : 0;
  const legendTotalH =
    showLegend && measuredLegendRows.length > 0
      ? measuredLegendRows.reduce((sum, r) => sum + r.h, 0) +
        Math.max(0, measuredLegendRows.length - 1) * legendRowGap +
        (isTechnicalTemplate ? 18 : isSecurityTemplate ? 20 : 6)
      : 0;

  const maxTitleLines = Math.max(
    preparerTitleLines.length,
    isSecurityTemplate || isTechnicalTemplate ? reviewerTitleLines.length : 0,
    approverTitleLines.length,
    2
  );
  const signatureBlockH =
    (isTechnicalTemplate ? 160 : isSecurityTemplate ? 178 : 162) + maxTitleLines * 20;
  const contentNeededH =
    marginTop +
    headerBannerH +
    tableH +
    techHoursStripH +
    legendTotalH +
    28 +
    signatureBlockH +
    marginBottom;
  const pageH = Math.max(1191, Math.ceil(contentNeededH));

  // Crisp 2x DPI (up to 4096px max canvas dimension)
  const scale = Math.min(2, 4096 / Math.max(pageW, pageH, 1));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(pageW * scale);
  canvas.height = Math.round(pageH * scale);

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context unavailable');
  }

  ctx.scale(scale, scale);
  ctx.textBaseline = 'middle';

  // 1. Pure Official White Page Background
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, pageW, pageH);

  const tableX = marginX;
  const tableY = marginTop + headerBannerH;
  const headerCenterMaxW = Math.max(320, tableW - 230);

  // 2. Top Official Header Banner (Left Valilik Logo · Center Heading · Right 112 Badge)
  if (isTechnicalTemplate) {
    drawOfficialValilikLogo(ctx, tableX + 24, marginTop + 10, 74, 84, provinceUpper, fontFamily);
    drawOfficial112Badge(ctx, tableX + tableW - 102, marginTop + 14, 76, fontFamily);

    ctx.fillStyle = '#000000';
    ctx.textAlign = 'center';
    const centerX = tableX + tableW / 2;
    ctx.font = `700 17px ${fontFamily}`;
    ctx.fillText('T.C.', centerX, marginTop + 18);
    ctx.fillText(fitText(ctx, `${provinceUpper} VALİLİĞİ`, headerCenterMaxW), centerX, marginTop + 42);
    ctx.fillText(fitText(ctx, institutionUpper, headerCenterMaxW), centerX, marginTop + 66);
    ctx.font = `700 16.5px ${fontFamily}`;
    ctx.fillText(fitText(ctx, techMonthLine, headerCenterMaxW), centerX, marginTop + 92);
    ctx.fillText(fitText(ctx, techScheduleLine, headerCenterMaxW), centerX, marginTop + 114);
  } else if (isSecurityTemplate) {
    drawOfficialValilikLogo(ctx, tableX + 18, marginTop + 8, 72, 82, provinceUpper, fontFamily);
    drawOfficial112Badge(ctx, tableX + tableW - 98, marginTop + 12, 74, fontFamily);

    ctx.fillStyle = '#000000';
    ctx.textAlign = 'center';
    const centerX = tableX + tableW / 2;
    ctx.font = `700 16.5px ${fontFamily}`;
    ctx.fillText('T.C.', centerX, marginTop + 18);
    ctx.fillText(fitText(ctx, `${provinceUpper} VALİLİĞİ`, headerCenterMaxW), centerX, marginTop + 40);
    ctx.fillText(fitText(ctx, institutionUpper, headerCenterMaxW), centerX, marginTop + 62);
    ctx.font = `700 16px ${fontFamily}`;
    ctx.fillText(fitText(ctx, unitSubtitleUpper, headerCenterMaxW), centerX, marginTop + 94);
    ctx.fillText(fitText(ctx, scheduleLine, headerCenterMaxW), centerX, marginTop + 116);
  } else {
    drawOfficialValilikLogo(ctx, tableX + 20, marginTop + 14, 62, 70, provinceUpper, fontFamily);
    drawOfficial112Badge(ctx, tableX + tableW - 96, marginTop + 16, 64, fontFamily);

    ctx.fillStyle = '#000000';
    ctx.textAlign = 'center';
    ctx.font = `700 16px ${fontFamily}`;
    const centerX = tableX + tableW / 2;
    ctx.fillText('T.C.', centerX, marginTop + 20);
    ctx.fillText(fitText(ctx, `${provinceUpper} VALİLİĞİ`, headerCenterMaxW), centerX, marginTop + 42);
    ctx.fillText(fitText(ctx, institutionUpper, headerCenterMaxW), centerX, marginTop + 64);
    ctx.fillText(fitText(ctx, scheduleLine, headerCenterMaxW), centerX, marginTop + 86);
  }

  // 3. Table Header Row
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(tableX, tableY, tableW, tableHeaderH);

  // SIRA NO / Sıra No.
  ctx.fillStyle = '#000000';
  ctx.font = `700 ${isTechnicalTemplate ? '12.5px' : isSecurityTemplate ? '11.5px' : '11px'} ${fontFamily}`;
  ctx.textAlign = 'center';
  if (isTechnicalTemplate) {
    ctx.fillText('Sıra', tableX + siraColW / 2, tableY + tableHeaderH / 2 - 9);
    ctx.fillText('No.', tableX + siraColW / 2, tableY + tableHeaderH / 2 + 9);
  } else {
    ctx.fillText('SIRA', tableX + siraColW / 2, tableY + tableHeaderH / 2 - 8);
    ctx.fillText('NO', tableX + siraColW / 2, tableY + tableHeaderH / 2 + 8);
  }

  // PERSONEL ADI SOYADI / Personel İsmi
  if (isTechnicalTemplate) {
    ctx.font = `700 13px ${fontFamily}`;
    ctx.fillText('Personel İsmi', tableX + siraColW + nameColW / 2, tableY + tableHeaderH / 2);
  } else {
    ctx.font = `700 12px ${fontFamily}`;
    ctx.fillText('PERSONEL', tableX + siraColW + nameColW / 2, tableY + tableHeaderH / 2 - 9);
    ctx.fillText('ADI SOYADI', tableX + siraColW + nameColW / 2, tableY + tableHeaderH / 2 + 9);
  }

  // Day Columns Header
  const daysStartX = tableX + siraColW + nameColW;
  days.forEach((d, dIdx) => {
    const cx = daysStartX + dIdx * dayColW;

    // Day Number
    ctx.fillStyle = '#000000';
    ctx.font = `700 ${isTechnicalTemplate ? '12.5px' : '11.5px'} ${fontFamily}`;
    ctx.textAlign = 'center';
    ctx.fillText(String(d.dayNum), cx + dayColW / 2, tableY + numHeaderH / 2 + 0.5);

    // Vertical Weekday Name (bottom-to-top)
    ctx.save();
    ctx.translate(cx + dayColW / 2, tableY + numHeaderH + weekdayHeaderH / 2);
    ctx.rotate(-Math.PI / 2);
    const isRedDayHeader = isTechnicalTemplate
      ? d.isWeekend
      : isSecurityTemplate && (d.isWeekend || isWeekendOrOfficialHoliday(d.isoDate));
    ctx.fillStyle = isRedDayHeader ? '#C00000' : '#000000';
    ctx.font = `700 ${isTechnicalTemplate ? '12px' : isSecurityTemplate ? '11px' : '10.5px'} ${fontFamily}`;
    ctx.textAlign = 'center';
    const dayLabel = isTechnicalTemplate ? toTurkishTitleCaseWeekday(d.weekdayUpper) : d.weekdayUpper;
    ctx.fillText(fitText(ctx, dayLabel, weekdayHeaderH - 8), 0, 0.5);
    ctx.restore();
  });

  if (showTotalsColumn) {
    const tx = daysStartX + dayAreaW;
    ctx.fillStyle = '#000000';
    ctx.font = `700 10.5px ${fontFamily}`;
    ctx.textAlign = 'center';
    ctx.fillText('TOPLAM', tx + totalColW / 2, tableY + tableHeaderH / 2 - 8);
    ctx.fillText('NÖB / SA', tx + totalColW / 2, tableY + tableHeaderH / 2 + 8);
  }

  // 4. Body Rows & Cell Fills
  const rowRunsCache: MergedCellRun[][] = [];

  rows.forEach((row, rIdx) => {
    const ry = tableY + tableHeaderH + rIdx * rowH;

    // Pure white background for SIRA NO & PERSONEL ADI SOYADI
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(tableX, ry, siraColW + nameColW, rowH);

    // SIRA NO (centered bold black)
    ctx.fillStyle = '#000000';
    ctx.font = `700 ${isTechnicalTemplate ? '12.5px' : isSecurityTemplate ? '11.5px' : '10.5px'} ${fontFamily}`;
    ctx.textAlign = 'center';
    ctx.fillText(String(row.siraNo), tableX + siraColW / 2, ry + rowH / 2 + 0.5);

    // PERSONEL ADI SOYADI
    ctx.textAlign = 'left';
    if (isTechnicalTemplate) {
      ctx.fillStyle = '#000000';
      ctx.font = `600 12.5px ${fontFamily}`;
      ctx.fillText(
        fitText(ctx, row.displayLabel.trim(), nameColW - 14),
        tableX + siraColW + 8,
        ry + rowH / 2 + 0.5
      );
    } else if (isSecurityTemplate) {
      const cleanName = row.displayLabel.trim();
      const subText = (row.subLabel || '').trim();
      ctx.fillStyle = '#000000';
      if (subText) {
        ctx.font = `700 11px ${fontFamily}`;
        ctx.fillText(fitText(ctx, cleanName, nameColW - 14), tableX + siraColW + 7, ry + rowH * 0.34);
        ctx.font = `600 10.5px ${fontFamily}`;
        ctx.fillText(fitText(ctx, subText, nameColW - 14), tableX + siraColW + 7, ry + rowH * 0.7);
      } else {
        ctx.font = `700 11.5px ${fontFamily}`;
        ctx.fillText(fitText(ctx, cleanName, nameColW - 14), tableX + siraColW + 7, ry + rowH / 2 + 0.5);
      }
    } else {
      // Standard 112: Red = Grup Sorumlusu, Blue = Grup Sorumlusu Yrd., Black = Personel
      if (row.roleColor === 'leader') {
        ctx.fillStyle = '#E00000';
        ctx.font = `700 10.5px ${fontFamily}`;
      } else if (row.roleColor === 'deputy') {
        ctx.fillStyle = '#0050E6';
        ctx.font = `700 10.5px ${fontFamily}`;
      } else {
        ctx.fillStyle = '#000000';
        ctx.font = `500 10.5px ${fontFamily}`;
      }
      const fittedName = fitText(ctx, row.displayLabel, nameColW - 12);
      ctx.fillText(fittedName, tableX + siraColW + 6, ry + rowH / 2 + 0.5);
    }

    // Day Cells
    const runs: MergedCellRun[] = isSecurityTemplate
      ? days.map((_, dIdx) => {
          const c = getCell(row, dIdx);
          return {
            startIdx: dIdx,
            endIdx: dIdx,
            kind: 'single' as const,
            label: c.code,
            cell: c,
          };
        })
      : buildRowRuns(row, days, getCell);
    rowRunsCache.push(runs);

    for (const run of runs) {
      const rx = daysStartX + run.startIdx * dayColW;
      const rw = (run.endIdx - run.startIdx + 1) * dayColW;

      if (isTechnicalTemplate && (run.kind === 'leave-purple' || run.kind === 'leave-navy')) {
        // Technical PDF style: merged pure WHITE cell with crisp RED BOLD "İZİNLİ" / "RAPORLU"
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(rx, ry, rw, rowH);

        ctx.fillStyle = '#C00000';
        const span = run.endIdx - run.startIdx + 1;
        const leaveFontSize = span === 1 ? 8.5 : 12.5;
        ctx.font = `700 ${leaveFontSize}px ${fontFamily}`;
        ctx.textAlign = 'center';
        ctx.fillText(fitText(ctx, run.label, rw - 4), rx + rw / 2, ry + rowH / 2 + 0.5);
        continue;
      }

      if (!isSecurityTemplate && !isTechnicalTemplate && (run.kind === 'leave-purple' || run.kind === 'leave-navy')) {
        ctx.fillStyle = run.kind === 'leave-navy' ? '#002060' : '#7030A0';
        ctx.fillRect(rx, ry, rw, rowH);

        ctx.fillStyle = '#FFFFFF';
        const span = run.endIdx - run.startIdx + 1;
        const leaveFontSize = span === 1 ? 8 : 10.5;
        ctx.font = `700 ${leaveFontSize}px ${fontFamily}`;
        ctx.textAlign = 'center';
        ctx.fillText(fitText(ctx, run.label, rw - 4), rx + rw / 2, ry + rowH / 2 + 0.5);
        continue;
      }

      const cell = run.cell;
      let bg = '#FFFFFF';
      let fg = '#000000';
      let font = isTechnicalTemplate
        ? `${cell.boldText ? '700' : '500'} 13px ${fontFamily}`
        : `${isSecurityTemplate ? '600 11.5px' : '500 11px'} ${fontFamily}`;
      let displayCode = cell.code;

      if (isTechnicalTemplate && (cell.isOfficialHoliday || cell.code === 'RT')) {
        // Official holiday on Technical weekday staff: pure white with bold red RT
        bg = '#FFFFFF';
        fg = '#C00000';
        font = `700 12.5px ${fontFamily}`;
        displayCode = 'RT';
      } else if (isSecurityTemplate && cell.variant === 'leave') {
        // Security official annual leave cell: vibrant Sky Blue (#00B0F0) with crisp Y.İZİN
        bg = '#00B0F0';
        fg = '#002060';
        font = `700 9.5px ${fontFamily}`;
        const upperCode = (cell.code || '').trim().toLocaleUpperCase('tr-TR');
        if (upperCode.includes('RAPOR') || upperCode === 'RPR') {
          displayCode = 'RAPOR';
        } else if (upperCode.includes('İDAR') || upperCode.includes('IDAR')) {
          displayCode = 'İDARİ';
        } else if (upperCode.includes('ÜCR') || upperCode.includes('UCR')) {
          displayCode = 'ÜCR.İZ';
        } else {
          displayCode = 'Y.İZİN';
        }
      } else if (cell.variant === 'note' || cell.variant === 'swap-out') {
        // Official golden-amber standby highlight (#F4B400 in security, #FFC000 in standard & technical)
        bg = isSecurityTemplate ? '#F4B400' : '#FFC000';
        fg = '#000000';
        font = `700 ${isTechnicalTemplate ? '12.5px' : '11px'} ${fontFamily}`;
      } else if (cell.variant === 'swap-in') {
        bg = '#BAE6FD';
        fg = '#000000';
        font = `700 ${isTechnicalTemplate ? '12.5px' : '11px'} ${fontFamily}`;
      } else if (cell.variant === 'extra') {
        bg = '#BBF7D0';
        fg = '#000000';
        font = `700 ${isTechnicalTemplate ? '12.5px' : '11px'} ${fontFamily}`;
      } else if (cell.variant === 'shift24') {
        bg = '#FED7AA';
        fg = '#000000';
        font = `700 ${isTechnicalTemplate ? '12.5px' : '11px'} ${fontFamily}`;
      } else if (cell.variant === 'cleared') {
        bg = '#FFFFFF';
        fg = '#64748B';
      }

      if (cell.customBg) {
        const lowerCustom = cell.customBg.toLowerCase();
        if (
          lowerCustom === '#fef9c3' ||
          lowerCustom === '#ffedd5' ||
          lowerCustom === '#ffc000' ||
          lowerCustom === '#f4b400'
        ) {
          bg = isSecurityTemplate ? '#F4B400' : '#FFC000';
        } else if (isSecurityTemplate && (lowerCustom === '#dbeafe' || lowerCustom === '#00b0f0')) {
          bg = '#00B0F0';
        } else {
          bg = cell.customBg;
        }
        fg = '#000000';
      }

      ctx.fillStyle = bg;
      ctx.fillRect(rx, ry, rw, rowH);

      if (displayCode) {
        ctx.fillStyle = fg;
        ctx.font = font;
        ctx.textAlign = 'center';
        ctx.fillText(fitText(ctx, displayCode, rw - 3), rx + rw / 2, ry + rowH / 2 + 0.5);
      }
    }

    if (showTotalsColumn && getRowTotals) {
      const tx = daysStartX + dayAreaW;
      const tot = getRowTotals(row);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(tx, ry, totalColW, rowH);
      ctx.fillStyle = '#000000';
      ctx.font = `700 10px ${fontFamily}`;
      ctx.textAlign = 'center';
      ctx.fillText(`${tot.shifts}g / ${tot.hours}s`, tx + totalColW / 2, ry + rowH / 2 + 0.5);
    }
  });

  // 5. Crisp Pure Black Grid Borders (Exact Excel-to-PDF Official Weight Hierarchy)
  ctx.strokeStyle = '#000000';
  ctx.lineWidth = 1;

  // Horizontal line between day numbers and weekday names
  ctx.beginPath();
  ctx.moveTo(daysStartX, tableY + numHeaderH + 0.5);
  ctx.lineTo(daysStartX + dayAreaW, tableY + numHeaderH + 0.5);
  ctx.stroke();

  // Vertical line between SIRA NO and PERSONEL ADI SOYADI
  ctx.beginPath();
  ctx.moveTo(tableX + siraColW + 0.5, tableY);
  ctx.lineTo(tableX + siraColW + 0.5, tableY + tableH);
  ctx.stroke();

  // Vertical line between PERSONEL ADI SOYADI and Day 1
  ctx.beginPath();
  ctx.moveTo(daysStartX + 0.5, tableY);
  ctx.lineTo(daysStartX + 0.5, tableY + tableH);
  ctx.stroke();

  // Vertical day borders in the HEADER (always continuous)
  for (let dIdx = 1; dIdx <= days.length; dIdx++) {
    const vx = Math.round(daysStartX + dIdx * dayColW) + 0.5;
    ctx.beginPath();
    ctx.moveTo(vx, tableY);
    ctx.lineTo(vx, tableY + tableHeaderH);
    ctx.stroke();
  }

  // Vertical day borders in the BODY (skipping internal borders of merged leave spans in standard & technical modes)
  rows.forEach((_, rIdx) => {
    const ry = tableY + tableHeaderH + rIdx * rowH;
    const runs = rowRunsCache[rIdx] || [];
    for (const run of runs) {
      if (run.endIdx < days.length - 1) {
        const vx = Math.round(daysStartX + (run.endIdx + 1) * dayColW) + 0.5;
        ctx.beginPath();
        ctx.moveTo(vx, ry);
        ctx.lineTo(vx, ry + rowH);
        ctx.stroke();
      }
    }
  });

  if (showTotalsColumn) {
    const tx = Math.round(daysStartX + dayAreaW) + 0.5;
    ctx.beginPath();
    ctx.moveTo(tx, tableY);
    ctx.lineTo(tx, tableY + tableH);
    ctx.stroke();
  }

  // Horizontal row lines
  rows.forEach((row, rIdx) => {
    const by = tableY + tableHeaderH + (rIdx + 1) * rowH;
    const isTechSectionBreak =
      isTechnicalTemplate &&
      rows.length > 5 &&
      (row.groupIdx ?? 0) < 5 &&
      (rows[rIdx + 1]?.groupIdx ?? 0) >= 5;
    const isGroupEnd = !isSecurityTemplate && !isTechnicalTemplate && row.isLastInGroup;
    ctx.beginPath();
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = isGroupEnd ? 2.2 : isTechSectionBreak ? 1.8 : 1;
    ctx.moveTo(tableX, isGroupEnd || isTechSectionBreak ? by : Math.round(by) + 0.5);
    ctx.lineTo(tableX + tableW, isGroupEnd || isTechSectionBreak ? by : Math.round(by) + 0.5);
    ctx.stroke();
  });

  // Thick horizontal divider beneath table header
  ctx.strokeStyle = '#000000';
  ctx.lineWidth = isTechnicalTemplate ? 2 : 2.4;
  ctx.beginPath();
  ctx.moveTo(tableX, tableY + tableHeaderH);
  ctx.lineTo(tableX + tableW, tableY + tableHeaderH);
  ctx.stroke();

  // Thick outer frame around entire table
  ctx.lineWidth = isTechnicalTemplate ? 2 : 2.4;
  ctx.strokeRect(tableX, tableY, tableW, tableH);

  // 6. Below-Table Section
  let cursorY = tableY + tableH + (isTechnicalTemplate ? 26 : isSecurityTemplate ? 18 : 2);

  if (isTechnicalTemplate) {
    // 3 Framed Red-Bold Hours Boxes Centered Below the Table:
    // [ M: 08:30-17:30 ]   [ S: 09:00-19:00 ]   [ A: 19:00-09:00 ]
    const boxes = [mesaiHoursLabel, morningHoursLabel, nightHoursLabel].filter(Boolean);
    const boxW = 216;
    const boxH = 34;
    const boxGap = 36;
    const totalBoxesW = boxes.length * boxW + Math.max(0, boxes.length - 1) * boxGap;
    const startBoxesX = tableX + (tableW - totalBoxesW) / 2;

    boxes.forEach((label, idx) => {
      const bx = startBoxesX + idx * (boxW + boxGap);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(bx, cursorY, boxW, boxH);
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = 1.25;
      ctx.strokeRect(bx, cursorY, boxW, boxH);

      ctx.fillStyle = '#C00000';
      ctx.font = `700 13.5px ${fontFamily}`;
      ctx.textAlign = 'center';
      ctx.fillText(fitText(ctx, label, boxW - 12), bx + boxW / 2, cursorY + boxH / 2 + 0.5);
    });

    cursorY += boxH + 26;

    // 5 Footnote Lines (*, **, ***, yellow swatch, red RT)
    if (showLegend) {
      let starCount = 0;
      measuredLegendRows.forEach((item, idx) => {
        const rowCenterY = cursorY + item.padV + legendLineH * 0.5;
        const markerRightX = daysStartX - 16;

        if (item.bg && item.bg.toUpperCase() === 'RT') {
          ctx.fillStyle = '#C00000';
          ctx.font = `700 13px ${fontFamily}`;
          ctx.textAlign = 'right';
          ctx.fillText('RT', markerRightX, rowCenterY);
        } else if (item.bg && item.bg.startsWith('#')) {
          const swW = 36;
          const swH = 18;
          const swX = markerRightX - swW;
          const swY = rowCenterY - swH / 2;
          ctx.fillStyle = item.bg;
          ctx.fillRect(swX, swY, swW, swH);
          ctx.strokeStyle = '#000000';
          ctx.lineWidth = 1;
          ctx.strokeRect(swX, swY, swW, swH);
        } else {
          starCount += 1;
          const stars = '*'.repeat(Math.min(starCount, 3));
          ctx.fillStyle = '#000000';
          ctx.font = `700 13.5px ${fontFamily}`;
          ctx.textAlign = 'right';
          ctx.fillText(stars, markerRightX, rowCenterY + 1);
        }

        ctx.fillStyle = '#000000';
        ctx.font = `600 ${legendFontSize}px ${fontFamily}`;
        ctx.textAlign = 'left';
        item.lines.forEach((line, lIdx) => {
          const ly = cursorY + item.padV + lIdx * legendLineH + legendLineH * 0.5;
          ctx.fillText(fitText(ctx, line, legendBarW - 12), daysStartX + 4, ly);
        });

        cursorY += item.h + (idx < measuredLegendRows.length - 1 ? legendRowGap : 0);
      });
    }
  } else if (showLegend) {
    measuredLegendRows.forEach((item, idx) => {
      if (item.bg) {
        ctx.fillStyle = item.bg;
        ctx.fillRect(daysStartX, cursorY, legendBarW, item.h);
      }

      // Asterisk bullet just to the left of the day-1 column edge
      ctx.fillStyle = '#000000';
      ctx.font = `700 13px ${fontFamily}`;
      ctx.textAlign = 'center';
      ctx.fillText('*', daysStartX - 18, cursorY + item.padV + legendLineH * 0.55);

      // Legend text lines in crisp bold black
      ctx.fillStyle = '#000000';
      ctx.font = `700 ${legendFontSize}px ${fontFamily}`;
      ctx.textAlign = 'left';
      item.lines.forEach((line, lIdx) => {
        const ly = cursorY + item.padV + lIdx * legendLineH + legendLineH * 0.5;
        ctx.fillText(fitText(ctx, line, legendBarW - 12), daysStartX + 6, ly);
      });

      cursorY += item.h + (idx < measuredLegendRows.length - 1 ? legendRowGap : 0);
    });
  }

  // 7. Official Bottom Signature Block
  if (isTechnicalTemplate) {
    // 3-Column Technical Signature Block: Hazırlayan (Left) · Kontrol Eden (Center) · Onaylayan (Right)
    const sigTopY = Math.max(cursorY + 34, pageH - signatureBlockH - marginBottom + 8);
    const col1X = tableX + tableW * 0.17;
    const col2X = tableX + tableW * 0.5;
    const col3X = tableX + tableW * 0.83;
    const sigColMaxW = Math.floor(tableW * 0.3);

    const drawTechnicalSigCol = (
      cx: number,
      heading: string,
      dateText: string,
      nameText: string,
      titleLines: string[]
    ) => {
      ctx.fillStyle = '#000000';
      ctx.textAlign = 'center';
      ctx.font = `700 14px ${fontFamily}`;
      if (heading) {
        drawUnderlinedCenteredText(ctx, fitText(ctx, heading, sigColMaxW), cx, sigTopY, 8, 1.2);
      }

      const bottomStart = sigTopY + 84;
      ctx.font = `700 13.5px ${fontFamily}`;
      if (dateText) {
        ctx.fillText(fitText(ctx, dateText, sigColMaxW), cx, bottomStart - 20);
      }
      ctx.fillText(fitText(ctx, nameText, sigColMaxW), cx, bottomStart);
      ctx.font = `600 13px ${fontFamily}`;
      titleLines.forEach((line, idx) => {
        ctx.fillText(fitText(ctx, line, sigColMaxW), cx, bottomStart + 20 + idx * 18);
      });
    };

    drawTechnicalSigCol(col1X, preparerHeading, preparerDate, preparerName, preparerTitleLines);
    drawTechnicalSigCol(col2X, reviewerHeading, reviewerDate, reviewerName, reviewerTitleLines);
    drawTechnicalSigCol(col3X, approverHeading, approverDate, approverName, approverTitleLines);
  } else if (isSecurityTemplate) {
    // 3-Column Official Security Signature Block: ONAYLAYAN (Left) · KONTROL EDEN (Center) · HAZIRLAYAN (Right)
    const sigTopY = Math.max(cursorY + 30, pageH - signatureBlockH - marginBottom + 8);
    const col1X = tableX + tableW * 0.16;
    const col2X = tableX + tableW * 0.5;
    const col3X = tableX + tableW * 0.84;
    const sigColMaxW = Math.floor(tableW * 0.3);

    const drawSignatureCol = (
      cx: number,
      heading: string,
      dateText: string,
      nameText: string,
      titleLines: string[],
      headingOffsetY = 0
    ) => {
      ctx.fillStyle = '#000000';
      ctx.textAlign = 'center';
      ctx.font = `700 13.5px ${fontFamily}`;
      if (heading) {
        ctx.fillText(fitText(ctx, heading, sigColMaxW), cx, sigTopY + headingOffsetY);
      }
      const bottomStart = sigTopY + 88 + headingOffsetY;
      ctx.font = `700 13px ${fontFamily}`;
      if (dateText) {
        ctx.fillText(fitText(ctx, dateText, sigColMaxW), cx, bottomStart);
      }
      ctx.fillText(fitText(ctx, nameText, sigColMaxW), cx, bottomStart + 20);
      titleLines.forEach((line, idx) => {
        ctx.fillText(fitText(ctx, line, sigColMaxW), cx, bottomStart + 40 + idx * 18);
      });
    };

    drawSignatureCol(col1X, approverHeading, approverDate, approverName, approverTitleLines, 0);
    drawSignatureCol(col2X, reviewerHeading, reviewerDate, reviewerName, reviewerTitleLines, 6);
    drawSignatureCol(col3X, preparerHeading, preparerDate, preparerName, preparerTitleLines, 12);
  } else {
    // Standard 2-Column Signature Block (HAZIRLAYAN on Left, ONAYLAYAN on Right)
    const sigTopY = Math.max(cursorY + 24, pageH - signatureBlockH - marginBottom + 8);
    const leftSigX = tableX + siraColW + nameColW * 0.72;
    const rightSigX = daysStartX + legendBarW * 0.68;
    const sigColMaxW = Math.floor(tableW * 0.42);

    ctx.fillStyle = '#000000';
    ctx.textAlign = 'center';

    // Left: HAZIRLAYAN
    ctx.font = `700 13px ${fontFamily}`;
    if (preparerHeading) {
      ctx.fillText(fitText(ctx, preparerHeading, sigColMaxW), leftSigX, sigTopY + 6);
    }

    const leftBottomStart = sigTopY + 86;
    ctx.font = `700 12.5px ${fontFamily}`;
    if (preparerDate) {
      ctx.fillText(fitText(ctx, preparerDate, sigColMaxW), leftSigX, leftBottomStart);
    }
    ctx.fillText(fitText(ctx, preparerName, sigColMaxW), leftSigX, leftBottomStart + 18);
    preparerTitleLines.forEach((line, idx) => {
      ctx.fillText(fitText(ctx, line, sigColMaxW), leftSigX, leftBottomStart + 36 + idx * 17);
    });

    // Right: ONAYLAYAN
    ctx.font = `700 13px ${fontFamily}`;
    if (approverHeading) {
      ctx.fillText(fitText(ctx, approverHeading, sigColMaxW), rightSigX, sigTopY);
    }

    const rightBottomStart = sigTopY + 80;
    ctx.font = `700 12.5px ${fontFamily}`;
    if (approverDate) {
      ctx.fillText(fitText(ctx, approverDate, sigColMaxW), rightSigX, rightBottomStart);
    }
    ctx.fillText(fitText(ctx, approverName, sigColMaxW), rightSigX, rightBottomStart + 18);
    approverTitleLines.forEach((line, idx) => {
      ctx.fillText(fitText(ctx, line, sigColMaxW), rightSigX, rightBottomStart + 36 + idx * 17);
    });
  }

  return canvas;
}

/**
 * Ensures the official Valilik logo asset is preloaded before rendering the canvas.
 */
export async function renderRosterToCanvasAsync(
  params: RenderRosterCanvasParams
): Promise<HTMLCanvasElement> {
  await preloadOfficialExportLogos();
  return renderRosterToCanvas(params);
}

/**
 * Wraps the rendered high-resolution roster canvas into a single-page standards-compliant
 * A4 Landscape PDF (841.89 x 595.28 pt) with zero external library dependencies.
 */
export function canvasToA4LandscapePdfBlob(canvas: HTMLCanvasElement): Blob {
  const dataUrl = canvas.toDataURL('image/jpeg', 0.96);
  const base64 = dataUrl.split(',')[1] || '';
  const binaryStr = atob(base64);
  const jpegBytes = new Uint8Array(binaryStr.length);
  for (let i = 0; i < binaryStr.length; i++) {
    jpegBytes[i] = binaryStr.charCodeAt(i);
  }

  const pageW = 841.89; // A4 Landscape width in points (297mm)
  const pageH = 595.28; // A4 Landscape height in points (210mm)

  const imgW = canvas.width;
  const imgH = canvas.height;
  const imgAspect = imgW / Math.max(1, imgH);
  const pageAspect = pageW / pageH;

  let drawW = pageW;
  let drawH = pageH;
  let offsetX = 0;
  let offsetY = 0;

  if (imgAspect > pageAspect) {
    drawW = pageW;
    drawH = pageW / imgAspect;
    offsetY = (pageH - drawH) / 2;
  } else {
    drawH = pageH;
    drawW = pageH * imgAspect;
    offsetX = (pageW - drawW) / 2;
  }

  const enc = new TextEncoder();
  const chunks: Uint8Array[] = [];
  let byteOffset = 0;

  const pushStr = (s: string) => {
    const b = enc.encode(s);
    chunks.push(b);
    byteOffset += b.length;
  };
  const pushBytes = (b: Uint8Array) => {
    chunks.push(b);
    byteOffset += b.length;
  };

  pushStr('%PDF-1.4\n%\xFF\xFF\xFF\xFF\n');

  const offsets: number[] = [0]; // index 0 unused

  // Object 1: Catalog
  offsets.push(byteOffset);
  pushStr('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

  // Object 2: Pages
  offsets.push(byteOffset);
  pushStr('2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n');

  // Object 3: Page (A4 Landscape)
  offsets.push(byteOffset);
  pushStr(
    `3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW.toFixed(2)} ${pageH.toFixed(
      2
    )}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>\nendobj\n`
  );

  // Object 4: JPEG Image XObject
  offsets.push(byteOffset);
  pushStr(
    `4 0 obj\n<< /Type /XObject /Subtype /Image /Width ${imgW} /Height ${imgH} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBytes.length} >>\nstream\n`
  );
  pushBytes(jpegBytes);
  pushStr('\nendstream\nendobj\n');

  // Object 5: Page Content Stream
  const contentStream = `q\n${drawW.toFixed(2)} 0 0 ${drawH.toFixed(2)} ${offsetX.toFixed(
    2
  )} ${offsetY.toFixed(2)} cm\n/Im0 Do\nQ\n`;
  const contentBytes = enc.encode(contentStream);
  offsets.push(byteOffset);
  pushStr(`5 0 obj\n<< /Length ${contentBytes.length} >>\nstream\n`);
  pushBytes(contentBytes);
  pushStr('endstream\nendobj\n');

  // Cross-reference table
  const xrefStart = byteOffset;
  pushStr(`xref\n0 ${offsets.length}\n`);
  pushStr('0000000000 65535 f \n');
  for (let i = 1; i < offsets.length; i++) {
    pushStr(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
  }

  pushStr(
    `trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF`
  );

  return new Blob(chunks as BlobPart[], { type: 'application/pdf' });
}
