import React, { forwardRef } from 'react';
import domtoimage from 'dom-to-image';
import {
  AuthorizedAdminDoc,
  FormApprovalStamp,
  InstitutionUnitDoc,
  LeaveRequestApprovalsMap,
  UnitTableMetaDoc,
} from '../types';
import {
  formatTurkishShortDate,
  formatTurkishStampDateTime,
  resolveUnitOfficials,
} from '../utils/approvalWorkflow';
import { countInclusiveDays, toISODate } from '../shiftEngine';
import type { StampCheck } from '../services/paraf';
import { saveOrShareFile } from '../services/files/fileService';

export interface OfficialLeaveFormData {
  personName: string;
  applicantTitle?: string;
  startDate: string;
  endDate: string;
  leaveKindLabel?: string; // e.g., "yıllık izin", "idari izin", "mazeret izni", "ücretsiz izin", "hastalık izni / rapor"
  applicationDateISO?: string;
  groupIdx: number;
  desc?: string;
  verificationCode?: string;
  approvals?: LeaveRequestApprovalsMap;
  gsNameOverride?: string;
  qualityNameOverride?: string;
  directorNameOverride?: string;
  status?: string;
}

export interface OfficialSwapFormData {
  personName: string;
  groupIdx: number;
  startDate: string; // Mevcut nöbet tarihi (Talep edenin)
  swapTargetDate: string; // Değişiklik talep tarihi (Karşı personelin nöbeti)
  swapWithPerson: string;
  partnerGroupIdx?: number;
  swapShiftType: 'GUNDUZ' | 'AKSAM';
  applicationDateISO?: string;
  desc?: string;
  verificationCode?: string;
  approvals?: LeaveRequestApprovalsMap;
  applicantGsNameOverride?: string;
  partnerGsNameOverride?: string;
  bureauNameOverride?: string;
  directorNameOverride?: string;
  status?: string;
}

type LeaveCategoryKey = 'yillik' | 'mazeret' | 'idari' | 'ucretsiz' | 'rapor' | 'fazla';

interface LeaveDocumentTemplate {
  key: LeaveCategoryKey;
  subjectTitle: string;
  phrase: string;
  docTitle: string;
  extraLabel?: string;
  attachmentNote?: string;
}

function resolveLeaveDocumentTemplate(leaveKindLabel?: string, desc?: string): LeaveDocumentTemplate {
  const combined = `${leaveKindLabel || ''} ${desc || ''}`.toLocaleLowerCase('tr-TR');
  if (combined.includes('rapor') || combined.includes('hastalık') || combined.includes('istirahat')) {
    return {
      key: 'rapor',
      subjectTitle: 'SAĞLIK / İSTİRAHAT RAPORU BİLDİRİM DİLEKÇESİ',
      phrase: 'sağlık / istirahat raporu kapsamında izinli',
      docTitle: 'Sağlık / İstirahat Raporu Bildirim Dilekçesi',
      extraLabel: 'Rapor / Açıklama',
      attachmentNote: 'Ek: Sağlık / İstirahat Raporu Belgesi',
    };
  }
  if (combined.includes('fazla çalışma') || combined.includes('fazla mesai')) {
    return {
      key: 'fazla',
      subjectTitle: 'FAZLA ÇALIŞMA KARŞILIĞI İZİN TALEP DİLEKÇESİ',
      phrase: 'fazla çalışma karşılığı izin',
      docTitle: 'Fazla Çalışma Karşılığı İzin Talep Dilekçesi',
    };
  }
  if (combined.includes('mazeret')) {
    return {
      key: 'mazeret',
      subjectTitle: 'MAZERET İZNİ TALEP DİLEKÇESİ',
      phrase: 'mazeret izni',
      docTitle: 'Mazeret İzni Talep Dilekçesi',
      extraLabel: 'Mazeret Gerekçesi',
    };
  }
  if (combined.includes('idari')) {
    return {
      key: 'idari',
      subjectTitle: 'İDARİ İZİN TALEP DİLEKÇESİ',
      phrase: 'idari izin',
      docTitle: 'İdari İzin Talep Dilekçesi',
      extraLabel: 'İdari İzin Açıklaması',
    };
  }
  if (combined.includes('ücretsiz') || combined.includes('aylıksız')) {
    return {
      key: 'ucretsiz',
      subjectTitle: 'ÜCRETSİZ (AYLIKSIZ) İZİN TALEP DİLEKÇESİ',
      phrase: 'ücretsiz (aylıksız) izin',
      docTitle: 'Ücretsiz (Aylıksız) İzin Talep Dilekçesi',
      extraLabel: 'Ücretsiz İzin Gerekçesi',
    };
  }
  return {
    key: 'yillik',
    subjectTitle: 'YILLIK İZİN TALEP DİLEKÇESİ',
    phrase: 'yıllık izin',
    docTitle: 'Yıllık İzin Talep Dilekçesi',
  };
}

function cleanLeaveDetailText(desc?: string): string {
  if (!desc) return '';
  const stripped = desc
    .replace(/^(Yıllık İzin|Mazeret İzni|İdari İzin|Ücretsiz İzin|Raporlu|İzinli)\s*[·:\-–]?\s*/i, '')
    .trim();
  return stripped;
}

