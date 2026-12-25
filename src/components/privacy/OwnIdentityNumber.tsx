import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { IDENTITY_NUMBER_NOTICE, KVKK_TEXT_DATE } from '../../legal/kvkk';
import { deleteMyIdentityNumber, getMyIdentityNumber, OtherUnitError, saveMyIdentityNumber } from '../../services/identityNumbers';
import { isValidIdentityNumber } from '../../utils/identityNumber';
import { Btn, CheckRow, Field, Notice, Sheet, TextInput } from '../admin/ui';

type Status = 'loading' | 'empty' | 'saved' | 'blocked' | 'other-unit';

interface OwnIdentityNumber {
  status: Status;
  /** Okunamadıysa nedeni */
  error: string;
  open: () => void;
  sheet: React.ReactNode;
}

export const identityNumberHint = ({ status, error }: OwnIdentityNumber): string =>
  status === 'loading'
    ? 'Bakılıyor'
    : status === 'saved'
    ? 'Girdin. Çizelge çıktısında adının altında yazar'
    : status === 'empty'
    ? 'Girmedin. İstersen çizelge çıktısı için girebilirsin'
    : error;

/** Kişinin kendi T.C. kimlik numarası: önce KVKK açıklaması okunur, sonra numara girilir ya da silinir. */
export const useOwnIdentityNumber = ({
  unitId,
  isLight,
  onChanged,
  onFeedback,
}: {
  /** Güvenlik birimi; değilse null */
  unitId: string | null;
  isLight: boolean;
  onChanged?: () => void;
  onFeedback?: (title: string, message: string) => void;
}): OwnIdentityNumber => {
  const [number, setNumber] = useState('');
  const [status, setStatus] = useState<Status>('loading');
  const [error, setError] = useState('');
  const [opened, setOpened] = useState(false);

  const read = useCallback(async () => {
    if (!unitId) return setStatus('other-unit');
    setStatus('loading');
    try {
      const saved = await getMyIdentityNumber(unitId);
      setNumber(saved);
      setStatus(saved ? 'saved' : 'empty');
    } catch (err) {
      setError((err as Error).message);
      setStatus(err instanceof OtherUnitError ? 'other-unit' : 'blocked');
    }
  }, [unitId]);
  useEffect(() => void read(), [read]);

  const changed = (next: string, title: string, message: string) => {
    setNumber(next);
    setStatus(next ? 'saved' : 'empty');
    setOpened(false);
    onFeedback?.(title, message);
    onChanged?.();
  };

  return {
    status,
    error,
    open: () => setOpened(true),
    sheet:
      opened && unitId ? createPortal(
        <IdentityNumberSheet
          isLight={isLight}
          unitId={unitId}
          saved={number}
          blocked={status === 'blocked' ? error : ''}
          onRetry={() => void read()}
          onSaved={(next) => changed(next, 'Numaran kaydedildi', 'Güvenlik çizelgesinin çıktısında adının altında yazar.')}
          onDeleted={() => changed('', 'Numaran silindi', 'Bundan sonraki çıktılarda yer almaz.')}
          onClose={() => setOpened(false)}
        />,
        document.body
      ) : null,
  };
};

const IdentityNumberSheet: React.FC<{
  isLight: boolean;
  unitId: string;
  saved: string;
  blocked: string;
  onRetry: () => void;
  onSaved: (number: string) => void;
  onDeleted: () => void;
  onClose: () => void;
}> = ({ isLight, unitId, saved, blocked, onRetry, onSaved, onDeleted, onClose }) => {
  const [accepted, setAccepted] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  // Numara alanı metnin altında kalır; rıza verilince oraya geçilir
  useEffect(() => {
    if (accepted) input.current?.focus();
  }, [accepted]);
  const [value, setValue] = useState('');
  const [busy, setBusy] = useState<'' | 'save' | 'delete'>('');
  const [error, setError] = useState('');
  const run = async (kind: 'save' | 'delete', task: () => Promise<void>, done: () => void) => {
    setBusy(kind);
    setError('');
    try {
      await task();
      done();
    } catch (err) {
      setError((err as Error).message);
      setBusy('');
    }
  };
  const wrong = value.length === 11 && !isValidIdentityNumber(value);

  return (
    <Sheet
      title="T.C. kimlik numaran"
      note="Yalnız güvenlik çizelgesinin çıktısı için"
      isLight={isLight}
      layer="z-[120]"
      onClose={onClose}
      footer={
        blocked ? (
          <Btn kind="outline" onClick={onRetry}>
            Yeniden dene
          </Btn>
        ) : saved ? (
          <Btn kind="danger" busy={busy === 'delete'} onClick={() => void run('delete', () => deleteMyIdentityNumber(unitId), onDeleted)}>
            Numaramı sil
          </Btn>
        ) : (
          <Btn
            kind="green"
            big
            busy={busy === 'save'}
            disabled={!accepted || !isValidIdentityNumber(value)}
            onClick={() => void run('save', () => saveMyIdentityNumber(unitId, value), () => onSaved(value))}
          >
            Kaydet
          </Btn>
        )
      }
    >
      <section className="flex flex-col gap-2.5">
        <h3 className="text-base font-bold leading-snug">Önce bunu oku</h3>
        {IDENTITY_NUMBER_NOTICE.map((line) => (
          <p key={line} className="text-[15px] leading-relaxed">
            {line}
          </p>
        ))}
        <p className="text-sm leading-relaxed text-ya-sub">
          {`Haklarının tamamı Ayarlar içindeki Gizlilik ve KVKK sayfasında yazar. Metnin tarihi: ${KVKK_TEXT_DATE}.`}
        </p>
      </section>
      {blocked ? (
        <Notice tone="error">{blocked}</Notice>
      ) : saved ? (
        <Field label="Kayıtlı numaran" hint="Değiştirmek için önce sil, sonra yeniden gir.">
          <TextInput readOnly value={saved} />
        </Field>
      ) : (
        <>
          <CheckRow checked={accepted} onChange={setAccepted}>
            Açıklamayı okudum. Numaramın çizelge çıktısında kullanılmasına açık rıza veriyorum.
          </CheckRow>
          <Field label="Numaran" hint={wrong ? undefined : '11 hane, yalnız kendi numaran'}>
            <TextInput
              ref={input}
              inputMode="numeric"
              autoComplete="off"
              maxLength={11}
              disabled={!accepted}
              placeholder={accepted ? '' : 'Önce yukarıdaki kutuyu işaretle'}
              value={value}
              onChange={(e) => setValue(e.target.value.replace(/\D/g, '').slice(0, 11))}
            />
          </Field>
          {wrong && <Notice tone="error">Bu numara geçerli değil. Haneleri kontrol et.</Notice>}
        </>
      )}
      {error && <Notice tone="error">{error}</Notice>}
    </Sheet>
  );
};
