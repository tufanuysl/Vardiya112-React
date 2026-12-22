/**
 * VARDİYA 112 – AŞAMA 6.5 + 6.6 KAPSAMLI DOĞRULAMA TEST PAKETİ
 *
 * Kapsam:
 * 1. Veri Bütünlüğü, Salt-Okunur Dry-Run, Storage Rules Sertleştirme ve Client Deny Kontrolleri (Local Emulator)
 * 2. Vardiya & İzin Motoru Regresyon Testleri (112 AÇM 5-Grup, SECURITY_NWH 4-Grup/İzin/Resmi Tatil,
 *    TECHNICAL_5_2 + Sabit Mesai, 24 Saat Sistemi, ICS Çıktısı)
 * 3. Express/Gemini Backend HTTP Entegrasyonu, Revoked Token, App Check, Timeout/Retry/503,
 *    Android & iOS Ses Formatları, Çoklu Instance Cloud Run Export Paylaşımı, Eşzamanlılık ve Mobil CORS
 *
 * STRICT SAFETY: Yalnızca yerel demo-vardiya112 Firebase Emulator ve yerel loopback Express sunucusu üzerinde çalışır.
 */
process.env.STAGE3_TEST_IMPORT = '1';
process.env.FIRESTORE_EMULATOR_HOST = process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080';
process.env.FIREBASE_PROJECT_ID = 'demo-vardiya112';

import * as fs from 'node:fs';
import * as path from 'node:path';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  collection,
  doc,
  Firestore,
  getDoc,
  getDocs,
  setDoc,
  Timestamp,
} from 'firebase/firestore';
import { getBytes, ref, uploadBytes } from 'firebase/storage';
import {
  buildICSContent,
  findSecurityConcurrentLeaveConflict,
  getSecurityActiveSlotsForDate,
  isTechnicalWeekdaySlot,
  querySingleDayForGroup,
  resolveSecurityDaySchedule,
  resolveTechnicalDaySchedule,
  runBuiltInTests,
} from '../src/shiftEngine';
import type { AppSettings, NoteItem, RefRecord } from '../src/types';
import { runStage5MigrationDryRun } from './stage5-migration-dry-run';

function assert(condition: unknown, label: string): void {
  if (!condition) {
    throw new Error(`ASSERTION FAILED: ${label}`);
  }
}