/** Baskıda onayın ne olduğunu ve ne olmadığını söyler. 5070 sayılı Kanun’daki imza ve zaman damgası terimleri kullanılmaz. */
const approvalFootnote = (approvals?: LeaveRequestApprovalsMap): string =>
  Object.values(approvals ?? {}).some((s) => (s as { check?: StampCheck } | undefined)?.check === 'UNRECORDED')
    ? 'Bu belgedeki onaylar uygulamada verilmiştir, ayrı onay kaydı yoktur; ıslak imza veya güvenli elektronik imza yerine geçmez.'
    : 'Bu belgedeki onaylar uygulama içi elektronik onay kaydıdır; ıslak imza veya güvenli elektronik imza yerine geçmez.';

const statusText = (status?: string): string =>
  status === 'APPROVED' ? 'ONAYLANDI · ÇIKTIYA HAZIR' : status === 'REJECTED' ? 'REDDEDİLDİ' : 'TASLAK / ONAY SÜRECİNDE';

/** Dilekçenin tarihi, belgenin açıldığı gün değil talebin verildiği gündür. */
export const requestDateISO = (createdAt: unknown): string | undefined => {
  const seconds = (createdAt as { seconds?: unknown } | null | undefined)?.seconds;
  return typeof seconds === 'number' ? toISODate(new Date(seconds * 1000)) : undefined;
};

function renderSignatureVisual(
  stamp: (FormApprovalStamp & { check?: StampCheck }) | undefined,
  showDigitalSignatures: boolean,
  compact = false
) {
  if (!showDigitalSignatures || !stamp || !stamp.approved) return null;
  const dtStr = formatTurkishStampDateTime(stamp.signedAtIso);
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: compact ? 1 : 2,
        marginTop: compact ? 1 : 3,
      }}
    >
      {stamp.signatureDataUrl ? (
        <img
          src={stamp.signatureDataUrl}
          alt={`${stamp.signedBy} İmzası`}
          style={{
            maxHeight: compact ? 30 : 42,
            maxWidth: compact ? 92 : 128,
            objectFit: 'contain',
            display: 'block',
          }}
        />
      ) : (
        <div
          style={{
            border: '1px solid #166534',
            color: '#166534',
            backgroundColor: '#f0fdf4',
            borderRadius: 4,
            padding: compact ? '1px 5px' : '2px 7px',
            fontSize: compact ? 8 : 9,
            fontWeight: 800,
            letterSpacing: '0.03em',
          }}
        >
          {stamp.roleLabel?.startsWith('Vekâleten') ? 'VEKÂLETEN • İMZASIZ' : 'UYGULAMADA ONAYLADI'}
        </div>
      )}
      <div
        style={{
          fontSize: compact ? 7.5 : 8.5,
          lineHeight: 1.15,
          color: '#1e3a5f',
          fontWeight: 700,
          textAlign: 'center',
        }}
      >
        {stamp.signedBy}
      </div>
      {dtStr && (
        <div
          style={{
            fontSize: compact ? 6.8 : 7.5,
            lineHeight: 1.1,
            color: '#475569',
            fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
          }}
        >
          {dtStr} · {stamp.verificationCode}
        </div>
      )}
      {stamp.check === 'CHANGED' && (
        <div style={{ fontSize: compact ? 6.8 : 7.5, lineHeight: 1.1, fontWeight: 700, color: '#b91c1c' }}>
          İÇERİK ONAYDAN SONRA DEĞİŞMİŞ
        </div>
      )}
    </div>
  );
}

interface OfficialLeavePetitionPaperProps {
  data: OfficialLeaveFormData;
  unit?: InstitutionUnitDoc | null;
  authorizedAdmins?: AuthorizedAdminDoc[];
  tableMeta?: UnitTableMetaDoc | null;
  showDigitalSignatures?: boolean;
  compactPreview?: boolean;
}

/**
 * Institutional leave petition document revised dynamically for each separated leave category:
 * Yıllık İzin, Mazeret İzni, İdari İzin, Ücretsiz İzin, and Sağlık / İstirahat Raporu.
 */
