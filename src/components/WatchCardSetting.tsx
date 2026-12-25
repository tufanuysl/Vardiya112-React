import React, { useState } from 'react';
import { Watch } from 'lucide-react';
import { getWatchCardEnabled, setWatchCardEnabled } from '../utils/watchCard';
import { SettingsGroup, SettingsRow, SettingsSwitch } from './settings/SettingsUi';

/** Ayarlar > Alarmlar: nöbet başında saatte (ve telefonda) görünen kısa kart. */
export const WatchCardSetting: React.FC<{ isLight: boolean }> = ({ isLight }) => {
  const [on, setOn] = useState(getWatchCardEnabled);
  return (
    <SettingsGroup title="Akıllı saat" isLight={isLight}>
      <SettingsRow
        isLight={isLight}
        icon={<Watch className="w-5 h-5" />}
        label="Nöbet başında saatime kart gönder"
        hint="Bitiş saati ve sıradaki nöbet. Telefon bildirimleri saate kendiliğinden gider."
      >
        <SettingsSwitch
          isLight={isLight}
          checked={on}
          label="Nöbet başı kartı"
          onToggle={() => {
            setWatchCardEnabled(!on);
            setOn(!on);
          }}
        />
      </SettingsRow>
    </SettingsGroup>
  );
};
