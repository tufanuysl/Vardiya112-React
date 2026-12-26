import { SLIDES } from './scenes';

/**
 * Slaytlar kaydıkça sabahtan geceye dönen gök. Her katman yalnız taşınır, döner ya da saydamlaşır; telefon bunları
 * sayfayı yeniden çizmeden yapar. Kaydırmaya doğrudan bağlanabilen tarayıcıda (ScrollTimeline) kod hiç çalışmaz.
 */
const LAST = SLIDES.length - 1;

/** [slayt sırası, değer] duraklarını animasyon karelerine çevirir. */
const stops = (name: 'opacity' | 'transform', points: Array<[number, string | number]>): Keyframe[] => {
  const first = points[0];
  const last = points[points.length - 1];
  const all = [...(first[0] > 0 ? [[0, first[1]] as const] : []), ...points, ...(last[0] < LAST ? [[LAST, last[1]] as const] : [])];
  return all.map(([slide, value]) => ({ offset: slide / LAST, [name]: value }));
};
const fade = (from: number, to: number, a = 0, b = 1) => stops('opacity', [[from, a], [to, b]]);
/** Yayın ilk ve son açısı biçim dosyasındadır; bilgisayarda daha geniştir. */
const turn = (from: string, to: string) => stops('transform', [[0, `rotate(var(${from}))`], [LAST, `rotate(var(${to}))`]]);

const LAYERS: Record<string, Keyframe[]> = {
  day: fade(0, 1),
  afternoon: fade(2, 3),
  sunset: fade(3, 4),
  night: fade(4, 5),
  stars: fade(3.6, 4.8),
  sun: turn('--sun-from', '--sun-to'),
  sunlight: fade(4.1, 4.7, 1, 0),
  sunred: fade(3, 4),
  moon: turn('--moon-from', '--moon-to'),
  moonlight: fade(3.6, 4.8),
  // Türkiye ilk slaytta sağda görünür, geceye doğru ortadan geçer
  map: stops('transform', [[0, 'translateX(0)'], [LAST, 'translateX(-30.77%)']]),
  mapnight: fade(3.6, 4.8),
};

type TimelineCtor = new (options: { source: Element; axis: 'inline' }) => AnimationTimeline;

/** Katmanları kaydırmaya bağlar. Dönen işlev bağı koparır. */
export const bindSky = (root: HTMLElement, track: HTMLElement): (() => void) => {
  const Timeline = (window as unknown as { ScrollTimeline?: TimelineCtor }).ScrollTimeline;
  const timeline = Timeline && new Timeline({ source: track, axis: 'inline' });
  const moves = [...root.querySelectorAll<HTMLElement>('[data-sky]')].map((el) =>
    el.animate(LAYERS[el.dataset.sky || ''], timeline ? { timeline, fill: 'both' } : { duration: 1000, fill: 'both' })
  );
  if (timeline) return () => moves.forEach((move) => move.cancel());

  let frame = 0;
  const draw = () => {
    const room = track.scrollWidth - track.clientWidth;
    const at = room > 0 ? Math.min(1, Math.max(0, track.scrollLeft / room)) : 0;
    for (const move of moves) move.currentTime = at * 1000;
  };
  const onScroll = () => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(draw);
  };
  moves.forEach((move) => move.pause());
  draw();
  track.addEventListener('scroll', onScroll, { passive: true });
  return () => {
    cancelAnimationFrame(frame);
    track.removeEventListener('scroll', onScroll);
    moves.forEach((move) => move.cancel());
  };
};