export const OfficialLeavePetitionPaper = forwardRef<HTMLDivElement, OfficialLeavePetitionPaperProps>(
  (
    {
      data,
      unit,
      authorizedAdmins = [],
      tableMeta = null,
      showDigitalSignatures = true,
      compactPreview = false,
    },
    ref
  ) => {
    const officials = resolveUnitOfficials(unit, authorizedAdmins, tableMeta);
    const startISO = data.startDate || '';
    const endISO = data.endDate && data.endDate >= startISO ? data.endDate : startISO;
    const dayCount = startISO ? countInclusiveDays(startISO, endISO) : 0;
    const dateRangeText = startISO
      ? endISO && endISO !== startISO
        ? `${formatTurkishShortDate(startISO)} - ${formatTurkishShortDate(endISO)}`
        : formatTurkishShortDate(startISO)
      : '';

    const docTemplate = resolveLeaveDocumentTemplate(data.leaveKindLabel, data.desc);
    const detailReasonText = cleanLeaveDetailText(data.desc);
    const appDateText = formatTurkishShortDate(
      data.applicationDateISO || toISODate(new Date())
    );
    const titleText = (data.applicantTitle || '').trim();
    const personText = (data.personName || '').trim();

    const gsName = data.gsNameOverride || officials.getGroupSupervisorName(data.groupIdx);
    const qualityName = data.qualityNameOverride || officials.qualityCoordName;
    const directorName = data.directorNameOverride || officials.directorName;
    const approvals = data.approvals || {};
    const qualityStamp = approvals.quality || approvals.bureau;

    return (
      <div
        ref={ref}
        style={{
          backgroundColor: '#ffffff',
          color: '#111827',
          fontFamily: '"Calibri", "Segoe UI", Arial, sans-serif',
          padding: compactPreview ? '20px 22px 18px' : '44px 48px 36px',
          border: '1px solid #cbd5e1',
          borderRadius: compactPreview ? 8 : 4,
          width: '100%',
          boxSizing: 'border-box',
          position: 'relative',
          lineHeight: 1.65,
        }}
      >
        {/* Top Centered Official Title & Revised Category Subject */}
        <div
          style={{
            textAlign: 'center',
            marginBottom: compactPreview ? 20 : 38,
          }}
        >
          <div
            style={{
              fontWeight: 800,
              fontSize: compactPreview ? 13 : 16.5,
              letterSpacing: '0.02em',
              color: '#0f172a',
            }}
          >
            {officials.institutionPetitionTitle}
          </div>
          <div
            style={{
              fontWeight: 700,
              fontSize: compactPreview ? 10 : 12.5,
              letterSpacing: '0.04em',
              color: '#334155',
              marginTop: compactPreview ? 4 : 6,
            }}
          >
            ({docTemplate.subjectTitle})
          </div>
        </div>

        {/* Body Paragraph tailored per separated leave category */}
        <div
          style={{
            fontSize: compactPreview ? 11.5 : 14,
            color: '#111827',
            textAlign: 'justify',
          }}
        >
          <p style={{ margin: 0, textIndent: compactPreview ? 26 : 44 }}>
            Müdürlüğünüz emrinde{' '}
            <span
              style={{
                display: 'inline-block',
                minWidth: compactPreview ? 120 : 210,
                borderBottom: '1.5px dotted #1e293b',
                textAlign: 'center',
                fontWeight: 700,
                padding: '0 6px',
                color: titleText ? '#0f172a' : '#94a3b8',
              }}
            >
              {titleText || '................................'}
            </span>{' '}
            olarak görev yapmaktayım.{' '}
            {docTemplate.key === 'rapor' ? (
              <>
                Sağlık kurumu tarafından tarafıma düzenlenen istirahat raporu gereğince{' '}
                <span
                  style={{
                    display: 'inline-block',
                    minWidth: compactPreview ? 115 : 185,
                    borderBottom: '1.5px dotted #1e293b',
                    textAlign: 'center',
                    fontWeight: 700,
                    padding: '0 6px',
                    color: dateRangeText ? '#0f172a' : '#94a3b8',
                  }}
                >
                  {dateRangeText || '..../..../202.. - ..../..../202..'}
                </span>{' '}
                tarihleri arasında{' '}
                <span
                  style={{
                    display: 'inline-block',
                    minWidth: compactPreview ? 28 : 44,
                    borderBottom: '1.5px dotted #1e293b',
                    textAlign: 'center',
                    fontWeight: 800,
                    padding: '0 4px',
                    color: dayCount > 0 ? '#0f172a' : '#94a3b8',
                  }}
                >
                  {dayCount > 0 ? dayCount : '.....'}
                </span>{' '}
                gün raporlu / istirahatli olduğumu bilgilerinize sunarım.
              </>
            ) : docTemplate.key === 'idari' ? (
              <>
                <span
                  style={{
                    display: 'inline-block',
                    minWidth: compactPreview ? 115 : 185,
                    borderBottom: '1.5px dotted #1e293b',
                    textAlign: 'center',
                    fontWeight: 700,
                    padding: '0 6px',
                    color: dateRangeText ? '#0f172a' : '#94a3b8',
                  }}
                >
                  {dateRangeText || '..../..../202.. - ..../..../202..'}
                </span>{' '}
                tarihleri arasında{' '}
                <span
                  style={{
                    display: 'inline-block',
                    minWidth: compactPreview ? 28 : 44,
                    borderBottom: '1.5px dotted #1e293b',
                    textAlign: 'center',
                    fontWeight: 800,
                    padding: '0 4px',
                    color: dayCount > 0 ? '#0f172a' : '#94a3b8',
                  }}
                >
                  {dayCount > 0 ? dayCount : '.....'}
                </span>{' '}
                gün idari izinli sayılmam hususunda müsaadelerinizi talep ediyorum.
              </>
            ) : docTemplate.key === 'mazeret' ? (
              <>
                Aşağıda belirttiğim mazeretim nedeniyle{' '}
                <span
                  style={{
                    display: 'inline-block',
                    minWidth: compactPreview ? 115 : 185,
                    borderBottom: '1.5px dotted #1e293b',
                    textAlign: 'center',
                    fontWeight: 700,
                    padding: '0 6px',
                    color: dateRangeText ? '#0f172a' : '#94a3b8',
                  }}
                >
                  {dateRangeText || '..../..../202.. - ..../..../202..'}
                </span>{' '}
                tarihleri arasında{' '}
                <span
                  style={{
                    display: 'inline-block',
                    minWidth: compactPreview ? 28 : 44,
                    borderBottom: '1.5px dotted #1e293b',
                    textAlign: 'center',
                    fontWeight: 800,
                    padding: '0 4px',
                    color: dayCount > 0 ? '#0f172a' : '#94a3b8',
                  }}
                >
                  {dayCount > 0 ? dayCount : '.....'}
                </span>{' '}
                gün mazeret izni kullanmak istiyorum.
              </>
            ) : docTemplate.key === 'ucretsiz' ? (
              <>
                <span
                  style={{
                    display: 'inline-block',
                    minWidth: compactPreview ? 115 : 185,
                    borderBottom: '1.5px dotted #1e293b',
                    textAlign: 'center',
                    fontWeight: 700,
                    padding: '0 6px',
                    color: dateRangeText ? '#0f172a' : '#94a3b8',
                  }}
                >
                  {dateRangeText || '..../..../202.. - ..../..../202..'}
                </span>{' '}
                tarihleri arasında{' '}
                <span
                  style={{
                    display: 'inline-block',
                    minWidth: compactPreview ? 28 : 44,
                    borderBottom: '1.5px dotted #1e293b',
                    textAlign: 'center',
                    fontWeight: 800,
                    padding: '0 4px',
                    color: dayCount > 0 ? '#0f172a' : '#94a3b8',
                  }}
                >
                  {dayCount > 0 ? dayCount : '.....'}
                </span>{' '}
                gün süreyle ücretsiz (aylıksız) izin kullanmak istiyorum.
              </>
            ) : (
              <>
                <span
                  style={{
                    display: 'inline-block',
                    minWidth: compactPreview ? 115 : 185,
                    borderBottom: '1.5px dotted #1e293b',
                    textAlign: 'center',
                    fontWeight: 700,
                    padding: '0 6px',
                    color: dateRangeText ? '#0f172a' : '#94a3b8',
                  }}
                >
                  {dateRangeText || '..../..../202.. - ..../..../202..'}
                </span>{' '}
                tarihleri arasında{' '}
                <span
                  style={{
                    display: 'inline-block',
                    minWidth: compactPreview ? 28 : 44,
                    borderBottom: '1.5px dotted #1e293b',
                    textAlign: 'center',
                    fontWeight: 800,
                    padding: '0 4px',
                    color: dayCount > 0 ? '#0f172a' : '#94a3b8',
                  }}
                >
                  {dayCount > 0 ? dayCount : '.....'}
                </span>{' '}
                gün {docTemplate.phrase} kullanmak istiyorum.
              </>
            )}
          </p>

          {(docTemplate.extraLabel && (detailReasonText || docTemplate.key === 'mazeret' || docTemplate.key === 'ucretsiz')) && (
            <p
              style={{
                margin: compactPreview ? '10px 0 0' : '16px 0 0',
                fontSize: compactPreview ? 10.5 : 13,
              }}
            >
              <strong style={{ color: '#0f172a' }}>{docTemplate.extraLabel}: </strong>
              <span
                style={{
                  borderBottom: '1px dotted #475569',
                  paddingBottom: 1,
                  color: detailReasonText ? '#0f172a' : '#94a3b8',
                }}
              >
                {detailReasonText || '........................................................'}
              </span>
            </p>
          )}

          {docTemplate.attachmentNote && (
            <p
              style={{
                margin: compactPreview ? '8px 0 0' : '12px 0 0',
                fontSize: compactPreview ? 10.5 : 12.5,
                fontWeight: 700,
                color: '#1e293b',
              }}
            >
              {docTemplate.attachmentNote}
            </p>
          )}

          <p
            style={{
              margin: compactPreview ? '14px 0 0' : '22px 0 0',
              textIndent: compactPreview ? 26 : 44,
            }}
          >
            Gereğini arz ederim.{' '}
            <span
              style={{
                display: 'inline-block',
                minWidth: compactPreview ? 74 : 96,
                borderBottom: '1.5px dotted #1e293b',
                textAlign: 'center',
                fontWeight: 700,
                padding: '0 4px',
              }}
            >
              {appDateText}
            </span>
          </p>
        </div>

        {/* Right-aligned Applicant Signature Line */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'flex-end',
            marginTop: compactPreview ? 18 : 34,
            marginBottom: compactPreview ? 26 : 48,
            paddingRight: compactPreview ? 8 : 28,
          }}
        >
          <div
            style={{
              width: compactPreview ? 150 : 210,
              textAlign: 'center',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
            }}
          >
            <div
              style={{
                minHeight: compactPreview ? 30 : 44,
                display: 'flex',
                alignItems: 'flex-end',
                justifyContent: 'center',
                width: '100%',
              }}
            >
              {renderSignatureVisual(approvals.applicant, showDigitalSignatures, compactPreview)}
            </div>
            <div
              style={{
                width: '100%',
                borderBottom: '1.5px dotted #1e293b',
                marginTop: 2,
                marginBottom: 4,
              }}
            />
            <div
              style={{
                fontSize: compactPreview ? 10.5 : 12.5,
                fontWeight: 700,
                color: '#0f172a',
              }}
            >
              {personText || 'Adı Soyadı / İmza'}
            </div>
          </div>
        </div>

        {/* Bottom 3-Column Official Approval Row matching Photo 1 */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '1fr 1.25fr 1fr',
            gap: compactPreview ? 8 : 18,
            alignItems: 'start',
            textAlign: 'center',
            marginTop: compactPreview ? 10 : 20,
          }}
        >
          {/* 1. Grup Sorumlusu */}
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
            <div style={{ fontWeight: 700, fontSize: compactPreview ? 10.5 : 13.5 }}>
              Grup Sorumlusu
            </div>
            {gsName && (
              <div
                style={{
                  fontSize: compactPreview ? 9.5 : 12,
                  color: '#334155',
                  marginTop: 2,
                  fontWeight: 600,
                }}
              >
                {gsName}
              </div>
            )}
            <div style={{ minHeight: compactPreview ? 34 : 50, marginTop: 4 }}>
              {renderSignatureVisual(approvals.gs, showDigitalSignatures, compactPreview)}
            </div>
          </div>

          {/* 2. Kalite Koordinasyon Personeli */}
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
            <div style={{ fontWeight: 700, fontSize: compactPreview ? 10.5 : 13.5 }}>
              Kalite Koordinasyon Personeli
            </div>
            {qualityName && (
              <div
                style={{
                  fontSize: compactPreview ? 9.5 : 12,
                  color: '#334155',
                  marginTop: 2,
                  fontWeight: 600,
                }}
              >
                {qualityName}
              </div>
            )}
            <div style={{ minHeight: compactPreview ? 34 : 50, marginTop: 4 }}>
              {renderSignatureVisual(qualityStamp, showDigitalSignatures, compactPreview)}
            </div>
          </div>

          {/* 3. Onaylayan + Director Name */}
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
            <div style={{ fontWeight: 700, fontSize: compactPreview ? 10.5 : 13.5 }}>Onaylayan</div>
            <div
              style={{
                fontSize: compactPreview ? 10.5 : 13.5,
                fontWeight: 600,
                marginTop: 2,
                color: '#0f172a',
              }}
            >
              {directorName}
            </div>
            <div style={{ minHeight: compactPreview ? 34 : 50, marginTop: 4 }}>
              {renderSignatureVisual(approvals.director, showDigitalSignatures, compactPreview)}
            </div>
          </div>
        </div>

        {/* Subtle Verification Seal Footer */}
        {showDigitalSignatures && data.verificationCode && (
          <div
            style={{
              marginTop: compactPreview ? 14 : 26,
              paddingTop: 8,
              borderTop: '1px dashed #cbd5e1',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 6,
              fontSize: compactPreview ? 7.5 : 9,
              color: '#64748b',
              fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
            }}
          >
            <span>Onay kayıt kodu: {data.verificationCode}</span>
            <span>
              Durum: {statusText(data.status)}
            </span>
            {showDigitalSignatures && <span style={{ flexBasis: '100%' }}>{approvalFootnote(data.approvals)}</span>}
          </div>
        )}
      </div>
    );
  }
);
OfficialLeavePetitionPaper.displayName = 'OfficialLeavePetitionPaper';

