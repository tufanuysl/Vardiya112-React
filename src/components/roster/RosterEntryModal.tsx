import React, { useState } from 'react';
import { ChevronRight, FileText, Trash2 } from 'lucide-react';
import type { User } from 'firebase/auth';
import type { InstitutionUnitDoc, NoteItem, RosterRecordType, UnitRosterNoteDoc } from '../../types';
import type { groupConsecutiveRecords } from '../../shiftEngine';
import { deleteUnitRosterNoteFromCloud } from '../../services/institutionUnitService';
import { resolvePrivateAttachmentDownloadUrl } from '../../services/privateAttachmentService';
import type { ReportPhotoAttachment } from '../../utils/reportPhotoUtils';
import type { PreviewDocumentItem } from '../DocumentViewerModal';
import { OfficialLeavePetitionPaper, OfficialShiftSwapPaper } from '../OfficialLeaveSwapForms';
import { ReportPhotoUploadBox } from '../ReportPhotoUploadBox';
import { VardiyaGoogleAuthCard } from '../VardiyaGoogleAuthCard';
import { PaperPanel } from '../admin/OfficialPaper';
import { dayCount, dayMonth, dayRange, plainDesc, recordWord } from '../admin/tr';
import { Btn, Card, Field, H2, IconBtn, Notice, Row, Segmented, Select, Sheet, TextArea, TextInput } from '../admin/ui';
import { isSamePersonTR } from './rosterMeta';

export type LeaveSubType = 'Yıllık İzin' | 'İdari İzin' | 'Ücretsiz İzin' | 'Raporlu' | 'Mazeret İzni';

type Setter<T> = React.Dispatch<React.SetStateAction<T>>;

export interface RosterEntryModalProps {
  isLight: boolean;
  onClose: () => void;
  activeUnit: InstitutionUnitDoc | null;
  /** Teknik ve güvenlik: grup sorulmaz */
  personBased: boolean;
  entryStartDate: string;
  setEntryStartDate: Setter<string>;
  entryEndDate: string;
  setEntryEndDate: Setter<string>;
  entryGroupIdx: number;
  setEntryGroupIdx: Setter<number>;
  entryPersonName: string;
  setEntryPersonName: Setter<string>;
  entryType: RosterRecordType;
  setEntryType: Setter<RosterRecordType>;
  entryLeaveSubType: LeaveSubType;
  setEntryLeaveSubType: Setter<LeaveSubType>;
  entryShiftType: 'GUNDUZ' | 'AKSAM';
  setEntryShiftType: Setter<'GUNDUZ' | 'AKSAM'>;
  entrySwapWithPerson: string;
  setEntrySwapWithPerson: Setter<string>;
  entrySwapTargetDate: string;
  setEntrySwapTargetDate: Setter<string>;
  entryApplicantTitle: string;
  setEntryApplicantTitle: Setter<string>;
  entryReportPhoto: ReportPhotoAttachment | null;
  setEntryReportPhoto: Setter<ReportPhotoAttachment | null>;
  entryDesc: string;
  setEntryDesc: Setter<string>;
  entryError: string;
  setEntryError: Setter<string>;
  entrySaving: boolean;
  groupNames: string[];
  localNotes: NoteItem[];
  waitingCount: number;
  /** Onay bekleyen talepler Onaylar sayfasında imzalanır */
  onOpenApprovals?: () => void;
  matchingLocalNotesForDate: ReturnType<typeof groupConsecutiveRecords<NoteItem>>;
  matchingCloudNotesForDate: ReturnType<typeof groupConsecutiveRecords<UnitRosterNoteDoc>>;
  allTablePersonnel: Array<{ name: string; groupIdx: number; groupName: string }>;
  currentUser: User | null;
  isAuthorizedAdmin: boolean;
  setPreviewDoc: Setter<PreviewDocumentItem | null>;
  handleSaveTableEntry: () => Promise<void>;
  onSaveLocalNotes?: (nextLocalNotes: NoteItem[]) => void;
  onTriggerToast?: (title: string, message: string) => void;
}

const NO_NAME = '........................';

