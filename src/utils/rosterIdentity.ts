export function isGenericGroupLabel(label?: string | null): boolean {
  const raw = (label || '').trim();
  if (!raw) return true;
  const norm = raw.toLocaleLowerCase('tr-TR').replace(/\s+/g, ' ').trim();
  if (
    /^(\d+\s*\.?\s*(grup|gr|vardiya|ekip|küme|kume|tim|nöbet|nobet|bölük|boluk|posta)|(grup|gr|vardiya|ekip|küme|kume|tim|nöbet|nobet|posta)\s*\d+|[a-zçğıöşü]\s*(grubu|grup|vardiyası|vardiyasi|ekibi))$/i.test(
      norm,
    )
  ) {
    return true;
  }
  if (/^\d+\s*\.?$/.test(norm)) {
    return true;
  }
  return false;
}

export function resolveSlotPersonnelList(
  groupName?: string | null,
  groupMembersRaw?: string | null,
): string[] {
  const explicitMembers = (groupMembersRaw || '')
    .split(/[,;\n]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (explicitMembers.length > 0) {
    return explicitMembers;
  }
  const cleanGroupName = (groupName || '').trim();
  if (cleanGroupName && !isGenericGroupLabel(cleanGroupName)) {
    return [cleanGroupName];
  }
  return [];
}

export function buildPersonLockKey(personName: string): string {
  const trMap: Record<string, string> = {
    ç: 'c',
    Ç: 'c',
    ğ: 'g',
    Ğ: 'g',
    ı: 'i',
    İ: 'i',
    I: 'i',
    ö: 'o',
    Ö: 'o',
    ş: 's',
    Ş: 's',
    ü: 'u',
    Ü: 'u',
  };
  const replaced = (personName || '')
    .trim()
    .split('')
    .map((ch) => trMap[ch] || ch)
    .join('')
    .toLowerCase();
  const slug = replaced
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 80);
  return slug;
}
