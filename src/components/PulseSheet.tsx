import React, { useState } from 'react';
import { submitPulse } from '../services/pulseService';
import { PULSE_QUESTIONS, PULSE_SCALE_LABELS } from '../utils/pulse';
import { Btn, Notice, Sheet } from './admin/ui';

/** Ayarlar > Aylık nabız anketi: üç soru, 1-5. Yanıt kişiyle bağlanmadan birim toplamına eklenir. */
export const PulseSheet: React.FC<{ unitId: string; isLight: boolean; onClose: () => void }> = ({ unitId, isLight, onClose }) => {
  const [answers, setAnswers] = useState<number[]>(PULSE_QUESTIONS.map(() => 0));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const send = async () => {
    setBusy(true);
    setError(null);
    try {
      await submitPulse(unitId, answers);
      setDone(true);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet title="Aylık nabız anketi" layer="z-[120]" isLight={isLight} onClose={onClose} note="Üç soru. Kimin ne dediği kaydedilmez.">
      {done ? (
        <div className="flex flex-col gap-3">
          <Notice tone="ok">Teşekkürler, yanıtın birimin bu ayki toplamına eklendi.</Notice>
          <Btn onClick={onClose}>Kapat</Btn>
        </div>
      ) : (
        <div className="flex flex-col gap-4 text-ya-ink">
          {PULSE_QUESTIONS.map((q, i) => (
            <fieldset key={q} className="flex flex-col gap-2">
              <legend className="text-[15px] font-bold leading-snug mb-1">{q}</legend>
              <div className="grid grid-cols-5 gap-1.5" role="radiogroup" aria-label={q}>
                {[1, 2, 3, 4, 5].map((v) => (
                  <button
                    key={v}
                    type="button"
                    role="radio"
                    aria-checked={answers[i] === v}
                    onClick={() => setAnswers(answers.map((a, j) => (j === i ? v : a)))}
                    className={`h-12 rounded-xl border text-base font-bold cursor-pointer ${
                      answers[i] === v ? 'bg-ya-ink text-ya-bg border-ya-ink' : 'border-ya-line'
                    }`}
                  >
                    {v}
                  </button>
                ))}
              </div>
              <div className="flex justify-between text-[13px] text-ya-sub">
                <span>{PULSE_SCALE_LABELS[i][0]}</span>
                <span>{PULSE_SCALE_LABELS[i][1]}</span>
              </div>
            </fieldset>
          ))}
          {error && <Notice tone="error">{error}</Notice>}
          <p className="text-[13px] leading-snug text-ya-sub">
            Yanıtın adınla saklanmaz; yönetici yalnız birimin ortalamasını, en az 5 kişi yanıtladıysa görür. Ayda bir kez yanıtlanır.
          </p>
          <Btn kind="solid" busy={busy} disabled={answers.some((a) => a === 0)} onClick={send}>
            Gönder
          </Btn>
        </div>
      )}
    </Sheet>
  );
};
