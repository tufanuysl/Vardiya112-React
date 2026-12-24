export interface ToastMessage {
  id: string;
  title: string;
  message: string;
  /** 'inbox' ve 'rejected': bildirim kutusuna düşen haber. 'custom': az önce yapılan işin sonucu. */
  type: 'day-start' | 'night-start' | 'shift-end' | 'custom' | 'test' | 'inbox' | 'rejected';
}

export type ToastTone = 'ok' | 'error' | 'plain';

const FAILED = [
  /m[ae]d[ıi]$/, // "kaydedilemedi", "bulunamadı", "seçilmedi"
  /hata|başarısız|geçersiz|engel|desteklenmiyor|eşleşmiyor|kapalı$|sona erdi$/,
  /gerekli$|gerekiyor$|zorunlu$|kısıtı$|sınırı$|dışında$|uyarısı$|(?:^|\s)yetkin yok$|en fazla/,
  /başka bir hesaba bağlı$/,
];
const DONE = /(?:[dt][ıiuü]n?|hazır|güncel|panelindesin)$/;

/**
 * Bütün işlem sonuçları aynı yoldan ('custom') geldiği için iyi mi kötü mü olduğu
 * başlığın sonundan anlaşılır: "Kaydedildi" oldu, "Kaydedilemedi" olmadı.
 */
export const toastTone = (title: string): ToastTone => {
  const text = title
    .replace(/\(.*?\)/g, '')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .trim()
    .toLocaleLowerCase('tr-TR');
  if (FAILED.some((rule) => rule.test(text))) return 'error';
  return DONE.test(text) ? 'ok' : 'plain';
};

/** İşlem sonucu dışındaki her şey: okunmadan üstüne başka kutu gelirse sırasını bekler. */
const isNews = (t: ToastMessage): boolean => t.type !== 'custom' && t.type !== 'test';

/** Bildirim kutusunda da duran, dokununca o kutuyu açan haber. */
export const isInboxToast = (t: ToastMessage): boolean => t.type === 'inbox' || t.type === 'rejected';

/**
 * Yapılan işin sonucu hemen görünür, bir öncekinin yerine geçer. Haberler ise birbirini
 * silmez; aynı anda iki haber gelirse ikisi de sırayla düşer.
 */
export const pushToast = (queue: ToastMessage[], next: ToastMessage): ToastMessage[] =>
  isNews(next) ? [...queue, next] : [next, ...queue.filter(isNews)];

/** Uzun yazı daha uzun durur: 3 ile 9 saniye arası. */
export const toastDuration = (t: ToastMessage): number =>
  Math.min(9000, Math.max(isNews(t) ? 6000 : 3000, 1500 + (t.title.length + t.message.length) * 50));
