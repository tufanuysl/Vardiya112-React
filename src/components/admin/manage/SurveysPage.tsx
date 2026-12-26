import React, { useEffect, useState } from 'react';
import { Plus, X } from 'lucide-react';
import type { UnitAnnouncementDoc } from '../../../types';
import { deleteSurvey, endSurvey, getSurveyResult, publishSurvey } from '../../../services/surveyService';
import {
  isSurveyOpen,
  SURVEY_MAX_OPTIONS,
  SURVEY_MIN_ANSWERS,
  SURVEY_MIN_OPTIONS,
  SURVEY_OPTION_LENGTH,
  surveyDetails,
  surveyEnd,
  surveyOf,
  surveyPercent,
  surveyProblem,
  type Survey,
  type SurveyResult,
} from '../../../utils/survey';
import { accessErrorText, askConfirm } from '../accounts';
import { stampTime } from '../tr';
import { Btn, Card, Empty, Field, H2, IconBtn, LinkBtn, MoreMenu, Segmented, TextArea, TextInput } from '../ui';
import type { PageProps } from './pages';
import { PulseResults } from './PulsePage';

const LENGTHS = [
  { id: '3', label: '3 gün' },
  { id: '7', label: '1 hafta' },
  { id: '14', label: '2 hafta' },
  { id: '30', label: '1 ay' },
] as const;

type Length = (typeof LENGTHS)[number]['id'];

const NewSurvey: React.FC<PageProps> = ({ c }) => {
  const [question, setQuestion] = useState('');
  const [details, setDetails] = useState('');
  const [options, setOptions] = useState<string[]>(['', '']);
  const [length, setLength] = useState<Length>('7');
  const [everyUnit, setEveryUnit] = useState(false);
  const [busy, setBusy] = useState(false);
  const several = c.broadcastUnits.length > 1;
  const problem = surveyProblem(question, options);

  const publish = async () => {
    const units = everyUnit && several ? c.broadcastUnits : c.activeUnit ? [c.activeUnit] : [];
    if (units.length === 0) return;
    setBusy(true);
    const failed: string[] = [];
    let reason = '';
    for (const unit of units) {
      try {
        await publishSurvey({
          unitId: unit.id,
          question,
          details,
          options,
          endsAt: surveyEnd(new Date(), Number(length)),
          authorName: c.adminName,
        });
      } catch (err) {
        failed.push(unit.name);
        reason = accessErrorText(err);
      }
    }
    setBusy(false);
    if (failed.length === units.length) {
      c.onTriggerToast('Anket yayınlanamadı', reason);
      return;
    }
    // Form boşalır; yoksa yeniden denemede anketi alan birimlere ikinci kez gider
    setQuestion('');
    setDetails('');
    setOptions(['', '']);
    if (failed.length > 0) c.onTriggerToast('Anket bazı birimlere gitmedi', `${failed.join(' ve ')} için yayınlanamadı. O birimi seçip yeniden yayınla.`);
    else c.onTriggerToast('Anket yayınlandı', 'Personelin bildirim kutusuna düştü.');
  };

  return (
    <section className="flex flex-col gap-4">
      <H2>Yeni anket</H2>
      {several && (
        <Segmented
          label="Kime?"
          value={everyUnit ? 'units' : 'unit'}
          options={[
            { id: 'unit', label: 'Bu birime' },
            { id: 'units', label: 'Bütün birimlere' },
          ]}
          onChange={(v) => setEveryUnit(v === 'units')}
        />
      )}
      <Field label="Soru">
        <TextInput value={question} maxLength={140} placeholder="Ör. Yılbaşı yemeği hangi gün olsun?" onChange={(e) => setQuestion(e.target.value)} />
      </Field>
      <Field label="Açıklama" hint="İstersen boş bırak.">
        <TextArea rows={2} value={details} maxLength={1000} onChange={(e) => setDetails(e.target.value)} />
      </Field>
      <fieldset className="min-w-0 flex flex-col gap-2">
        <legend className="mb-1.5 text-[15px] lg:text-sm font-bold leading-snug">Seçenekler</legend>
        {options.map((option, i) => (
          <div key={i} className="flex items-center gap-1">
            <TextInput
              aria-label={`${i + 1}. seçenek`}
              value={option}
              maxLength={SURVEY_OPTION_LENGTH}
              placeholder={`${i + 1}. seçenek`}
              onChange={(e) => setOptions(options.map((o, x) => (x === i ? e.target.value : o)))}
            />
            {options.length > SURVEY_MIN_OPTIONS && (
              <IconBtn label={`${i + 1}. seçeneği çıkar`} onClick={() => setOptions(options.filter((_, x) => x !== i))}>
                <X className="w-5 h-5" aria-hidden="true" />
              </IconBtn>
            )}
          </div>
        ))}
        {options.length < SURVEY_MAX_OPTIONS && (
          <LinkBtn className="self-start inline-flex items-center gap-1.5" onClick={() => setOptions([...options, ''])}>
            <Plus className="w-[18px] h-[18px]" aria-hidden="true" /> Seçenek ekle
          </LinkBtn>
        )}
      </fieldset>
      <div className="flex flex-col gap-1.5">
        <p aria-hidden="true" className="text-[15px] lg:text-sm font-bold leading-snug">
          Ne kadar açık kalsın?
        </p>
        <Segmented label="Ne kadar açık kalsın?" value={length} options={LENGTHS.map((l) => ({ ...l }))} onChange={setLength} />
      </div>
      <p className="text-sm leading-relaxed text-ya-sub">
        Kimin hangi yanıtı verdiği tutulmaz, sen de göremezsin. Sonuç en az {SURVEY_MIN_ANSWERS} kişi yanıtlayınca açılır.
      </p>
      <Btn kind="green" big busy={busy} disabled={c.isReadOnlyPreviewMode || Boolean(problem)} onClick={() => void publish()}>
        Anketi yayınla
      </Btn>
      {problem && (question.trim() || options.some((o) => o.trim())) && <p className="-mt-2 text-sm text-ya-sub">{problem}</p>}
    </section>
  );
};

