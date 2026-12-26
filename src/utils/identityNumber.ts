/**
 * T.C. kimlik numarası yardımcıları. Numara çizelge verisinde tutulmaz; yalnız kişinin kendi girdiği
 * korumalı kayıtta (units/{birim}/identityNumbers) durur.
 */

/** Önünde ve arkasında başka rakam olmayan 11 haneli numara (0 ile başlayan telefonlar sayılmaz). */
const EMBEDDED = /(^|[^0-9])[1-9][0-9]{10}(?![0-9])/;

export const containsIdentityNumber = (text: string): boolean => EMBEDDED.test(text || '');

/** Adın sonuna yazılmış numarayı ayırır: "AD SOYAD - 1234…" → "AD SOYAD". */
export const nameWithoutNumber = (label: string): string => {
  const clean = (label || '').trim();
  return clean.replace(/[\s\-–—/(]*[0-9]{10,11}\)?\s*$/, '').trim() || clean.replace(/[0-9]{10,11}/g, '').trim();
};

/** Nüfus idaresinin denetim hanelerini de tutturan 11 haneli numara mı? */
export const isValidIdentityNumber = (value: string): boolean => {
  if (!/^[1-9][0-9]{10}$/.test(value)) return false;
  const d = Array.from(value, Number);
  const odd = d[0] + d[2] + d[4] + d[6] + d[8];
  const even = d[1] + d[3] + d[5] + d[7];
  const tenth = (((odd * 7 - even) % 10) + 10) % 10;
  const eleventh = d.slice(0, 10).reduce((sum, n) => sum + n, 0) % 10;
  return d[9] === tenth && d[10] === eleventh;
};

/**
 * Eski sürümlerin çıktı ayarlarına yazdığı numaraları siler; öteki ayarlara dokunmaz.
 * Silinecek bir şey yoksa metni aynen döndürür.
 */
export const stripIdentityNumbers = (metaJson: string): string => {
  if (!metaJson) return metaJson;
  try {
    const meta = JSON.parse(metaJson) as Record<string, unknown>;
    const saved = meta?.personnelIds;
    if (!saved || typeof saved !== 'object' || Object.keys(saved).length === 0) return metaJson;
    delete meta.personnelIds;
    return JSON.stringify(meta);
  } catch {
    return containsIdentityNumber(metaJson) ? '' : metaJson;
  }
};