interface OfficialShiftSwapPaperProps {
  data: OfficialSwapFormData;
  unit?: InstitutionUnitDoc | null;
  authorizedAdmins?: AuthorizedAdminDoc[];
  tableMeta?: UnitTableMetaDoc | null;
  showDigitalSignatures?: boolean;
  compactPreview?: boolean;
}

/**
 * Exact institutional replica of "Nöbet Değişikliği Talep Formu" (Photo 2).
 * Features framed title + 112 ACİL emblem, 6-column 2-row table, GS columns,
 * reason/date lines, and bottom Bureau Officer + Director approval blocks.
 */
export const OfficialShiftSwapPaper = forwardRef<HTMLDivElement, OfficialShiftSwapPaperProps>(
  (
    {
      data,
      unit,
      authorizedAdmins = [],
      tableMeta = null,
      showDigitalSignatures = true,
      compactPreview = false,
    },
    ref
  ) => {
    const officials = resolveUnitOfficials(unit, authorizedAdmins, tableMeta);
    const shiftSuffix = data.swapShiftType === 'AKSAM' ? ' (Akşam)' : ' (Sabah)';
    const applicantCurrentDate = data.startDate
      ? `${formatTurkishShortDate(data.startDate)}${shiftSuffix}`
      : '';
    const partnerCurrentDate = data.swapTargetDate
      ? `${formatTurkishShortDate(data.swapTargetDate)}${shiftSuffix}`
      : '';

    const applicantGsName =
      data.applicantGsNameOverride || officials.getGroupSupervisorName(data.groupIdx);
    const partnerGroup =
      typeof data.partnerGroupIdx === 'number' && data.partnerGroupIdx >= 0
        ? data.partnerGroupIdx
        : data.groupIdx;
    const partnerGsName =
      data.partnerGsNameOverride || officials.getGroupSupervisorName(partnerGroup);

    const bureauName = data.bureauNameOverride || officials.bureauOfficerName;
    const directorName = data.directorNameOverride || officials.directorName;
    const appDateText = formatTurkishShortDate(
      data.applicationDateISO || toISODate(new Date())
    );
    const approvals = data.approvals || {};
    const partnerGsStamp = approvals.partnerGs?.approved
      ? approvals.partnerGs
      : partnerGroup === data.groupIdx
        ? approvals.gs
        : undefined;

    const cellBorder = '1px solid #1e293b';
    const fontSizeBase = compactPreview ? 9.5 : 12;

    return (
      <div
        ref={ref}
        style={{
          backgroundColor: '#ffffff',
          color: '#111827',
          fontFamily: '"Calibri", "Segoe UI", Arial, sans-serif',
          padding: compactPreview ? '14px 14px 16px' : '28px 30px 26px',
          border: '1px solid #cbd5e1',
          borderRadius: compactPreview ? 8 : 4,
          width: '100%',
          boxSizing: 'border-box',
        }}
      >
        {/* Outer Bordered Form Header + Table matching Photo 2 */}
        <div style={{ border: cellBorder }}>
          {/* Header Row with centered title & top-right 112 ACİL emblem */}
          <div
            style={{
              position: 'relative',
              padding: compactPreview ? '12px 54px 12px 10px' : '18px 86px 18px 20px',
              borderBottom: cellBorder,
              textAlign: 'center',
            }}
          >
            <div
              style={{
                fontWeight: 800,
                fontSize: compactPreview ? 11.5 : 15.5,
                lineHeight: 1.3,
                color: '#0f172a',
              }}
            >
              {officials.institutionTitleLine}
            </div>
            <div
              style={{
                fontWeight: 800,
                fontSize: compactPreview ? 11 : 14.5,
                lineHeight: 1.35,
                color: '#0f172a',
                marginTop: 2,
              }}
            >
              NÖBET DEĞİŞİKLİĞİ TALEP FORMU
            </div>

            {/* 112 ACİL Institutional Emblem Box (top right) */}
            <div
              style={{
                position: 'absolute',
                right: compactPreview ? 8 : 16,
                top: '50%',
                transform: 'translateY(-50%)',
                width: compactPreview ? 42 : 56,
                border: '2px solid #0f172a',
                borderRadius: 6,
                overflow: 'hidden',
                textAlign: 'center',
                backgroundColor: '#ffffff',
              }}
            >
              <div
                style={{
                  backgroundColor: '#0f172a',
                  color: '#ffffff',
                  fontWeight: 900,
                  fontSize: compactPreview ? 14 : 19,
                  lineHeight: 1.05,
                  padding: compactPreview ? '2px 0' : '3px 0',
                  letterSpacing: '-0.03em',
                }}
              >
                112
              </div>
              <div
                style={{
                  fontSize: compactPreview ? 7 : 8.5,
                  fontWeight: 900,
                  letterSpacing: '0.06em',
                  color: '#0f172a',
                  padding: compactPreview ? '1px 0' : '2px 0',
                }}
              >
                ACİL
              </div>
            </div>
          </div>

          {/* 6-Column Bordered Table matching Photo 2 */}
          <table
            style={{
              width: '100%',
              borderCollapse: 'collapse',
              tableLayout: 'fixed',
              fontSize: fontSizeBase,
            }}
          >
            <thead>
              <tr>
                {[
                  'ADI-SOYADI',
                  'MEVCUT NÖBET TARİHİ',
                  'DEĞİŞİKLİK TALEP TARİHİ',
                  'PERSONEL İMZA',
                  'GS ADI-SOYADI',
                  'BİLGİ/İMZA',
                ].map((col, idx) => (
                  <th
                    key={col}
                    style={{
                      borderRight: idx < 5 ? cellBorder : 'none',
                      borderBottom: cellBorder,
                      padding: compactPreview ? '5px 3px' : '8px 5px',
                      fontWeight: 700,
                      textAlign: 'center',
                      verticalAlign: 'middle',
                      fontSize: compactPreview ? 8.2 : 11,
                      lineHeight: 1.25,
                      color: '#0f172a',
                      backgroundColor: '#f8fafc',
                    }}
                  >
                    {col}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {/* Row 1: Talep Eden Personel */}
              <tr>
                <td
                  style={{
                    borderRight: cellBorder,
                    borderBottom: cellBorder,
                    padding: compactPreview ? '8px 4px' : '12px 6px',
                    textAlign: 'center',
                    fontWeight: 700,
                    verticalAlign: 'middle',
                    wordBreak: 'break-word',
                    height: compactPreview ? 46 : 64,
                  }}
                >
                  {data.personName || '—'}
                </td>
                <td
                  style={{
                    borderRight: cellBorder,
                    borderBottom: cellBorder,
                    padding: compactPreview ? '8px 3px' : '12px 5px',
                    textAlign: 'center',
                    verticalAlign: 'middle',
                    fontWeight: 600,
                  }}
                >
                  {applicantCurrentDate || '—'}
                </td>
                <td
                  style={{
                    borderRight: cellBorder,
                    borderBottom: cellBorder,
                    padding: compactPreview ? '8px 3px' : '12px 5px',
                    textAlign: 'center',
                    verticalAlign: 'middle',
                    fontWeight: 600,
                  }}
                >
                  {partnerCurrentDate || '—'}
                </td>
                <td
                  style={{
                    borderRight: cellBorder,
                    borderBottom: cellBorder,
                    padding: compactPreview ? '4px 3px' : '6px 4px',
                    textAlign: 'center',
                    verticalAlign: 'middle',
                  }}
                >
                  {renderSignatureVisual(approvals.applicant, showDigitalSignatures, true)}
                </td>
                <td
                  style={{
                    borderRight: cellBorder,
                    borderBottom: cellBorder,
                    padding: compactPreview ? '8px 4px' : '12px 5px',
                    textAlign: 'center',
                    verticalAlign: 'middle',
                    fontWeight: 600,
                    wordBreak: 'break-word',
                  }}
                >
                  {applicantGsName || ''}
                </td>
                <td
                  style={{
                    borderBottom: cellBorder,
                    padding: compactPreview ? '4px 3px' : '6px 4px',
                    textAlign: 'center',
                    verticalAlign: 'middle',
                  }}
                >
                  {renderSignatureVisual(approvals.gs, showDigitalSignatures, true)}
                </td>
              </tr>

              {/* Row 2: Karşı Personel (Swap Partner) */}
              <tr>
                <td
                  style={{
                    borderRight: cellBorder,
                    padding: compactPreview ? '8px 4px' : '12px 6px',
                    textAlign: 'center',
                    fontWeight: 700,
                    verticalAlign: 'middle',
                    wordBreak: 'break-word',
                    height: compactPreview ? 46 : 64,
                  }}
                >
                  {data.swapWithPerson || ''}
                </td>
                <td
                  style={{
                    borderRight: cellBorder,
                    padding: compactPreview ? '8px 3px' : '12px 5px',
                    textAlign: 'center',
                    verticalAlign: 'middle',
                    fontWeight: 600,
                  }}
                >
                  {partnerCurrentDate || ''}
                </td>
                <td
                  style={{
                    borderRight: cellBorder,
                    padding: compactPreview ? '8px 3px' : '12px 5px',
                    textAlign: 'center',
                    verticalAlign: 'middle',
                    fontWeight: 600,
                  }}
                >
                  {applicantCurrentDate || ''}
                </td>
                <td
                  style={{
                    borderRight: cellBorder,
                    padding: compactPreview ? '4px 3px' : '6px 4px',
                    textAlign: 'center',
                    verticalAlign: 'middle',
                  }}
                >
                  {renderSignatureVisual(approvals.partner, showDigitalSignatures, true)}
                </td>
                <td
                  style={{
                    borderRight: cellBorder,
                    padding: compactPreview ? '8px 4px' : '12px 5px',
                    textAlign: 'center',
                    verticalAlign: 'middle',
                    fontWeight: 600,
                    wordBreak: 'break-word',
                  }}
                >
                  {partnerGsName || ''}
                </td>
                <td
                  style={{
                    padding: compactPreview ? '4px 3px' : '6px 4px',
                    textAlign: 'center',
                    verticalAlign: 'middle',
                  }}
                >
                  {renderSignatureVisual(partnerGsStamp, showDigitalSignatures, true)}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* Bottom Metadata & Bureau / Director Approval Section matching Photo 2 */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '1.15fr 1fr 0.85fr',
            gap: compactPreview ? 10 : 18,
            marginTop: compactPreview ? 16 : 28,
            alignItems: 'start',
          }}
        >
          {/* Left: Request Date & Reason */}
          <div style={{ fontSize: compactPreview ? 9.5 : 12.5, lineHeight: 1.7 }}>
            <div>
              <span style={{ fontWeight: 700 }}>Değişim Talep Tarihi : </span>
              <span style={{ fontWeight: 600 }}>{appDateText}</span>
            </div>
            <div style={{ marginTop: 4 }}>
              <span style={{ fontWeight: 700 }}>Değişim Talebi Gerekçesi : </span>
              <span style={{ wordBreak: 'break-word' }}>{data.desc || 'Kişisel / Ailevi Mazeret'}</span>
            </div>
          </div>

          {/* Center-Right: Uygun Gören Büro Sorumlusu */}
          <div style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
            <div style={{ fontWeight: 700, fontSize: compactPreview ? 9.5 : 12.5 }}>
              Uygun Gören Büro Sorumlusu
            </div>
            {bureauName && (
              <div style={{ fontSize: compactPreview ? 9 : 11.5, color: '#334155', marginTop: 2, fontWeight: 600 }}>
                {bureauName}
              </div>
            )}
            <div style={{ minHeight: compactPreview ? 32 : 48, marginTop: 4 }}>
              {renderSignatureVisual(approvals.bureau, showDigitalSignatures, compactPreview)}
            </div>
          </div>

          {/* Right: Onaylayan + Director Name */}
          <div style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
            <div style={{ fontWeight: 700, fontSize: compactPreview ? 9.5 : 12.5 }}>Onaylayan</div>
            <div style={{ fontWeight: 600, fontSize: compactPreview ? 9.5 : 12.5, marginTop: 2 }}>
              {directorName}
            </div>
            <div style={{ minHeight: compactPreview ? 32 : 48, marginTop: 4 }}>
              {renderSignatureVisual(approvals.director, showDigitalSignatures, compactPreview)}
            </div>
          </div>
        </div>

        {/* Subtle Verification Seal Footer */}
        {showDigitalSignatures && data.verificationCode && (
          <div
            style={{
              marginTop: compactPreview ? 12 : 20,
              paddingTop: 8,
              borderTop: '1px dashed #cbd5e1',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 6,
              fontSize: compactPreview ? 7.5 : 9,
              color: '#64748b',
              fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
            }}
          >
            <span>Onay kayıt kodu: {data.verificationCode}</span>
            <span>
              Durum: {statusText(data.status)}
            </span>
            {showDigitalSignatures && <span style={{ flexBasis: '100%' }}>{approvalFootnote(data.approvals)}</span>}
          </div>
        )}
      </div>
    );
  }
);
OfficialShiftSwapPaper.displayName = 'OfficialShiftSwapPaper';

/**
 * Prints any rendered Official Paper element via a hidden iframe (iframe-safe, zero window.open).
 * Allows users to print directly to paper OR select "Save as PDF" in the system print dialog.
 */
export function printOfficialPaperElement(
  element: HTMLElement | null,
  documentTitle: string,
  orientation: 'portrait' | 'landscape' = 'portrait'
): boolean {
  if (!element) return false;
  try {
    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    document.body.appendChild(iframe);

    const doc = iframe.contentWindow?.document;
    if (!doc || !iframe.contentWindow) {
      document.body.removeChild(iframe);
      return false;
    }

    const html = `<!DOCTYPE html>
<html lang="tr">
<head>
  <meta charset="UTF-8" />
  <title>${documentTitle.replace(/[<>]/g, '')}</title>
  <style>
    @page { size: A4 ${orientation}; margin: 14mm; }
    * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    body { margin: 0; padding: 0; background: #ffffff; color: #111827; font-family: "Calibri", "Segoe UI", Arial, sans-serif; }
    .print-sheet { width: 100%; }
  </style>
</head>
<body>
  <div class="print-sheet">${element.outerHTML}</div>
</body>
</html>`;

    doc.open();
    doc.write(html);
    doc.close();

    window.setTimeout(() => {
      try {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
      } finally {
        window.setTimeout(() => {
          if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
        }, 1200);
      }
    }, 250);
    return true;
  } catch {
    return false;
  }
}

/**
 * Exports the rendered Official Paper element as a high-resolution PNG file.
 */
export async function downloadOfficialPaperPng(
  element: HTMLElement | null,
  fileName: string,
  mode: 'download' | 'share' = 'download'
): Promise<{ ok: boolean; error?: string }> {
  if (!element) return { ok: false, error: 'Form öğesi bulunamadı.' };
  try {
    // offsetWidth: önizleme küçültülmüş olsa da belge gerçek boyunda alınır
    const scale = 2;
    const width = Math.max(600, element.offsetWidth);
    const height = Math.max(380, element.offsetHeight);

    const dataUrl = await domtoimage.toPng(element, {
      bgcolor: '#ffffff',
      quality: 1,
      width: width * scale,
      height: height * scale,
      style: {
        transform: `scale(${scale})`,
        transformOrigin: 'top left',
        width: `${width}px`,
        height: `${height}px`,
        margin: '0',
      },
    });

    const res = await saveOrShareFile({
      fileName: fileName.endsWith('.png') ? fileName : `${fileName}.png`,
      mimeType: 'image/png',
      dataUrl,
      mode,
      title: fileName,
      text: 'Resmi Onaylı Form Çıktısı',
      dialogTitle: mode === 'share' ? 'Resmi Formu Paylaş' : 'Resmi Formu Kaydet / Paylaş',
    });
    return { ok: res.ok, error: res.error };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Görsel oluşturulamadı.',
    };
  }
}

