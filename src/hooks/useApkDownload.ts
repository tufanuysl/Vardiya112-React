import { useState } from 'react';
import { auth } from '../firebase';
import { downloadPublishedApk } from '../services/appUpdateService';

export interface ApkDownload {
  busy: boolean;
  /** İndirilirken yüzde, bitince ne yapılacağı, olmadıysa nedeni */
  message: string;
  failed: boolean;
  start: () => Promise<void>;
}

/** Yayındaki Android uygulamasını (APK) indirir. */
export const useApkDownload = (): ApkDownload => {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [failed, setFailed] = useState(false);
  const start = async () => {
    if (busy) return;
    setFailed(false);
    if (!auth.currentUser) {
      setMessage('Önce giriş yap. Sonra Ayarlar sayfasında aynı düğmeye bas.');
      return;
    }
    setBusy(true);
    setMessage('İndiriliyor');
    try {
      const version = await downloadPublishedApk((percent) => setMessage(`İndiriliyor, %${percent}`));
      setMessage(`${version} indirildi. İndirilen dosyaya dokunup kur.`);
    } catch (err) {
      setFailed(true);
      setMessage(err instanceof Error && !(err as { code?: string }).code ? err.message : 'İndirilemedi. İnternetini kontrol edip yeniden dene.');
    } finally {
      setBusy(false);
    }
  };
  return { busy, message, failed, start };
};
