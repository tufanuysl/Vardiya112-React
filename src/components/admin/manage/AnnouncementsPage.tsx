import React from 'react';
import { Download, FileText, Paperclip, X } from 'lucide-react';
import { parseAnnouncementMeta } from '../../../services/institutionUnitService';
import { surveyOf } from '../../../utils/survey';
import { askConfirm } from '../accounts';
import { millis, stampTime } from '../tr';
import { Btn, btnClass, Card, Empty, Field, H2, IconBtn, LinkBtn, MoreMenu, Segmented, Select, TextArea, TextInput } from '../ui';
import type { PageProps } from './pages';

export const AnnouncementsPage: React.FC<PageProps> = ({ c, wide }) => {
  if (!c.editingUnitDoc) {
    return (
      <Empty action={<Btn onClick={() => c.navigateToSection('units')}>Birim seç</Btn>}>
        Duyuru göndermek için kayıtlı bir birim seç.
      </Empty>
    );
  }
  const personal = c.announcementScope === 'individual';
  const several = c.broadcastUnits.length > 1;
  // Anketlerin kendi sayfası var
  const published = c.activeUnitAnnouncements.filter((a) => !surveyOf(a));
  const clearFile = () => {
    c.setAnnouncementAttachmentName('');
    c.setAnnouncementAttachmentType('');
    c.setAnnouncementAttachmentDataUrl('');
  };

  const form = (
    <section className="flex flex-col gap-4">
      <H2>Yeni duyuru</H2>
      <Segmented
        label="Kime?"
        value={c.announcementScope}
        options={[
          { id: 'all' as const, label: several ? 'Bu birime' : 'Herkese' },
          ...(several ? [{ id: 'units' as const, label: 'Bütün birimlere' }] : []),
          { id: 'individual' as const, label: 'Bir kişiye' },
        ]}
        onChange={(scope) => {
          c.setAnnouncementScope(scope);
          if (scope !== 'individual') c.setAnnouncementTargetPerson('');
        }}
      />
      {personal && (
        <Field label="Kime?" hint="Duyuruyu yalnız bu kişi görür.">
          {c.flatPersonnelList.length > 0 ? (
            <Select value={c.announcementTargetPerson} onChange={(e) => c.setAnnouncementTargetPerson(e.target.value)}>
              <option value="">Kişi seç</option>
              {c.flatPersonnelList.map((p, i) => (
                <option key={`${p.name}-${i}`} value={p.name}>
                  {c.isPersonBasedUnit ? p.name : `${p.name}, ${p.groupName}`}
                </option>
              ))}
            </Select>
          ) : (
            <TextInput value={c.announcementTargetPerson} placeholder="Adı soyadı" onChange={(e) => c.setAnnouncementTargetPerson(e.target.value)} />
          )}
        </Field>
      )}
      <Field label="Başlık" hint="Boş bırakırsan kendiliğinden yazılır.">
        <TextInput value={c.announcementTitle} maxLength={140} onChange={(e) => c.setAnnouncementTitle(e.target.value)} />
      </Field>
      <Field label="Duyuru" hint={c.announcement.length > 1500 ? `${1800 - c.announcement.length} harf kaldı` : undefined}>
        <TextArea rows={5} value={c.announcement} maxLength={1800} onChange={(e) => c.setAnnouncement(e.target.value)} />
      </Field>
      {c.announcementAttachmentName ? (
        <div className="min-h-12 pl-3.5 pr-1 rounded-[14px] border border-ya-line bg-ya-card flex items-center gap-2">
          <FileText className="w-5 h-5 shrink-0 text-ya-sub" aria-hidden="true" />
          <button
            type="button"
            className="flex-1 min-w-0 min-h-11 text-left text-[15px] font-semibold truncate cursor-pointer hover:underline"
            onClick={() =>
              c.openDocumentPreview({
                title: c.announcementTitle.trim() || 'Eklenecek dosya',
                fileName: c.announcementAttachmentName,
                mimeType: c.announcementAttachmentType,
                dataUrl: c.announcementAttachmentDataUrl,
              })
            }
          >
            {c.announcementAttachmentName}
          </button>
          <IconBtn label="Dosyayı çıkar" onClick={clearFile}>
            <X className="w-5 h-5" aria-hidden="true" />
          </IconBtn>
        </div>
      ) : (
        <label className={`${btnClass()} self-start focus-within:outline-2 focus-within:outline-ya-ink`}>
          <Paperclip className="w-[18px] h-[18px]" aria-hidden="true" />
          Dosya ekle
          <span className="font-normal text-ya-sub">en çok 5 MB</span>
          <input type="file" className="sr-only" accept=".pdf,application/pdf,image/*,.doc,.docx" onChange={c.handleSelectAnnouncementFile} />
        </label>
      )}
      <Btn
        kind="green"
        big
        busy={c.publishingAnnouncement}
        disabled={c.isReadOnlyPreviewMode || !c.announcement.trim() || (personal && !c.announcementTargetPerson.trim())}
        onClick={() => void c.handlePublishAnnouncementToCloud()}
      >
        {personal ? 'Kişiye gönder' : 'Yayınla'}
      </Btn>
      {c.uiContext.canManageLeaveAndSwaps && (
        <LinkBtn
          className="self-start"
          onClick={() => {
            c.setNoteType('Not');
            c.navigateToSection('operations', 'create');
          }}
        >
          Bir güne çizelge notu ekle
        </LinkBtn>
      )}
    </section>
  );

  const list = (
    <section className="flex flex-col gap-2.5">
      <H2>Yayındakiler</H2>
      {published.length === 0 ? (
        <Empty>Yayında duyuru yok.</Empty>
      ) : (
        published.map((a) => {
          const meta = parseAnnouncementMeta(a);
          const at = millis(a.createdAt);
          const to = meta.isPersonal ? `yalnız ${meta.targetPersonName}` : meta.isGroupChange ? `${meta.targetPersonName}, grup değişikliği` : 'herkese';
          return (
            <Card key={a.id} className="pl-4 pr-1.5 pt-1.5 pb-3.5">
              <div className="flex items-start gap-1">
                <h3 className="flex-1 min-w-0 pt-2.5 text-base font-bold leading-snug break-words">{a.title}</h3>
                <MoreMenu
                  label={`${a.title} için işlemler`}
                  items={[
                    !c.isReadOnlyPreviewMode && {
                      label: 'Duyuruyu sil',
                      danger: true,
                      onClick: () =>
                        askConfirm(
                          c,
                          {
                            title: 'Duyuru silinsin mi?',
                            description: `“${a.title}” ${meta.isPersonal ? `${meta.targetPersonName} adlı kişinin` : 'herkesin'} ekranından kalkar.`,
                            confirmLabel: 'Duyuruyu sil',
                            variant: 'danger',
                          },
                          () => c.handleDeleteAnnouncementFromCloud(a.id)
                        ),
                    },
                  ]}
                />
              </div>
              <div className="pr-2.5 flex flex-col gap-2">
                <p className="text-sm text-ya-sub">{[a.authorName || 'Yönetici', at ? stampTime(at) : '', to].filter(Boolean).join(', ')}</p>
                <p className="text-[15px] leading-relaxed whitespace-pre-wrap break-words">{a.content}</p>
                {meta.hasFileAttachment && a.attachmentDataUrl && (
                  <div className="flex items-center gap-1 min-w-0">
                    <Btn
                      className="min-w-0"
                      icon={<FileText className="w-[18px] h-[18px] shrink-0" aria-hidden="true" />}
                      onClick={() =>
                        c.openDocumentPreview({
                          title: a.title,
                          fileName: meta.cleanAttachmentName || 'duyuru_eki.pdf',
                          mimeType: meta.cleanAttachmentType,
                          dataUrl: a.attachmentDataUrl!,
                        })
                      }
                    >
                      <span className="truncate">{meta.cleanAttachmentName || 'Dosyayı aç'}</span>
                    </Btn>
                    <IconBtn label="Dosyayı indir" onClick={() => void c.handleOpenOrDownloadAttachment(a)}>
                      <Download className="w-5 h-5" aria-hidden="true" />
                    </IconBtn>
                  </div>
                )}
              </div>
            </Card>
          );
        })
      )}
    </section>
  );

  return wide ? (
    <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] gap-7 items-start">
      {form}
      {list}
    </div>
  ) : (
    <>
      {form}
      <div className="h-2" />
      {list}
    </>
  );
};
