import React from 'react';
import type { RosterRecordType } from '../../types';
import { isSamePersonNameTR } from '../../shiftEngine';
import type { AdminConsole } from '../BureauAdminModal';
import { OfficialLeavePetitionPaper, OfficialShiftSwapPaper } from '../OfficialLeaveSwapForms';
import { ReportPhotoUploadBox } from '../ReportPhotoUploadBox';
import { PaperPanel } from './OfficialPaper';
import { dayCount } from './tr';
import { Btn, Field, Notice, Segmented, Select, TextArea, TextInput } from './ui';

const NO_NAME = '........................';

/** Personel adına izin, takas, icap ve öteki çizelge kayıtlarını girme formu. */
export const RecordForm: React.FC<{ c: AdminConsole; onDone: () => void }> = ({ c, onDone }) => {
  const { noteType, noteDate, noteEndDate, flatPersonnelList } = c;
  const isLeave = noteType === 'İzin / Rapor';
  const isSwap = noteType === 'Nöbet Değişimi';
  const hasEnd = isLeave || noteType === 'İcap Nöbeti' || noteType === 'Nöbet Boşa Çıkarma' || noteType === '24 Saat Nöbet';
  const hasShift = noteType === 'Ek Nöbet' || noteType === 'İcap Nöbeti';
  const days = hasEnd && noteEndDate >= noteDate ? dayCount(noteDate, noteEndDate) : 1;
  const unit = c.editingUnitDoc || c.activeUnit;

  const personSelect = (value: string, onChange: (name: string) => void, empty: string) =>
    flatPersonnelList.length > 0 ? (
      <Select value={flatPersonnelList.some((p) => p.name === value) ? value : ''} onChange={(e) => onChange(e.target.value)}>
        <option value="">{empty}</option>
        {flatPersonnelList.map((p, i) => (
          <option key={`${p.name}-${i}`} value={p.name}>
            {c.isPersonBasedUnit ? p.name : `${p.name}, ${p.groupName}`}
          </option>
        ))}
      </Select>
    ) : (
      <TextInput value={value} maxLength={80} onChange={(e) => onChange(e.target.value)} placeholder="Adı soyadı" />
    );

  const save = async () => {
    const before = c.notePersonName.trim();
    const ok = await c.handleAddOfficialRosterRecord();
    if (ok && before) onDone();
  };

  return (
    <div className="grid gap-6 lg:grid-cols-2 items-start">
      <div className="flex flex-col gap-4 min-w-0">
        {c.authError && <Notice tone="error" onClose={() => c.setAuthError('')}>{c.authError}</Notice>}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Kim?">
            {personSelect(
              c.notePersonName,
              (name) => {
                c.setNotePersonName(name);
                const found = flatPersonnelList.find((p) => p.name === name);
                if (found) c.setNoteGroupIdx(found.groupIdx);
              },
              'Kişi seç'
            )}
          </Field>
          <Field label="Ne girilecek?">
            <Select
              value={isLeave ? `LEAVE:${c.adminLeaveSubType}` : noteType}
              onChange={(e) => {
                const raw = e.target.value;
                if (raw.startsWith('LEAVE:')) {
                  c.setNoteType('İzin / Rapor');
                  c.setAdminLeaveSubType(raw.slice(6) as typeof c.adminLeaveSubType);
                } else {
                  c.setNoteType(raw as RosterRecordType);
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
                <option value="Görevlendirme">Görevlendirme</option>
                <option value="Not">Çizelge notu</option>
                <option value="Diğer">Diğer</option>
              </optgroup>
            </Select>
          </Field>
          <Field label={hasEnd ? 'Başlangıç' : 'Tarih'}>
            <TextInput type="date" value={noteDate} onChange={(e) => c.setNoteDate(e.target.value)} />
          </Field>
          {hasEnd && (
            <Field label="Bitiş" hint={noteEndDate && noteEndDate >= noteDate ? `${days} gün` : 'Tek günse boş bırak'}>
              <TextInput type="date" value={noteEndDate} min={noteDate} onChange={(e) => c.setNoteEndDate(e.target.value)} />
            </Field>
          )}
          {isSwap && (
            <>
              <Field label="Kiminle?">{personSelect(c.noteSwapWithPerson, c.setNoteSwapWithPerson, 'Karşı kişiyi seç')}</Field>
              <Field label="Karşılığındaki gün">
                <TextInput type="date" value={c.noteSwapTargetDate} onChange={(e) => c.setNoteSwapTargetDate(e.target.value)} />
              </Field>
            </>
          )}
        </div>

        {(hasShift || isSwap) && (
          <div className="flex flex-col gap-1.5">
            <span className="text-[15px] lg:text-sm font-bold">Hangi nöbet?</span>
            <Segmented
              label="Hangi nöbet"
              value={c.noteSwapShiftType}
              options={[
                { id: 'GUNDUZ', label: 'Gündüz (S)' },
                { id: 'AKSAM', label: 'Gece (A)' },
              ]}
              onChange={c.setNoteSwapShiftType}
            />
          </div>
        )}

        <Field label="Açıklama" hint="İstersen boş bırak">
          <TextArea rows={2} value={c.noteDesc} maxLength={400} onChange={(e) => c.setNoteDesc(e.target.value)} />
        </Field>

        {isLeave && c.adminLeaveSubType === 'Raporlu' && (
          <ReportPhotoUploadBox value={c.adminReportPhoto} onChange={c.setAdminReportPhoto} isLight={c.isLight} />
        )}

        <Btn
          kind="green"
          big
          busy={c.savingNote}
          disabled={!c.canEditSelectedUnit || c.isReadOnlyPreviewMode || !c.notePersonName.trim() || !noteDate}
          onClick={() => void save()}
        >
          Çizelgeye işle
        </Btn>
      </div>

      {(isLeave || isSwap) && (
        <PaperPanel
          key={isSwap ? 'takas' : 'izin'}
          isLight={c.isLight}
          isSwap={isSwap}
          stampChoice={false}
          fileBase={`${isSwap ? 'nobet_degisim_formu' : 'izin_dilekcesi'}_${(c.notePersonName.trim() || 'personel')
            .replace(/\s+/g, '_')
            .toLocaleLowerCase('tr-TR')}_${noteDate}`}
          onTriggerToast={c.onTriggerToast}
          render={(ref) =>
            isSwap ? (
              <OfficialShiftSwapPaper
                ref={ref}
                unit={unit}
                authorizedAdmins={c.allAuthorizedAdmins}
                showDigitalSignatures={false}
                data={{
                  personName: c.notePersonName.trim() || NO_NAME,
                  groupIdx: c.noteGroupIdx,
                  startDate: noteDate,
                  swapTargetDate: c.noteSwapTargetDate || noteDate,
                  swapWithPerson: c.noteSwapWithPerson.trim() || NO_NAME,
                  partnerGroupIdx: flatPersonnelList.find((p) => isSamePersonNameTR(p.name, c.noteSwapWithPerson))?.groupIdx,
                  swapShiftType: c.noteSwapShiftType,
                  desc: c.noteDesc.trim(),
                  status: 'APPROVED',
                }}
              />
            ) : (
              <OfficialLeavePetitionPaper
                ref={ref}
                unit={unit}
                authorizedAdmins={c.allAuthorizedAdmins}
                showDigitalSignatures={false}
                data={{
                  personName: c.notePersonName.trim() || NO_NAME,
                  startDate: noteDate,
                  endDate: noteEndDate && noteEndDate >= noteDate ? noteEndDate : noteDate,
                  leaveKindLabel: c.adminLeaveSubType,
                  groupIdx: c.noteGroupIdx,
                  desc: c.noteDesc.trim(),
                  status: 'APPROVED',
                }}
              />
            )
          }
        />
      )}
    </div>
  );
};