const SurveyCard: React.FC<PageProps & { ann: UnitAnnouncementDoc; survey: Survey; now: number }> = ({ c, ann, survey, now }) => {
  const [result, setResult] = useState<SurveyResult | null | undefined>(undefined);
  const [round, setRound] = useState(0);
  const open = isSurveyOpen(survey, now);
  useEffect(() => {
    let alive = true;
    void getSurveyResult(ann.unitId, ann.id).then((r) => alive && setResult(r));
    return () => {
      alive = false;
    };
  }, [ann.unitId, ann.id, round]);

  const run = async (job: () => Promise<void>, done: string, failed: string) => {
    try {
      await job();
      c.onTriggerToast(done, `“${ann.title}”`);
    } catch (err) {
      c.onTriggerToast(failed, accessErrorText(err));
    }
  };
  const details = surveyDetails(ann, survey);
  const canEdit = c.uiContext.canManageSettings && !c.isReadOnlyPreviewMode;
  const best = result ? Math.max(...result.votes) : 0;

  return (
    <Card className="pl-4 pr-1.5 pt-1.5 pb-4">
      <div className="flex items-start gap-1">
        <h3 className="flex-1 min-w-0 pt-2.5 text-base font-bold leading-snug break-words">{ann.title}</h3>
        {canEdit && (
          <MoreMenu
            label={`${ann.title} için işlemler`}
            items={[
              open && {
                label: 'Anketi şimdi bitir',
                onClick: () =>
                  askConfirm(
                    c,
                    { title: 'Anket bitirilsin mi?', description: 'Artık kimse yanıt veremez. Sonuç burada kalır.', confirmLabel: 'Bitir' },
                    () => run(() => endSurvey(ann.unitId, ann.id), 'Anket bitti', 'Anket bitirilemedi')
                  ),
              },
              {
                label: 'Anketi sil',
                danger: true,
                onClick: () =>
                  askConfirm(
                    c,
                    {
                      title: 'Anket silinsin mi?',
                      description: `“${ann.title}” sonuçlarıyla birlikte silinir, geri gelmez.`,
                      confirmLabel: 'Anketi sil',
                      variant: 'danger',
                    },
                    () => run(() => deleteSurvey(ann.unitId, ann.id), 'Anket silindi', 'Anket silinemedi')
                  ),
              },
            ]}
          />
        )}
      </div>
      <div className="pr-2.5 flex flex-col gap-3">
        <p className="text-sm leading-snug text-ya-sub">
          {[`${stampTime(survey.endsAt)} ${open ? 'bitecek' : 'bitti'}`, result ? `${result.count} yanıt` : ''].filter(Boolean).join(', ')}
        </p>
        {details && <p className="text-[15px] leading-relaxed whitespace-pre-wrap break-words">{details}</p>}
        <ul className="flex flex-col gap-2.5">
          {survey.options.map((option, i) => (
            <li key={option} className="text-[15px] leading-snug">
              <div className="flex items-baseline justify-between gap-3">
                <span className={`min-w-0 break-words ${result && best > 0 && result.votes[i] === best ? 'font-bold' : ''}`}>{option}</span>
                {result && (
                  <span className="shrink-0 tabular-nums">
                    %{surveyPercent(result, i)} <span className="text-ya-sub">({result.votes[i]} kişi)</span>
                  </span>
                )}
              </div>
              {result && (
                <span aria-hidden="true" className="mt-1.5 block h-2 rounded-full bg-ya-select overflow-hidden">
                  <span className="block h-full rounded-full bg-ya-greenbtn" style={{ width: `${surveyPercent(result, i)}%` }} />
                </span>
              )}
            </li>
          ))}
        </ul>
        {result === null && (
          <p className="text-sm leading-snug text-ya-sub">
            {open ? `Sonuç en az ${SURVEY_MIN_ANSWERS} kişi yanıtlayınca burada görünür.` : `${SURVEY_MIN_ANSWERS} kişiden az yanıt geldiği için sonuç gösterilmiyor.`}
          </p>
        )}
        {open && (
          <LinkBtn className="self-start" onClick={() => setRound((n) => n + 1)}>
            Sonucu yenile
          </LinkBtn>
        )}
      </div>
    </Card>
  );
};

