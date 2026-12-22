import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type Dispatch,
  type MutableRefObject,
  type SetStateAction,
} from 'react';
import type {
  RosterMode,
  TableVisualPrefs,
  ZoomLevel,
} from '../components/roster/rosterMeta';

export const PROPORTIONAL_ZOOM_STEPS = [1, 1.12, 1.25, 1.38, 1.5] as const;
export const MIN_ZOOM_MULT = PROPORTIONAL_ZOOM_STEPS[0];
export const MAX_ZOOM_MULT = 3.5;

export function isDesktopWheelZoomDevice(desktopWorkspaceMode: boolean): boolean {
  if (desktopWorkspaceMode) return true;
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(hover: hover) and (pointer: fine)').matches;
}

export interface UseRosterViewportZoomOptions {
  zoom: ZoomLevel;
  setZoom: Dispatch<SetStateAction<ZoomLevel>>;
  minTableWidthPx: number;
  rowsLength: number;
  daysLength: number;
  rosterMode: RosterMode;
  tablePrefs: Pick<
    TableVisualPrefs,
    'rowDensity' | 'fontScale' | 'showTotalsColumn' | 'showLegend'
  >;
  isTableEditMode: boolean;
  isRowOrderMode: boolean;
  showCustomizePanel: boolean;
  showAdminLivePanel: boolean;
  externalShowLivePanel: boolean;
  desktopWorkspaceMode: boolean;
  isVisible: boolean;
  renderedBottomMode: 'bulk' | 'single' | 'idle';
  isDragSelecting: boolean;
  embeddedAsAdminHome: boolean;
  showAdminWelcome: boolean;
  isDragSelectingRef: MutableRefObject<boolean>;
  suppressNextClickRef: MutableRefObject<boolean>;
  onCancelDragSelect: () => void;
}