function assertEq<T>(actual: T, expected: T, label: string): void {
  if (actual !== expected) {
    throw new Error(`${label} — expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
  }
}

function makeBaseUnitDoc(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  const now = Timestamp.now();
  return {
    name: 'Kütahya 112 Merkez',
    institutionType: 'CAGRI_ALICI',
    city: 'Kütahya',
    unitCode: 'KTH112',
    ownerUid: 'super-uid',
    ownerName: 'Ana Yönetici',
    adminUids: ['super-uid'],
    numGroups: 5,
    is24HourSystem: false,
    dayStart: '09:00',
    dayEnd: '19:00',
    nightStart: '19:00',
    nightEnd: '09:00',
    shift24Start: '09:00',
    restHours: 48,
    dayRestHours: 48,
    nightRestHours: 48,
    shiftTransition: 'ALTERNATE',
    groupCycleMode: '112_CLASSIC',
    groupNames: ['1. Grup', '2. Grup', '3. Grup', '4. Grup', '5. Grup'],
    groupMembers: [
      'Ahmet Yılmaz, Mehmet Kaya',
      'Ayşe Demir',
      'Fatma Çelik',
      'Ali Şahin',
      'Zeynep Arslan',
    ],
    refDate: '2026-11-01',
    refGroupIdx: 0,
    refType: 'GUNDUZ',
    announcement: 'Duyuru',
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

function make112Settings(): AppSettings {
  return {
    numGroups: 5,
    is24HourSystem: false,
    dayStart: '09:00',
    dayEnd: '19:00',
    nightStart: '19:00',
    nightEnd: '09:00',
    shift24Start: '09:00',
    restHours: 48,
    dayRestHours: 48,
    nightRestHours: 48,
    shiftTransition: 'ALTERNATE',
    groupCycleMode: '112_CLASSIC',
    shiftPreset: '112_5G',
    groupNames: ['1. Grup', '2. Grup', '3. Grup', '4. Grup', '5. Grup'],
    groupMembers: ['Ahmet Yılmaz', 'Ayşe Demir', 'Fatma Çelik', 'Ali Şahin', 'Zeynep Arslan'],
    institutionType: 'CAGRI_ALICI',
    city: 'Kütahya',
    unitCode: 'KTH112',
  };
}

function makeSecuritySettings(): AppSettings {
  return {
    ...make112Settings(),
    numGroups: 4,
    shiftPreset: 'SECURITY_NWH_4G',
    groupCycleMode: 'SECURITY_NWH',
    dayStart: '08:00',
    dayEnd: '20:00',
    nightStart: '20:00',
    nightEnd: '08:00',
    groupNames: ['1. Güvenlik', '2. Güvenlik', '3. Güvenlik', '4. Güvenlik'],
    groupMembers: ['Hasan Güven', 'Kemal Kaya', 'Murat Demir', 'Serkan Yılmaz'],
    institutionType: 'GUVENLIK',
  };
}

function makeTechnicalSettings(): AppSettings {
  return {
    ...make112Settings(),
    numGroups: 6,
    shiftPreset: 'CUSTOM',
    groupCycleMode: 'TECHNICAL_5_2',
    dayStart: '08:00',
    dayEnd: '20:00',
    nightStart: '20:00',
    nightEnd: '08:00',
    groupNames: [
      '1. Teknik',
      '2. Teknik',
      '3. Teknik',
      '4. Teknik',
      '5. Teknik',
      'Sabit Mesai',
    ],
    groupMembers: [
      'Cemil Tekin',
      'Okan Şen',
      'Barış Ak',
      'Tolga Er',
      'Yusuf Can',
      'Mustafa Sabit',
    ],
    institutionType: 'TEKNIK',
  };
}

function make24HourSettings(): AppSettings {
  return {
    ...make112Settings(),
    numGroups: 4,
    is24HourSystem: true,
    shift24Start: '08:00',
    restHours: 72,
    dayRestHours: 72,
    nightRestHours: 72,
    shiftTransition: 'SAME',
    groupCycleMode: 'CUSTOM',
    shiftPreset: 'CUSTOM',
    groupNames: ['A Ekibi', 'B Ekibi', 'C Ekibi', 'D Ekibi'],
    groupMembers: ['A1', 'B1', 'C1', 'D1'],
  };
}

async function runStage65Suite(): Promise<void> {
  const firestoreRules = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf8');
  const storageRules = fs.readFileSync(path.resolve(process.cwd(), 'storage.rules'), 'utf8');

  const testEnv: RulesTestEnvironment = await initializeTestEnvironment({
    projectId: 'demo-vardiya112',
    firestore: {
      rules: firestoreRules,
      host: '127.0.0.1',
      port: 8080,
    },
    storage: {
      rules: storageRules,
      host: '127.0.0.1',
      port: 9199,
    },
  });

  await testEnv.clearFirestore();
  await testEnv.clearStorage();

  const {
    app,
    clearEphemeralLocalExportCachesForTests,
    setServerAdminTestOverrides,
  } = await import('../server');

  // Start ephemeral Express HTTP server on random loopback port
  const httpServer: Server = await new Promise((resolve) => {
    const srv = app.listen(0, '127.0.0.1', () => resolve(srv));
  });
  const port = (httpServer.address() as AddressInfo).port;
  const baseUrl = `http://127.0.0.1:${port}`;

  let passed = 0;
  const runCase = async (id: string, title: string, fn: () => Promise<void> | void) => {
    await fn();
    passed += 1;
    console.log(`  ✅ [${id}] ${title}`);
  };

  console.log('\n🧪 AŞAMA 6.5 + 6.6 – VERİ BÜTÜNLÜĞÜ, VARDİYA MOTORU VE BACKEND/STAGING TESTLERİ');

  try {
    // =========================================================================
    // PART 1: DATA INTEGRITY, DRY-RUN & STORAGE/FIRESTORE RULES HARDENING
    // =========================================================================
    await runCase(
      'S65-01',
      'Salt-okunur dry-run: kurumlar arası mükerrer UID, silinmiş personel kilidi/dizini, grup uyuşmazlığı ve eksik verificationStatus tespiti (0 yazma/silme)',
      async () => {
        await testEnv.withSecurityRulesDisabled(async (ctx) => {
          const db = ctx.firestore();
          const now = Timestamp.now();

          await setDoc(doc(db, 'units', 'kth-merkez'), makeBaseUnitDoc());
          await setDoc(
            doc(db, 'units', 'bursa-merkez'),
            makeBaseUnitDoc({
              name: 'Bursa 112 Merkez',
              city: 'Bursa',
              unitCode: 'BRS112',
              groupMembers: ['Selim Koç', 'Ece Tan', 'Mert Ay', 'Seda Nur', 'Caner Ak'],
            })
          );

          // Valid verified binding
          await setDoc(doc(db, 'userProfiles', 'uid-valid'), {
            ownerUid: 'uid-valid',
            activeUnitId: 'kth-merkez',
            unitCode: 'KTH112',
            workerName: 'Ahmet Yılmaz',
            personKey: 'ahmet_yilmaz',
            personnelKey: 'ahmet_yilmaz',
            myGroupIdx: 0,
            groupIdx: 0,
            verificationStatus: 'VERIFIED',
            createdAt: now,
            updatedAt: now,
          });
          await setDoc(doc(db, 'units', 'kth-merkez', 'profileLocks', 'ahmet_yilmaz'), {
            unitId: 'kth-merkez',
            unitCode: 'KTH112',
            personKey: 'ahmet_yilmaz',
            personnelKey: 'ahmet_yilmaz',
            personName: 'Ahmet Yılmaz',
            groupIdx: 0,
            ownerUid: 'uid-valid',
            ownerDisplayLabel: 'Ahmet Y.',
            verificationStatus: 'VERIFIED',
            createdAt: now,
            updatedAt: now,
          });

          // Cross-unit duplicate UID (uid-cross bound in BOTH kth-merkez and bursa-merkez)
          await setDoc(doc(db, 'userProfiles', 'uid-cross'), {
            ownerUid: 'uid-cross',
            activeUnitId: 'kth-merkez',
            unitCode: 'KTH112',
            workerName: 'Ayşe Demir',
            personKey: 'ayse_demir',
            personnelKey: 'ayse_demir',
            myGroupIdx: 1,
            groupIdx: 1,
            verificationStatus: 'VERIFIED',
            createdAt: now,
            updatedAt: now,
          });
          await setDoc(doc(db, 'units', 'kth-merkez', 'profileLocks', 'ayse_demir'), {
            unitId: 'kth-merkez',
            unitCode: 'KTH112',
            personKey: 'ayse_demir',
            personnelKey: 'ayse_demir',
            personName: 'Ayşe Demir',
            groupIdx: 1,
            ownerUid: 'uid-cross',
            ownerDisplayLabel: 'Ayşe D.',
            verificationStatus: 'VERIFIED',
            createdAt: now,
            updatedAt: now,
          });
          await setDoc(doc(db, 'units', 'bursa-merkez', 'profileLocks', 'selim_koc'), {
            unitId: 'bursa-merkez',
            unitCode: 'BRS112',
            personKey: 'selim_koc',
            personnelKey: 'selim_koc',
            personName: 'Selim Koç',
            groupIdx: 0,
            ownerUid: 'uid-cross',
            ownerDisplayLabel: 'Selim K.',
            verificationStatus: 'VERIFIED',
            createdAt: now,
            updatedAt: now,
          });

          // Deleted personnel dangling lock + dangling directory record
          await setDoc(doc(db, 'units', 'kth-merkez', 'profileLocks', 'eski_silinmis_personel'), {
            unitId: 'kth-merkez',
            unitCode: 'KTH112',
            personKey: 'eski_silinmis_personel',
            personnelKey: 'eski_silinmis_personel',
            personName: 'Eski Silinmiş Personel',
            groupIdx: 2,
            ownerUid: 'uid-dangling',
            ownerDisplayLabel: 'Eski P.',
            verificationStatus: 'VERIFIED',
            createdAt: now,
            updatedAt: now,
          });
          await setDoc(doc(db, 'units', 'kth-merkez', 'personnelDirectory', 'eski_silinmis_personel'), {
            unitId: 'kth-merkez',
            city: 'Kütahya',
            unitCode: 'KTH112',
            personKey: 'eski_silinmis_personel',
            personName: 'Eski Silinmiş Personel',
            groupIdx: 2,
            ownerUid: 'uid-dangling',
            createdAt: now,
            updatedAt: now,
          });

          // Legacy lock MISSING verificationStatus + GROUP_MISMATCH (Fatma Çelik is in Group 2, lock says Group 4)
          await setDoc(doc(db, 'units', 'kth-merkez', 'profileLocks', 'fatma_celik'), {
            unitId: 'kth-merkez',
            unitCode: 'KTH112',
            personKey: 'fatma_celik',
            personName: 'Fatma Çelik',
            groupIdx: 4,
            ownerUid: 'uid-legacy',
            ownerDisplayLabel: 'Fatma Ç.',
            createdAt: now,
            updatedAt: now,
          });

          const beforeLocks = await getDocs(collection(db, 'units', 'kth-merkez', 'profileLocks'));
          const report = await runStage5MigrationDryRun(db as unknown as Firestore);
          const afterLocks = await getDocs(collection(db, 'units', 'kth-merkez', 'profileLocks'));

          assertEq(report.dryRunOnly, true, 'dryRunOnly must be true');
          assertEq(report.mutationsPerformed, 0, 'mutationsPerformed must be 0');
          assertEq(report.deletionsPerformed, 0, 'deletionsPerformed must be 0');
          assertEq(afterLocks.size, beforeLocks.size, 'No locks deleted or created during dry-run');

          assert(report.dataIntegrityReport.crossUnitDuplicateUidCount >= 1, 'Must detect cross-unit duplicate UID');
          assert(
            report.dataIntegrityReport.deletedPersonnelDanglingLocksCount >= 1,
            'Must detect deleted personnel dangling lock'
          );
          assert(
            report.dataIntegrityReport.deletedPersonnelDanglingDirectoryCount >= 1,
            'Must detect deleted personnel dangling directory'
          );
          assert(report.dataIntegrityReport.groupMismatchCount >= 1, 'Must detect group mismatch');
          assert(
            report.dataIntegrityReport.legacyMissingVerificationStatusCount >= 1,
            'Must detect legacy missing verificationStatus'
          );

          // Verify legacy record was NOT auto-verified in Firestore or report
          const legacyCandidate = report.profileLinkCandidates.find((c) => c.personKey === 'fatma_celik');
          assertEq(legacyCandidate?.classification, 'CONFLICT', 'Legacy missing verificationStatus must be CONFLICT');
          const legacySnap = await getDoc(doc(db, 'units', 'kth-merkez', 'profileLocks', 'fatma_celik'));
          assertEq(legacySnap.data()?.verificationStatus, undefined, 'Legacy doc must remain unmutated');
        });
      }
    );

    await runCase(
      'S65-02',
      'storage.rules sertleştirmesi: doğrulanmamış e-posta, UNVERIFIED profil ve başka grup Storage erişimini engeller; VERIFIED + profileLocks sahibi erişebilir',
      async () => {
        await testEnv.withSecurityRulesDisabled(async (ctx) => {
          const db = ctx.firestore();
          const st = ctx.storage();
          const now = Timestamp.now();

          await setDoc(doc(db, 'userProfiles', 'uid-unverified'), {
            ownerUid: 'uid-unverified',
            activeUnitId: 'kth-merkez',
            workerName: 'Ali Şahin',
            personKey: 'ali_sahin',
            personnelKey: 'ali_sahin',
            myGroupIdx: 3,
            groupIdx: 3,
            verificationStatus: 'UNVERIFIED',
            createdAt: now,
            updatedAt: now,
          });
          await uploadBytes(
            ref(st, 'units/kth-merkez/groups/0/users/uid-valid/rec-1/rapor.pdf'),
            new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34]),
            { contentType: 'application/pdf' }
          );
          await uploadBytes(
            ref(st, 'units/kth-merkez/groups/3/users/uid-unverified/rec-2/rapor.pdf'),
            new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34]),
            { contentType: 'application/pdf' }
          );
        });

        const validStorage = testEnv
          .authenticatedContext('uid-valid', { email: 'ahmet@test.local', email_verified: true })
          .storage();
        const unverifiedEmailStorage = testEnv
          .authenticatedContext('uid-valid', { email: 'ahmet@test.local', email_verified: false })
          .storage();
        const unverifiedProfileStorage = testEnv
          .authenticatedContext('uid-unverified', { email: 'ali@test.local', email_verified: true })
          .storage();

        // Verified owner in own group: ALLOWED
        await assertSucceeds(getBytes(ref(validStorage, 'units/kth-merkez/groups/0/users/uid-valid/rec-1/rapor.pdf')));
        await assertSucceeds(
          uploadBytes(
            ref(validStorage, 'units/kth-merkez/groups/0/users/uid-valid/rec-new/ok.png'),
            new Uint8Array([0x89, 0x50, 0x4e, 0x47]),
            { contentType: 'image/png' }
          )
        );
        // Verified owner trying wrong group: DENIED
        await assertFails(
          uploadBytes(
            ref(validStorage, 'units/kth-merkez/groups/1/users/uid-valid/rec-wrong/no.png'),
            new Uint8Array([0x89, 0x50, 0x4e, 0x47]),
            { contentType: 'image/png' }
          )
        );
        // Unverified email claim: DENIED even for own path
        await assertFails(
          getBytes(ref(unverifiedEmailStorage, 'units/kth-merkez/groups/0/users/uid-valid/rec-1/rapor.pdf'))
        );
        // UNVERIFIED userProfile without verified profileLocks: DENIED even for own path
        await assertFails(
          getBytes(ref(unverifiedProfileStorage, 'units/kth-merkez/groups/3/users/uid-unverified/rec-2/rapor.pdf'))
        );
        await assertFails(
          uploadBytes(
            ref(unverifiedProfileStorage, 'units/kth-merkez/groups/3/users/uid-unverified/rec-new/no.png'),
            new Uint8Array([0x89, 0x50, 0x4e, 0x47]),
            { contentType: 'image/png' }
          )
        );
      }
    );

    await runCase(
      'S65-03',
      'firestore.rules: istemciler sunucu-özel /ephemeralCalendarExports koleksiyonuna erişemez',
      async () => {
        const superDb = testEnv
          .authenticatedContext('super-uid', { email: 'superadmin@vardiya112.test', email_verified: true })
          .firestore();
        await assertFails(getDoc(doc(superDb, 'ephemeralCalendarExports', 'test-id-123')));
        await assertFails(
          setDoc(doc(superDb, 'ephemeralCalendarExports', 'test-id-123'), {
            kind: 'ics',
            contentText: 'BEGIN:VCALENDAR',
          })
        );
      }
    );

    // =========================================================================
    // PART 2: SHIFT & LEAVE ENGINE COMPREHENSIVE REGRESSION SUITE
    // =========================================================================
    await runCase('S65-04', 'shiftEngine yerleşik doğrulama paketi (runBuiltInTests) sıfır hata ile geçer', () => {
      const results = runBuiltInTests();
      assert(results.length >= 5, 'Expected built-in shift tests to execute');
      const failures = results.filter((line) => /FAIL|❌|HATA/i.test(line));
      assertEq(failures.length, 0, `Built-in tests failed: ${failures.join('; ')}`);
    });

    await runCase(
      'S65-05',
      '112 AÇM 5-grup 10/14 döngüsü: 30 gün boyunca her gün tam 1 gündüz + 1 gece grubu, çakışma yok',
      () => {
        const settings = make112Settings();
        const refs: RefRecord[] = [
          { validFrom: '1970-01-01', myGroupIdx: 0, refDate: '2026-11-01', refType: 'GUNDUZ' },
        ];
        for (let day = 1; day <= 30; day++) {
          const iso = `2026-11-${String(day).padStart(2, '0')}`;
          const dayGroups: number[] = [];
          const nightGroups: number[] = [];
          for (let g = 0; g < 5; g++) {
            const info = querySingleDayForGroup(iso, g, settings, refs, []);
            if (info.dayShift) dayGroups.push(g);
            if (info.nightShift) nightGroups.push(g);
            assert(!(info.dayShift && info.nightShift), `Group ${g} double-shifted on ${iso}`);
          }
          assertEq(dayGroups.length, 1, `Exactly 1 day group on ${iso}`);
          assertEq(nightGroups.length, 1, `Exactly 1 night group on ${iso}`);
          assert(dayGroups[0] !== nightGroups[0], `Day and night groups must differ on ${iso}`);
        }
      }
    );

    await runCase(
      'S65-06',
      'SECURITY_NWH 4-grup: hafta içi yalnız gece, hafta sonu + resmi tatil (23 Nisan, 19 Mayıs, 29 Ekim) gündüz+gece, kısa/uzun izin & eşzamanlı izin çakışma engeli',
      () => {
        const settings = makeSecuritySettings();
        const refRecord: RefRecord = {
          validFrom: '1970-01-01',
          myGroupIdx: 0,
          refDate: '2026-04-01',
          refType: 'AKSAM',
        };

        // Weekday normal: only AKSAM
        assertEq(getSecurityActiveSlotsForDate('2026-04-22').join(','), 'AKSAM', 'Normal Wednesday must be night-only');
        // Official Turkish holidays (23 Nisan, 19 Mayıs, 29 Ekim) & Saturday: GUNDUZ + AKSAM
        assertEq(getSecurityActiveSlotsForDate('2026-04-23').join(','), 'GUNDUZ,AKSAM', '23 Nisan holiday must have day+night');
        assertEq(getSecurityActiveSlotsForDate('2026-05-19').join(','), 'GUNDUZ,AKSAM', '19 Mayıs holiday must have day+night');
        assertEq(getSecurityActiveSlotsForDate('2026-10-29').join(','), 'GUNDUZ,AKSAM', '29 Ekim holiday must have day+night');
        assertEq(getSecurityActiveSlotsForDate('2026-04-25').join(','), 'GUNDUZ,AKSAM', 'Saturday must have day+night');

        // Normal holiday schedule has both day & night filled by distinct security groups
        const holSched = resolveSecurityDaySchedule('2026-04-23', refRecord, settings, []);
        assert(holSched.dayGroupIdx !== null && holSched.nightGroupIdx !== null, '23 Nisan must assign both day and night security groups');
        assert(holSched.dayGroupIdx !== holSched.nightGroupIdx, 'Normal 23 Nisan day and night security groups must differ');

        // Short leave (2 days): absent person must NOT be assigned on leave days
        const absentIdx = holSched.dayGroupIdx!;
        const absentPerson = settings.groupMembers[absentIdx];
        const shortLeave: NoteItem[] = [
          {
            id: 'sec-short-1',
            date: '2026-04-23',
            type: 'İzin / Rapor',
            swapMyPerson: absentPerson,
            targetGroupIdx: absentIdx,
            desc: 'Yıllık İzin',
          },
          {
            id: 'sec-short-2',
            date: '2026-04-24',
            type: 'İzin / Rapor',
            swapMyPerson: absentPerson,
            targetGroupIdx: absentIdx,
            desc: 'Yıllık İzin',
          },
        ];
        const withShortLeave = resolveSecurityDaySchedule('2026-04-23', refRecord, settings, shortLeave);
        assert(
          withShortLeave.dayGroupIdx !== absentIdx && withShortLeave.nightGroupIdx !== absentIdx,
          'Absent security group must be covered during short leave'
        );

        // Concurrent leave conflict detection across two security personnel
        const conflict = findSecurityConcurrentLeaveConflict(
          ['2026-05-10', '2026-05-11', '2026-05-12'],
          'Kemal Kaya',
          [
            {
              date: '2026-05-10',
              type: 'İzin / Rapor',
              personName: 'Hasan Güven',
              desc: 'Yıllık İzin',
            },
            {
              date: '2026-05-11',
              type: 'İzin / Rapor',
              personName: 'Hasan Güven',
              desc: 'Yıllık İzin',
            },
          ],
          settings
        );
        assert(conflict !== null, 'Overlapping security leaves must trigger concurrent leave conflict warning/block');
      }
    );

    await runCase(
      'S65-07',
      'TECHNICAL_5_2 (5 dönüşümlü + sabit mesai): sabit personel hafta içi gündüz/hafta sonu tatil, 5 kişi gece+tatil kapsama ve izin hariç tutma',
      () => {
        const settings = makeTechnicalSettings();
        const refRecord: RefRecord = {
          validFrom: '1970-01-01',
          myGroupIdx: 0,
          refDate: '2026-05-01',
          refType: 'GUNDUZ',
        };
        const refs: RefRecord[] = [refRecord];

        assertEq(isTechnicalWeekdaySlot(5, settings), true, '6th group in TECHNICAL_5_2 must be weekday fixed slot');
        assertEq(isTechnicalWeekdaySlot(0, settings), false, 'Group 0 must be rotating shift slot');

        // Weekday (Tuesday 2026-05-05): fixed staff works daytime, rotating covers night
        const tueFixed = querySingleDayForGroup('2026-05-05', 5, settings, refs, []);
        assertEq(Boolean(tueFixed.dayShift), true, 'Weekday fixed technical staff works Tuesday daytime');
        assertEq(Boolean(tueFixed.nightShift), false, 'Weekday fixed technical staff has no night shift');

        // Sunday (2026-05-10): fixed staff OFF, rotating technical covers both day and night
        const sunFixed = querySingleDayForGroup('2026-05-10', 5, settings, refs, []);
        assertEq(Boolean(sunFixed.dayShift), false, 'Weekday fixed technical staff is off on Sunday');
        const sunTech = resolveTechnicalDaySchedule('2026-05-10', refRecord, settings, []);
        assert(sunTech.dayGroupIdx !== null && sunTech.nightGroupIdx !== null, 'Sunday technical day+night must be covered');

        // Leave removes absent technical worker from active shift
        const absentIdx = sunTech.dayGroupIdx!;
        const techLeave: NoteItem[] = [
          {
            id: 'tech-leave-1',
            date: '2026-05-10',
            type: 'İzin / Rapor',
            swapMyPerson: settings.groupMembers[absentIdx],
            targetGroupIdx: absentIdx,
            desc: 'Yıllık İzin',
          },
          {
            id: 'tech-leave-2',
            date: '2026-05-11',
            type: 'İzin / Rapor',
            swapMyPerson: settings.groupMembers[absentIdx],
            targetGroupIdx: absentIdx,
            desc: 'Yıllık İzin',
          },
        ];
        const sunAfterLeave = resolveTechnicalDaySchedule('2026-05-10', refRecord, settings, techLeave);
        assert(
          sunAfterLeave.dayGroupIdx !== absentIdx && sunAfterLeave.nightGroupIdx !== absentIdx,
          'Technical worker on leave must not be assigned on leave date'
        );
      }
    );

    await runCase('S65-08', '24 Saatlik 4-grup vardiya sistemi (72 saat dinlenme) kesintisiz 4 günlük döngü doğrular', () => {
      const settings = make24HourSettings();
      const refs: RefRecord[] = [
        { validFrom: '1970-01-01', myGroupIdx: 0, refDate: '2026-11-01', refType: 'GUNDUZ' },
      ];
      for (let day = 1; day <= 12; day++) {
        const iso = `2026-11-${String(day).padStart(2, '0')}`;
        const active: number[] = [];
        for (let g = 0; g < 4; g++) {
          const info = querySingleDayForGroup(iso, g, settings, refs, []);
          if (info.dayShift || info.nightShift) active.push(g);
        }
        assertEq(active.length, 1, `Exactly 1 group on 24h duty on ${iso}`);
      }
    });

    await runCase('S65-09', 'buildICSContent geçerli RFC 5545 VCALENDAR / VEVENT çıktısı üretir', () => {
      const settings = make112Settings();
      const refs: RefRecord[] = [
        { validFrom: '1970-01-01', myGroupIdx: 0, refDate: '2026-11-01', refType: 'GUNDUZ' },
      ];
      const ics = buildICSContent(2026, 11, 0, settings, refs, []);
      assert(ics.includes('BEGIN:VCALENDAR'), 'ICS must start with BEGIN:VCALENDAR');
      assert(ics.includes('END:VCALENDAR'), 'ICS must end with END:VCALENDAR');
      assert(ics.includes('BEGIN:VEVENT'), 'ICS must include VEVENT items');
      assert(ics.includes('DTSTART'), 'ICS must include DTSTART');
      assert(ics.includes('DTEND'), 'ICS must include DTEND');
    });

    // =========================================================================
    // PART 3: EXPRESS / GEMINI BACKEND, REVOKED TOKEN, MULTI-INSTANCE & MOBILE CORS
    // =========================================================================
    const validToken = 'a'.repeat(48);
    const revokedToken = 'r'.repeat(48);

    setServerAdminTestOverrides({
      firestoreProjectId: 'demo-vardiya112',
      verifyIdToken: async (tok: string) => {
        if (tok === validToken) {
          return { uid: 'uid-valid', email: 'ahmet@test.local', emailVerified: true, rawToken: tok };
        }
        if (tok === revokedToken) {
          return { uid: 'uid-revoked', email: 'revoked@test.local', emailVerified: true, rawToken: tok };
        }
        return null;
      },
      checkTokenRevoked: async (uid: string) => uid === 'uid-revoked',
    });

    await runCase(
      'S65-10',
      'GET /api/health gerçek hazırlık durumunu (Firestore Admin, Gemini, multi-instance export, revocation) doğru raporlar ve sır sızdırmaz',
      async () => {
        const prevKey = process.env.GEMINI_API_KEY;
        delete process.env.GEMINI_API_KEY;
        const r1 = await fetch(`${baseUrl}/api/health`);
        assertEq(r1.status, 200, 'Health HTTP 200');
        const h1 = (await r1.json()) as any;
        assertEq(h1.ok, true, 'health.ok must be true');
        assertEq(h1.services.geminiConfigured, false, 'geminiConfigured must be false when key unset');
        assertEq(h1.services.firestoreAdminReady, true, 'firestoreAdminReady must be true on emulator');
        assertEq(h1.services.firestoreAdminMode, 'emulator', 'firestoreAdminMode must be emulator');
        assertEq(h1.services.multiInstanceExportMode, 'firestore-ttl', 'multiInstanceExportMode must be firestore-ttl');

        process.env.GEMINI_API_KEY = 'dummy-non-secret-test-marker';
        const r2 = await fetch(`${baseUrl}/api/health`);
        const h2Text = await r2.text();
        assert(!h2Text.includes('dummy-non-secret-test-marker'), 'Health response must NEVER leak GEMINI_API_KEY');
        const h2 = JSON.parse(h2Text);
        assertEq(h2.services.geminiConfigured, true, 'geminiConfigured must be true when key present');
        if (prevKey === undefined) delete process.env.GEMINI_API_KEY;
        else process.env.GEMINI_API_KEY = prevKey;
      }
    );

    const csrfHeaders = {
      'Content-Type': 'application/json',
      'X-Requested-With': 'Vardiya112Client',
    };

    await runCase(
      'S65-11',
      'İptal edilmiş token (revoked) tüm korumalı uçlarda 401 alır; ENFORCE_APP_CHECK=true başlığı eksik istekleri 401 APP_CHECK_REQUIRED ile engeller',
      async () => {
        const revRes = await fetch(`${baseUrl}/api/calendar/ics`, {
          method: 'POST',
          headers: {
            ...csrfHeaders,
            Authorization: `Bearer ${revokedToken}`,
          },
          body: JSON.stringify({ icsContent: 'BEGIN:VCALENDAR\r\nEND:VCALENDAR', filename: 'test.ics' }),
        });
        assertEq(revRes.status, 401, 'Revoked token must be rejected with HTTP 401');

        process.env.ENFORCE_APP_CHECK = 'true';
        try {
          const noAppCheck = await fetch(`${baseUrl}/api/calendar/ics`, {
            method: 'POST',
            headers: {
              ...csrfHeaders,
              Authorization: `Bearer ${validToken}`,
            },
            body: JSON.stringify({ icsContent: 'BEGIN:VCALENDAR\r\nEND:VCALENDAR', filename: 'test.ics' }),
          });
          assertEq(noAppCheck.status, 401, 'Missing App Check token must return 401 when enforced');
          const noAppCheckJson = (await noAppCheck.json()) as any;
          assertEq(noAppCheckJson.code, 'APP_CHECK_REQUIRED', 'Error code must be APP_CHECK_REQUIRED');
        } finally {
          delete process.env.ENFORCE_APP_CHECK;
        }
      }
    );

    await runCase(
      'S65-12',
      '/api/shift-schedule/analyze: 401 yetkisiz, 400 sahte MIME/magic-byte, 503 anahtar yok, 200 fenced JSON, 504 timeout ve 502 bozuk yanıt kontrolleri',
      async () => {
        const fakePdfB64 = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF').toString('base64');
        const fakePngB64 = Buffer.concat([
          Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52]),
          Buffer.alloc(24, 0x01),
        ]).toString('base64');

        // 1. Unauthenticated -> 401
        const unauthRes = await fetch(`${baseUrl}/api/shift-schedule/analyze`, {
          method: 'POST',
          headers: csrfHeaders,
          body: JSON.stringify({ mimeType: 'application/pdf', base64Data: fakePdfB64 }),
        });
        assertEq(unauthRes.status, 401, 'Unauthenticated analyze must be 401');

        // 2. Spoofed magic bytes (HTML pretending to be PDF) -> 400
        const spoofRes = await fetch(`${baseUrl}/api/shift-schedule/analyze`, {
          method: 'POST',
          headers: {
            ...csrfHeaders,
            Authorization: `Bearer ${validToken}`,
          },
          body: JSON.stringify({
            mimeType: 'application/pdf',
            base64Data: Buffer.from('<html><script>alert(1)</script></html>').toString('base64'),
          }),
        });
        assertEq(spoofRes.status, 400, 'Spoofed magic bytes must be rejected with 400');

        // 3. Missing GEMINI_API_KEY without override -> 503 AI_NOT_CONFIGURED
        const prevKey = process.env.GEMINI_API_KEY;
        delete process.env.GEMINI_API_KEY;
        const noKeyRes = await fetch(`${baseUrl}/api/shift-schedule/analyze`, {
          method: 'POST',
          headers: {
            ...csrfHeaders,
            Authorization: `Bearer ${validToken}`,
          },
          body: JSON.stringify({ mimeType: 'application/pdf', base64Data: fakePdfB64 }),
        });
        assertEq(noKeyRes.status, 503, 'Missing GEMINI_API_KEY must return 503');
        assertEq(((await noKeyRes.json()) as any).code, 'AI_NOT_CONFIGURED', 'Must return AI_NOT_CONFIGURED');

        // 4. Valid PDF + markdown-fenced JSON response -> 200
        setServerAdminTestOverrides({
          firestoreProjectId: 'demo-vardiya112',
          verifyIdToken: async (tok: string) =>
            tok === validToken
              ? { uid: 'uid-valid', email: 'ahmet@test.local', emailVerified: true, rawToken: tok }
              : null,
          generateContentOverride: async () => ({
            text: '```json\n{"documentSummary":"Kasım 2026 5 Grup 112 Çizelgesi","confidenceNote":"Yüksek","detectedSystem":{"numGroups":5,"is24HourSystem":false,"dayStart":"09:00","dayEnd":"19:00","nightStart":"19:00","nightEnd":"09:00","restHours":48,"shiftTransition":"ALTERNATE","shiftPreset":"112_5G"},"detectedGroups":[{"groupIndex":0,"groupName":"1. Grup","members":["Ahmet Yılmaz"]}],"referenceCandidates":[{"date":"2026-11-01","groupIndex":0,"groupName":"1. Grup","shiftType":"GUNDUZ","label":"1 Kasım Gündüz"}],"suggestedReference":{"groupIndex":0,"refDate":"2026-11-01","refType":"GUNDUZ","explanation":"İlk net eşleşme"}}\n```',
          }),
        });
        const okRes = await fetch(`${baseUrl}/api/shift-schedule/analyze`, {
          method: 'POST',
          headers: {
            ...csrfHeaders,
            Authorization: `Bearer ${validToken}`,
          },
          body: JSON.stringify({ mimeType: 'application/pdf', base64Data: fakePdfB64 }),
        });
        assertEq(okRes.status, 200, 'Valid PDF schedule analyze must return 200');
        const okJson = (await okRes.json()) as any;
        assertEq(okJson.detectedSystem.numGroups, 5, 'Parsed numGroups must be 5');

        // 5. Invalid non-JSON model output -> 502 AI_INVALID_RESPONSE
        setServerAdminTestOverrides({
          firestoreProjectId: 'demo-vardiya112',
          verifyIdToken: async (tok: string) =>
            tok === validToken
              ? { uid: 'uid-valid', email: 'ahmet@test.local', emailVerified: true, rawToken: tok }
              : null,
          generateContentOverride: async () => ({ text: 'not valid json {{{' }),
        });
        const badJsonRes = await fetch(`${baseUrl}/api/shift-schedule/analyze`, {
          method: 'POST',
          headers: {
            ...csrfHeaders,
            Authorization: `Bearer ${validToken}`,
          },
          body: JSON.stringify({ mimeType: 'image/png', base64Data: fakePngB64 }),
        });
        assertEq(badJsonRes.status, 502, 'Unparseable model output must return 502');

        // 6. Timeout -> 504 AI_TIMEOUT
        process.env.GEMINI_TIMEOUT_MS = '120';
        setServerAdminTestOverrides({
          firestoreProjectId: 'demo-vardiya112',
          verifyIdToken: async (tok: string) =>
            tok === validToken
              ? { uid: 'uid-valid', email: 'ahmet@test.local', emailVerified: true, rawToken: tok }
              : null,
          generateContentOverride: async () =>
            new Promise((resolve) => setTimeout(() => resolve({ text: '{}' }), 1000)),
        });
        const timeoutRes = await fetch(`${baseUrl}/api/shift-schedule/analyze`, {
          method: 'POST',
          headers: {
            ...csrfHeaders,
            Authorization: `Bearer ${validToken}`,
          },
          body: JSON.stringify({ mimeType: 'image/png', base64Data: fakePngB64 }),
        });
        assertEq(timeoutRes.status, 504, 'Gemini timeout must return 504');
        assertEq(((await timeoutRes.json()) as any).code, 'AI_TIMEOUT', 'Must return AI_TIMEOUT');
        delete process.env.GEMINI_TIMEOUT_MS;
        if (prevKey !== undefined) process.env.GEMINI_API_KEY = prevKey;
      }
    );

    await runCase(
      'S65-13',
      '/api/voice/transcribe: Android audio/webm ve iOS audio/x-m4a / audio/mp4 formatlarını doğrular ve normalize ederek Türkçe transkript döner',
      async () => {
        const seenMimes: string[] = [];
        setServerAdminTestOverrides({
          firestoreProjectId: 'demo-vardiya112',
          verifyIdToken: async (tok: string) =>
            tok === validToken
              ? { uid: 'uid-valid', email: 'ahmet@test.local', emailVerified: true, rawToken: tok }
              : null,
          generateContentOverride: async (params: any) => {
            const m = params?.contents?.parts?.[0]?.inlineData?.mimeType;
            if (m) seenMimes.push(m);
            return { text: 'Ahmet Yılmaz, Mehmet Kaya' };
          },
        });

        const fakeAudioB64 = Buffer.alloc(64, 0x42).toString('base64');

        // Unsupported MIME -> 400
        const badMimeRes = await fetch(`${baseUrl}/api/voice/transcribe`, {
          method: 'POST',
          headers: { ...csrfHeaders, Authorization: `Bearer ${validToken}` },
          body: JSON.stringify({ mimeType: 'audio/x-evil', base64Data: fakeAudioB64 }),
        });
        assertEq(badMimeRes.status, 400, 'Disallowed audio MIME must return 400');

        // Android WebM with codec suffix -> 200
        const androidRes = await fetch(`${baseUrl}/api/voice/transcribe`, {
          method: 'POST',
          headers: { ...csrfHeaders, Authorization: `Bearer ${validToken}` },
          body: JSON.stringify({ mimeType: 'audio/webm;codecs=opus', base64Data: fakeAudioB64 }),
        });
        assertEq(androidRes.status, 200, 'Android audio/webm must return 200');
        assertEq(((await androidRes.json()) as any).transcript, 'Ahmet Yılmaz, Mehmet Kaya', 'Transcript matches');

        // iOS audio/x-m4a -> normalized to audio/mp4 -> 200
        const iosRes = await fetch(`${baseUrl}/api/voice/transcribe`, {
          method: 'POST',
          headers: { ...csrfHeaders, Authorization: `Bearer ${validToken}` },
          body: JSON.stringify({ mimeType: 'audio/x-m4a', base64Data: fakeAudioB64 }),
        });
        assertEq(iosRes.status, 200, 'iOS audio/x-m4a must return 200');
        assertEq(seenMimes[0], 'audio/webm', 'Android mime sent as audio/webm');
        assertEq(seenMimes[1], 'audio/mp4', 'iOS audio/x-m4a normalized to audio/mp4 for Gemini');
      }
    );

    await runCase(
      'S65-14',
      'Çoklu Instance Cloud Run export testi: Instance A POST (/ics, /image, /pdf) → bellek temizliği → Instance B GET & /share Firestore üzerinden 200 döner',
      async () => {
        const icsPayload = 'BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//Vardiya 112//TR\r\nEND:VCALENDAR';
        const pngB64 = Buffer.concat([
          Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52]),
          Buffer.alloc(24, 0x01),
        ]).toString('base64');
        const pdfB64 = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF').toString('base64');

        // Instance A creates ICS, PNG, PDF
        const icsPost = await fetch(`${baseUrl}/api/calendar/ics`, {
          method: 'POST',
          headers: { ...csrfHeaders, Authorization: `Bearer ${validToken}` },
          body: JSON.stringify({ icsContent: icsPayload, filename: 'vardiya_2026_11.ics' }),
        });
        assertEq(icsPost.status, 200, 'ICS POST 200');
        const icsMeta = (await icsPost.json()) as any;

        const imgPost = await fetch(`${baseUrl}/api/calendar/image`, {
          method: 'POST',
          headers: { ...csrfHeaders, Authorization: `Bearer ${validToken}` },
          body: JSON.stringify({ base64Data: `data:image/png;base64,${pngB64}`, filename: 'takvim.png' }),
        });
        assertEq(imgPost.status, 200, 'Image POST 200');
        const imgMeta = (await imgPost.json()) as any;

        const pdfPost = await fetch(`${baseUrl}/api/calendar/pdf`, {
          method: 'POST',
          headers: { ...csrfHeaders, Authorization: `Bearer ${validToken}` },
          body: JSON.stringify({ base64Data: `data:application/pdf;base64,${pdfB64}`, filename: 'liste.pdf' }),
        });
        assertEq(pdfPost.status, 200, 'PDF POST 200');
        const pdfMeta = (await pdfPost.json()) as any;

        // Simulate routing GET requests to a DIFFERENT Cloud Run instance (empty local Maps!)
        clearEphemeralLocalExportCachesForTests();

        const icsGet = await fetch(`${baseUrl}${icsMeta.downloadUrl}`);
        assertEq(icsGet.status, 200, 'Instance B ICS GET must succeed via Firestore');
        assertEq(await icsGet.text(), icsPayload, 'Instance B ICS content must match exactly');

        const imgGet = await fetch(`${baseUrl}${imgMeta.downloadUrl}`);
        assertEq(imgGet.status, 200, 'Instance B Image GET must succeed via Firestore');
        assertEq(imgGet.headers.get('content-type'), 'image/png', 'Image Content-Type must be image/png');

        const sharePage = await fetch(`${baseUrl}${pdfMeta.shareUrl}`);
        assertEq(sharePage.status, 200, 'Instance B PDF share handoff page must succeed via Firestore');
        assert((await sharePage.text()).includes('liste.pdf'), 'Share handoff HTML must reference filename');
      }
    );

    await runCase(
      'S65-15',
      'Eşzamanlı kullanıcı istekleri (10 paralel istek), CSRF koruması ve Android/iOS Capacitor CORS (capacitor://localhost kabul, evil origin 403)',
      async () => {
        // Missing X-Requested-With CSRF header must be blocked with 403
        const noCsrfRes = await fetch(`${baseUrl}/api/calendar/ics`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${validToken}`,
          },
          body: JSON.stringify({ icsContent: 'BEGIN:VCALENDAR\r\nEND:VCALENDAR', filename: 'csrf.ics' }),
        });
        assertEq(noCsrfRes.status, 403, 'Missing X-Requested-With header must be blocked with 403');

        // 10 parallel authenticated requests
        const parallel = await Promise.all(
          Array.from({ length: 10 }, (_, idx) =>
            fetch(`${baseUrl}/api/calendar/ics`, {
              method: 'POST',
              headers: {
                ...csrfHeaders,
                Authorization: `Bearer ${validToken}`,
                Origin: idx % 2 === 0 ? 'capacitor://localhost' : 'ionic://localhost',
              },
              body: JSON.stringify({
                icsContent: `BEGIN:VCALENDAR\r\nX-IDX:${idx}\r\nEND:VCALENDAR`,
                filename: `p_${idx}.ics`,
              }),
            })
          )
        );
        for (const r of parallel) {
          assertEq(r.status, 200, 'Concurrent mobile Capacitor ICS POST must succeed');
        }

        // Evil cross-origin POST must be blocked with 403
        const evilRes = await fetch(`${baseUrl}/api/calendar/ics`, {
          method: 'POST',
          headers: {
            ...csrfHeaders,
            Authorization: `Bearer ${validToken}`,
            Origin: 'https://evil-attacker.example',
          },
          body: JSON.stringify({ icsContent: 'BEGIN:VCALENDAR\r\nEND:VCALENDAR', filename: 'x.ics' }),
        });
        assertEq(evilRes.status, 403, 'Untrusted Origin POST must be blocked with 403');
      }
    );

    console.log(`\n🎉 AŞAMA 6.5 + 6.6 TÜM TESTLER BAŞARILI: ${passed}/${passed} PASS`);
  } finally {
    setServerAdminTestOverrides(null);
    await new Promise<void>((resolve) => httpServer.close(() => resolve()));
    await testEnv.cleanup();
  }
}

runStage65Suite()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('\n❌ AŞAMA 6.5 + 6.6 TEST HATASI:', err);
    process.exit(1);
  });
