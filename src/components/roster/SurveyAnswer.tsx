import React, { useEffect, useState } from 'react';
import { Check } from 'lucide-react';
import { answerSurvey, hasAnsweredSurvey } from '../../services/surveyService';
import { isSurveyOpen, type Survey } from '../../utils/survey';
import { stampTime } from '../admin/tr';
import { Btn, Notice } from '../admin/ui';

/** Personelin bildirim kutusunda anketin seçenekleri. Her anket bir kez yanıtlanır. */
export const SurveyAnswer: React.FC<{ unitId: string; surveyId: string; survey: Survey; preview: boolean }> = ({ unitId, surveyId, survey, preview }) => {
  const [state, setState] = useState<'checking' | 'open' | 'sending' | 'done'>(preview ? 'open' : 'checking');
  const [choice, setChoice] = useState<number | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (preview) return;
    let alive = true;
    void hasAnsweredSurvey(unitId, surveyId).then((yes) => alive && setState(yes ? 'done' : 'open'));
    return () => {
      alive = false;
    };
  }, [preview, unitId, surveyId]);

  if (state === 'done') {
    return (
      <p className="flex items-center gap-1.5 text-[15px] font-semibold text-ya-green">
        <Check className="w-[18px] h-[18px] shrink-0" aria-hidden="true" /> Yanıtın alındı
      </p>
    );
  }
  if (!isSurveyOpen(survey, Date.now())) return <p className="text-[15px] text-ya-sub">Bu anket bitti.</p>;

  const send = async () => {
    if (choice === null) return;
    setError('');
    setState('sending');
    try {
      await answerSurvey(unitId, surveyId, choice);
      setState('done');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Yanıt gönderilemedi. Biraz sonra yeniden dene.');
      setState('open');
    }
  };
  const locked = preview || state !== 'open';
  return (
    <div className="flex flex-col gap-2.5">
      <div role="radiogroup" aria-label="Yanıtın" className="flex flex-col gap-1.5">
        {survey.options.map((option, i) => (
          <label
            key={option}
            className={`min-h-12 px-3.5 py-2.5 rounded-[14px] border-2 flex items-center gap-3 text-[15px] leading-snug ${
              choice === i ? 'border-ya-greenbtn bg-ya-greensoft font-semibold' : 'border-ya-line bg-ya-card'
            } ${locked ? 'opacity-70' : 'cursor-pointer'}`}
          >
            <input
              type="radio"
              name={surveyId}
              className="w-[20px] h-[20px] shrink-0 accent-ya-greenbtn"
              checked={choice === i}
              disabled={locked}
              onChange={() => setChoice(i)}
            />
            <span className="min-w-0 break-words">{option}</span>
          </label>
        ))}
      </div>
      <p className="text-[13px] leading-snug text-ya-sub">
        {stampTime(survey.endsAt)} bitecek. Yanıtın adınla birlikte tutulmaz, gönderdikten sonra değiştiremezsin.
      </p>
      {error && <Notice tone="error">{error}</Notice>}
      {!preview && (
        <Btn kind="green" busy={state === 'sending'} disabled={choice === null || state !== 'open'} onClick={() => void send()}>
          Yanıtı gönder
        </Btn>
      )}
    </div>
  );
};