/** Yönetim > Anketler: birime soru sorma, sonuçlar ve personelin ayda bir yanıtladığı sabit üç soru. */
export const SurveysPage: React.FC<PageProps> = ({ c, wide }) => {
  // Süresi dolan anket sayfa açıkken de bitenlere geçsin
  const [, tick] = useState(0);
  useEffect(() => {
    const timer = window.setInterval(() => tick((n) => n + 1), 15_000);
    return () => window.clearInterval(timer);
  }, []);
  const now = Date.now();
  if (!c.activeUnit) return <Empty>Anket yapmak için kayıtlı bir birim seç.</Empty>;

  const surveys = c.activeUnitAnnouncements.flatMap((ann) => {
    const survey = surveyOf(ann);
    return survey ? [{ ann, survey }] : [];
  });
  const open = surveys.filter((s) => isSurveyOpen(s.survey, now));
  const ended = surveys.filter((s) => !isSurveyOpen(s.survey, now));
  const cards = (list: typeof surveys) => list.map((s) => <SurveyCard key={s.ann.id} c={c} wide={wide} ann={s.ann} survey={s.survey} now={now} />);

  const results = (
    <div className="min-w-0 flex flex-col gap-7">
      <section className="flex flex-col gap-2.5">
        <H2>Açık anketler</H2>
        {open.length > 0 ? cards(open) : <Empty>Açık anket yok.</Empty>}
      </section>
      {ended.length > 0 && (
        <section className="flex flex-col gap-2.5">
          <H2>Biten anketler</H2>
          {cards(ended)}
        </section>
      )}
      <PulseResults unitId={c.activeUnit.id} />
    </div>
  );
  const form = c.uiContext.canManageSettings && <NewSurvey key={c.activeUnit.id} c={c} wide={wide} />;

  return wide && form ? (
    <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] gap-7 items-start">
      {form}
      {results}
    </div>
  ) : (
    <div className="flex flex-col gap-7">
      {form}
      {results}
    </div>
  );
};
