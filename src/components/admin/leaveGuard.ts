/**
 * Kaydedilmemiş birim değişikliği varken başka sayfaya ya da birime geçişi durdurur.
 * Düzenleyen ekran kendini buraya yazar; menü ve birim değiştirme düğmeleri önce buraya sorar.
 */
type Guard = (proceed: () => void) => void;

let guard: Guard | null = null;

export const setLeaveGuard = (next: Guard | null): void => {
  guard = next;
};

export const requestLeave = (proceed: () => void): void => {
  if (guard) guard(proceed);
  else proceed();
};
