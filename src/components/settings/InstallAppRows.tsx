import React, { useState } from 'react';
import { Download, Smartphone } from 'lucide-react';
import { usePWAInstall } from '../../hooks/usePWAInstall';
import { isDesktopAdminOnlyMode } from '../../services/platform/platformService';
import { SettingsRow } from './SettingsUi';

/** Yalnız tarayıcıda görünür: Android uygulamasını indirme ve ana ekrana ekleme. */
export const InstallAppRows: React.FC<{ isLight: boolean; onDownloadApk: () => void }> = ({
  isLight,
  onDownloadApk,
}) => {
  const { isInstallable, isInstalled, isIOS, isNative, install } = usePWAInstall();
  const [showIosSteps, setShowIosSteps] = useState(false);
  if (isNative || isDesktopAdminOnlyMode()) return null;
  return (
    <>
      {!isIOS && (
        <SettingsRow
          isLight={isLight}
          icon={<Download className="w-5 h-5" />}
          label="Android uygulamasını indir"
          hint="Android uyarırsa “Bu kaynaktan izin ver” seçeneğini aç"
          isAction
          onClick={onDownloadApk}
        />
      )}
      {!isInstalled && isInstallable && (
        <SettingsRow
          isLight={isLight}
          icon={<Smartphone className="w-5 h-5" />}
          label="Web uygulaması olarak kur"
          isAction
          onClick={() => void install()}
        />
      )}
      {!isInstalled && isIOS && (
        <SettingsRow
          isLight={isLight}
          icon={<Smartphone className="w-5 h-5" />}
          label="iPhone ana ekranına ekle"
          hint={
            showIosSteps
              ? 'Safari’de Paylaş düğmesine, sonra “Ana Ekrana Ekle”ye dokun.'
              : undefined
          }
          isAction
          onClick={() => setShowIosSteps((v) => !v)}
        />
      )}
    </>
  );
};
