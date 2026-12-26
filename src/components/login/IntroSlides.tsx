import React, { memo, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { LOGO_MARK } from '../../boot/logoMark';
import { SLIDES } from './scenes';
import { bindSky } from './sky';
import dayStrip from './day-strip.webp?inline';
import nightStrip from './night-strip.webp?inline';
import moon from './moon.webp?inline';
import './intro.css';

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
/** Bu yükseklikte slayta yer yoktur: klavye açıktır ya da telefon yan çevrilmiştir. Giriş penceresi ekranı kaplar. */
const TIGHT = 600;

/** Gök, güneş, ay ve dünya. Hareketleri sky.ts verir. */
const Sky = memo(() => (
  <div className="gx-back" aria-hidden="true">
    <div className="gx-sky gx-dawn" />
    <div className="gx-sky gx-day" data-sky="day" />
    <div className="gx-sky gx-afternoon" data-sky="afternoon" />
    <div className="gx-sky gx-sunset" data-sky="sunset" />
    <div className="gx-sky gx-night" data-sky="night" />
    <div className="gx-stars" data-sky="stars" />
    <div className="gx-arm" data-sky="sun">
      <div className="gx-sun" data-sky="sunlight">
        <div className="gx-sunred" data-sky="sunred" />
      </div>
    </div>
    <div className="gx-arm" data-sky="moon">
      <div className="gx-moon" data-sky="moonlight" style={{ backgroundImage: `url(${moon})` }} />
    </div>
    <div className="gx-earth">
      <div className="gx-map" data-sky="map">
        <img src={dayStrip} alt="" draggable={false} />
        <img src={nightStrip} alt="" draggable={false} data-sky="mapnight" />
      </div>
      <div className="gx-rim" />
    </div>
    <div className="gx-ground" />
  </div>
));
Sky.displayName = 'Sky';

const Slides = memo<{ seen: number }>(({ seen }) => (
  <>
    {SLIDES.map(({ title, text, Scene }, i) => (
      <section key={title} className="gx-slide" aria-label={`${i + 1} / ${SLIDES.length}`}>
        <div aria-hidden="true" className={`gx-scene ${i === 0 ? 'gx-first gx-in' : ''} ${i <= seen ? 'gx-seen' : ''}`}>
          <Scene />
        </div>
        <div className={`gx-text ${i === 0 ? 'gx-in' : ''}`}>
          <h2 className="text-[27px] lg:text-[32px] leading-[1.15] font-extrabold tracking-[-0.025em] text-ya-ink text-balance">{title}</h2>
          <p className="pt-2 text-base lg:text-lg leading-[1.45] text-ya-sub text-pretty">{text}</p>
        </div>
      </section>
    ))}
  </>
));
Slides.displayName = 'Slides';

/**
 * Girişte uygulamayı anlatan slaytlar. Kaydırdıkça gök sabahtan geceye döner.
 * Kendiliğinden bir tur atar; kişi dokununca durur ve yönetim ona geçer.
 */
export const IntroSlides: React.FC<{
  /** Giriş penceresi slaytların üstünde açık */
  covered: boolean;
  /** Açık pencerenin dışına, göğe dokununca */
  onLeave: () => void;
  actions: React.ReactNode;
  topRight: React.ReactNode;
  /** Slaytların üstünde açılan giriş penceresi (telefon) */
  children?: React.ReactNode;
  className?: string;
}> = ({ covered, onLeave, actions, topRight, children, className = '' }) => {
  const root = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const coveredRef = useRef(covered);
  coveredRef.current = covered;
  const [index, setIndex] = useState(0);
  const [seen, setSeen] = useState(0);
  const [auto, setAuto] = useState(() => !reducedMotion());

  useLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    let width = 0;
    const measure = () => {
      const vv = window.visualViewport;
      // Klavye sayfayı küçültmeden üstüne açılıyorsa pencere onun kadar yukarı çıkar
      const under = vv && vv.scale < 1.01 ? Math.max(0, window.innerHeight - vv.height - vv.offsetTop) : 0;
      const keyboard = under > 80 ? under : 0;
      const h = el.clientHeight;
      el.style.setProperty('--kb', `${keyboard}px`);
      el.classList.toggle('gx-tight', h - keyboard < TIGHT);
      // Klavye açılıp kapanırken arkadaki gök yerinden oynamasın
      if (coveredRef.current && el.clientWidth === width) return;
      width = el.clientWidth;
      el.style.setProperty('--w', `${width}px`);
      el.style.setProperty('--h', `${h}px`);
      el.dataset.boy = h <= 610 ? 'xs' : h <= 670 ? 's' : h <= 740 ? 'm' : 'l';
    };
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    window.visualViewport?.addEventListener('resize', measure);
    const unbind = track.current ? bindSky(el, track.current) : undefined;
    return () => {
      watch.disconnect();
      window.visualViewport?.removeEventListener('resize', measure);
      unbind?.();
    };
  }, []);

  // Hangi slaytta olduğunu tarayıcı söyler; kaydırırken sürekli hesap yapılmaz
  useEffect(() => {
    const el = track.current;
    if (!el) return;
    const watch = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const at = [...el.children].indexOf(entry.target);
          setIndex(at);
          setSeen((max) => Math.max(max, at));
        }
      },
      { root: el, threshold: 0.55 }
    );
    [...el.children].forEach((slide) => watch.observe(slide));
    return () => watch.disconnect();
  }, []);

  const go = (to: number) =>
    track.current?.scrollTo({ left: to * track.current.clientWidth, behavior: reducedMotion() ? 'auto' : 'smooth' });
  const stop = () => setAuto(false);
  const filled = () => {
    if (index < SLIDES.length - 1) go(index + 1);
    else {
      setAuto(false);
      go(0);
    }
  };

  return (
    <div ref={root} className={`gx ${covered ? 'gx-open' : ''} ${className}`}>
      <Sky />
      <div
        ref={track}
        className="gx-track"
        role="region"
        aria-label="Uygulamada neler var"
        tabIndex={covered ? -1 : 0}
        onPointerDown={stop}
        onWheel={stop}
        onKeyDown={stop}
      >
        <Slides seen={seen} />
      </div>

      {covered && <div className="absolute inset-0 z-[3]" aria-hidden="true" onClick={onLeave} />}
      <div className="gx-logo" dangerouslySetInnerHTML={{ __html: LOGO_MARK }} />
      <div className="gx-corner absolute z-[5] right-2.5 lg:right-5 top-[calc(env(safe-area-inset-top,0px)+10px)] lg:top-5">{topRight}</div>

      <div className="gx-act gx-in absolute z-[2] inset-x-0 bottom-0 px-5 pb-[calc(env(safe-area-inset-bottom,0px)+10px)] flex flex-col items-center">
        <div className="w-full max-w-[440px] flex flex-col">
          <div className="flex gap-1.5" role="group" aria-label="Slaytlar">
            {SLIDES.map(({ title }, i) => (
              <button
                key={title}
                type="button"
                aria-label={title}
                aria-current={i === index || undefined}
                onClick={() => {
                  stop();
                  go(i);
                }}
                className="flex-1 h-11 grid items-center cursor-pointer"
              >
                <span className="h-1 rounded-full bg-ya-fieldline/45 overflow-hidden">
                  {i < index && <span className="gx-fill" />}
                  {i === index && <span key={auto ? 'run' : 'full'} className={`gx-fill ${auto ? 'gx-run' : ''}`} onAnimationEnd={auto ? filled : undefined} />}
                </span>
              </button>
            ))}
          </div>
          {actions}
        </div>
      </div>
      {children}
    </div>
  );
};
