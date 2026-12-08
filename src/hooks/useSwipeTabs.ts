import React, { useRef, useState } from 'react';

export interface UseSwipeTabsOptions {
  activeTab: 'home' | 'calendar';
  setActiveTab: React.Dispatch<React.SetStateAction<'home' | 'calendar'>>;
  isAdminBureauMode: boolean;
  showRosterTable: boolean;
  setShowRosterTable: React.Dispatch<React.SetStateAction<boolean>>;
}

export function useSwipeTabs({
  activeTab,
  setActiveTab,
  isAdminBureauMode,
  showRosterTable,
  setShowRosterTable,
}: UseSwipeTabsOptions) {
  const swipeOffsetRef = useRef<number>(0);
  const carouselTrackRef = useRef<HTMLDivElement | null>(null);
  const swipeStartRef = useRef<{
    x: number;
    y: number;
    startTime: number;
    lastX: number;
    lastTime: number;
    velocity: number;
    width: number;
    active: boolean;
    locked: 'x' | 'y' | null;
  } | null>(null);
  const didSwipeDragRef = useRef<boolean>(false);
  const [skipSlideTransition, setSkipSlideTransition] = useState<boolean>(false);

  const switchPersonnelTab = (targetTab: 'home' | 'calendar') => {
    if (showRosterTable) {
      setSkipSlideTransition(true);
      setShowRosterTable(false);
      setActiveTab(targetTab);
      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => {
          setSkipSlideTransition(false);
        });
      });
    } else {
      setActiveTab(targetTab);
    }
  };

  const setGlobalSwipingFlag = (swiping: boolean) => {
    (window as Window & { __vardiyaSwiping?: boolean }).__vardiyaSwiping = swiping;
  };

  const finishHorizontalSwipe = () => {
    const state = swipeStartRef.current;
    if (!state || !state.active) return;
    const offset = swipeOffsetRef.current;
    const velocity = state.velocity;
    const slideWidth = Math.max(240, state.width || window.innerWidth || 360);
    const distThreshold = slideWidth * 0.18;
    let nextTab = activeTab;
    if (!isAdminBureauMode && state.locked === 'x') {
      if (
        activeTab === 'home' &&
        (offset < -distThreshold || (offset < -18 && velocity < -0.28))
      ) {
        nextTab = 'calendar';
      } else if (
        activeTab === 'calendar' &&
        (offset > distThreshold || (offset > 18 && velocity > 0.28))
      ) {
        nextTab = 'home';
      }
    }
    swipeStartRef.current = null;
    swipeOffsetRef.current = 0;
    setGlobalSwipingFlag(false);
    const track = carouselTrackRef.current;
    if (track) {
      const prefersReducedMotion =
        typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      track.style.transition = prefersReducedMotion
        ? 'none'
        : 'transform 260ms cubic-bezier(0.22, 1, 0.36, 1)';
      track.style.transform = `translate3d(${
        isAdminBureauMode || nextTab === 'home' ? '0%' : '-50%'
      }, 0, 0)`;
    }
    if (nextTab !== activeTab) {
      setActiveTab(nextTab);
    }
  };

  const swipeHandlers: React.HTMLAttributes<HTMLElement> = {
    onTouchStart: (e) => {
      if (isAdminBureauMode || e.touches.length !== 1) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest('input, select, textarea, [data-no-swipe]')) return;
      const touch = e.touches[0];
      const nowTs = performance.now();
      const slideWidth =
        carouselTrackRef.current?.parentElement?.clientWidth || window.innerWidth || 360;
      swipeOffsetRef.current = 0;
      didSwipeDragRef.current = false;
      swipeStartRef.current = {
        x: touch.clientX,
        y: touch.clientY,
        startTime: nowTs,
        lastX: touch.clientX,
        lastTime: nowTs,
        velocity: 0,
        width: slideWidth,
        active: true,
        locked: null,
      };
    },
    onTouchMove: (e) => {
      if (isAdminBureauMode) return;
      const state = swipeStartRef.current;
      if (!state || !state.active) return;
      const touch = e.touches[0];
      const dx = touch.clientX - state.x;
      const dy = touch.clientY - state.y;

      if (!state.locked) {
        if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
        state.locked = Math.abs(dx) > Math.abs(dy) * 1.08 ? 'x' : 'y';
        if (state.locked === 'x') {
          setGlobalSwipingFlag(true);
        }
      }

      if (state.locked === 'x') {
        didSwipeDragRef.current = true;
        const nowTs = performance.now();
        const dt = Math.max(1, nowTs - state.lastTime);
        const instVel = (touch.clientX - state.lastX) / dt;
        state.velocity = state.velocity * 0.45 + instVel * 0.55;
        state.lastX = touch.clientX;
        state.lastTime = nowTs;

        const effOffset =
          (activeTab === 'home' && dx > 0) || (activeTab === 'calendar' && dx < 0)
            ? dx * 0.22
            : Math.max(-state.width, Math.min(state.width, dx));
        swipeOffsetRef.current = effOffset;
        const track = carouselTrackRef.current;
        if (track) {
          const basePx = activeTab === 'home' ? 0 : -state.width;
          track.style.transition = 'none';
          track.style.transform = `translate3d(${basePx + effOffset}px, 0, 0)`;
        }
      }
    },
    onTouchEnd: finishHorizontalSwipe,
    onTouchCancel: finishHorizontalSwipe,
    onMouseDown: (e) => {
      if (isAdminBureauMode || e.button !== 0) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest('canvas, input, select, textarea, [data-no-swipe]')) return;
      const nowTs = performance.now();
      const slideWidth =
        carouselTrackRef.current?.parentElement?.clientWidth || window.innerWidth || 360;
      swipeOffsetRef.current = 0;
      swipeStartRef.current = {
        x: e.clientX,
        y: e.clientY,
        startTime: nowTs,
        lastX: e.clientX,
        lastTime: nowTs,
        velocity: 0,
        width: slideWidth,
        active: true,
        locked: null,
      };
      didSwipeDragRef.current = false;
    },
    onMouseMove: (e) => {
      if (isAdminBureauMode) return;
      const state = swipeStartRef.current;
      if (!state || !state.active) return;
      const dx = e.clientX - state.x;
      const dy = e.clientY - state.y;

      if (!state.locked) {
        if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
        state.locked = Math.abs(dx) > Math.abs(dy) * 1.08 ? 'x' : 'y';
        if (state.locked === 'x') {
          setGlobalSwipingFlag(true);
        }
      }

      if (state.locked === 'x') {
        didSwipeDragRef.current = true;
        const nowTs = performance.now();
        const dt = Math.max(1, nowTs - state.lastTime);
        const instVel = (e.clientX - state.lastX) / dt;
        state.velocity = state.velocity * 0.45 + instVel * 0.55;
        state.lastX = e.clientX;
        state.lastTime = nowTs;

        const effOffset =
          (activeTab === 'home' && dx > 0) || (activeTab === 'calendar' && dx < 0)
            ? dx * 0.22
            : Math.max(-state.width, Math.min(state.width, dx));
        swipeOffsetRef.current = effOffset;
        const track = carouselTrackRef.current;
        if (track) {
          const basePx = activeTab === 'home' ? 0 : -state.width;
          track.style.transition = 'none';
          track.style.transform = `translate3d(${basePx + effOffset}px, 0, 0)`;
        }
      }
    },
    onMouseUp: finishHorizontalSwipe,
    onMouseLeave: finishHorizontalSwipe,
    onClickCapture: (e) => {
      if (didSwipeDragRef.current) {
        e.stopPropagation();
        e.preventDefault();
        didSwipeDragRef.current = false;
      }
    },
  };

  return {
    carouselTrackRef,
    skipSlideTransition,
    switchPersonnelTab,
    swipeHandlers,
  };
}
