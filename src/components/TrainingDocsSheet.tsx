import React, { useEffect, useState } from 'react';
import { getTrainingDocs, saveTrainingDocs, TRAINING_DOCS_CHANGED_EVENT } from '../services/trainingDocsService';
import { daysUntil, docStatus, sanitizeDoc, sortDocs, type TrainingDoc } from '../utils/trainingDocs';
import { Btn, Card, Empty, Field, LinkBtn, Sheet, TextInput } from './admin/ui';

const fmt = (iso: string) => {
  if (!iso) return '';
  const [y, m, d] = iso.split('-');
  return `${d}.${m}.${y}`;
};

const statusLine = (doc: TrainingDoc, now: Date): { text: string; tone: string } => {
  const left = daysUntil(doc.expiresOn, now);
  switch (docStatus(doc, now)) {
    case 'expired':
      return { text: `Süresi ${fmt(doc.expiresOn)} tarihinde doldu`, tone: 'text-ya-red font-semibold' };
    case 'soon':
      return { text: left === 0 ? 'Bugün bitiyor' : `${left} gün sonra bitiyor (${fmt(doc.expiresOn)})`, tone: 'text-amber-600 font-semibold' };
    case 'ok':
      return { text: `Geçerli, ${fmt(doc.expiresOn)} tarihine kadar`, tone: 'text-ya-sub' };
    default:
      return { text: doc.takenOn ? `${fmt(doc.takenOn)} tarihinde alındı` : 'Bitiş tarihi yok', tone: 'text-ya-sub' };
  }
};

const empty = { id: '', title: '', takenOn: '', expiresOn: '', note: '' };

/** Ayarlar > Eğitim ve belgelerim: eğitimler ve süreli belgeler, bitmeden önce hatırlatma. */
export const TrainingDocsSheet: React.FC<{ isLight: boolean; onClose: () => void }> = ({ isLight, onClose }) => {
  const [docs, setDocs] = useState<TrainingDoc[]>(() => getTrainingDocs());
  const [form, setForm] = useState<TrainingDoc | null>(null);
  const now = new Date();

  useEffect(() => {
    const sync = () => setDocs(getTrainingDocs());
    window.addEventListener(TRAINING_DOCS_CHANGED_EVENT, sync);
    return () => window.removeEventListener(TRAINING_DOCS_CHANGED_EVENT, sync);
  }, []);

  const commit = (next: TrainingDoc[]) => {
    setDocs(next);
    saveTrainingDocs(next);
  };

  const save = () => {
    if (!form) return;
    const clean = sanitizeDoc(form);
    if (!clean) return;
    commit(form.id ? docs.map((d) => (d.id === form.id ? clean : d)) : [...docs, clean]);
    setForm(null);
  };

  return (
    <Sheet title="Eğitim ve belgelerim" layer="z-[120]" isLight={isLight} onClose={onClose} note="Bitiş tarihinden 30 ve 7 gün önce haber verir.">
      {form ? (
        <div className="flex flex-col gap-3 text-ya-ink">
          <Field label="Adı" hint="Ör. İlk yardım sertifikası, telsiz eğitimi">
            <TextInput value={form.title} maxLength={80} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          </Field>
          <div className="grid grid-cols-2 gap-3 items-start">
            <Field label="Alındığı gün" hint="İsteğe bağlı">
              <TextInput type="date" value={form.takenOn} onChange={(e) => setForm({ ...form, takenOn: e.target.value })} />
            </Field>
            <Field label="Geçerlilik sonu" hint="Yoksa boş bırak">
              <TextInput type="date" value={form.expiresOn} onChange={(e) => setForm({ ...form, expiresOn: e.target.value })} />
            </Field>
          </div>
          <Field label="Not" hint="İsteğe bağlı">
            <TextInput value={form.note} maxLength={200} onChange={(e) => setForm({ ...form, note: e.target.value })} />
          </Field>
          <p className="text-[13px] leading-snug text-ya-sub">Bu liste yalnız bu telefonda durur; yöneticin görmez.</p>
          <div className="flex gap-2.5">
            <Btn className="flex-1" onClick={() => setForm(null)}>
              Vazgeç
            </Btn>
            <Btn kind="solid" className="flex-1" disabled={!form.title.trim()} onClick={save}>
              Kaydet
            </Btn>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-3 text-ya-ink">
          <Btn kind="solid" className="self-start" onClick={() => setForm({ ...empty })}>
            Eğitim ya da belge ekle
          </Btn>
          {docs.length === 0 ? (
            <Empty>Henüz eklediğin eğitim ya da belge yok.</Empty>
          ) : (
            sortDocs(docs).map((d) => {
              const line = statusLine(d, now);
              return (
                <Card key={d.id} className="p-4 flex flex-col gap-1">
                  <p className="text-[15px] font-bold leading-snug break-words">{d.title}</p>
                  <p className={`text-[14px] leading-snug ${line.tone}`}>{line.text}</p>
                  {d.note && <p className="text-[13px] leading-snug text-ya-sub break-words">{d.note}</p>}
                  <div className="flex gap-4 pt-1">
                    <LinkBtn onClick={() => setForm({ ...d })}>Düzenle</LinkBtn>
                    <LinkBtn onClick={() => commit(docs.filter((x) => x.id !== d.id))}>Sil</LinkBtn>
                  </div>
                </Card>
              );
            })
          )}
        </div>
      )}
    </Sheet>
  );
};
