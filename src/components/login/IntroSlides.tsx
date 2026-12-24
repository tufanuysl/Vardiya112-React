import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { LOGO_MARK } from '../../boot/logoMark';
import { SLIDES } from './scenes';
import './intro.css';

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Girişte uygulamayı anlatan slaytlar. Kaydırdıkça gök sabahtan geceye döner.
 * Kendiliğinden bir tur atar; kişi dokununca durur ve yönetim ona geçer.
 */
export const IntroSlides: React.FC<{
  /** Giriş penceresi slaytların üstünde açık */
  covered: boolean;
  actions: React.ReactNode;
  topRight: React.ReactNode;
  /** Slaytların üstünde açılan giriş penceresi (telefon) */
  children?: React.ReactNode;
  className?: string;
}> = ({ covered, actions, topRight, children, className = '' }) => {
  const root = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const frame = useRef(0);
  const [index, setIndex] = useState(0);
  const [seen, setSeen] = useState(() => new Set([0]));
  const [auto, setAuto] = useState(() => !reducedMotion());

  useLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    const measure = () => {
      el.style.setProperty('--w', `${el.clientWidth}px`);
      el.style.setProperty('--h', `${el.clientHeight}px`);
    };
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    return () => {
      watch.disconnect();
      cancelAnimationFrame(frame.current);
    };
  }, []);

  const go = (to: number) =>
    track.current?.scrollTo({ left: to * track.current.clientWidth, behavior: reducedMotion() ? 'auto' : 'smooth' });

  const onScroll = () => {
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      const el = track.current;
      if (!el || !el.clientWidth) return;
      const at = el.scrollLeft / el.clientWidth;
      root.current?.style.setProperty('--p', at.toFixed(3));
      setIndex(Math.round(at));
    });
  };

  useEffect(() => {
    setSeen((prev) => (prev.has(index) ? prev : new Set(prev).add(index)));
  }, [index]);

  const stop = () => setAuto(false);
  const filled = () => {
    if (index < SLIDES.length - 1) go(index + 1);
    else {
      setAuto(false);
      go(0);
    }
  };

  return (
    <div ref={root} className={`gx ${covered ? 'gx-open gx-hold' : ''} ${className}`}>
      <div className="gx-back" aria-hidden="true">
        <div className="gx-sky gx-sky-0" />
        <div className="gx-sky gx-sky-1" />
        <div className="gx-sky gx-sky-2" />
        <div className="gx-sky gx-sky-3" />
        <div className="gx-sky gx-sky-4" />
        <div className="gx-stars" />
        <div className="gx-arm gx-sun">
          <span />
        </div>
        <div className="gx-arm gx-moon">
          <span />
        </div>
        <div className="gx-earth">
          <div className="gx-map" />
          <div className="gx-map gx-map-night" />
          <div className="gx-rim" />
        </div>
        <div className="gx-ground" />
      </div>

      <div
        ref={track}
        className="gx-track"
        role="region"
        aria-label="Uygulamada neler var"
        tabIndex={covered ? -1 : 0}
        onScroll={onScroll}
        onPointerDown={stop}
        onWheel={stop}
        onKeyDown={stop}
      >
        {SLIDES.map(({ title, text, Scene }, i) => (
          <section key={title} className="gx-slide" aria-label={`${i + 1} / ${SLIDES.length}`}>
            <div aria-hidden="true" className={`gx-scene ${i === 0 ? 'gx-first gx-in' : ''} ${seen.has(i) ? 'gx-seen' : ''}`}>
              <Scene />
            </div>
            <div className={`gx-text ${i === 0 ? 'gx-in' : ''}`}>
              <h2 className="text-[27px] lg:text-[32px] leading-[1.15] font-extrabold tracking-[-0.025em] text-ya-ink text-balance">{title}</h2>
              <p className="pt-2 text-base lg:text-lg leading-[1.45] text-ya-sub text-pretty">{text}</p>
            </div>
          </section>
        ))}
      </div>

      <div className="gx-logo" dangerouslySetInnerHTML={{ __html: LOGO_MARK }} />
      <div className="absolute z-[5] right-2.5 lg:right-5 top-[calc(env(safe-area-inset-top,0px)+10px)] lg:top-5">{topRight}</div>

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