/**
 * Downloads a standalone A4 print-ready HTML document that opens cleanly on any PC/tablet/phone.
 */
export async function downloadOfficialPaperHtml(
  element: HTMLElement | null,
  fileName: string,
  documentTitle: string,
  orientation: 'portrait' | 'landscape' = 'portrait'
): Promise<{ ok: boolean; error?: string }> {
  if (!element) return { ok: false, error: 'Form öğesi bulunamadı.' };
  const html = `<!DOCTYPE html>
<html lang="tr">
<head>
  <meta charset="UTF-8" />
  <title>${documentTitle.replace(/[<>]/g, '')}</title>
  <style>
    @page { size: A4 ${orientation}; margin: 14mm; }
    * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    body { margin: 24px auto; max-width: ${orientation === 'landscape' ? '1020px' : '794px'}; background: #f8fafc; font-family: "Calibri", "Segoe UI", Arial, sans-serif; }
    @media print { body { margin: 0; max-width: none; background: #ffffff; } }
  </style>
</head>
<body>
  ${element.outerHTML}
</body>
</html>`;

  const res = await saveOrShareFile({
    fileName: fileName.endsWith('.html') ? fileName : `${fileName}.html`,
    mimeType: 'text/html',
    textContent: html,
    mode: 'download',
    title: documentTitle,
    text: 'Yazdırılabilir Resmi Form Belgesi',
    dialogTitle: 'Resmi Form Belgesini Kaydet',
  });
  return { ok: res.ok, error: res.error };
}