/** Yöneticinin çizelgeye izin, takas, icap, ek nöbet ve not işlediği pencere */
export const RosterEntryModal: React.FC<RosterEntryModalProps> = (p) => {
  const [deleting, setDeleting] = useState('');
  const { entryType, activeUnit, allTablePersonnel: people } = p;
  const isLeave = entryType === 'İzin / Rapor';
  const isSwap = entryType === 'Nöbet Değişimi';
  const hasEnd = isLeave || entryType === 'İcap Nöbeti' || entryType === 'Nöbet Boşa Çıkarma' || entryType === '24 Saat Nöbet';
  const hasShift = entryType === 'Ek Nöbet' || entryType === 'İcap Nöbeti' || isSwap;
  const days = hasEnd && p.entryEndDate >= p.entryStartDate ? dayCount(p.entryStartDate, p.entryEndDate) : 1;
  const person = p.entryPersonName.trim();

  const explain =
    entryType === '24 Saat Nöbet'
      ? 'Seçilen günlere 24 yazılır ve aylık saate 24 saat eklenir.'
      : entryType === 'Nöbet Boşa Çıkarma'
        ? 'Kişinin o günkü nöbeti çizelgeden kaldırılır.'
        : '';

  const personSelect = (value: string, onChange: (name: string) => void, empty: string) =>
    people.length > 0 ? (
      <Select value={people.some((x) => x.name === value) ? value : ''} onChange={(e) => onChange(e.target.value)}>
        <option value="">{empty}</option>
        {people.map((x, i) => (
          <option key={`${x.name}-${i}`} value={x.name}>
            {p.personBased ? x.name : `${x.name}, ${x.groupName}`}
          </option>
        ))}
      </Select>
    ) : (
      <TextInput value={value} maxLength={80} placeholder="Adı soyadı" onChange={(e) => onChange(e.target.value)} />
    );

  const openReport = async (name: string, note: UnitRosterNoteDoc) => {
    try {
      const url = note.attachmentDataUrl || (await resolvePrivateAttachmentDownloadUrl(note.attachmentStoragePath));
      if (!url) {
        p.setEntryError('Rapor açılamadı. Bu belgeyi görme yetkin olmayabilir.');
        return;
      }
      p.setPreviewDoc({ title: `${name}, rapor`, fileName: note.attachmentName || 'rapor_fotografi.jpg', mimeType: note.attachmentType || 'image/jpeg', dataUrl: url });
    } catch {
      p.setEntryError('Rapor açılamadı. Yeniden dene.');
    }
  };

  const deleteRecord = async (key: string, items: UnitRosterNoteDoc[]) => {
    if (!activeUnit) return;
    setDeleting(key);
    try {
      await Promise.all(items.map((n) => deleteUnitRosterNoteFromCloud(activeUnit.id, n.id)));
      p.onTriggerToast?.('Kayıt silindi', 'Çizelge güncellendi.');
    } catch {
      p.setEntryError('Kayıt silinemedi. Yeniden dene.');
    } finally {
      setDeleting('');
    }
  };

  const form = !p.currentUser ? (
    <VardiyaGoogleAuthCard isLight={p.isLight} compact onError={(msg) => p.setEntryError(msg)} />
  ) : !p.isAuthorizedAdmin ? (
    <Notice>Bu birimin çizelgesine kayıt girme yetkin yok. Yetkiyi ana yönetici verir.</Notice>
  ) : (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Kim?">
          {personSelect(
            p.entryPersonName,
            (name) => {
              p.setEntryPersonName(name);
              const found = people.find((x) => x.name === name);
              if (found) p.setEntryGroupIdx(found.groupIdx);
            },
            'Kişi seç'
          )}
        </Field>
        <Field label="Ne girilecek?">
          <Select
            value={isLeave ? `LEAVE:${p.entryLeaveSubType}` : entryType}
            onChange={(e) => {
              const raw = e.target.value;
              if (raw.startsWith('LEAVE:')) {
                p.setEntryType('İzin / Rapor');
                p.setEntryLeaveSubType(raw.slice(6) as LeaveSubType);
              } else {
                p.setEntryType(raw as RosterRecordType);
              }
            }}
          >
            <optgroup label="İzin">
              <option value="LEAVE:Yıllık İzin">Yıllık izin</option>
              <option value="LEAVE:Mazeret İzni">Mazeret izni</option>
              <option value="LEAVE:İdari İzin">İdari izin</option>
              <option value="LEAVE:Ücretsiz İzin">Ücretsiz izin</option>
              <option value="LEAVE:Raporlu">Rapor</option>
            </optgroup>
            <optgroup label="Nöbet">
              <option value="Nöbet Değişimi">Nöbet takası</option>
              <option value="İcap Nöbeti">İcap</option>
              <option value="Ek Nöbet">Ek nöbet</option>
              <option value="24 Saat Nöbet">24 saat nöbet</option>
              <option value="Nöbet Boşa Çıkarma">Nöbeti boşa çıkar</option>
            </optgroup>
            <optgroup label="Öteki">
              <option value="Not">Çizelge notu</option>
            </optgroup>
          </Select>
        </Field>
        {people.length === 0 && !p.personBased && (
          <Field label="Grubu">
            <Select value={p.entryGroupIdx} onChange={(e) => p.setEntryGroupIdx(Number(e.target.value))}>
              {p.groupNames.map((name, i) => (
                <option key={i} value={i}>
                  {name}
                </option>
              ))}
            </Select>
          </Field>
        )}
        <Field label={hasEnd ? 'Başlangıç' : 'Tarih'}>
          <TextInput type="date" value={p.entryStartDate} onChange={(e) => p.setEntryStartDate(e.target.value)} />
        </Field>
        {hasEnd && (
          <Field label="Bitiş" hint={p.entryEndDate && p.entryEndDate >= p.entryStartDate ? `${days} gün` : 'Tek günse boş bırak'}>
            <TextInput type="date" value={p.entryEndDate} min={p.entryStartDate} onChange={(e) => p.setEntryEndDate(e.target.value)} />
          </Field>
        )}
        {isSwap && (
          <>
            <Field label="Kiminle?">{personSelect(p.entrySwapWithPerson, p.setEntrySwapWithPerson, 'Karşı kişiyi seç')}</Field>
            <Field label="Karşılığındaki gün" hint="İstersen boş bırak">
              <TextInput type="date" value={p.entrySwapTargetDate} onChange={(e) => p.setEntrySwapTargetDate(e.target.value)} />
            </Field>
          </>
        )}
      </div>

      {hasShift && (
        <div className="flex flex-col gap-1.5">
          <H2>Hangi nöbet?</H2>
          <Segmented
            label="Hangi nöbet"
            value={p.entryShiftType}
            options={[
              { id: 'GUNDUZ', label: 'Gündüz (S)' },
              { id: 'AKSAM', label: 'Gece (A)' },
            ]}
            onChange={p.setEntryShiftType}
          />
        </div>
      )}
      {explain && <Notice>{explain}</Notice>}

      {isLeave && (
        <Field label="Dilekçedeki unvan" hint="Dilekçede adın altına yazılır">
          <TextInput
            value={p.entryApplicantTitle}
            maxLength={80}
            onChange={(e) => {
              p.setEntryApplicantTitle(e.target.value);
              try {
                localStorage.setItem('vardiya112_applicant_title_v1', e.target.value);
              } catch {
                // Telefonun hafızası doluysa unvan yalnız bu kayıtta kullanılır
              }
            }}
          />
        </Field>
      )}
      <Field label="Açıklama" hint="İstersen boş bırak">
        <TextArea rows={2} value={p.entryDesc} maxLength={400} onChange={(e) => p.setEntryDesc(e.target.value)} />
      </Field>
      {isLeave && p.entryLeaveSubType === 'Raporlu' && (
        <ReportPhotoUploadBox value={p.entryReportPhoto} onChange={p.setEntryReportPhoto} isLight={p.isLight} />
      )}
    </>
  );

  const papers = (isLeave || isSwap) && p.isAuthorizedAdmin && (
    <PaperPanel
      key={isSwap ? 'takas' : 'izin'}
      isLight={p.isLight}
      isSwap={isSwap}
      stampChoice={false}
      fileBase={`${isSwap ? 'nobet_degisim_formu' : 'izin_dilekcesi'}_${(person || 'personel').replace(/\s+/g, '_').toLocaleLowerCase('tr-TR')}_${p.entryStartDate}`}
      onTriggerToast={(title, message) => p.onTriggerToast?.(title, message)}
      render={(ref) =>
        isSwap ? (
          <OfficialShiftSwapPaper
            ref={ref}
            unit={activeUnit}
            showDigitalSignatures={false}
            data={{
              personName: person || NO_NAME,
              groupIdx: p.entryGroupIdx,
              startDate: p.entryStartDate,
              swapTargetDate: p.entrySwapTargetDate || '',
              swapWithPerson: p.entrySwapWithPerson || NO_NAME,
              partnerGroupIdx: people.find((x) => isSamePersonTR(x.name, p.entrySwapWithPerson))?.groupIdx ?? -1,
              swapShiftType: p.entryShiftType,
              desc: p.entryDesc.trim(),
            }}
          />
        ) : (
          <OfficialLeavePetitionPaper
            ref={ref}
            unit={activeUnit}
            showDigitalSignatures={false}
            data={{
              personName: person || NO_NAME,
              applicantTitle: p.entryApplicantTitle,
              startDate: p.entryStartDate,
              endDate: p.entryEndDate || p.entryStartDate,
              leaveKindLabel: p.entryLeaveSubType,
              groupIdx: p.entryGroupIdx,
              desc: p.entryDesc.trim(),
            }}
          />
        )
      }
    />
  );

  const hasRecords = p.matchingCloudNotesForDate.length > 0 || p.matchingLocalNotesForDate.length > 0;

  return (
    <Sheet
      isLight={p.isLight}
      wide
      layer="z-[110]"
      title="Çizelgeye kayıt gir"
      note="Kaydettiğin çizelgede ve kişinin takviminde hemen görünür."
      onClose={p.onClose}
      footer={
        p.isAuthorizedAdmin && p.currentUser ? (
          <Btn kind="green" big className="w-full" busy={p.entrySaving} disabled={!person || !p.entryStartDate} onClick={() => void p.handleSaveTableEntry()}>
            Çizelgeye işle
          </Btn>
        ) : undefined
      }
    >
      {p.entryError && (
        <Notice tone="error" onClose={() => p.setEntryError('')}>
          {p.entryError}
        </Notice>
      )}
      {p.waitingCount > 0 && p.onOpenApprovals && (
        <Card>
          <Row title={`${p.waitingCount} talep onay bekliyor`} note="Onaylar sayfasını aç" right={<ChevronRight className="w-5 h-5 text-ya-sub" aria-hidden="true" />} onClick={p.onOpenApprovals} />
        </Card>
      )}
      {form}
      {hasRecords && (
        <div className="flex flex-col gap-2">
          <H2>{dayMonth(p.entryStartDate)} gününün kayıtları</H2>
          <Card>
            {p.matchingCloudNotesForDate.map((grp) => {
              const report = grp.items.find((n) => n.attachmentDataUrl || n.attachmentStoragePath);
              return (
                <Row
                  key={grp.key}
                  title={grp.personName || 'Adsız kayıt'}
                  note={[`${recordWord(grp)}, ${dayRange(grp.startDate, grp.endDate)}`, plainDesc(grp.desc)].filter(Boolean).join('. ')}
                  right={
                    p.isAuthorizedAdmin && (
                      <span className="flex items-center shrink-0 -mr-2">
                        {report && (
                          <IconBtn label="Raporu aç" onClick={() => void openReport(grp.personName || '', report)}>
                            <FileText className="w-5 h-5" aria-hidden="true" />
                          </IconBtn>
                        )}
                        {activeUnit && (
                          <IconBtn label="Kaydı sil" disabled={deleting === grp.key} onClick={() => void deleteRecord(grp.key, grp.items)}>
                            <Trash2 className="w-5 h-5 text-ya-red" aria-hidden="true" />
                          </IconBtn>
                        )}
                      </span>
                    )
                  }
                />
              );
            })}
            {p.matchingLocalNotesForDate.map((grp) => {
              const ids = new Set(grp.items.map((n) => n.id));
              return (
                <Row
                  key={grp.key}
                  title={grp.personName || 'Kendi notun'}
                  note={[`${recordWord(grp)}, ${dayRange(grp.startDate, grp.endDate)}`, plainDesc(grp.desc), 'Yalnız bu cihazda'].filter(Boolean).join('. ')}
                  right={
                    p.onSaveLocalNotes && (
                      <IconBtn label="Kaydı sil" onClick={() => p.onSaveLocalNotes?.(p.localNotes.filter((n) => !ids.has(n.id)))}>
                        <Trash2 className="w-5 h-5 text-ya-red" aria-hidden="true" />
                      </IconBtn>
                    )
                  }
                />
              );
            })}
          </Card>
        </div>
      )}
      {papers}
    </Sheet>
  );
};
