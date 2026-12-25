/**
 * Aile sayfası (aile.html#<gizli kimlik>). Sunucu olmadan çalışır: kişinin uygulamadan yayınladığı
 * nöbet takvimini Firestore'dan herkese açık okuma yoluyla alır ve şu anki durumu gösterir.
 * Kimlik adresin # kısmında durur; tarayıcı onu Hosting'e göndermez.
 */
import { PRODUCTION_PROJECT_ID } from '../config/deployment';
import { computeFamilyStatus, parseFeedEvents, renderFamilyStatusHtml } from '../utils/familyStatus';
import { FAMILY_PAGE_COLLECTION, isFamilyPageToken } from '../utils/familyPage';

const show = (text: string) => {
  const main = document.getElementById('aile');
  if (main) main.textContent = text;
};

async function load(): Promise<void> {
  const token = decodeURIComponent(window.location.hash.replace(/^#/, '')).trim();
  if (!isFamilyPageToken(token)) {
    show('Sayfa bulunamadı. Linki kontrol edin.');
    return;
  }
  const url =
    `https://firestore.googleapis.com/v1/projects/${PRODUCTION_PROJECT_ID}/databases/(default)/documents/` +
    `${FAMILY_PAGE_COLLECTION}/${token}`;
  let content = '';
  try {
    const res = await fetch(url, { cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer' });
    if (res.status === 404 || res.status === 403) {
      show('Sayfa bulunamadı veya kapatıldı.');
      return;
    }
    if (!res.ok) throw new Error(String(res.status));
    const body = (await res.json()) as { fields?: { content?: { stringValue?: string } } };
    content = body.fields?.content?.stringValue || '';
  } catch {
    show('Sayfa şu anda açılamıyor. Biraz sonra yeniden deneyin.');
    return;
  }
  const now = new Date();
  const html = renderFamilyStatusHtml(computeFamilyStatus(parseFeedEvents(content), now), now);
  document.open();
  document.write(html);
  document.close();
}

void load();
