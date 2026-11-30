// Centralized React Hooks for Connectivity, App Lifecycle (Foreground/Background)
// and Android Hardware Back Button handling across Web, PWA, and Capacitor.

import { useEffect, useRef, useState } from 'react';
import {
  getPlatformInfo,
  subscribeAppLifecycle,
  subscribeHardwareBackButton,
  subscribeOnlineStatus,
} from '../services/platform/platformService';

export function useOnlineStatus(): boolean {
  const [isOnline, setIsOnline] = useState<boolean>(() => getPlatformInfo().isOnline);

  useEffect(() => {
    return subscribeOnlineStatus((online) => {
      setIsOnline(online);
    });
  }, []);

  return isOnline;
}

export function useAppLifecycle(callbacks: {
  onResume?: () => void;
  onPause?: () => void;
}): void {
  const onResumeRef = useRef(callbacks.onResume);
  const onPauseRef = useRef(callbacks.onPause);
  onResumeRef.current = callbacks.onResume;
  onPauseRef.current = callbacks.onPause;

  useEffect(() => {
    return subscribeAppLifecycle((isActive) => {
      if (isActive) {
        onResumeRef.current?.();
      } else {
        onPauseRef.current?.();
      }
    });
  }, []);
}

export function useAndroidBackButton(onBack: () => boolean): void {
  const onBackRef = useRef(onBack);
  onBackRef.current = onBack;

  useEffect(() => {
    return subscribeHardwareBackButton(() => onBackRef.current());
  }, []);
}
