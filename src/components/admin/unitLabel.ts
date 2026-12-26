import type { InstitutionUnitDoc } from '../../types';
import { getInstitutionMeta } from '../../services/institutionUnitService';

type UnitLike = Pick<InstitutionUnitDoc, 'name' | 'city' | 'institutionType'>;

const lower = (text?: string) => (text || '').trim().toLocaleLowerCase('tr-TR');

/** Türü tek başına anlatmayan sözcükler; "Acil Çağrı Merkezi" adı "Çağrı Alıcı" demek değildir. */
const COMMON = new Set(['112', 'açm', 'çağrı', 'personel', 'birim', 'birimi', 'diğer']);

/** Birimin türü. Adı zaten söylüyorsa boş döner: "Kütahya 112 Çağrı Alıcı Birimi" yanına "Çağrı Alıcı" yazılmaz. */
export const unitTypeNote = (unit: UnitLike): string => {
  const type = getInstitutionMeta(unit.institutionType).shortLabel;
  const words = lower(type).split(/[^\p{L}\d]+/u).filter((w) => w && !COMMON.has(w));
  const name = lower(unit.name);
  return words.length === 0 || words.some((w) => name.includes(w)) ? '' : type;
};

/** Birim adının altındaki kısa satır: adında geçmeyen tür ve il. Eklenecek bir şey yoksa boş döner. */
export const unitNote = (unit: UnitLike): string => {
  const city = (unit.city || '').trim();
  return [unitTypeNote(unit), lower(unit.name).includes(lower(city)) ? '' : city].filter(Boolean).join(', ');
};

/** Adı ve varsa kısa satırı tek satırda: "Merkez, Çağrı Alıcı, Kütahya" */
export const unitLine = (unit: UnitLike): string => [unit.name, unitNote(unit)].filter(Boolean).join(', ');

/** Kurumdaki birimi tek sözle anar: "Güvenlik". Aynı türden iki birim varsa tam adını yazar. */
export const unitWord = (unit: InstitutionUnitDoc, all: ReadonlyArray<InstitutionUnitDoc>): string => {
  const word = getInstitutionMeta(unit.institutionType).shortLabel;
  return word.endsWith('…') || all.some((u) => u.id !== unit.id && u.institutionType === unit.institutionType) ? unit.name : word;
};
