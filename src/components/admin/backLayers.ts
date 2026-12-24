import { useEffect, useRef } from 'react';

/** Açık sayfa ve pencereler. Android geri tuşu en üsttekini kapatır. */
const layers: Array<{ close: () => void }> = [];

export const closeTopBackLayer = (): boolean => {
  const top = layers[layers.length - 1];
  if (!top) return false;
  top.close();
  return true;
};

export const hasBackLayer = (): boolean => layers.length > 0;

export const useBackLayer = (active: boolean, close: () => void): void => {
  const ref = useRef(close);
  ref.current = close;
  useEffect(() => {
    if (!active) return;
    const layer = { close: () => ref.current() };
    layers.push(layer);
    return () => {
      const at = layers.indexOf(layer);
      if (at >= 0) layers.splice(at, 1);
    };
  }, [active]);
};
