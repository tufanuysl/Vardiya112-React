// Backward-compatible facade re-exporting our centralized platform, API, file,
// permissions, and audio services so existing imports continue working seamlessly.

export {
  DEFAULT_CLOUD_API_BASE,
  getCustomApiBaseUrl,
  isTrustedApiBaseUrl,
  setCustomApiBaseUrl,
} from '../config/appConfig';

export {
  getCapacitorPlugins,
  getNativePlugin,
  getPlatformInfo,
  getSafeDeviceSummary,
  isCapacitorNative,
  isSafeExternalHttpUrl,
  openExternalSystemUrl,
  syncSystemChrome,
  triggerHaptic,
} from '../services/platform/platformService';

export {
  apiUrl,
  getApiBaseUrl,
  toAbsoluteApiUrl,
} from '../services/api/apiClient';

export {
  blobToBase64,
  shareOrOpenNativeFile,
  type FileDeliveryOptions as NativeFileShareOptions,
} from '../services/files/fileService';

export {
  requestCurrentLocation,
  type CoordinatesResult as NativeCoordinatesResult,
} from '../services/permissions/permissionService';

export { getNativeSpeechRecognitionPlugin } from '../services/audio/voiceInputService';