export function useRosterViewportZoom({
  zoom,
  setZoom,
  minTableWidthPx,
  rowsLength,
  daysLength,
  rosterMode,
  tablePrefs,
  isTableEditMode,
  isRowOrderMode,
  showCustomizePanel,
  showAdminLivePanel,
  externalShowLivePanel,
  desktopWorkspaceMode,
  isVisible,
  renderedBottomMode,
  isDragSelecting,
  embeddedAsAdminHome,
  showAdminWelcome,
  isDragSelectingRef,
  suppressNextClickRef,
  onCancelDragSelect,
}: UseRosterViewportZoomOptions) {
  const tableViewportRef = useRef<HTMLDivElement | null>(null);
  const sheetWrapperRef = useRef<HTMLDivElement | null>(null);
  const sheetContentRef = useRef<HTMLDivElement | null>(null);
  const rosterTableRef = useRef<HTMLTableElement | null>(null);
  const [viewportBox, setViewportBox] = useState<{ width: number; height: number }>({
    width: 0,
    height: 0,
  });
  const [sheetNaturalBox, setSheetNaturalBox] = useState<{ width: number; height: number }>({
    width: 0,
    height: 0,
  });
  const [pinchMultiplier, setPinchMultiplier] = useState<number>(1);
  const pinchMultiplierRef = useRef<number>(1);
  const isPinchingRef = useRef<boolean>(false);
  const pinchReleaseTimerRef = useRef<number | null>(null);
  const pinchSessionRef = useRef<{
    startDist: number;
    startMult: number;
    contentX: number;
    contentY: number;
  } | null>(null);
  const pendingScrollAdjustRef = useRef<{ scrollLeft: number; scrollTop: number } | null>(null);
  const onCancelDragSelectRef = useRef(onCancelDragSelect);
  onCancelDragSelectRef.current = onCancelDragSelect;

  // Measure viewport and untransformed table sheet dimensions so 'overview' fills width cleanly & adapts on rotation
  useLayoutEffect(() => {
    const vp = tableViewportRef.current;
    const sheet = sheetContentRef.current;
    if (!vp) return;

    let orientTimer: number | null = null;
    const measure = () => {
      // Never recalculate viewport/scale while finger is actively drag-selecting cells
      if (isDragSelectingRef.current) return;
      const cs = window.getComputedStyle(vp);
      const padX = (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0);
      const padY = (parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.paddingBottom) || 0);
      const vpW = Math.max(0, Math.floor(vp.clientWidth - padX));
      const vpH = Math.max(0, Math.floor(vp.clientHeight - padY));
      if (vpW > 0 && vpH > 0) {
        setViewportBox((prev) =>
          prev.width === vpW && prev.height === vpH ? prev : { width: vpW, height: vpH }
        );
      }
      if (sheet) {
        const natW = sheet.offsetWidth;
        const natH = sheet.offsetHeight;
        if (natW > 0 && natH > 0) {
          setSheetNaturalBox((prev) =>
            prev.width === natW && prev.height === natH ? prev : { width: natW, height: natH }
          );
        }
      }
    };

    const handleOrientationOrResize = () => {
      measure();
      if (orientTimer !== null) window.clearTimeout(orientTimer);
      orientTimer = window.setTimeout(() => {
        measure();
      }, 160);
    };

    measure();
    const ro = new ResizeObserver(() => measure());
    ro.observe(vp);
    if (sheet) ro.observe(sheet);
    window.addEventListener('orientationchange', handleOrientationOrResize);
    window.addEventListener('resize', handleOrientationOrResize);
    return () => {
      ro.disconnect();
      window.removeEventListener('orientationchange', handleOrientationOrResize);
      window.removeEventListener('resize', handleOrientationOrResize);
      if (orientTimer !== null) window.clearTimeout(orientTimer);
    };
  }, [
    zoom,
    rowsLength,
    daysLength,
    rosterMode,
    tablePrefs.rowDensity,
    tablePrefs.fontScale,
    tablePrefs.showTotalsColumn,
    tablePrefs.showLegend,
    isTableEditMode,
    isRowOrderMode,
    showCustomizePanel,
    showAdminLivePanel,
    externalShowLivePanel,
    desktopWorkspaceMode,
    isVisible,
    renderedBottomMode,
    isDragSelecting,
    embeddedAsAdminHome,
    showAdminWelcome,
    isDragSelectingRef,
  ]);

  const overviewMetrics = useMemo(() => {
    if (zoom !== 'overview' || viewportBox.width <= 0 || viewportBox.height <= 0) {
      return { scale: 1, sheetWidthPx: null as number | null };
    }
    const availW = Math.max(120, viewportBox.width - 6);
    const availH = Math.max(120, viewportBox.height - 6);
    const sheetChromeX = 24;
    const minNaturalW = minTableWidthPx + sheetChromeX;
    const natH = sheetNaturalBox.height > 0 ? sheetNaturalBox.height : 0;

    // On wide landscape viewports (tablet landscape & desktop), prioritize crisp full-width readability
    // with vertical scrolling when rows exceed a short landscape height, rather than crushing the entire
    // table horizontally into a tiny centered strip.
    const isLandscapeWide = availW >= 640 && availW > availH;
    const sheetWidthPx = availW >= minNaturalW ? Math.floor(availW) : minNaturalW;
    const scaleX = Math.min(1, availW / sheetWidthPx);
    const scaleY = natH > 0 ? Math.min(1, availH / natH) : 1;

    const rawScale = isLandscapeWide
      ? scaleY >= scaleX * 0.88
        ? Math.min(scaleX, scaleY)
        : scaleX
      : Math.min(scaleX, scaleY);

    const scale = Math.max(0.24, Math.min(1, Number(rawScale.toFixed(4))));

    return { scale, sheetWidthPx };
  }, [zoom, viewportBox.width, viewportBox.height, sheetNaturalBox.height, minTableWidthPx]);

  const overviewScale = overviewMetrics.scale;

  // Compute exact viewport-origin-aware scroll geometry so scaling anchors cleanly to focal point (viewport center by default)
  const getZoomSheetGeometry = useCallback(
    (vp: HTMLDivElement, mult: number) => {
      const cs = window.getComputedStyle(vp);
      const padL = parseFloat(cs.paddingLeft) || 0;
      const padR = parseFloat(cs.paddingRight) || 0;
      const padT = parseFloat(cs.paddingTop) || 0;
      const padB = parseFloat(cs.paddingBottom) || 0;
      const vpW = vp.clientWidth;
      const vpH = vp.clientHeight;
      const baseScale = zoom === 'overview' ? overviewScale : 1;
      const baseW =
        zoom === 'overview' && overviewMetrics.sheetWidthPx
          ? overviewMetrics.sheetWidthPx
          : sheetNaturalBox.width || sheetContentRef.current?.offsetWidth || 0;
      const baseH = sheetNaturalBox.height || sheetContentRef.current?.offsetHeight || 0;
      const effectiveScale = Math.max(0.1, baseScale * mult);
      const scaledW = Math.ceil(baseW * effectiveScale);
      const scaledH = Math.ceil(baseH * effectiveScale);
      const originX = padL + Math.max(0, (vpW - padL - padR - scaledW) / 2);
      const originY = padT + Math.max(0, (vpH - padT - padB - scaledH) / 2);
      const maxScrollX = Math.max(0, padL + scaledW + padR - vpW);
      const maxScrollY = Math.max(0, padT + scaledH + padB - vpH);
      return {
        vpW,
        vpH,
        effectiveScale,
        originX,
        originY,
        maxScrollX,
        maxScrollY,
      };
    },
    [zoom, overviewScale, overviewMetrics.sheetWidthPx, sheetNaturalBox.width, sheetNaturalBox.height]
  );

  // Keep left personnel names (GRUP, #, PERSONEL ADI SOYADI) and top day headers pinned via GPU translate3d while zoomed
  const syncPinnedTableAxes = useCallback(() => {
    const vp = tableViewportRef.current;
    const wrapper = sheetWrapperRef.current;
    const sheet = sheetContentRef.current;
    const tbl = rosterTableRef.current;
    if (!vp || !wrapper || !sheet) return;

    const isNativeSticky = zoom !== 'overview' && Math.abs(pinchMultiplierRef.current - 1) <= 0.01;
    if (isNativeSticky || !tbl) {
      sheet.style.setProperty('--roster-sticky-x', '0px');
      sheet.style.setProperty('--roster-sticky-y', '0px');
      sheet.dataset.scrolledX = vp.scrollLeft > 2 ? '1' : '0';
      return;
    }

    const baseScale = zoom === 'overview' ? overviewScale : 1;
    const scale = Math.max(0.1, baseScale * (pinchMultiplierRef.current || 1));
    const tableLeftInScroll = wrapper.offsetLeft + tbl.offsetLeft * scale;
    const tableTopInScroll = wrapper.offsetTop + tbl.offsetTop * scale;

    const hiddenLeftScreenPx = Math.max(0, vp.scrollLeft - tableLeftInScroll);
    const hiddenTopScreenPx = Math.max(0, vp.scrollTop - tableTopInScroll);

    const maxStickyX = Math.max(0, tbl.offsetWidth - 180);
    const maxStickyY = Math.max(0, tbl.offsetHeight - 90);

    const stickyX = Math.min(maxStickyX, hiddenLeftScreenPx / scale);
    const stickyY = Math.min(maxStickyY, hiddenTopScreenPx / scale);

    sheet.style.setProperty('--roster-sticky-x', `${stickyX.toFixed(2)}px`);
    sheet.style.setProperty('--roster-sticky-y', `${stickyY.toFixed(2)}px`);
    sheet.dataset.scrolledX = hiddenLeftScreenPx > 2 ? '1' : '0';
  }, [zoom, overviewScale]);

  const applyProportionalZoom = useCallback(
    (targetMult: number, focalOverride?: { x: number; y: number }) => {
      const clamped = Math.max(
        MIN_ZOOM_MULT,
        Math.min(MAX_ZOOM_MULT, Number(targetMult.toFixed(2)))
      );
      const nextMult = clamped < 1.03 ? MIN_ZOOM_MULT : clamped;
      const prevMult = pinchMultiplierRef.current || 1;
      const vp = tableViewportRef.current;

      if (zoom !== 'overview') {
        setZoom('overview');
      }

      if (vp && Math.abs(nextMult - prevMult) > 0.005) {
        if (nextMult <= 1.005) {
          pendingScrollAdjustRef.current = { scrollLeft: 0, scrollTop: 0 };
        } else {
          const prevGeo = getZoomSheetGeometry(vp, prevMult);
          const nextGeo = getZoomSheetGeometry(vp, nextMult);
          const focalX = focalOverride ? focalOverride.x : prevGeo.vpW / 2;
          const focalY = focalOverride ? focalOverride.y : prevGeo.vpH / 2;

          // Map viewport focal point into unscaled sheet coordinates, then re-project at next scale
          const sheetX = (vp.scrollLeft + focalX - prevGeo.originX) / prevGeo.effectiveScale;
          const sheetY = (vp.scrollTop + focalY - prevGeo.originY) / prevGeo.effectiveScale;

          const nextScrollLeft = Math.max(
            0,
            Math.min(nextGeo.maxScrollX, nextGeo.originX + sheetX * nextGeo.effectiveScale - focalX)
          );
          const nextScrollTop = Math.max(
            0,
            Math.min(nextGeo.maxScrollY, nextGeo.originY + sheetY * nextGeo.effectiveScale - focalY)
          );

          pendingScrollAdjustRef.current = {
            scrollLeft: nextScrollLeft,
            scrollTop: nextScrollTop,
          };
        }
      }

      pinchMultiplierRef.current = nextMult;
      setPinchMultiplier(nextMult);
    },
    [zoom, setZoom, getZoomSheetGeometry]
  );

  const cycleZoom = useCallback(
    (dir: 1 | -1) => {
      const current = zoom === 'overview' ? pinchMultiplierRef.current : 1;
      const lastBaseStep = PROPORTIONAL_ZOOM_STEPS[PROPORTIONAL_ZOOM_STEPS.length - 1];
      if (dir > 0) {
        const nextBaseStep = PROPORTIONAL_ZOOM_STEPS.find((s) => s > current + 0.025);
        if (nextBaseStep !== undefined) {
          applyProportionalZoom(nextBaseStep);
        } else {
          const nextStep = Math.min(
            MAX_ZOOM_MULT,
            Math.floor((current + 0.025) / 0.25) * 0.25 + 0.25
          );
          applyProportionalZoom(Number(nextStep.toFixed(2)));
        }
      } else {
        if (current > lastBaseStep + 0.025) {
          const prevStep = Math.ceil((current - 0.025) / 0.25) * 0.25 - 0.25;
          applyProportionalZoom(Math.max(lastBaseStep, Number(prevStep.toFixed(2))));
        } else {
          const prevSteps = PROPORTIONAL_ZOOM_STEPS.filter((s) => s < current - 0.025);
          applyProportionalZoom(
            prevSteps.length > 0 ? prevSteps[prevSteps.length - 1] : MIN_ZOOM_MULT
          );
        }
      }
    },
    [zoom, applyProportionalZoom]
  );

  // Sync pinchMultiplierRef, commit viewport-centered scroll offset, and update pinned axes right after paint
  useLayoutEffect(() => {
    pinchMultiplierRef.current = pinchMultiplier;
    const pending = pendingScrollAdjustRef.current;
    const vp = tableViewportRef.current;
    if (pending && vp) {
      const liveMaxX = Math.max(0, vp.scrollWidth - vp.clientWidth);
      const liveMaxY = Math.max(0, vp.scrollHeight - vp.clientHeight);
      vp.scrollLeft = Math.max(0, Math.min(liveMaxX, pending.scrollLeft));
      vp.scrollTop = Math.max(0, Math.min(liveMaxY, pending.scrollTop));
      pendingScrollAdjustRef.current = null;
    } else if (vp && zoom === 'overview' && pinchMultiplier <= 1.01) {
      const liveMaxX = Math.max(0, vp.scrollWidth - vp.clientWidth);
      if (liveMaxX <= 2 && vp.scrollLeft !== 0) {
        vp.scrollLeft = 0;
      }
    }
    syncPinnedTableAxes();
  }, [
    zoom,
    pinchMultiplier,
    overviewScale,
    viewportBox.width,
    viewportBox.height,
    sheetNaturalBox.width,
    sheetNaturalBox.height,
    syncPinnedTableAxes,
  ]);

  // Passive scroll listener keeps pinned left personnel names & top day headers locked at 60fps with zero React re-renders
  useEffect(() => {
    const vp = tableViewportRef.current;
    if (!vp) return;
    const onScroll = () => syncPinnedTableAxes();
    vp.addEventListener('scroll', onScroll, { passive: true });
    syncPinnedTableAxes();
    return () => vp.removeEventListener('scroll', onScroll);
  }, [syncPinnedTableAxes, showAdminWelcome]);

  // Native two-finger pinch-to-zoom & Ctrl/trackpad wheel zoom (unrestricted upper zoom with viewport-anchored math)
  useEffect(() => {
    const vp = tableViewportRef.current;
    if (!vp) return;

    const handleTouchStart = (e: TouchEvent) => {
      if (e.touches.length < 2) return;

      // Immediately cancel any single-finger press-and-hold bulk selection so pinch never conflicts
      onCancelDragSelectRef.current();
      if (pinchReleaseTimerRef.current !== null) {
        window.clearTimeout(pinchReleaseTimerRef.current);
        pinchReleaseTimerRef.current = null;
      }

      isPinchingRef.current = true;
      suppressNextClickRef.current = true;

      const t1 = e.touches[0];
      const t2 = e.touches[1];
      const startDist = Math.max(12, Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY));
      const startMult = pinchMultiplierRef.current;
      const rect = vp.getBoundingClientRect();
      const midX = (t1.clientX + t2.clientX) / 2 - rect.left;
      const midY = (t1.clientY + t2.clientY) / 2 - rect.top;
      const startGeo = getZoomSheetGeometry(vp, startMult);

      pinchSessionRef.current = {
        startDist,
        startMult,
        contentX: (vp.scrollLeft + midX - startGeo.originX) / startGeo.effectiveScale,
        contentY: (vp.scrollTop + midY - startGeo.originY) / startGeo.effectiveScale,
      };
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (e.touches.length !== 2 || !pinchSessionRef.current) return;
      e.preventDefault();

      const t1 = e.touches[0];
      const t2 = e.touches[1];
      const curDist = Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
      const session = pinchSessionRef.current;

      const rawMult = session.startMult * (curDist / session.startDist);
      const nextMult = Math.max(MIN_ZOOM_MULT, Math.min(MAX_ZOOM_MULT, Number(rawMult.toFixed(3))));

      const rect = vp.getBoundingClientRect();
      const midX = (t1.clientX + t2.clientX) / 2 - rect.left;
      const midY = (t1.clientY + t2.clientY) / 2 - rect.top;
      const nextGeo = getZoomSheetGeometry(vp, nextMult);

      pendingScrollAdjustRef.current = {
        scrollLeft: Math.max(
          0,
          Math.min(nextGeo.maxScrollX, nextGeo.originX + session.contentX * nextGeo.effectiveScale - midX)
        ),
        scrollTop: Math.max(
          0,
          Math.min(nextGeo.maxScrollY, nextGeo.originY + session.contentY * nextGeo.effectiveScale - midY)
        ),
      };
      pinchMultiplierRef.current = nextMult;
      setPinchMultiplier(nextMult);
    };

    const handleTouchEnd = (e: TouchEvent) => {
      if (e.touches.length < 2) {
        pinchSessionRef.current = null;
        if (isPinchingRef.current) {
          if (Math.abs(pinchMultiplierRef.current - 1) < 0.03) {
            pendingScrollAdjustRef.current = { scrollLeft: 0, scrollTop: 0 };
            pinchMultiplierRef.current = 1;
            setPinchMultiplier(1);
          }
          pinchReleaseTimerRef.current = window.setTimeout(() => {
            isPinchingRef.current = false;
            suppressNextClickRef.current = false;
            pinchReleaseTimerRef.current = null;
          }, 140);
        }
      }
    };

    const handleWheel = (e: WheelEvent) => {
      const isModifierZoom = e.ctrlKey || e.metaKey;
      const isDesktopWheelZoom = isDesktopWheelZoomDevice(desktopWorkspaceMode);

      if (!isModifierZoom) {
        if (!isDesktopWheelZoom) return;
        // Preserve Shift+Wheel for horizontal scrolling across days when zoomed
        if (e.shiftKey) return;
        // Preserve native horizontal trackpad scrolling
        if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
        if (Math.abs(e.deltaY) < 0.5) return;
        const targetEl = e.target as HTMLElement | null;
        if (targetEl && targetEl.closest('input, textarea, select')) return;
      }

      e.preventDefault();

      // Normalize wheel delta across pixel (0), line (1 - Firefox mouse), and page (2) modes
      const rawDeltaY =
        e.deltaMode === 1
          ? e.deltaY * 16
          : e.deltaMode === 2
          ? e.deltaY * 100
          : e.deltaY;
      const clampedDeltaY = Math.max(-140, Math.min(140, rawDeltaY));
      const sensitivity = isModifierZoom ? 0.004 : 0.0018;

      const prevMult = zoom === 'overview' ? pinchMultiplierRef.current : 1;
      if (zoom !== 'overview') {
        setZoom('overview');
      }

      const factor = Math.exp(-clampedDeltaY * sensitivity);
      const rawNext = prevMult * factor;
      const clamped = Math.max(MIN_ZOOM_MULT, Math.min(MAX_ZOOM_MULT, Number(rawNext.toFixed(3))));
      const nextMult = clamped < 1.025 && clampedDeltaY > 0 ? MIN_ZOOM_MULT : clamped;

      if (Math.abs(nextMult - prevMult) < 0.002 && zoom === 'overview') {
        return;
      }

      const rect = vp.getBoundingClientRect();
      const focalX = e.clientX - rect.left;
      const focalY = e.clientY - rect.top;
      const prevGeo = getZoomSheetGeometry(vp, prevMult);
      const nextGeo = getZoomSheetGeometry(vp, nextMult);
      const sheetX = (vp.scrollLeft + focalX - prevGeo.originX) / prevGeo.effectiveScale;
      const sheetY = (vp.scrollTop + focalY - prevGeo.originY) / prevGeo.effectiveScale;

      pendingScrollAdjustRef.current =
        nextMult <= 1.005
          ? { scrollLeft: 0, scrollTop: 0 }
          : {
              scrollLeft: Math.max(
                0,
                Math.min(nextGeo.maxScrollX, nextGeo.originX + sheetX * nextGeo.effectiveScale - focalX)
              ),
              scrollTop: Math.max(
                0,
                Math.min(nextGeo.maxScrollY, nextGeo.originY + sheetY * nextGeo.effectiveScale - focalY)
              ),
            };
      pinchMultiplierRef.current = nextMult;
      setPinchMultiplier(nextMult);
    };

    // Allow middle-button (mouse wheel click-and-drag) panning on desktop while zoomed in
    let middlePanSession: {
      startX: number;
      startY: number;
      startScrollLeft: number;
      startScrollTop: number;
      prevCursor: string;
    } | null = null;

    const endMiddlePan = () => {
      if (!middlePanSession) return;
      vp.style.cursor = middlePanSession.prevCursor;
      middlePanSession = null;
      window.removeEventListener('mousemove', handleMiddlePanMove);
      window.removeEventListener('mouseup', endMiddlePan);
    };

    const handleMiddlePanMove = (e: MouseEvent) => {
      if (!middlePanSession) return;
      const dx = e.clientX - middlePanSession.startX;
      const dy = e.clientY - middlePanSession.startY;
      vp.scrollLeft = middlePanSession.startScrollLeft - dx;
      vp.scrollTop = middlePanSession.startScrollTop - dy;
    };

    const handleMiddleMouseDown = (e: MouseEvent) => {
      if (e.button !== 1) return;
      if (!isDesktopWheelZoomDevice(desktopWorkspaceMode)) return;
      const isScrollable =
        vp.scrollWidth - vp.clientWidth > 4 || vp.scrollHeight - vp.clientHeight > 4;
      if (!isScrollable && pinchMultiplierRef.current <= 1.01) return;
      e.preventDefault();
      middlePanSession = {
        startX: e.clientX,
        startY: e.clientY,
        startScrollLeft: vp.scrollLeft,
        startScrollTop: vp.scrollTop,
        prevCursor: vp.style.cursor,
      };
      vp.style.cursor = 'grabbing';
      window.addEventListener('mousemove', handleMiddlePanMove);
      window.addEventListener('mouseup', endMiddlePan);
    };

    vp.addEventListener('touchstart', handleTouchStart, { passive: true });
    vp.addEventListener('touchmove', handleTouchMove, { passive: false });
    vp.addEventListener('touchend', handleTouchEnd, { passive: true });
    vp.addEventListener('touchcancel', handleTouchEnd, { passive: true });
    vp.addEventListener('wheel', handleWheel, { passive: false });
    vp.addEventListener('mousedown', handleMiddleMouseDown);

    return () => {
      endMiddlePan();
      if (pinchReleaseTimerRef.current !== null) {
        window.clearTimeout(pinchReleaseTimerRef.current);
        pinchReleaseTimerRef.current = null;
      }
      vp.removeEventListener('touchstart', handleTouchStart);
      vp.removeEventListener('touchmove', handleTouchMove);
      vp.removeEventListener('touchend', handleTouchEnd);
      vp.removeEventListener('touchcancel', handleTouchEnd);
      vp.removeEventListener('wheel', handleWheel);
      vp.removeEventListener('mousedown', handleMiddleMouseDown);
    };
  }, [zoom, setZoom, desktopWorkspaceMode, getZoomSheetGeometry, showAdminWelcome, suppressNextClickRef]);

  return {
    tableViewportRef,
    sheetWrapperRef,
    sheetContentRef,
    rosterTableRef,
    viewportBox,
    sheetNaturalBox,
    pinchMultiplier,
    setPinchMultiplier,
    pinchMultiplierRef,
    isPinchingRef,
    pinchReleaseTimerRef,
    pinchSessionRef,
    pendingScrollAdjustRef,
    overviewMetrics,
    overviewScale,
    getZoomSheetGeometry,
    syncPinnedTableAxes,
    applyProportionalZoom,
    cycleZoom,
  };
}
