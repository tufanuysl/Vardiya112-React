import React, { useEffect, useId, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { AppThemeId } from '../types';
import { getThemePreset } from '../themes';
import { getProvinceByName } from '../utils/weather';

interface GlobeOtherUnitDutyRow {
  id: string;
  label: string;
  text: string;
}

interface Real3DEarthProps {
  groupName: string;
  shiftType: string;
  isNight: boolean;
  isLight: boolean;
  themeId?: AppThemeId;
  members: string;
  teknikOnDuty?: string;
  guvenlikOnDuty?: string;
  otherUnitDutyRows?: GlobeOtherUnitDutyRow[];
  remainText: string;
  progressFrac: number;
  isPaused?: boolean;
  isActive?: boolean;
  disable3DAnimation?: boolean;
  compact?: boolean;
  cityName?: string;
  topDateText?: string;
}

interface Star {
  nx: number;
  ny: number;
  radius: number;
  baseAlpha: number;
  phase: number;
  speed: number;
  color: string;
}

// Module-level cached NASA high-resolution seamless equirectangular textures
const textureLoader = new THREE.TextureLoader();
let cachedDayTexture: THREE.Texture | null = null;
let cachedNightTexture: THREE.Texture | null = null;
let cachedCloudTexture: THREE.Texture | null = null;
let cachedBumpTexture: THREE.Texture | null = null;
let cachedWaterTexture: THREE.Texture | null = null;

function configureSeamlessTexture(tex: THREE.Texture, isColorMap: boolean): THREE.Texture {
  if (isColorMap) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

function getEarthTextures() {
  if (!cachedDayTexture) {
    cachedDayTexture = configureSeamlessTexture(
      textureLoader.load('/textures/earth-day.jpg'),
      true
    );
  }
  if (!cachedNightTexture) {
    cachedNightTexture = configureSeamlessTexture(
      textureLoader.load('/textures/earth-night.jpg'),
      true
    );
  }
  if (!cachedCloudTexture) {
    cachedCloudTexture = configureSeamlessTexture(
      textureLoader.load('/textures/earth-clouds.png'),
      true
    );
  }
  if (!cachedBumpTexture) {
    cachedBumpTexture = configureSeamlessTexture(
      textureLoader.load('/textures/earth-bump.png'),
      false
    );
  }
  if (!cachedWaterTexture) {
    cachedWaterTexture = configureSeamlessTexture(
      textureLoader.load('/textures/earth-water.png'),
      false
    );
  }
  return {
    dayTexture: cachedDayTexture,
    nightTexture: cachedNightTexture,
    cloudTexture: cachedCloudTexture,
    bumpTexture: cachedBumpTexture,
    waterTexture: cachedWaterTexture,
  };
}

function disposeEarthTextures() {
  if (cachedDayTexture) {
    cachedDayTexture.dispose();
    cachedDayTexture = null;
  }
  if (cachedNightTexture) {
    cachedNightTexture.dispose();
    cachedNightTexture = null;
  }
  if (cachedCloudTexture) {
    cachedCloudTexture.dispose();
    cachedCloudTexture = null;
  }
  if (cachedBumpTexture) {
    cachedBumpTexture.dispose();
    cachedBumpTexture = null;
  }
  if (cachedWaterTexture) {
    cachedWaterTexture.dispose();
    cachedWaterTexture = null;
  }
}

let cachedMoonSprite: HTMLCanvasElement | null = null;
let moonLoadingTriggered = false;

function ensureMoonSpriteLoaded(onReady?: () => void) {
  if (cachedMoonSprite) {
    return cachedMoonSprite;
  }
  if (moonLoadingTriggered) return null;
  moonLoadingTriggered = true;

  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.onload = () => {
    const srcW = img.width || 1024;
    const srcH = img.height || 512;
    const srcCanvas = document.createElement('canvas');
    srcCanvas.width = srcW;
    srcCanvas.height = srcH;
    const srcCtx = srcCanvas.getContext('2d');
    if (!srcCtx) return;
    srcCtx.drawImage(img, 0, 0);
    const srcData = srcCtx.getImageData(0, 0, srcW, srcH).data;

    const size = 96;
    const outCanvas = document.createElement('canvas');
    outCanvas.width = size;
    outCanvas.height = size;
    const outCtx = outCanvas.getContext('2d');
    if (!outCtx) return;

    const outImg = outCtx.createImageData(size, size);
    const outData = outImg.data;
    const rMax = size / 2 - 2;

    const lx = -0.28;
    const ly = -0.22;
    const lz = 0.934;

    for (let py = 0; py < size; py++) {
      const ny = (py - size / 2) / rMax;
      for (let px = 0; px < size; px++) {
        const nx = (px - size / 2) / rMax;
        const r2 = nx * nx + ny * ny;
        if (r2 > 1) continue;

        const nz = Math.sqrt(1 - r2);
        const lon = Math.atan2(nx, nz);
        const lat = Math.asin(ny);
        const u = ((0.5 + lon / (2 * Math.PI)) % 1 + 1) % 1;
        const v = Math.max(0, Math.min(1, 0.5 + lat / Math.PI));

        const tx = Math.min(srcW - 1, Math.floor(u * srcW));
        const ty = Math.min(srcH - 1, Math.floor(v * srcH));
        const sIdx = (ty * srcW + tx) * 4;
        const texLum = srcData[sIdx] / 255;

        const ndotl = Math.max(0.15, nx * lx + ny * ly + nz * lz);
        const lommel = ndotl / (ndotl + nz * 0.55);
        const contrastLum = Math.pow(texLum, 1.15) * 1.08;
        const shade = Math.min(1, contrastLum * (0.48 + 0.72 * lommel));

        const r = Math.min(255, Math.round(shade * 255));
        const g = Math.min(255, Math.round(shade * 251));
        const b = Math.min(255, Math.round(shade * 240));

        const dist = Math.sqrt(r2);
        const edgeAlpha = dist > 0.95 ? Math.max(0, (1 - dist) / 0.05) : 1;

        const oIdx = (py * size + px) * 4;
        outData[oIdx] = r;
        outData[oIdx + 1] = g;
        outData[oIdx + 2] = b;
        outData[oIdx + 3] = Math.round(edgeAlpha * 255);
      }
    }

    outCtx.putImageData(outImg, 0, 0);
    cachedMoonSprite = outCanvas;
    if (onReady) onReady();
  };
  img.src = '/textures/moon.jpg';
  return null;
}

const UP_AXIS = new THREE.Vector3(0, 1, 0);
const _pinLocalNormal = new THREE.Vector3();
const _pinWorldPos = new THREE.Vector3();
const _pinWorldNormal = new THREE.Vector3();
const _toCamera = new THREE.Vector3();

function latLngToEarthVector3(latDeg: number, lngDeg: number, radius: number, target = new THREE.Vector3()): THREE.Vector3 {
  const phi = ((lngDeg + 180) * Math.PI) / 180;
  const theta = ((90 - latDeg) * Math.PI) / 180;
  const sinTheta = Math.sin(theta);
  target.set(
    -radius * Math.cos(phi) * sinTheta,
    radius * Math.cos(theta),
    radius * Math.sin(phi) * sinTheta
  );
  return target;
}

function createPinLabelTexture(
  labelText: string,
  maxAnisotropy: number
): { texture: THREE.CanvasTexture; aspect: number } {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  const height = 96;
  const font = '800 32px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Inter, sans-serif';

  let textWidth = 220;
  if (ctx) {
    ctx.font = font;
    textWidth = Math.ceil(ctx.measureText(labelText).width);
  }

  const paddingLeft = 44;
  const paddingRight = 24;
  const width = Math.max(200, Math.min(720, textWidth + paddingLeft + paddingRight));
  canvas.width = width;
  canvas.height = height;

  if (ctx) {
    const pillH = 66;
    const pillY = 8;
    const radius = pillH / 2;

    const traceRoundedRect = (x: number, y: number, w: number, h: number, r: number) => {
      const rr = Math.min(r, w / 2, h / 2);
      ctx.beginPath();
      ctx.moveTo(x + rr, y);
      ctx.lineTo(x + w - rr, y);
      ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
      ctx.lineTo(x + w, y + h - rr);
      ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
      ctx.lineTo(x + rr, y + h);
      ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
      ctx.lineTo(x, y + rr);
      ctx.quadraticCurveTo(x, y, x + rr, y);
      ctx.closePath();
    };

    // Soft outer drop shadow
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.72)';
    ctx.shadowBlur = 12;
    ctx.shadowOffsetY = 3;

    // Rounded capsule background
    traceRoundedRect(6, pillY, width - 12, pillH, radius);
    ctx.fillStyle = 'rgba(9, 14, 26, 0.92)';
    ctx.fill();
    ctx.restore();

    // Pointer triangle underneath pointing toward the 3D pin head
    const triX = width / 2;
    const triTop = pillY + pillH - 2;
    ctx.beginPath();
    ctx.moveTo(triX - 10, triTop);
    ctx.lineTo(triX + 10, triTop);
    ctx.lineTo(triX, triTop + 14);
    ctx.closePath();
    ctx.fillStyle = 'rgba(9, 14, 26, 0.92)';
    ctx.fill();

    // Crisp crimson/amber emergency border
    traceRoundedRect(6, pillY, width - 12, pillH, radius);
    ctx.strokeStyle = 'rgba(248, 113, 113, 0.88)';
    ctx.lineWidth = 3;
    ctx.stroke();

    // 112 red beacon dot on the left
    const dotX = 28;
    const dotY = pillY + pillH / 2;
    ctx.beginPath();
    ctx.arc(dotX, dotY, 9.5, 0, Math.PI * 2);
    ctx.fillStyle = '#ef4444';
    ctx.fill();

    ctx.beginPath();
    ctx.arc(dotX, dotY, 4, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();

    // Crisp high-contrast label text
    ctx.font = font;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffffff';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
    ctx.shadowBlur = 4;
    ctx.fillText(labelText, paddingLeft, pillY + pillH / 2 + 1);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.generateMipmaps = false;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.anisotropy = maxAnisotropy;
  texture.needsUpdate = true;

  return { texture, aspect: width / height };
}

export const Real3DEarth: React.FC<Real3DEarthProps> = ({
  groupName,
  shiftType,
  isLight,
  themeId,
  members,
  teknikOnDuty,
  guvenlikOnDuty,
  otherUnitDutyRows,
  remainText,
  progressFrac,
  isPaused = false,
  isActive = true,
  disable3DAnimation = false,
  compact = false,
  cityName,
  topDateText,
}) => {
  const topDateArcId = useId();
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const earthStageRef = useRef<HTMLDivElement | null>(null);
  const skyCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const isDraggingRef = useRef<boolean>(false);
  const prevMouseXRef = useRef<number>(0);
  const dragVelocityRef = useRef<number>(0);
  const effectivePaused = Boolean(isPaused || !isActive || disable3DAnimation);
  const isPausedRef = useRef<boolean>(effectivePaused);
  isPausedRef.current = effectivePaused;
  const syncSkyLoopRef = useRef<(() => void) | null>(null);
  const syncGlobeLoopRef = useRef<(() => void) | null>(null);
  const cityNameRef = useRef<string | undefined>(cityName);
  cityNameRef.current = cityName;
  const updateProvincePinRef = useRef<((nextCity?: string) => void) | null>(null);

  const activeThemeId: AppThemeId = themeId || (isLight ? 'light' : 'dark');
  const themePreset = getThemePreset(activeThemeId);
  const isDarkTheme = !themePreset.isLight;

  useEffect(() => {
    syncSkyLoopRef.current?.();
    syncGlobeLoopRef.current?.();
  }, [effectivePaused]);

  // ============================================================================
  // 1. THEME-SPECIFIC UPPER-SCREEN SKY CANVAS & CELESTIAL ARTIFACTS
  // ============================================================================
  useEffect(() => {
    if (compact || disable3DAnimation) return;
    const skyCanvas = skyCanvasRef.current;
    const wrapper = wrapperRef.current;
    if (!skyCanvas || !wrapper) return;
    const ctx = skyCanvas.getContext('2d');
    if (!ctx) return;

    const isLowHardware =
      typeof navigator !== 'undefined' &&
      typeof navigator.hardwareConcurrency === 'number' &&
      navigator.hardwareConcurrency <= 4;
    const reducedMotionMq =
      typeof window !== 'undefined' && typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : null;
    let prefersReducedMotion = Boolean(reducedMotionMq?.matches);
    const isLowEnd = isLowHardware || prefersReducedMotion;

    let animId: number | null = null;
    let hasDrawnInitialSky = false;
    let width = 430;
    let height = 400;
    let earthCenterY = 220;
    let timeTick = 0;

    const parentScroll = wrapper.closest('[data-home-scroll]') as HTMLElement | null;

    const updateSize = () => {
      const rect = wrapper.getBoundingClientRect();
      const rawTopGap = parentScroll
        ? rect.top - parentScroll.getBoundingClientRect().top + parentScroll.scrollTop
        : rect.top;
      const topGap = Math.max(0, Math.round(rawTopGap)) + 2;
      const bottomExtend = 21;
      const totalH = Math.max(320, Math.round(rect.height + topGap + bottomExtend));
      const totalW = Math.max(320, Math.round(rect.width));

      skyCanvas.style.top = `-${topGap}px`;
      skyCanvas.style.height = `${totalH}px`;

      width = totalW;
      height = totalH;
      earthCenterY = topGap + rect.height * 0.5;

      const maxDpr = Math.min(window.devicePixelRatio || 1, 2);
      const dpr = Math.min(maxDpr, 1.25);
      skyCanvas.width = Math.round(width * dpr);
      skyCanvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    updateSize();
    ensureMoonSpriteLoaded();

    // Theme-specific star palette
    const themeStarPalette: Record<AppThemeId, [string, string, string]> = {
      dark: ['#FFFFFF', '#E0F2FE', '#FEF3C7'],
      light: ['#FFFFFF', '#E0F2FE', '#FEF08A'],
    };
    const [c1, c2, c3] = themeStarPalette[activeThemeId] || themeStarPalette.dark;

    const starSeeds: Array<[number, number, number, number, string]> = [
      [0.08, 0.04, 1.05, 0.78, c1],
      [0.22, 0.03, 0.85, 0.62, c2],
      [0.37, 0.05, 1.30, 0.90, c1],
      [0.52, 0.03, 0.80, 0.58, c3],
      [0.67, 0.04, 1.15, 0.82, c2],
      [0.83, 0.05, 0.90, 0.65, c1],
      [0.94, 0.04, 1.10, 0.76, c1],
      [0.06, 0.13, 0.90, 0.64, c3],
      [0.16, 0.11, 1.35, 0.92, c2],
      [0.29, 0.12, 0.80, 0.56, c1],
      [0.45, 0.10, 0.95, 0.68, c1],
      [0.60, 0.11, 0.85, 0.60, c2],
      [0.74, 0.12, 1.10, 0.75, c1],
      [0.93, 0.14, 1.25, 0.86, c2],
      [0.09, 0.25, 1.15, 0.80, c1],
      [0.18, 0.29, 0.80, 0.55, c2],
      [0.06, 0.39, 0.95, 0.68, c3],
      [0.12, 0.51, 0.85, 0.60, c1],
      [0.05, 0.63, 1.30, 0.88, c2],
      [0.11, 0.75, 0.90, 0.64, c1],
      [0.06, 0.86, 1.10, 0.76, c3],
      [0.15, 0.91, 0.85, 0.60, c1],
      [0.93, 0.27, 0.90, 0.64, c1],
      [0.88, 0.38, 1.15, 0.80, c3],
      [0.94, 0.50, 1.25, 0.85, c1],
      [0.89, 0.62, 0.85, 0.58, c2],
      [0.94, 0.74, 1.05, 0.74, c1],
      [0.86, 0.85, 1.30, 0.88, c3],
      [0.93, 0.91, 0.90, 0.62, c2],
    ];

    const activeStarSeeds = isLowEnd
      ? starSeeds.filter((_, idx) => idx % 2 === 0)
      : starSeeds;

    const stars: Star[] = activeStarSeeds.map(([nx, ny, radius, baseAlpha, color], idx) => ({
      nx,
      ny,
      radius,
      baseAlpha,
      phase: idx * 1.37,
      speed: (0.009 + (idx % 5) * 0.003) * (prefersReducedMotion ? 0 : isLowHardware ? 0.45 : 1),
      color,
    }));

    const getBottomSkyFade = (y: number) => {
      const ny = y / Math.max(1, height);
      if (ny <= 0.88) return 1;
      const t = Math.max(0, 1 - (ny - 0.88) / 0.12);
      return t * t * (3 - 2 * t);
    };

    let lastSkyDrawTs = 0;

    const shouldRunSkyLoop = () =>
      !document.hidden && !isPausedRef.current && !prefersReducedMotion;

    const renderSky = (nowTs: number) => {
      animId = null;
      if (hasDrawnInitialSky && !shouldRunSkyLoop()) {
        return;
      }
      if (
        hasDrawnInitialSky &&
        (window as Window & { __vardiyaSwiping?: boolean }).__vardiyaSwiping
      ) {
        if (shouldRunSkyLoop()) {
          animId = requestAnimationFrame(renderSky);
        }
        return;
      }
      // Throttle decorative 2D sky canvas to ~22fps to keep 60fps headroom for WebGL & touch swipes
      if (hasDrawnInitialSky && lastSkyDrawTs !== 0 && nowTs - lastSkyDrawTs < 45) {
        if (shouldRunSkyLoop()) {
          animId = requestAnimationFrame(renderSky);
        }
        return;
      }
      lastSkyDrawTs = nowTs;

      timeTick += prefersReducedMotion ? 0 : isLowHardware ? 0.018 : 0.042;
      ctx.clearRect(0, 0, width, height);
      const earthCenterX = width * 0.5;
      const earthRadius = 148;

      if (isDarkTheme) {
        // Base Sky Gradient
        const nightSkyGrad = ctx.createLinearGradient(0, 0, 0, height);
        nightSkyGrad.addColorStop(0, themePreset.skyTopRgba);
        nightSkyGrad.addColorStop(0.45, themePreset.skyMidRgba);
        nightSkyGrad.addColorStop(0.85, 'rgba(12, 18, 36, 0.18)');
        nightSkyGrad.addColorStop(1, 'rgba(9, 13, 22, 0)');
        ctx.fillStyle = nightSkyGrad;
        ctx.fillRect(0, 0, width, height);

        // Zenith Glow
        const zenithGlow = ctx.createRadialGradient(
          width * 0.5,
          height * 0.12,
          10,
          width * 0.5,
          height * 0.12,
          width * 0.65
        );
        zenithGlow.addColorStop(0, themePreset.skyZenithRgba);
        zenithGlow.addColorStop(0.6, themePreset.skyMidRgba);
        zenithGlow.addColorStop(1, 'rgba(9, 13, 22, 0)');
        ctx.fillStyle = zenithGlow;
        ctx.fillRect(0, 0, width, height);

        // Seamless top edge blend into the system status bar color
        const topSeamGrad = ctx.createLinearGradient(0, 0, 0, 28);
        topSeamGrad.addColorStop(0, themePreset.homeStatusBarHex);
        topSeamGrad.addColorStop(1, 'rgba(11, 17, 42, 0)');
        ctx.fillStyle = topSeamGrad;
        ctx.fillRect(0, 0, width, 28);

        // -------------------------------------------------------------------
        // STARS AROUND AND ABOVE THE 3D GLOBE
        // -------------------------------------------------------------------
        for (let i = 0; i < stars.length; i++) {
          const s = stars[i];
          s.phase += s.speed;
          let sx = s.nx * width;
          let sy = s.ny * height;

          const dx = sx - earthCenterX;
          const dy = sy - earthCenterY;
          const dist = Math.sqrt(dx * dx + dy * dy);
          if (dist < earthRadius + 8 && dist > 0.1) {
            const push = (earthRadius + 14) / dist;
            sx = earthCenterX + dx * push;
            sy = earthCenterY + dy * push;
          }

          const topFade = sy < 24 ? Math.max(0, (sy - 6) / 18) : 1;
          const fade = getBottomSkyFade(sy) * topFade;
          if (fade <= 0.02) continue;

          const twinkle = 0.78 + 0.22 * Math.sin(s.phase);
          const alpha = s.baseAlpha * twinkle * fade;

          if (s.radius >= 1.1) {
            const starGlow = ctx.createRadialGradient(sx, sy, 0, sx, sy, s.radius * 4.2);
            starGlow.addColorStop(0, `rgba(224, 242, 254, ${alpha * 0.36})`);
            starGlow.addColorStop(1, 'rgba(224, 242, 254, 0)');
            ctx.fillStyle = starGlow;
            ctx.beginPath();
            ctx.arc(sx, sy, s.radius * 4.2, 0, Math.PI * 2);
            ctx.fill();
          }

          ctx.globalAlpha = alpha;
          ctx.fillStyle = s.color;
          ctx.beginPath();
          ctx.arc(sx, sy, s.radius, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;

        // -------------------------------------------------------------------
        // UPPER-RIGHT CELESTIAL ARTIFACT (GECE UZAY)
        // -------------------------------------------------------------------
        const moonX = width * 0.83;
        const moonY = Math.max(46, earthCenterY - 122);
        const moonR = 16;

        // Classic Realistic Lunar Moon + Shooting Star
        const lunarHalo = ctx.createRadialGradient(
          moonX,
          moonY,
          moonR * 0.7,
          moonX,
          moonY,
          moonR * 3.5
        );
        lunarHalo.addColorStop(0, 'rgba(255, 251, 235, 0.28)');
        lunarHalo.addColorStop(0.5, 'rgba(203, 213, 225, 0.09)');
        lunarHalo.addColorStop(1, 'rgba(9, 13, 22, 0)');
        ctx.fillStyle = lunarHalo;
        ctx.beginPath();
        ctx.arc(moonX, moonY, moonR * 3.5, 0, Math.PI * 2);
        ctx.fill();

        if (cachedMoonSprite) {
          ctx.save();
          ctx.globalAlpha = 0.94;
          ctx.drawImage(
            cachedMoonSprite,
            moonX - moonR,
            moonY - moonR,
            moonR * 2,
            moonR * 2
          );
          ctx.restore();
        }

        // Periodic subtle Shooting Star in upper-left sky
        const shootCycle = timeTick % 7.5;
        if (shootCycle < 1.1) {
          const p = shootCycle / 1.1;
          const sx = width * 0.14 + p * 95;
          const sy = 22 + p * 42;
          const tailGrad = ctx.createLinearGradient(sx, sy, sx - 38, sy - 17);
          tailGrad.addColorStop(0, `rgba(255, 255, 255, ${(1 - p) * 0.9})`);
          tailGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
          ctx.strokeStyle = tailGrad;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.lineTo(sx - 38, sy - 17);
          ctx.stroke();
        }
      } else {
        // ===================================================================
        // LIGHT THEME ('light'): DAY SKY & SUN ARTIFACTS
        // ===================================================================
        const daySkyGrad = ctx.createLinearGradient(0, 0, 0, height);
        daySkyGrad.addColorStop(0, themePreset.skyTopRgba);
        daySkyGrad.addColorStop(0.38, themePreset.skyMidRgba);
        daySkyGrad.addColorStop(0.75, 'rgba(186, 230, 253, 0.14)');
        daySkyGrad.addColorStop(1, 'rgba(248, 250, 252, 0)');
        ctx.fillStyle = daySkyGrad;
        ctx.fillRect(0, 0, width, height);

        const sunX = width * 0.17;
        const sunY = Math.max(48, earthCenterY - 120);
        const sunR = 16;

        // Wide warm atmospheric sunlight scatter
        const outerSolarScatter = ctx.createRadialGradient(
          sunX,
          sunY,
          sunR * 0.5,
          sunX,
          sunY,
          sunR * 11
        );
        outerSolarScatter.addColorStop(0, 'rgba(254, 240, 138, 0.68)');
        outerSolarScatter.addColorStop(0.32, 'rgba(251, 191, 36, 0.28)');
        outerSolarScatter.addColorStop(0.68, 'rgba(125, 211, 252, 0.14)');
        outerSolarScatter.addColorStop(1, 'rgba(248, 250, 252, 0)');
        ctx.fillStyle = outerSolarScatter;
        ctx.beginPath();
        ctx.arc(sunX, sunY, sunR * 11, 0, Math.PI * 2);
        ctx.fill();

        // Seamless top edge blend into the system status bar color
        const topSeamGrad = ctx.createLinearGradient(0, 0, 0, 28);
        topSeamGrad.addColorStop(0, themePreset.homeStatusBarHex);
        topSeamGrad.addColorStop(1, 'rgba(148, 218, 250, 0)');
        ctx.fillStyle = topSeamGrad;
        ctx.fillRect(0, 0, width, 28);

        // Soft drifting cumulus clouds in upper-right sky
        const drawSoftCloud = (cx: number, cy: number, scale: number, alpha: number) => {
          ctx.save();
          ctx.fillStyle = `rgba(255, 255, 255, ${alpha})`;
          ctx.beginPath();
          ctx.arc(cx, cy, 12 * scale, 0, Math.PI * 2);
          ctx.arc(cx + 10 * scale, cy - 3 * scale, 14 * scale, 0, Math.PI * 2);
          ctx.arc(cx + 22 * scale, cy + 1 * scale, 11 * scale, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        };
        const drift = Math.sin(timeTick * 0.35) * 8;
        drawSoftCloud(width * 0.76 + drift, Math.max(42, earthCenterY - 124), 0.95, 0.72);
        drawSoftCloud(width * 0.85 - drift * 0.6, Math.max(64, earthCenterY - 96), 0.7, 0.52);

        // Mid solar corona
        const midCorona = ctx.createRadialGradient(
          sunX,
          sunY,
          sunR * 0.2,
          sunX,
          sunY,
          sunR * 3.4
        );
        midCorona.addColorStop(0, 'rgba(255, 255, 255, 0.96)');
        midCorona.addColorStop(0.35, 'rgba(254, 240, 138, 0.72)');
        midCorona.addColorStop(0.7, 'rgba(251, 191, 36, 0.24)');
        midCorona.addColorStop(1, 'rgba(251, 191, 36, 0)');
        ctx.fillStyle = midCorona;
        ctx.beginPath();
        ctx.arc(sunX, sunY, sunR * 3.4, 0, Math.PI * 2);
        ctx.fill();

        // Crisp bright solar disc
        const sunDisc = ctx.createRadialGradient(sunX, sunY, 0, sunX, sunY, sunR);
        sunDisc.addColorStop(0, '#FFFFFF');
        sunDisc.addColorStop(0.65, '#FEF08A');
        sunDisc.addColorStop(1, 'rgba(250, 204, 21, 0.9)');
        ctx.fillStyle = sunDisc;
        ctx.beginPath();
        ctx.arc(sunX, sunY, sunR, 0, Math.PI * 2);
        ctx.fill();
      }

      hasDrawnInitialSky = true;
      if (shouldRunSkyLoop() && animId === null) {
        animId = requestAnimationFrame(renderSky);
      }
    };

    const syncSkyLoop = () => {
      if (!hasDrawnInitialSky || shouldRunSkyLoop()) {
        if (animId === null) {
          animId = requestAnimationFrame(renderSky);
        }
      } else if (animId !== null) {
        cancelAnimationFrame(animId);
        animId = null;
      }
    };

    syncSkyLoopRef.current = syncSkyLoop;
    const onSkyReducedMotionChange = (ev: MediaQueryListEvent) => {
      prefersReducedMotion = ev.matches;
      syncSkyLoop();
    };
    reducedMotionMq?.addEventListener?.('change', onSkyReducedMotionChange);
    document.addEventListener('visibilitychange', syncSkyLoop);
    const redrawNow = () => {
      if (animId !== null) {
        cancelAnimationFrame(animId);
        animId = null;
      }
      hasDrawnInitialSky = false;
      renderSky(performance.now());
    };

    redrawNow();
    const rafResizeId = requestAnimationFrame(() => {
      updateSize();
      redrawNow();
    });

    const handleResizeRedraw = () => {
      updateSize();
      redrawNow();
    };

    const ro = new ResizeObserver(handleResizeRedraw);
    ro.observe(wrapper);
    if (parentScroll) {
      ro.observe(parentScroll);
    }
    window.addEventListener('resize', handleResizeRedraw);

    return () => {
      cancelAnimationFrame(rafResizeId);
      if (animId !== null) {
        cancelAnimationFrame(animId);
        animId = null;
      }
      syncSkyLoopRef.current = null;
      reducedMotionMq?.removeEventListener?.('change', onSkyReducedMotionChange);
      document.removeEventListener('visibilitychange', syncSkyLoop);
      ro.disconnect();
      window.removeEventListener('resize', handleResizeRedraw);
    };
  }, [isDarkTheme, activeThemeId, themePreset, compact, disable3DAnimation]);

  // ============================================================================
  // 2. THREE.JS 3D GLOBE & THEME-SPECIFIC 3D ORBITAL ARTIFACTS
  // ============================================================================
  useEffect(() => {
    if (disable3DAnimation) return;
    const container = earthStageRef.current;
    if (!container) return;

    const isSoftwareGl = (() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    const scene = new THREE.Scene();
    const initialSize = compact ? 84 : 332;
    const width = container.clientWidth || initialSize;
    const height = container.clientHeight || initialSize;

    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 100);
    camera.position.set(0, 0, 2.82);

    const isLowHardware =
      typeof navigator !== 'undefined' &&
      typeof navigator.hardwareConcurrency === 'number' &&
      navigator.hardwareConcurrency <= 4;
    const reducedMotionMq =
      typeof window !== 'undefined' && typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : null;
    let prefersReducedMotion = Boolean(reducedMotionMq?.matches);
    const isLowEnd = isLowHardware || prefersReducedMotion;

    const renderer = new THREE.WebGLRenderer({
      alpha: true,
      antialias: !isSoftwareGl && !isLowHardware,
      powerPreference: 'default',
      preserveDrawingBuffer: false,
    });
    renderer.setSize(width, height);
    const maxDpr = Math.min(window.devicePixelRatio || 1, 2);
    renderer.setPixelRatio(
      isSoftwareGl ? 1 : isLowHardware ? Math.min(maxDpr, 1.5) : maxDpr
    );
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0;
    renderer.domElement.style.outline = 'none';
    renderer.domElement.style.touchAction = 'none';
    renderer.domElement.style.position = 'relative';
    renderer.domElement.style.zIndex = '5';
    renderer.domElement.className =
      'cursor-grab active:cursor-grabbing select-none transition-all block w-full h-full';
    container.appendChild(renderer.domElement);

    // Studio Environment Reflection (used only by metallic 3D orbital artifacts, never by the Earth or clouds)
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTarget = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmremGenerator.dispose();

    const { dayTexture, nightTexture, cloudTexture, bumpTexture, waterTexture } = getEarthTextures();
    const maxAnisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), 4);
    dayTexture.anisotropy = maxAnisotropy;
    nightTexture.anisotropy = maxAnisotropy;
    cloudTexture.anisotropy = maxAnisotropy;
    bumpTexture.anisotropy = maxAnisotropy;
    waterTexture.anisotropy = maxAnisotropy;

    // Cinematic orbital lighting rig tuned for night city-lights depth and sunlit daytime realism
    const ambientLight = new THREE.AmbientLight(
      isDarkTheme ? 0x93c5fd : 0xffffff,
      isDarkTheme ? 0.55 : 0.92
    );
    scene.add(ambientLight);

    const hemiLight = new THREE.HemisphereLight(
      isDarkTheme ? 0x60a5fa : 0xe0f2fe,
      isDarkTheme ? 0x020617 : 0x1e3a5f,
      isDarkTheme ? 0.42 : 0.45
    );
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight(
      isDarkTheme ? 0xdbeafe : 0xfffbeb,
      isDarkTheme ? 1.45 : 2.15
    );
    sunLight.position.set(isDarkTheme ? 2.4 : -2.2, 2.0, 2.9);
    scene.add(sunLight);

    // Subtle cool rim directional light from behind-top to sculpt the space horizon
    const rimLight = new THREE.DirectionalLight(
      isDarkTheme ? 0x38bdf8 : 0xbae6fd,
      isDarkTheme ? 0.85 : 0.4
    );
    rimLight.position.set(-2.2, 2.6, -1.8);
    scene.add(rimLight);

    // Photorealistic Earth Surface (64x64 high-res sphere, relief bump, ocean specular, glowing night city lights)
    const earthRadius = 0.99;
    const sphereSegments = isLowEnd || compact ? 44 : 64;
    const earthGeometry = new THREE.SphereGeometry(earthRadius, sphereSegments, sphereSegments);

    const initialProvince = getProvinceByName(cityNameRef.current);
    const initialRotY = -((90 + initialProvince.lng) * Math.PI) / 180;
    const initialRotX = 0.22;

    const earthMaterial = isDarkTheme
      ? new THREE.MeshPhongMaterial({
          map: dayTexture,
          color: new THREE.Color(0x475569),
          emissiveMap: nightTexture,
          emissive: new THREE.Color(0xffd699),
          emissiveIntensity: 1.55,
          bumpMap: bumpTexture,
          bumpScale: 0.022,
          specularMap: waterTexture,
          specular: new THREE.Color(0x38bdf8),
          shininess: 22,
        })
      : new THREE.MeshPhongMaterial({
          map: dayTexture,
          color: 0xffffff,
          bumpMap: bumpTexture,
          bumpScale: 0.026,
          specularMap: waterTexture,
          specular: new THREE.Color(0x7dd3fc),
          shininess: 26,
        });
    const earthMesh = new THREE.Mesh(earthGeometry, earthMaterial);
    earthMesh.rotation.y = initialRotY;
    earthMesh.rotation.x = initialRotX;
    scene.add(earthMesh);

    // Crisp Natural Clouds (AdditiveBlending: black = 100% transparent, white = delicate wispy clouds)
    const cloudGeometry = new THREE.SphereGeometry(earthRadius * 1.011, sphereSegments, sphereSegments);
    const cloudMaterial = new THREE.MeshBasicMaterial({
      map: cloudTexture,
      color: isDarkTheme ? 0xcbd5e1 : 0xffffff,
      transparent: true,
      opacity: isDarkTheme ? 0.17 : 0.44,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const cloudMesh = new THREE.Mesh(cloudGeometry, cloudMaterial);
    cloudMesh.rotation.y = initialRotY;
    cloudMesh.rotation.x = initialRotX;
    scene.add(cloudMesh);

    // =========================================================================
    // 3. BUILD THEME-SPECIFIC 3D ORBITAL / PLANETARY ARTIFACTS (`artifactGroup`)
    // =========================================================================
    const artifactGroup = new THREE.Group();
    scene.add(artifactGroup);

    const disposableGeometries: THREE.BufferGeometry[] = [];
    const disposableMaterials: THREE.Material[] = [];
    const registerGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      disposableGeometries.push(g);
      return g;
    };
    const registerMat = <T extends THREE.Material>(m: T): T => {
      disposableMaterials.push(m);
      return m;
    };

    // =========================================================================
    // 2A. DUAL-LAYER FRESNEL ATMOSPHERIC SCATTERING (Inner Limb + Outer Space Halo)
    // =========================================================================
    const atmoInnerColor = new THREE.Color(isDarkTheme ? 0x60a5fa : 0x7dd3fc);
    const atmoOuterColor = new THREE.Color(isDarkTheme ? 0x2563eb : 0x38bdf8);

    const innerAtmosphereMat = registerMat(
      new THREE.ShaderMaterial({
        uniforms: {
          uColor: { value: atmoInnerColor },
          uIntensity: { value: isDarkTheme ? 0.95 : 0.62 },
          uPower: { value: isDarkTheme ? 3.2 : 3.6 },
        },
        vertexShader: `
          varying vec3 vNormal;
          varying vec3 vViewDir;
          void main() {
            vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
            vNormal = normalize(normalMatrix * normal);
            vViewDir = normalize(-mvPosition.xyz);
            gl_Position = projectionMatrix * mvPosition;
          }
        `,
        fragmentShader: `
          uniform vec3 uColor;
          uniform float uIntensity;
          uniform float uPower;
          varying vec3 vNormal;
          varying vec3 vViewDir;
          void main() {
            float ndotv = clamp(dot(normalize(vNormal), normalize(vViewDir)), 0.0, 1.0);
            float fresnel = pow(1.0 - ndotv, uPower);
            float topBoost = 0.72 + 0.35 * clamp(vNormal.y * 0.5 + 0.5, 0.0, 1.0);
            gl_FragColor = vec4(uColor, fresnel * uIntensity * topBoost);
          }
        `,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.FrontSide,
      })
    );
    const innerAtmosphereMesh = new THREE.Mesh(
      registerGeo(new THREE.SphereGeometry(earthRadius * 1.017, sphereSegments, sphereSegments)),
      innerAtmosphereMat
    );
    scene.add(innerAtmosphereMesh);

    const outerHaloMat = registerMat(
      new THREE.ShaderMaterial({
        uniforms: {
          uColor: { value: atmoOuterColor },
          uIntensity: { value: isDarkTheme ? 0.68 : 0.34 },
        },
        vertexShader: `
          varying vec3 vNormal;
          varying vec3 vViewDir;
          void main() {
            vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
            vNormal = normalize(normalMatrix * normal);
            vViewDir = normalize(-mvPosition.xyz);
            gl_Position = projectionMatrix * mvPosition;
          }
        `,
        fragmentShader: `
          uniform vec3 uColor;
          uniform float uIntensity;
          varying vec3 vNormal;
          varying vec3 vViewDir;
          void main() {
            float rim = clamp(0.68 - dot(normalize(vNormal), normalize(vViewDir)), 0.0, 1.0);
            float glow = pow(rim, 2.8) * uIntensity;
            gl_FragColor = vec4(uColor, glow);
          }
        `,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.BackSide,
      })
    );
    const outerHaloMesh = new THREE.Mesh(
      registerGeo(new THREE.SphereGeometry(earthRadius * 1.085, sphereSegments, sphereSegments)),
      outerHaloMat
    );
    scene.add(outerHaloMesh);

    // =========================================================================
    // 2B. TURKEY PROVINCE 3D LOCATION PIN & READABLE LABEL ("<İl> 112 AÇM")
    //     Attached directly to earthMesh so it actively rotates 1:1 with Earth
    // =========================================================================
    const provincePinGroup = new THREE.Group();
    earthMesh.add(provincePinGroup);

    // 1) Base contact ring flush on the province surface
    const pinBaseMat = registerMat(
      new THREE.MeshBasicMaterial({
        color: 0xfef2f2,
        transparent: true,
        opacity: 0.9,
        side: THREE.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      })
    );
    const pinBaseRing = new THREE.Mesh(
      registerGeo(new THREE.RingGeometry(0.009, 0.016, 24)),
      pinBaseMat
    );
    pinBaseRing.rotation.x = -Math.PI / 2;
    pinBaseRing.position.y = 0.004;
    provincePinGroup.add(pinBaseRing);

    // 2) Active expanding radar ripple ring around the province anchor
    const pinRippleMat = registerMat(
      new THREE.MeshBasicMaterial({
        color: 0xf87171,
        transparent: true,
        opacity: 0.65,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    const pinRippleRing = new THREE.Mesh(
      registerGeo(new THREE.RingGeometry(0.015, 0.023, 28)),
      pinRippleMat
    );
    pinRippleRing.rotation.x = -Math.PI / 2;
    pinRippleRing.position.y = 0.005;
    provincePinGroup.add(pinRippleRing);

    // 3) Brushed metallic tapered needle rising along the surface normal
    const pinStemMat = registerMat(
      new THREE.MeshStandardMaterial({
        color: 0xf1f5f9,
        metalness: 0.78,
        roughness: 0.22,
      })
    );
    const pinStem = new THREE.Mesh(
      registerGeo(new THREE.CylinderGeometry(0.0042, 0.0014, 0.044, 12)),
      pinStemMat
    );
    pinStem.position.y = 0.024;
    provincePinGroup.add(pinStem);

    // 4) Glossy 112 crimson pin head + crisp white center beacon
    const pinHeadMat = registerMat(
      new THREE.MeshStandardMaterial({
        color: 0xef4444,
        emissive: 0xdc2626,
        emissiveIntensity: 0.6,
        metalness: 0.18,
        roughness: 0.2,
      })
    );
    const pinHead = new THREE.Mesh(
      registerGeo(new THREE.SphereGeometry(0.0165, 20, 20)),
      pinHeadMat
    );
    pinHead.position.y = 0.052;
    provincePinGroup.add(pinHead);

    const pinDotMat = registerMat(
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
      })
    );
    const pinDot = new THREE.Mesh(
      registerGeo(new THREE.SphereGeometry(0.006, 12, 12)),
      pinDotMat
    );
    pinDot.position.y = 0.064;
    provincePinGroup.add(pinDot);

    // 5) Crisp high-DPI floating label sprite ("Kütahya 112 AÇM") — shown on full globe
    let currentPinLabelTex: THREE.CanvasTexture | null = null;
    let pinLabelSprite: THREE.Sprite | null = null;
    let pinLabelMat: THREE.SpriteMaterial | null = null;

    if (!compact) {
      pinLabelMat = registerMat(
        new THREE.SpriteMaterial({
          transparent: true,
          opacity: 1,
          depthTest: true,
          depthWrite: false,
        })
      );
      pinLabelSprite = new THREE.Sprite(pinLabelMat);
      pinLabelSprite.center.set(0.5, 0);
      pinLabelSprite.position.set(0, 0.074, 0);
      pinLabelSprite.renderOrder = 12;
      provincePinGroup.add(pinLabelSprite);
    }

    const pinLocalNormal = new THREE.Vector3();

    const applyProvincePin = (nextCity?: string) => {
      const prov = getProvinceByName(nextCity);
      const surfacePos = latLngToEarthVector3(prov.lat, prov.lng, earthRadius + 0.003);
      provincePinGroup.position.copy(surfacePos);
      pinLocalNormal.copy(surfacePos).normalize();
      provincePinGroup.quaternion.setFromUnitVectors(UP_AXIS, pinLocalNormal);

      if (pinLabelSprite && pinLabelMat) {
        const labelText = `${prov.name} 112 AÇM`;
        const { texture, aspect } = createPinLabelTexture(labelText, maxAnisotropy);
        if (currentPinLabelTex) {
          currentPinLabelTex.dispose();
        }
        currentPinLabelTex = texture;
        pinLabelMat.map = texture;
        pinLabelMat.needsUpdate = true;

        const spriteH = 0.112;
        pinLabelSprite.scale.set(spriteH * aspect, spriteH, 1);
      }
    };

    applyProvincePin(cityNameRef.current);
    updateProvincePinRef.current = applyProvincePin;

    let customUpdateArtifact: ((elapsed: number) => void) | null = null;

    if (activeThemeId === 'dark' || activeThemeId === 'light') {
      // 🛰️ COMPOSITE 3D ORBITING SATELLITE & INCLINED TELEMETRY RING
      const orbitPivot = new THREE.Group();
      orbitPivot.rotation.z = activeThemeId === 'dark' ? 0.42 : -0.36;
      orbitPivot.rotation.x = 0.28;
      artifactGroup.add(orbitPivot);

      // Thin orbital trajectory ring hugging the globe (r=1.032)
      const trackMat = registerMat(
        new THREE.MeshBasicMaterial({
          color: activeThemeId === 'dark' ? 0x818cf8 : 0x38bdf8,
          transparent: true,
          opacity: 0.28,
        })
      );
      const trackMesh = new THREE.Mesh(
        registerGeo(new THREE.TorusGeometry(1.032, 0.003, 12, 96)),
        trackMat
      );
      trackMesh.rotation.x = Math.PI / 2;
      orbitPivot.add(trackMesh);

      // Composite 6-part 3D Satellite Group
      const satGroup = new THREE.Group();
      const bodyMat = registerMat(
        new THREE.MeshStandardMaterial({
          color: activeThemeId === 'dark' ? 0xfbbf24 : 0xf8fafc,
          metalness: 0.85,
          roughness: 0.22,
        })
      );
      const panelMat = registerMat(
        new THREE.MeshStandardMaterial({
          color: activeThemeId === 'dark' ? 0x1d4ed8 : 0x0284c7,
          metalness: 0.65,
          roughness: 0.25,
          emissive: 0x0ea5e9,
          emissiveIntensity: 0.25,
        })
      );
      const dishMat = registerMat(
        new THREE.MeshStandardMaterial({
          color: 0xe2e8f0,
          metalness: 0.9,
          roughness: 0.18,
        })
      );

      // 1. Hexagonal satellite bus
      const bus = new THREE.Mesh(
        registerGeo(new THREE.CylinderGeometry(0.022, 0.022, 0.048, 6)),
        bodyMat
      );
      bus.rotation.z = Math.PI / 2;
      satGroup.add(bus);

      // 2 & 3. Left & Right Solar Wing Panels
      const wingGeo = registerGeo(new THREE.BoxGeometry(0.004, 0.085, 0.028));
      const leftWing = new THREE.Mesh(wingGeo, panelMat);
      leftWing.position.y = 0.056;
      satGroup.add(leftWing);

      const rightWing = new THREE.Mesh(wingGeo, panelMat);
      rightWing.position.y = -0.056;
      satGroup.add(rightWing);

      // 4. Parabolic dish facing Earth
      const dish = new THREE.Mesh(
        registerGeo(new THREE.ConeGeometry(0.018, 0.014, 16, 1, true)),
        dishMat
      );
      dish.position.x = -0.028;
      dish.rotation.z = -Math.PI / 2;
      satGroup.add(dish);

      // 5. Beacon light
      const beaconMat = registerMat(
        new THREE.MeshBasicMaterial({
          color: activeThemeId === 'dark' ? 0xf43f5e : 0x10b981,
        })
      );
      const beacon = new THREE.Mesh(
        registerGeo(new THREE.SphereGeometry(0.008, 8, 8)),
        beaconMat
      );
      beacon.position.x = 0.028;
      satGroup.add(beacon);

      orbitPivot.add(satGroup);

      customUpdateArtifact = (elapsed) => {
        const angle = elapsed * 0.55;
        const r = 1.032;
        satGroup.position.set(Math.cos(angle) * r, 0, Math.sin(angle) * r);
        satGroup.lookAt(0, 0, 0);
      };
    }

    let animationFrameId: number | null = null;
    const clock = new THREE.Clock();
    let hasRenderedInitialFrame = false;
    let lastGlobeRenderTs = 0;

    const shouldRunGlobeLoop = () =>
      !document.hidden &&
      !isPausedRef.current &&
      (!prefersReducedMotion || isDraggingRef.current);

    const animate = (nowTs: number) => {
      animationFrameId = null;
      if (hasRenderedInitialFrame && !shouldRunGlobeLoop()) {
        return;
      }
      if (
        hasRenderedInitialFrame &&
        (window as Window & { __vardiyaSwiping?: boolean }).__vardiyaSwiping
      ) {
        lastGlobeRenderTs = nowTs;
        if (shouldRunGlobeLoop()) {
          animationFrameId = requestAnimationFrame(animate);
        }
        return;
      }
      // Smooth delta-timed 60fps loop (caps at ~60fps on 90/120Hz screens without stuttery 30fps throttling)
      if (hasRenderedInitialFrame && nowTs - lastGlobeRenderTs < 15) {
        if (shouldRunGlobeLoop()) {
          animationFrameId = requestAnimationFrame(animate);
        }
        return;
      }
      const dtSec =
        lastGlobeRenderTs === 0
          ? 1 / 60
          : Math.min(0.05, Math.max(0.008, (nowTs - lastGlobeRenderTs) / 1000));
      const dtScale = dtSec * 60;
      lastGlobeRenderTs = nowTs;

      const rotationSpeedMult = prefersReducedMotion ? 0 : isLowHardware ? 0.45 : 1;
      const elapsed = prefersReducedMotion ? 0 : clock.getElapsedTime() * rotationSpeedMult;

      if (!isDraggingRef.current && !prefersReducedMotion) {
        earthMesh.rotation.y += 0.00085 * rotationSpeedMult * dtScale + dragVelocityRef.current;
        cloudMesh.rotation.y += 0.00115 * rotationSpeedMult * dtScale + dragVelocityRef.current;
        dragVelocityRef.current *= Math.pow(0.92, dtScale);
      }

      if (customUpdateArtifact) {
        customUpdateArtifact(elapsed);
      }

      // Animate active surface radar ripple on the selected province pin
      const ripplePhase = (elapsed * 0.72) % 1;
      const rippleScale = 1 + ripplePhase * 2.1;
      pinRippleRing.scale.set(rippleScale, rippleScale, 1);
      pinRippleMat.opacity = (1 - ripplePhase) * (1 - ripplePhase) * 0.72;

      // Smoothly show/hide label sprite depending on whether Turkey faces the camera
      if (pinLabelSprite && pinLabelMat) {
        earthMesh.updateMatrixWorld(false);
        _pinLocalNormal.copy(pinLocalNormal);
        _pinWorldNormal.copy(_pinLocalNormal).applyQuaternion(earthMesh.quaternion).normalize();
        _pinWorldPos.copy(provincePinGroup.position).applyMatrix4(earthMesh.matrixWorld);
        _toCamera.subVectors(camera.position, _pinWorldPos).normalize();

        const facing = _pinWorldNormal.dot(_toCamera);
        if (facing > 0.05) {
          pinLabelSprite.visible = true;
          pinLabelMat.opacity = THREE.MathUtils.smoothstep(facing, 0.05, 0.28);
        } else {
          pinLabelSprite.visible = false;
        }
      }

      renderer.render(scene, camera);
      hasRenderedInitialFrame = true;

      if (shouldRunGlobeLoop() && animationFrameId === null) {
        animationFrameId = requestAnimationFrame(animate);
      }
    };

    const syncGlobeLoop = () => {
      if (!hasRenderedInitialFrame || shouldRunGlobeLoop()) {
        if (animationFrameId === null) {
          lastGlobeRenderTs = 0;
          clock.getDelta();
          animationFrameId = requestAnimationFrame(animate);
        }
      } else if (animationFrameId !== null) {
        cancelAnimationFrame(animationFrameId);
        animationFrameId = null;
      }
    };

    syncGlobeLoopRef.current = syncGlobeLoop;

    const onReducedMotionChange = (ev: MediaQueryListEvent) => {
      prefersReducedMotion = ev.matches;
      syncGlobeLoop();
    };
    reducedMotionMq?.addEventListener?.('change', onReducedMotionChange);
    document.addEventListener('visibilitychange', syncGlobeLoop);
    syncGlobeLoop();

    const handleResize = () => {
      if (!container) return;
      const defaultSize = compact ? 76 : 332;
      const rect = container.getBoundingClientRect();
      const w = Math.round(rect.width) || container.clientWidth || defaultSize;
      const h = Math.round(rect.height) || container.clientHeight || defaultSize;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      if (!shouldRunGlobeLoop()) {
        renderer.render(scene, camera);
      }
    };

    const rafResizeId = requestAnimationFrame(handleResize);
    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(container);

    const onPointerDown = (e: PointerEvent) => {
      // Let touch gestures pass straight through to the page carousel on mobile
      if (e.pointerType === 'touch') return;
      isDraggingRef.current = true;
      prevMouseXRef.current = e.clientX;
      syncGlobeLoop();
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!isDraggingRef.current) return;
      const deltaX = e.clientX - prevMouseXRef.current;
      prevMouseXRef.current = e.clientX;
      const spinDelta = deltaX * 0.009;
      earthMesh.rotation.y += spinDelta;
      cloudMesh.rotation.y += spinDelta * 1.1;
      artifactGroup.rotation.y += spinDelta * 0.65;
      dragVelocityRef.current = spinDelta;
      if (prefersReducedMotion) {
        renderer.render(scene, camera);
      }
    };

    const onPointerUp = () => {
      isDraggingRef.current = false;
      syncGlobeLoop();
    };

    const domElement = renderer.domElement;
    domElement.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);

    return () => {
      if (animationFrameId !== null) {
        cancelAnimationFrame(animationFrameId);
        animationFrameId = null;
      }
      syncGlobeLoopRef.current = null;
      cancelAnimationFrame(rafResizeId);
      resizeObserver.disconnect();
      reducedMotionMq?.removeEventListener?.('change', onReducedMotionChange);
      document.removeEventListener('visibilitychange', syncGlobeLoop);
      domElement.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);

      scene.traverse((obj) => {
        const meshOrSprite = obj as THREE.Mesh | THREE.Sprite;
        if ('geometry' in meshOrSprite && meshOrSprite.geometry) {
          meshOrSprite.geometry.dispose();
        }
        if ('material' in meshOrSprite && meshOrSprite.material) {
          const mats = Array.isArray(meshOrSprite.material)
            ? meshOrSprite.material
            : [meshOrSprite.material];
          for (const mat of mats) {
            for (const val of Object.values(mat)) {
              if (val && typeof val === 'object' && 'isTexture' in val && (val as THREE.Texture).isTexture) {
                (val as THREE.Texture).dispose();
              }
            }
            mat.dispose();
          }
        }
      });

      earthGeometry.dispose();
      earthMaterial.dispose();
      cloudGeometry.dispose();
      cloudMaterial.dispose();
      if (currentPinLabelTex) {
        currentPinLabelTex.dispose();
        currentPinLabelTex = null;
      }
      updateProvincePinRef.current = null;
      for (const g of disposableGeometries) g.dispose();
      for (const m of disposableMaterials) m.dispose();
      disposeEarthTextures();
      scene.environment = null;
      envTarget.texture.dispose();
      envTarget.dispose();
      renderer.renderLists.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      if (domElement.parentElement) {
        domElement.parentElement.removeChild(domElement);
      }
    };
  }, [isDarkTheme, isLight, activeThemeId, themePreset, compact, disable3DAnimation]);

  // Dynamically reposition the 3D province pin & update label text without recreating WebGL
  useEffect(() => {
    if (updateProvincePinRef.current) {
      updateProvincePinRef.current(cityName);
    }
  }, [cityName]);

  const clampedProgress = Math.min(1, Math.max(0, progressFrac));
  const progressPct = Math.round(clampedProgress * 100);

  const arcRadius = 153;
  const arcLength = 267.04;
  const arcOffset = arcLength * (1 - clampedProgress);
  const progressTipRad = ((140 - clampedProgress * 100) * Math.PI) / 180;
  const progressTipX = 166 + arcRadius * Math.cos(progressTipRad);
  const progressTipY = 166 + arcRadius * Math.sin(progressTipRad);

  if (compact) {
    const cleanCityUpper = (cityName || '').trim().toLocaleUpperCase('tr-TR');
    return (
      <div
        ref={wrapperRef}
        className="relative w-[86px] h-[86px] sm:w-[90px] sm:h-[90px] shrink-0 flex items-center justify-center select-none touch-none"
      >
        <div
          ref={earthStageRef}
          className="relative w-[86px] h-[86px] sm:w-[90px] sm:h-[90px] shrink-0 flex items-center justify-center z-5"
        >
          {disable3DAnimation && (
            <div
              className="w-[74px] h-[74px] rounded-full bg-cover bg-no-repeat shadow-inner"
              style={{
                backgroundImage: `radial-gradient(circle at 35% 32%, rgba(255,255,255,0.16) 0%, rgba(15,23,42,0.28) 58%, rgba(2,6,23,0.88) 100%), url(${
                  isDarkTheme ? '/textures/earth-night.jpg' : '/textures/earth-day.jpg'
                })`,
                backgroundPosition: '58% 36%',
                backgroundSize: '210% 105%',
              }}
              aria-hidden="true"
            />
          )}
        </div>
        <svg
          className="absolute inset-0 w-full h-full pointer-events-none z-10"
          viewBox="0 0 332 332"
        >
          <circle
            cx="166"
            cy="166"
            r={arcRadius}
            fill="none"
            stroke="rgba(225, 29, 72, 0.65)"
            strokeWidth="4"
          />
        </svg>

        {/* 112 Acil Çağrı Merkezi Emblem Overlay harmonized with the 3D Rotating Earth */}
        <div className="absolute inset-0 z-20 pointer-events-none flex flex-col items-center justify-between py-[5px] px-1">
          {/* Top Ribbon: Selected Province Name (Giriş Ekranında Seçilen İl) */}
          {cleanCityUpper ? (
            <div className="px-2 py-[1.5px] rounded-full bg-gradient-to-r from-[#dc2626] via-[#e11d48] to-[#dc2626] border border-white/45 shadow-sm max-w-[78px] overflow-hidden">
              <div className="text-[7.5px] font-black uppercase tracking-[0.11em] text-white leading-none truncate text-center">
                {cleanCityUpper}
              </div>
            </div>
          ) : (
            <div className="h-[11px]" />
          )}

          {/* Center Hero "112" Typography over the rotating 3D Earth */}
          <div
            className="font-display text-[24px] sm:text-[26px] font-black tracking-[-0.04em] text-white leading-none -my-0.5"
            style={{
              textShadow:
                '0 2px 8px rgba(225, 29, 72, 0.95), 0 1px 4px rgba(0, 0, 0, 0.98), 0 0 14px rgba(0, 0, 0, 0.9)',
            }}
          >
            112
          </div>

          {/* Bottom White Emblem Band: ACİL / ÇAĞRI MERKEZİ (matching the official 112 logo language) */}
          <div className="w-[74px] sm:w-[76px] rounded-b-xl rounded-t-[4px] bg-white/95 border border-rose-500/45 shadow-md px-1 py-[2.5px] flex flex-col items-center justify-center leading-none">
            <span className="text-[8.5px] font-black tracking-[0.07em] text-[#e30613] leading-none">
              ACİL
            </span>
            <span className="mt-[1px] text-[5.5px] font-extrabold tracking-[0.07em] text-[#e30613] leading-none whitespace-nowrap">
              ÇAĞRI MERKEZİ
            </span>
          </div>
        </div>
      </div>
    );
  }

  const staticProvince = getProvinceByName(cityName);

  return (
    <div
      ref={wrapperRef}
      className="relative w-full h-[304px] sm:h-[312px] -translate-y-[10px] mx-auto flex items-center justify-center select-none touch-pan-y"
    >
      {/* Full-Upper-Screen Sky Canvas (dynamically anchored from y=0 at the very top of the screen down to right above the 5 group boxes) */}
      {!disable3DAnimation && (
        <canvas
          ref={skyCanvasRef}
          className="absolute inset-x-0 w-full pointer-events-none z-0"
          aria-hidden="true"
        />
      )}

      {/* Centered 332x332 Square WebGL Earth Stage (or Static Earth Image when 3D animation is disabled) */}
      <div
        ref={earthStageRef}
        className="relative w-[324px] h-[324px] sm:w-[332px] sm:h-[332px] shrink-0 flex items-center justify-center z-5"
      >
        {disable3DAnimation && (
          <div
            className="relative w-[290px] h-[290px] sm:w-[298px] sm:h-[298px] rounded-full overflow-hidden pointer-events-none select-none"
            style={{
              backgroundImage: `radial-gradient(circle at 36% 32%, rgba(255,255,255,0.16) 0%, rgba(15,23,42,0.22) 54%, rgba(2,6,23,0.9) 100%), url(${
                isDarkTheme ? '/textures/earth-night.jpg' : '/textures/earth-day.jpg'
              })`,
              backgroundPosition: '58% 36%',
              backgroundSize: '215% 108%',
              boxShadow: isDarkTheme
                ? `inset -18px -20px 38px rgba(0, 0, 0, 0.82), inset 10px 10px 26px rgba(255, 255, 255, 0.08), 0 0 28px ${themePreset.accentHex}22`
                : 'inset -16px -18px 34px rgba(15, 23, 42, 0.45), inset 10px 10px 24px rgba(255, 255, 255, 0.35), 0 8px 28px rgba(15, 23, 42, 0.14)',
            }}
            aria-label={`${staticProvince.name} 112 AÇM Statik Dünya Görünümü`}
            role="img"
          >
            {/* Static Province Location Pin Pill near upper-center Turkey coordinates */}
            <div className="absolute top-[22%] left-1/2 -translate-x-1/2 flex flex-col items-center">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-slate-950/90 border border-rose-400/80 shadow-md">
                <span className="w-2 h-2 rounded-full bg-red-500 ring-2 ring-white/80 shrink-0" />
                <span className="text-[10px] font-extrabold text-white tracking-tight whitespace-nowrap">
                  {staticProvince.name} 112 AÇM
                </span>
              </div>
              <span className="w-1.5 h-1.5 rounded-full bg-red-500 shadow-sm mt-0.5" />
            </div>
          </div>
        )}
      </div>

      {/* Matching 332x332 Outer Rim, Top Curved Date Arc & Bottom Curved Progress Arc hugging the outside of the globe */}
      <svg
        className="absolute w-[324px] h-[324px] sm:w-[332px] sm:h-[332px] pointer-events-none z-20 overflow-visible"
        viewBox="0 0 332 332"
        overflow="visible"
      >
        {topDateText && (
          <defs>
            <path
              id={topDateArcId}
              d="M 10.49 124.33 A 161 161 0 0 1 321.51 124.33"
              fill="none"
            />
          </defs>
        )}
        {/* Faint full circle rim right outside the globe surface */}
        <circle
          cx="166"
          cy="166"
          r={arcRadius}
          fill="none"
          stroke={themePreset.earthCircleStroke}
          strokeWidth="1"
        />
        {/* Top Curved Date hugging the upper curvature of the Earth */}
        {topDateText && (
          <text
            className="font-display"
            fontSize="12"
            fontWeight="700"
            letterSpacing="0.06em"
            fill={isDarkTheme ? 'rgba(241, 245, 249, 0.94)' : 'rgba(15, 23, 42, 0.88)'}
            style={{
              filter: isDarkTheme
                ? 'drop-shadow(0 1px 4px rgba(0, 0, 0, 0.85))'
                : 'drop-shadow(0 1px 3px rgba(255, 255, 255, 0.85))',
            }}
          >
            <textPath href={`#${topDateArcId}`} startOffset="50%" textAnchor="middle">
              {topDateText}
            </textPath>
          </text>
        )}
        {/* Bottom Progress Track (sleek hairline from bottom-left 140° to bottom-right 40° along r=153) */}
        <path
          d="M 48.8 264.4 A 153 153 0 0 0 283.2 264.4"
          fill="none"
          stroke={isDarkTheme ? 'rgba(255, 255, 255, 0.12)' : 'rgba(15, 23, 42, 0.12)'}
          strokeWidth="1.6"
          strokeLinecap="round"
        />
        {/* Active Progress Arc (slim luminous stroke with precision leading tip) */}
        {clampedProgress > 0 && (
          <g
            style={{
              filter: `drop-shadow(0 0 3px ${themePreset.accentHex}88)`,
            }}
          >
            <path
              d="M 48.8 264.4 A 153 153 0 0 0 283.2 264.4"
              fill="none"
              stroke={themePreset.accentHex}
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeDasharray={arcLength}
              strokeDashoffset={arcOffset}
            />
            <circle cx={progressTipX} cy={progressTipY} r="2.5" fill={themePreset.accentHex} />
            <circle cx={progressTipX} cy={progressTipY} r="1.1" fill="#ffffff" opacity="0.92" />
          </g>
        )}
      </svg>

      {/* Centered Overlay on the Globe */}
      {(() => {
        const memberList = members
          ? members
              .split(/[,;\n•·]+/)
              .map((name) => name.trim())
              .filter(Boolean)
          : [];
        const resolvedOtherRows: GlobeOtherUnitDutyRow[] =
          otherUnitDutyRows && otherUnitDutyRows.length > 0
            ? otherUnitDutyRows.filter((row) => Boolean(row.text && row.text.trim()))
            : [
                ...(teknikOnDuty
                  ? [{ id: 'teknik', label: 'Teknik', text: teknikOnDuty }]
                  : []),
                ...(guvenlikOnDuty
                  ? [{ id: 'guvenlik', label: 'Güvenlik', text: guvenlikOnDuty }]
                  : []),
              ];
        const hasOtherRows = resolvedOtherRows.length > 0;
        const hasPrimaryDuty = Boolean(groupName || memberList.length > 0);
        const cleanShiftType = (shiftType || '').trim();
        const showShiftPill = Boolean(cleanShiftType && cleanShiftType !== 'Nöbetçi Yok');
        const eyebrowText = hasPrimaryDuty
          ? 'ŞU AN NÖBETTE'
          : hasOtherRows
          ? 'BUGÜN GÖREVDE'
          : '';

        return (
          <div className="absolute inset-0 z-30 flex flex-col items-center justify-center text-center px-2.5 pointer-events-none">
            {/* 1. Eyebrow Status Capsule (hidden only when no primary or other-unit duty is displayed) */}
            {eyebrowText && (
              <div className="inline-flex items-center gap-2 px-3.5 py-0.5 rounded-full bg-slate-950/82 border border-white/20 shadow-md">
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: themePreset.accentHex }}
                />
                <span className="text-[9.5px] sm:text-[10px] font-extrabold uppercase tracking-[0.16em] text-white leading-normal">
                  {eyebrowText}
                </span>
              </div>
            )}

            {/* 2. Hero Group Title (hidden for person-based units so only on-duty personnel appear) */}
            {groupName && (
              <h2
                className={`font-display mt-1 py-0.5 ${
                  hasOtherRows
                    ? 'text-[38px] sm:text-[42px]'
                    : 'text-[44px] sm:text-[48px]'
                } font-black tracking-tight text-white leading-none`}
                style={{ textShadow: '0 4px 18px rgba(0,0,0,0.92), 0 2px 5px rgba(0,0,0,0.98)' }}
              >
                {groupName}
              </h2>
            )}

            {/* 3. Personnel Names (promoted to focal hero typography when groupName is hidden for person-based units) */}
            {memberList.length > 0 &&
              (!groupName ? (
                <div
                  className={`font-display flex flex-col items-center justify-center text-white w-full max-w-[276px] sm:max-w-[292px] mx-auto text-center ${
                    memberList.length === 1
                      ? hasOtherRows
                        ? 'mt-1.5 text-[21px] sm:text-[24px] font-black leading-tight'
                        : 'mt-2 text-[24px] sm:text-[27px] font-black leading-tight'
                      : memberList.length === 2
                      ? 'mt-1.5 gap-y-0.5 text-[18px] sm:text-[20px] font-extrabold leading-snug'
                      : 'mt-1.5 gap-y-0.5 text-[14px] sm:text-[15px] font-bold leading-snug'
                  }`}
                  style={{
                    textShadow: '0 4px 16px rgba(0,0,0,0.94), 0 2px 5px rgba(0,0,0,0.98)',
                  }}
                >
                  {memberList.map((name, idx) => (
                    <span key={`${name}-${idx}`} className="break-words max-w-full">
                      {name}
                    </span>
                  ))}
                </div>
              ) : (
                (() => {
                  let memberRows: string[][] = [];
                  if (memberList.length === 5) {
                    memberRows = [memberList.slice(0, 3), memberList.slice(3, 5)];
                  } else if (memberList.length === 4) {
                    memberRows = [memberList.slice(0, 2), memberList.slice(2, 4)];
                  } else if (memberList.length === 6) {
                    memberRows = [memberList.slice(0, 3), memberList.slice(3, 6)];
                  } else if (memberList.length <= 3) {
                    memberRows = [memberList];
                  } else {
                    for (let i = 0; i < memberList.length; i += 3) {
                      memberRows.push(memberList.slice(i, i + 3));
                    }
                  }

                  return (
                    <div
                      className="mt-1 flex flex-col items-center justify-center gap-y-0.5 text-[9.5px] sm:text-[10.5px] font-medium tracking-tight text-slate-100/95 w-full max-w-[296px] sm:max-w-[308px] mx-auto text-center leading-tight"
                      style={{
                        textShadow: '0 2px 10px rgba(0,0,0,0.95), 0 1px 3px rgba(0,0,0,0.95)',
                      }}
                    >
                      {memberRows.map((rowNames, rIdx) => (
                        <div
                          key={`member-row-${rIdx}`}
                          className="flex items-center justify-center gap-x-1 whitespace-nowrap max-w-full"
                        >
                          {rowNames.map((name, nIdx) => {
                            const isLastOverall =
                              rIdx === memberRows.length - 1 && nIdx === rowNames.length - 1;
                            return (
                              <span
                                key={`${name}-${rIdx}-${nIdx}`}
                                className="inline-block whitespace-nowrap"
                              >
                                {name}
                                {!isLastOverall ? ',' : ''}
                              </span>
                            );
                          })}
                        </div>
                      ))}
                    </div>
                  );
                })()
              ))}

            {/* 3b. On-Duty Personnel in Other Same-City Institutions (stacked vertically / wrapped cleanly) */}
            {hasOtherRows && (
              <div
                className={`${
                  hasPrimaryDuty
                    ? 'mt-1.5 gap-y-0.5 text-[9.5px] sm:text-[10px]'
                    : 'mt-2.5 gap-y-1.5 text-[10.5px] sm:text-[11.5px]'
                } flex flex-col items-center justify-center font-medium tracking-tight text-slate-200/95 w-full max-w-[264px] sm:max-w-[280px] mx-auto text-center leading-tight`}
                style={{
                  textShadow: '0 2px 10px rgba(0,0,0,0.98), 0 1px 3px rgba(0,0,0,0.98)',
                }}
              >
                {resolvedOtherRows.map((row) => (
                  <div
                    key={row.id}
                    className="w-full text-center break-words leading-snug"
                  >
                    <span className="text-slate-300/85 font-semibold">{row.label}: </span>
                    <span className="text-white font-semibold">{row.text}</span>
                  </div>
                ))}
              </div>
            )}

            {/* 4. Shift Type Pill (only rendered when there is an active shift; hidden when no one is currently on duty) */}
            {showShiftPill && (
              <div
                className={`${
                  hasOtherRows ? 'mt-1.5' : 'mt-2.5'
                } inline-flex items-center gap-1.5 px-3.5 py-0.5 rounded-full border shadow-md ${
                  cleanShiftType.includes('Gündüz')
                    ? 'bg-amber-950/85 border-amber-300/45 text-amber-50'
                    : 'bg-indigo-950/85 border-indigo-300/45 text-indigo-50'
                }`}
              >
                <span className="text-xs leading-normal">
                  {cleanShiftType.includes('Gündüz') ? '☀️' : '🌙'}
                </span>
                <span className="text-[11px] sm:text-xs font-bold tracking-wide text-white leading-normal">
                  {cleanShiftType}
                </span>
              </div>
            )}

            {/* 5. Progress % & Remaining Time */}
            {showShiftPill && remainText && (
              <div
                className={`${
                  hasOtherRows ? 'mt-1' : 'mt-2'
                } inline-flex items-center gap-1.5 text-[11px] sm:text-xs tracking-wide tabular-nums leading-normal`}
                style={{
                  textShadow: '0 2px 10px rgba(0,0,0,0.95), 0 1px 3px rgba(0,0,0,0.95)',
                }}
              >
                <span className="font-extrabold" style={{ color: themePreset.accentHex }}>
                  %{progressPct}
                </span>
                <span className="text-white/60">•</span>
                <span className="font-bold text-white">{remainText}</span>
              </div>
            )}
          </div>
        );
      })()}
    </div>
  );
};
