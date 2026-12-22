// Centralized Audio & Voice Input Service (Web, iOS Safari, Android Chrome, Capacitor Native)
// Detects platform capabilities cleanly and routes fallback audio transcription through apiClient.

import { API_ENDPOINTS, API_TIMEOUTS } from '../../config/appConfig';
import { apiPostJson, formatFriendlyApiError } from '../api/apiClient';
import { blobToBase64 } from '../files/fileService';
import {
  getPermissionDeniedGuide,
  requestMicrophonePermission,
} from '../permissions/permissionService';
import { getNativePlugin, getPlatformInfo, isCapacitorNative } from '../platform/platformService';

export interface VoiceInputCapabilities {
  hasNativeSpeechPlugin: boolean;
  hasWebSpeechApi: boolean;
  hasMediaRecorderFallback: boolean;
  isSupported: boolean;
  unsupportedReason?: string;
}

export interface NativeSpeechRecognitionHandle {
  start: (...args: any[]) => any;
  stop: (...args: any[]) => any;
  available: (...args: any[]) => any;
  requestPermissions: (...args: any[]) => any;
  checkPermissions: (...args: any[]) => any;
  addListener: (...args: any[]) => any;
  removeAllListeners: (...args: any[]) => any;
}

// Wrap Capacitor plugin Proxy in a plain object so returning it from an async
// function never triggers JS Promise thenable resolution (`plugin.then`).
function wrapNativeSpeechPlugin(raw: any): NativeSpeechRecognitionHandle | null {
  if (!raw) return null;
  return {
    start: (...args: any[]) => raw.start?.(...args),
    stop: (...args: any[]) => raw.stop?.(...args),
    available: (...args: any[]) => raw.available?.(...args),
    requestPermissions: (...args: any[]) => raw.requestPermissions?.(...args),
    checkPermissions: (...args: any[]) => raw.checkPermissions?.(...args),
    addListener: (...args: any[]) => raw.addListener?.(...args),
    removeAllListeners: (...args: any[]) => raw.removeAllListeners?.(...args),
  };
}

export function getNativeSpeechRecognitionPlugin(): NativeSpeechRecognitionHandle | null {
  if (!isCapacitorNative()) return null;
  return wrapNativeSpeechPlugin(getNativePlugin('SpeechRecognition'));
}

export async function ensureNativeSpeechRecognitionPlugin(): Promise<NativeSpeechRecognitionHandle | null> {
  if (!isCapacitorNative()) return null;
  const existing = getNativeSpeechRecognitionPlugin();
  if (existing) return existing;
  try {
    const mod = await import('@capacitor-community/speech-recognition');
    return wrapNativeSpeechPlugin(mod?.SpeechRecognition);
  } catch {
    return null;
  }
}

export function getWebSpeechRecognitionCtor(): (new () => any) | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: new () => any;
    webkitSpeechRecognition?: new () => any;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

export function getVoiceInputCapabilities(): VoiceInputCapabilities {
  const hasNativeSpeechPlugin = Boolean(getNativeSpeechRecognitionPlugin());
  const hasWebSpeechApi = Boolean(getWebSpeechRecognitionCtor());
  const hasMediaRecorderFallback =
    typeof navigator !== 'undefined' &&
    Boolean(navigator.mediaDevices) &&
    typeof navigator.mediaDevices.getUserMedia === 'function' &&
    typeof MediaRecorder !== 'undefined';

  const isSupported = hasNativeSpeechPlugin || hasWebSpeechApi || hasMediaRecorderFallback;
  return {
    hasNativeSpeechPlugin,
    hasWebSpeechApi,
    hasMediaRecorderFallback,
    isSupported,
    unsupportedReason: isSupported
      ? undefined
      : 'Bu cihaz veya tarayıcı sesli girişi desteklemiyor. İsimleri klavyeden yazabilirsiniz.',
  };
}

export function pickBestAudioRecordingMimeType(): string | undefined {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') {
    return undefined;
  }
  const { isIOS } = getPlatformInfo();
  const candidates = isIOS
    ? [
        'audio/mp4;codecs=mp4a.40.2',
        'audio/mp4',
        'audio/webm;codecs=opus',
        'audio/webm',
        'audio/ogg;codecs=opus',
      ]
    : [
        'audio/webm;codecs=opus',
        'audio/webm',
        'audio/mp4;codecs=mp4a.40.2',
        'audio/mp4',
        'audio/ogg;codecs=opus',
      ];

  return candidates.find((mime) => MediaRecorder.isTypeSupported(mime));
}

export async function acquireMicrophoneStream(): Promise<MediaStream> {
  if (
    typeof navigator === 'undefined' ||
    !navigator.mediaDevices ||
    typeof navigator.mediaDevices.getUserMedia !== 'function'
  ) {
    throw new Error('Bu tarayıcıda mikrofon erişimi desteklenmiyor.');
  }

  try {
    return await navigator.mediaDevices.getUserMedia({ audio: true });
  } catch (err: unknown) {
    const errName = err instanceof Error ? err.name : '';
    if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
      throw new Error(getPermissionDeniedGuide('microphone'));
    }
    if (errName === 'NotFoundError' || errName === 'DevicesNotFoundError') {
      throw new Error('Cihazda kullanılabilir bir mikrofon bulunamadı.');
    }
    throw new Error('Mikrofon açılamadı. Başka bir uygulama mikrofonu kullanıyor olabilir.');
  }
}

export async function ensureMicrophoneAccess(): Promise<void> {
  const res = await requestMicrophonePermission();
  if (res.state !== 'granted') {
    throw new Error(res.message || getPermissionDeniedGuide('microphone'));
  }
}

export async function transcribeVoiceAudioBlob(audioBlob: Blob): Promise<string> {
  try {
    const base64Data = await blobToBase64(audioBlob);
    const rawMime = (audioBlob.type || (getPlatformInfo().isIOS ? 'audio/mp4' : 'audio/webm'))
      .split(';')[0]
      .trim()
      .toLowerCase();
    const mimeType = rawMime === 'video/mp4' ? 'audio/mp4' : rawMime;
    const data = await apiPostJson<{ transcript?: string; error?: string }>(
      API_ENDPOINTS.VOICE_TRANSCRIBE,
      { base64Data, mimeType },
      { timeoutMs: API_TIMEOUTS.VOICE_TRANSCRIBE_MS }
    );
    if (data.error) {
      throw new Error(data.error);
    }
    return String(data.transcript || '').trim();
  } catch (err: unknown) {
    throw new Error(
      formatFriendlyApiError(
        err,
        'Ses kaydı metne çevrilemedi. İnternet bağlantınızı kontrol edip tekrar deneyin.'
      )
    );
  }
}
