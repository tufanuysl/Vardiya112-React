import { testRules } from './lib-test-rules';
import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  deleteDoc,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
} from 'firebase/firestore';
import { DIRTY_DOZEN_TESTS } from '../firestore.rules.test';

function makeValidUnitDoc(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  const now = Timestamp.now();
  return {
    name: 'Kütahya 112 Merkez',
    institutionType: 'CAGRI_ALICI',
    city: 'Kütahya',
    unitCode: 'KTH112',
    ownerUid: 'super-uid',
    ownerName: 'Ana Yönetici',
    adminUids: ['super-uid'],
    numGroups: 4,
    is24HourSystem: true,
    dayStart: '09:00',
    dayEnd: '19:00',
    nightStart: '19:00',
    nightEnd: '09:00',
    shift24Start: '08:00',
    restHours: 72,
    dayRestHours: 24,
    nightRestHours: 48,
    shiftTransition: 'ALTERNATE',
    groupCycleMode: '112_CLASSIC',
    groupNames: ['1. Grup', '2. Grup', '3. Grup', '4. Grup'],
    groupMembers: ['Ahmet Yılmaz, Mehmet Kaya', 'Ayşe Demir', 'Fatma Çelik', 'Ali Şahin'],
    refDate: '2026-11-01',
    refGroupIdx: 0,
    refType: 'GUNDUZ',
    announcement: 'Hoş geldiniz',
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

function makeValidAdminDoc(
  email: string,
  overrides: Record<string, unknown> = {}
): Record<string, unknown> {
  const now = Timestamp.now();
  return {
    email,
    name: 'Test Yönetici',
    institutionType: 'CAGRI_ALICI',
    unitCode: 'KTH112',
    addedByEmail: 'superadmin@vardiya112.test',
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

async function runRealFirestoreEmulatorTests(): Promise<void> {
  const rulesContent = testRules();

  const testEnv: RulesTestEnvironment = await initializeTestEnvironment({
    projectId: 'demo-vardiya112',
    firestore: {
      rules: rulesContent,
      host: '127.0.0.1',
      port: 8080,
    },
  });

  await testEnv.clearFirestore();

  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    const adminDb = ctx.firestore();
    const now = Timestamp.now();

    await setDoc(
      doc(adminDb, 'units', 'manisa-112'),
      makeValidUnitDoc({ name: 'Manisa 112', city: 'Manisa', unitCode: 'MNS112' })
    );
    await setDoc(
      doc(adminDb, 'units', 'kutahya-112-merkez'),
      makeValidUnitDoc({ name: 'Kütahya 112 Merkez', city: 'Kütahya', unitCode: 'KTH112' })
    );
    await setDoc(
      doc(adminDb, 'units', 'kutahya-112-tavsanli'),
      makeValidUnitDoc({ name: 'Kütahya 112 Tavşanlı', city: 'Kütahya', unitCode: 'KTH_TAVSANLI' })
    );
    await setDoc(
      doc(adminDb, 'units', 'bursa-112-osmangazi'),
      makeValidUnitDoc({ name: 'Bursa 112 Osmangazi', city: 'Bursa', unitCode: 'BRS112' })
    );
    await setDoc(
      doc(adminDb, 'units', 'ankara-112-cankaya'),
      makeValidUnitDoc({ name: 'Ankara 112 Çankaya', city: 'Ankara', unitCode: 'ANK112' })
    );

    await setDoc(doc(adminDb, 'units', 'kutahya-112-merkez', 'rosterNotes', 'note-grp-0'), {
      unitId: 'kutahya-112-merkez',
      date: '2026-11-10',
      type: 'Not',
      personName: 'Ahmet Yılmaz',
      groupIdx: 0,
      swapWithPerson: '',
      swapTargetDate: '',
      swapShiftType: 'GUNDUZ',
      desc: '1. Grup Nöbet Notu',
      authorUid: 'super-uid',
      createdAt: now,
      updatedAt: now,
    });
    await setDoc(doc(adminDb, 'units', 'kutahya-112-merkez', 'rosterNotes', 'note-grp-1'), {
      unitId: 'kutahya-112-merkez',
      date: '2026-11-11',
      type: 'Not',
      personName: 'Ayşe Demir',
      groupIdx: 1,
      swapWithPerson: '',
      swapTargetDate: '',
      swapShiftType: 'GUNDUZ',
      desc: '2. Grup Nöbet Notu',
      authorUid: 'super-uid',
      createdAt: now,
      updatedAt: now,
    });

    await setDoc(
      doc(adminDb, 'units', 'kutahya-112-merkez', 'leaveRequests', 'req-director-stage'),
      {
        unitId: 'kutahya-112-merkez',
        startDate: '2026-11-15',
        endDate: '2026-11-16',
        type: 'İzin / Rapor',
        personName: 'Ahmet Yılmaz',
        groupIdx: 0,
        swapWithPerson: '',
        swapTargetDate: '',
        swapShiftType: 'GUNDUZ',
        desc: 'Yıllık İzin',
        status: 'PENDING_DIRECTOR',
        requesterUid: 'worker-uid-123',
        createdAt: now,
        updatedAt: now,
      }
    );
    await setDoc(
      doc(adminDb, 'units', 'kutahya-112-merkez', 'leaveRequests', 'req-gs-stage-grp0'),
      {
        unitId: 'kutahya-112-merkez',
        startDate: '2026-11-18',
        endDate: '2026-11-19',
        type: 'İzin / Rapor',
        personName: 'Ahmet Yılmaz',
        groupIdx: 0,
        swapWithPerson: '',
        swapTargetDate: '',
        swapShiftType: 'GUNDUZ',
        desc: 'Mazeret İzni',
        status: 'PENDING_GS',
        requesterUid: 'worker-uid-123',
        createdAt: now,
        updatedAt: now,
      }
    );
    await setDoc(
      doc(adminDb, 'units', 'kutahya-112-merkez', 'leaveRequests', 'req-gs-stage-grp1'),
      {
        unitId: 'kutahya-112-merkez',
        startDate: '2026-11-20',
        endDate: '2026-11-21',
        type: 'İzin / Rapor',
        personName: 'Ayşe Demir',
        groupIdx: 1,
        swapWithPerson: '',
        swapTargetDate: '',
        swapShiftType: 'GUNDUZ',
        desc: 'Mazeret İzni 2. Grup',
        status: 'PENDING_GS',
        requesterUid: 'worker-uid-456',
        createdAt: now,
        updatedAt: now,
      }
    );

    await setDoc(
      doc(adminDb, 'units', 'kutahya-112-merkez', 'personnelDirectory', 'ahmet_yilmaz'),
      {
        unitId: 'kutahya-112-merkez',
        personKey: 'ahmet_yilmaz',
        personName: 'Ahmet Yılmaz',
        groupIdx: 0,
        ownerUid: 'worker-uid-123',
        isGroupResponsible: false,
        createdAt: now,
        updatedAt: now,
      }
    );

    await setDoc(
      doc(adminDb, 'authorizedAdmins', 'il.kutahya@saglik.gov.tr'),
      makeValidAdminDoc('il.kutahya@saglik.gov.tr', {
        name: 'Kütahya İl Yöneticisi',
        hierarchyTier: 'PROVINCE_ADMIN',
        city: 'Kütahya',
        institutionType: 'ALL',
        unitCode: '',
        adminRole: 'DIRECTOR',
        permissions: [
          'admin.panel.access',
          'institution.view',
          'institution.edit',
          'shift.edit',
          'personnel.edit',
          'group.edit',
          'leave.approve_director',
          'admin.create',
        ],
      })
    );

    await setDoc(
      doc(adminDb, 'authorizedAdmins', 'merkez.admin@saglik.gov.tr'),
      makeValidAdminDoc('merkez.admin@saglik.gov.tr', {
        name: 'Merkez Kurum Yöneticisi',
        hierarchyTier: 'INSTITUTION_ADMIN',
        city: 'Kütahya',
        institutionType: 'CAGRI_ALICI',
        unitCode: 'KTH112',
        adminRole: 'UNIT_SUPERVISOR',
        permissions: [
          'admin.panel.access',
          'admin.create',
          'institution.edit',
          'shift.view',
          'shift.edit',
          'personnel.edit',
          'leave.approve_gs',
        ],
      })
    );

    await setDoc(
      doc(adminDb, 'authorizedAdmins', 'buro@saglik.gov.tr'),
      makeValidAdminDoc('buro@saglik.gov.tr', {
        name: 'İdari Büro Yöneticisi',
        hierarchyTier: 'INSTITUTION_ADMIN',
        city: 'Kütahya',
        institutionType: 'CAGRI_ALICI',
        unitCode: 'KTH112',
        adminRole: 'BUREAU_ADMIN',
        permissions: [
          'admin.panel.access',
          'personnel.view',
          'shift.edit',
          'leave.view',
          'leave.approve',
          'leave.approve_bureau',
        ],
      })
    );

    await setDoc(
      doc(adminDb, 'authorizedAdmins', 'gs.grup1@saglik.gov.tr'),
      makeValidAdminDoc('gs.grup1@saglik.gov.tr', {
        name: '1. Grup Yöneticisi',
        hierarchyTier: 'GROUP_ADMIN',
        city: 'Kütahya',
        institutionType: 'CAGRI_ALICI',
        unitCode: 'KTH112',
        adminRole: 'GROUP_SUPERVISOR',
        assignedGroupIdx: 0,
        permissions: ['shift.edit', 'leave.approve_gs', 'leave.view'],
      })
    );

    await setDoc(
      doc(adminDb, 'authorizedAdmins', 'eski.belirsiz.mudur@saglik.gov.tr'),
      makeValidAdminDoc('eski.belirsiz.mudur@saglik.gov.tr', {
        name: 'Eski Belirsiz Müdür',
        institutionType: 'ALL',
        unitCode: '',
        adminRole: 'DIRECTOR',
      })
    );

    await setDoc(
      doc(adminDb, 'authorizedAdmins', 'eski.kutahya.mudur@saglik.gov.tr'),
      makeValidAdminDoc('eski.kutahya.mudur@saglik.gov.tr', {
        name: 'Eski Kütahya Müdürü (unitCode Mevcut)',
        institutionType: 'CAGRI_ALICI',
        unitCode: 'KTH112',
        adminRole: 'DIRECTOR',
      })
    );

    await setDoc(
      doc(adminDb, 'authorizedAdmins', 'coklu.admin@saglik.gov.tr'),
      makeValidAdminDoc('coklu.admin@saglik.gov.tr', {
        name: 'Çoklu Atamalı Yönetici',
        institutionType: 'CAGRI_ALICI',
        unitCode: 'KTH112',
        assignments: [
          {
            id: 'assign-merkez',
            tier: 'INSTITUTION_ADMIN',
            adminRole: 'UNIT_SUPERVISOR',
            city: 'Kütahya',
            unitId: 'kutahya-112-merkez',
            unitCode: 'KTH112',
            institutionType: 'CAGRI_ALICI',
            groupIdx: -1,
            permissions: ['personnel.edit', 'shift.edit', 'institution.edit'],
            assignedByEmail: 'superadmin@vardiya112.test',
          },
          {
            id: 'assign-tavsanli',
            tier: 'INSTITUTION_ADMIN',
            adminRole: 'QUALITY_COORD',
            city: 'Kütahya',
            unitId: 'kutahya-112-tavsanli',
            unitCode: 'KTH_TAVSANLI',
            institutionType: 'CAGRI_ALICI',
            groupIdx: -1,
            permissions: ['personnel.view', 'shift.view'],
            assignedByEmail: 'superadmin@vardiya112.test',
          },
        ],
      })
    );
  });

  let passed = 0;
  let failed = 0;

  async function verifyTest(
    code: string,
    title: string,
    expected: 'ALLOW' | 'PERMISSION_DENIED',
    fn: () => Promise<unknown>
  ) {
    try {
      if (expected === 'ALLOW') {
        await assertSucceeds(fn());
      } else {
        await assertFails(fn());
      }
      passed++;
      console.log(`✅ [${code}] PASS (Gerçek Sonuç: ${expected}) -> ${title}`);
    } catch (err: unknown) {
      failed++;
      const msg = err instanceof Error ? err.message : String(err);
      console.error(`❌ [${code}] FAIL (Beklenen: ${expected}) -> ${title}\n   Hata: ${msg}`);
    }
  }

  console.log('================================================================================');
  console.log('BÖLÜM A: MEVCUT 12 "DIRTY DOZEN" GÜVENLİK TESTİ (GERÇEK FIRESTORE EMULATOR)');
  console.log('================================================================================');

  for (const dd of DIRTY_DOZEN_TESTS) {
    const ctx = dd.auth
      ? testEnv.authenticatedContext(dd.auth.uid, {
          email: dd.auth.email,
          email_verified: dd.auth.email_verified,
        })
      : testEnv.unauthenticatedContext();
    const db = ctx.firestore();
    const cleanPath = dd.path.replace(/^\//, '');
    const segments = cleanPath.split('/');
    const ref = doc(db, segments[0], ...segments.slice(1));

    await verifyTest(`DD-${String(dd.id).padStart(2, '0')}`, dd.name, 'PERMISSION_DENIED', async () => {
      if (dd.operation === 'create') {
        return setDoc(ref, dd.payload || {});
      } else if (dd.operation === 'update') {
        return updateDoc(ref, dd.payload || {});
      }
      return deleteDoc(ref);
    });
  }

  console.log('\n================================================================================');
  console.log('BÖLÜM B: AŞAMA 2 HİYERARŞİK YÖNETİCİ VE ÇOKLU ATAMA TESTLERİ (GERÇEK EMULATOR)');
  console.log('================================================================================');

  await verifyTest(
    'HS-01',
    'Yetkisiz (unauthenticated) kullanıcı kurum verisini değiştirememeli',
    'PERMISSION_DENIED',
    async () => {
      const unauthDb = testEnv.unauthenticatedContext().firestore();
      return updateDoc(doc(unauthDb, 'units', 'kutahya-112-merkez'), {
        announcement: 'Unauthenticated Hack',
        updatedAt: serverTimestamp(),
      });
    }
  );

  await verifyTest(
    'HS-02',
    'Kurum ve çizelge (/units ve /rosterNotes) oturum açmadan okunamamalı',
    'PERMISSION_DENIED',
    async () => {
      const unauthDb = testEnv.unauthenticatedContext().firestore();
      return getDoc(doc(unauthDb, 'units', 'kutahya-112-merkez', 'rosterNotes', 'note-grp-0'));
    }
  );

  await verifyTest(
    'HS-03a',
    'Kütahya İl Yöneticisi kendi ilindeki (Kütahya) kurumu düzenleyebilmeli',
    'ALLOW',
    async () => {
      const provDb = testEnv
        .authenticatedContext('prov-kutahya-uid', {
          email: 'il.kutahya@saglik.gov.tr',
          email_verified: true,
        })
        .firestore();
      return updateDoc(doc(provDb, 'units', 'kutahya-112-merkez'), {
        announcement: 'Kütahya İl Yöneticisi Duyurusu',
        updatedAt: serverTimestamp(),
      });
    }
  );

  await verifyTest(
    'HS-03b',
    'Kütahya İl Yöneticisi başka ildeki (Bursa) kurumu düzenleyememeli',
    'PERMISSION_DENIED',
    async () => {
      const provDb = testEnv
        .authenticatedContext('prov-kutahya-uid', {
          email: 'il.kutahya@saglik.gov.tr',
          email_verified: true,
        })
        .firestore();
      return updateDoc(doc(provDb, 'units', 'bursa-112-osmangazi'), {
        announcement: 'Yetkisiz İl Müdahalesi',
        updatedAt: serverTimestamp(),
      });
    }
  );

  await verifyTest(
    'HS-04a',
    'Merkez Kurum Yöneticisi (KTH112) kendi kurumunu düzenleyebilmeli',
    'ALLOW',
    async () => {
      const instDb = testEnv
        .authenticatedContext('inst-merkez-uid', {
          email: 'merkez.admin@saglik.gov.tr',
          email_verified: true,
        })
        .firestore();
      return updateDoc(doc(instDb, 'units', 'kutahya-112-merkez'), {
        announcement: 'Merkez Kurum Duyurusu',
        updatedAt: serverTimestamp(),
      });
    }
  );

  await verifyTest(
    'HS-04b',
    'Merkez Kurum Yöneticisi (KTH112) aynı ildeki başka kuruma (KTH_TAVSANLI) erişememeli / düzenleyememeli',
    'PERMISSION_DENIED',
    async () => {
      const instDb = testEnv
        .authenticatedContext('inst-merkez-uid', {
          email: 'merkez.admin@saglik.gov.tr',
          email_verified: true,
        })
        .firestore();
      return updateDoc(doc(instDb, 'units', 'kutahya-112-tavsanli'), {
        announcement: 'Başka Kuruma Müdahale',
        updatedAt: serverTimestamp(),
      });
    }
  );

  await verifyTest(
    'HS-05a',
    '1. Grup Yöneticisi (assignedGroupIdx: 0) kendi grubunun (groupIdx: 0) kaydını düzenleyebilmeli',
    'ALLOW',
    async () => {
      const gsDb = testEnv
        .authenticatedContext('gs-grp0-uid', {
          email: 'gs.grup1@saglik.gov.tr',
          email_verified: true,
        })
        .firestore();
      return updateDoc(doc(gsDb, 'units', 'kutahya-112-merkez', 'rosterNotes', 'note-grp-0'), {
        desc: '1. Grup Yöneticisi Tarafından Güncellendi',
        updatedAt: serverTimestamp(),
      });
    }
  );

  await verifyTest(
    'HS-05b',
    '1. Grup Yöneticisi (assignedGroupIdx: 0) başka grubun (groupIdx: 1) kaydını değiştirememeli',
    'PERMISSION_DENIED',
    async () => {
      const gsDb = testEnv
        .authenticatedContext('gs-grp0-uid', {
          email: 'gs.grup1@saglik.gov.tr',
          email_verified: true,
        })
        .firestore();
      return updateDoc(doc(gsDb, 'units', 'kutahya-112-merkez', 'rosterNotes', 'note-grp-1'), {
        desc: 'Yetkisiz 2. Grup Müdahalesi',
        updatedAt: serverTimestamp(),
      });
    }
  );

  await verifyTest(
    'HS-06a',
    'admin.create yetkisi olmayan yönetici alt yönetici oluşturamamalı',
    'PERMISSION_DENIED',
    async () => {
      const buroDb = testEnv
        .authenticatedContext('buro-uid', {
          email: 'buro@saglik.gov.tr',
          email_verified: true,
        })
        .firestore();
      return setDoc(doc(buroDb, 'authorizedAdmins', 'yeni.gs@saglik.gov.tr'), {
        email: 'yeni.gs@saglik.gov.tr',
        name: 'Yeni GS',
        hierarchyTier: 'GROUP_ADMIN',
        city: 'Kütahya',
        institutionType: 'CAGRI_ALICI',
        unitCode: 'KTH112',
        adminRole: 'GROUP_SUPERVISOR',
        assignedGroupIdx: 0,
        permissions: ['leave.view'],
        addedByEmail: 'buro@saglik.gov.tr',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  );

  await verifyTest(
    'HS-06b',
    'Yönetici kendisinde olmayan yetkiyi (leave.approve_director) alt yöneticiye devredememeli',
    'PERMISSION_DENIED',
    async () => {
      const instDb = testEnv
        .authenticatedContext('inst-merkez-uid', {
          email: 'merkez.admin@saglik.gov.tr',
          email_verified: true,
        })
        .firestore();
      return setDoc(doc(instDb, 'authorizedAdmins', 'alt.admin@saglik.gov.tr'), {
        email: 'alt.admin@saglik.gov.tr',
        name: 'Alt Yönetici',
        hierarchyTier: 'GROUP_ADMIN',
        city: 'Kütahya',
        institutionType: 'CAGRI_ALICI',
        unitCode: 'KTH112',
        adminRole: 'GROUP_SUPERVISOR',
        assignedGroupIdx: 0,
        permissions: ['shift.view', 'leave.approve_director'],
        assignments: [
          {
            id: 'gs-grup-1',
            tier: 'GROUP_ADMIN',
            adminRole: 'GROUP_SUPERVISOR',
            city: 'Kütahya',
            unitId: '',
            unitCode: 'KTH112',
            institutionType: 'CAGRI_ALICI',
            groupIdx: 0,
            permissions: ['shift.view', 'leave.approve_director'],
            assignedByEmail: 'merkez.admin@saglik.gov.tr',
          },
        ],
        addedByEmail: 'merkez.admin@saglik.gov.tr',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  );

  await verifyTest(
    'HS-06c',
    'Yönetici kendisinde olan yetki alt kümesini kendi kurum kapsamı içinde alt yöneticiye devredebilmeli',
    'ALLOW',
    async () => {
      const instDb = testEnv
        .authenticatedContext('inst-merkez-uid', {
          email: 'merkez.admin@saglik.gov.tr',
          email_verified: true,
        })
        .firestore();
      return setDoc(doc(instDb, 'authorizedAdmins', 'gecerli.alt.gs@saglik.gov.tr'), {
        email: 'gecerli.alt.gs@saglik.gov.tr',
        name: 'Geçerli Alt GS',
        hierarchyTier: 'GROUP_ADMIN',
        city: 'Kütahya',
        institutionType: 'CAGRI_ALICI',
        unitCode: 'KTH112',
        adminRole: 'GROUP_SUPERVISOR',
        assignedGroupIdx: 2,
        permissions: ['shift.view', 'leave.approve_gs'],
        assignments: [
          {
            id: 'gs-grup-3',
            tier: 'GROUP_ADMIN',
            adminRole: 'GROUP_SUPERVISOR',
            city: 'Kütahya',
            unitId: '',
            unitCode: 'KTH112',
            institutionType: 'CAGRI_ALICI',
            groupIdx: 2,
            permissions: ['shift.view', 'leave.approve_gs'],
            assignedByEmail: 'merkez.admin@saglik.gov.tr',
          },
        ],
        addedByEmail: 'merkez.admin@saglik.gov.tr',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  );

  await verifyTest(
    'HS-07',
    'Kullanıcı kendi permissions alanını yükseltememeli',
    'PERMISSION_DENIED',
    async () => {
      const instDb = testEnv
        .authenticatedContext('inst-merkez-uid', {
          email: 'merkez.admin@saglik.gov.tr',
          email_verified: true,
        })
        .firestore();
      return updateDoc(doc(instDb, 'authorizedAdmins', 'merkez.admin@saglik.gov.tr'), {
        permissions: [
          'admin.panel.access',
          'admin.create',
          'leave.approve_director',
          'institution.delete',
        ],
        updatedAt: serverTimestamp(),
      });
    }
  );

  await verifyTest(
    'HS-08',
    'Kullanıcı kendi yönetici rolünü (adminRole / hierarchyTier) değiştirememeli',
    'PERMISSION_DENIED',
    async () => {
      const instDb = testEnv
        .authenticatedContext('inst-merkez-uid', {
          email: 'merkez.admin@saglik.gov.tr',
          email_verified: true,
        })
        .firestore();
      return updateDoc(doc(instDb, 'authorizedAdmins', 'merkez.admin@saglik.gov.tr'), {
        hierarchyTier: 'PROVINCE_ADMIN',
        adminRole: 'DIRECTOR',
        updatedAt: serverTimestamp(),
      });
    }
  );

  await verifyTest(
    'HS-09a',
    'Çoklu atamalı yönetici personnel.edit yetkisinin bulunduğu A kurumunda (KTH112) işlem yapabilmeli',
    'ALLOW',
    async () => {
      const multiDb = testEnv
        .authenticatedContext('multi-uid', {
          email: 'coklu.admin@saglik.gov.tr',
          email_verified: true,
        })
        .firestore();
      return updateDoc(doc(multiDb, 'units', 'kutahya-112-merkez'), {
        groupMembers: ['Yeni Personel 1', 'Ayşe Demir', 'Fatma Çelik', 'Ali Şahin'],
        updatedAt: serverTimestamp(),
      });
    }
  );

  await verifyTest(
    'HS-09b',
    'Çoklu atamalarda farklı kurumların yetkileri birleşmemeli (A kurumundaki personnel.edit B kurumunda kullanılamamalı)',
    'PERMISSION_DENIED',
    async () => {
      const multiDb = testEnv
        .authenticatedContext('multi-uid', {
          email: 'coklu.admin@saglik.gov.tr',
          email_verified: true,
        })
        .firestore();
      return updateDoc(doc(multiDb, 'units', 'kutahya-112-tavsanli'), {
        groupMembers: ['Yetkisiz Personel Değişikliği', 'B', 'C', 'D'],
        updatedAt: serverTimestamp(),
      });
    }
  );

  await verifyTest(
    'HS-10a',
    'leave.approve_director yetkisi olmayan kullanıcı (Büro Yöneticisi) son onay yapamamalı',
    'PERMISSION_DENIED',
    async () => {
      const buroDb = testEnv
        .authenticatedContext('buro-uid', {
          email: 'buro@saglik.gov.tr',
          email_verified: true,
        })
        .firestore();
      return updateDoc(
        doc(buroDb, 'units', 'kutahya-112-merkez', 'leaveRequests', 'req-director-stage'),
        {
          status: 'APPROVED',
          updatedAt: serverTimestamp(),
        }
      );
    }
  );

  await verifyTest(
    'HS-10b',
    'leave.approve_director yetkisi olan kullanıcı (Müdür) son onay yapabilmeli',
    'ALLOW',
    async () => {
      const directorDb = testEnv
        .authenticatedContext('prov-kutahya-uid', {
          email: 'il.kutahya@saglik.gov.tr',
          email_verified: true,
        })
        .firestore();
      return updateDoc(
        doc(directorDb, 'units', 'kutahya-112-merkez', 'leaveRequests', 'req-director-stage'),
        {
          status: 'APPROVED',
          'approvals.director': { approved: true, signerUid: 'prov-kutahya-uid' },
          updatedAt: serverTimestamp(),
        }
      );
    }
  );

  await verifyTest(
    'HS-11a',
    'Kapsamı belirsiz eski yöneticiler (city yok, unitCode=="") yetkisiz kalmalı',
    'PERMISSION_DENIED',
    async () => {
      const legacyAmbiguousDb = testEnv
        .authenticatedContext('legacy-ambiguous-uid', {
          email: 'eski.belirsiz.mudur@saglik.gov.tr',
          email_verified: true,
        })
        .firestore();
      return updateDoc(doc(legacyAmbiguousDb, 'units', 'ankara-112-cankaya'), {
        announcement: 'Belirsiz Eski Kayıt Müdahalesi',
        updatedAt: serverTimestamp(),
      });
    }
  );

  await verifyTest(
    'HS-11b',
    'city alanı olmayan ancak geçerli unitCode=="KTH112" alanı bulunan eski DIRECTOR kendi kurumunda çalışabilmeli',
    'ALLOW',
    async () => {
      const legacyScopedDb = testEnv
        .authenticatedContext('legacy-kth-uid', {
          email: 'eski.kutahya.mudur@saglik.gov.tr',
          email_verified: true,
        })
        .firestore();
      return updateDoc(doc(legacyScopedDb, 'units', 'kutahya-112-merkez'), {
        announcement: 'Eski Uyumlu Müdür Duyurusu',
        updatedAt: serverTimestamp(),
      });
    }
  );

  await verifyTest(
    'HS-12',
    'Personelin kendi profil (/userProfiles), profil kilidi (/profileLocks) ve izin talebi (/leaveRequests) işlemleri korunmalı',
    'ALLOW',
    async () => {
      const workerDb = testEnv
        .authenticatedContext('worker-uid-123', {
          email: 'paramedik@saglik.gov.tr',
          email_verified: true,
        })
        .firestore();

      await setDoc(doc(workerDb, 'units', 'kutahya-112-merkez', 'profileLocks', 'ahmet_yilmaz'), {
        unitId: 'kutahya-112-merkez',
        personKey: 'ahmet_yilmaz',
        personnelKey: 'ahmet_yilmaz',
        personName: 'Ahmet Yılmaz',
        groupIdx: 0,
        ownerUid: 'worker-uid-123',
        ownerDisplayLabel: 'Doğrulanmış Google Hesabı',
        verificationStatus: 'VERIFIED',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      await setDoc(doc(workerDb, 'userProfiles', 'worker-uid-123'), {
        ownerUid: 'worker-uid-123',
        activeUnitId: 'kutahya-112-merkez',
        activeUnitCity: 'Kütahya',
        appRoleMode: 'personnel',
        workerName: 'Ahmet Yılmaz',
        personKey: 'ahmet_yilmaz',
        personnelKey: 'ahmet_yilmaz',
        myGroupIdx: 0,
        groupIdx: 0,
        verificationStatus: 'VERIFIED',
        kvkkAccepted: true,
        theme: 'dark',
        defaultStartTab: 'home',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      return setDoc(
        doc(workerDb, 'units', 'kutahya-112-merkez', 'leaveRequests', 'req-worker-new'),
        {
          unitId: 'kutahya-112-merkez',
          startDate: '2026-12-01',
          endDate: '2026-12-02',
          type: 'İzin / Rapor',
          personName: 'Ahmet Yılmaz',
          groupIdx: 0,
          swapWithPerson: '',
          swapTargetDate: '',
          swapShiftType: 'GUNDUZ',
          desc: 'Yıllık İzin Talebi',
          status: 'PENDING_GS',
          requesterUid: 'worker-uid-123',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }
      );
    }
  );

  await verifyTest(
    'HS-13a',
    'Mevcut GS onay akışı korunmalı (1. Grup GS kendi grubunun PENDING_GS talebini PENDING_BUREAU yapabilmeli)',
    'ALLOW',
    async () => {
      const gsDb = testEnv
        .authenticatedContext('gs-grp0-uid', {
          email: 'gs.grup1@saglik.gov.tr',
          email_verified: true,
        })
        .firestore();
      return updateDoc(
        doc(gsDb, 'units', 'kutahya-112-merkez', 'leaveRequests', 'req-gs-stage-grp0'),
        {
          status: 'PENDING_BUREAU',
          'approvals.gs': { approved: true, signerUid: 'gs-grp0-uid' },
          updatedAt: serverTimestamp(),
        }
      );
    }
  );

  await verifyTest(
    'HS-13b',
    '1. Grup GS başka grubun (groupIdx: 1) PENDING_GS izin talebini onaylayamamalı',
    'PERMISSION_DENIED',
    async () => {
      const gsDb = testEnv
        .authenticatedContext('gs-grp0-uid', {
          email: 'gs.grup1@saglik.gov.tr',
          email_verified: true,
        })
        .firestore();
      return updateDoc(
        doc(gsDb, 'units', 'kutahya-112-merkez', 'leaveRequests', 'req-gs-stage-grp1'),
        {
          status: 'PENDING_BUREAU',
          updatedAt: serverTimestamp(),
        }
      );
    }
  );

  await verifyTest(
    'HS-14',
    'Yetkisiz kullanıcı authorizedAdmins kayıtlarını değiştirememeli / oluşturamamalı',
    'PERMISSION_DENIED',
    async () => {
      const workerDb = testEnv
        .authenticatedContext('worker-uid-123', {
          email: 'paramedik@saglik.gov.tr',
          email_verified: true,
        })
        .firestore();
      return setDoc(doc(workerDb, 'authorizedAdmins', 'hacker@saglik.gov.tr'), {
        email: 'hacker@saglik.gov.tr',
        name: 'Yetkisiz Kayıt',
        institutionType: 'CAGRI_ALICI',
        unitCode: 'KTH112',
        addedByEmail: 'paramedik@saglik.gov.tr',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  );

  await verifyTest(
    'HS-15a',
    'Tam 5 adet geçerli assignments içeren yönetici kaydı yazılırken kabul edilmeli (Üst Sınır = 5)',
    'ALLOW',
    async () => {
      const superDb = testEnv
        .authenticatedContext('super-uid', {
          email: 'superadmin@vardiya112.test',
          email_verified: true,
        })
        .firestore();
      const makeAssign = (idx: number) => ({
        id: `assign-${idx}`,
        tier: 'INSTITUTION_ADMIN',
        adminRole: 'UNIT_SUPERVISOR',
        city: 'Kütahya',
        unitId: `unit-${idx}`,
        unitCode: `KTH_${idx}`,
        institutionType: 'CAGRI_ALICI',
        groupIdx: -1,
        permissions: ['shift.view'],
        assignedByEmail: 'superadmin@vardiya112.test',
      });
      return setDoc(doc(superDb, 'authorizedAdmins', 'bes.atama@saglik.gov.tr'), {
        email: 'bes.atama@saglik.gov.tr',
        name: 'Beş Atamalı Yönetici',
        institutionType: 'CAGRI_ALICI',
        // Üst alanlar ilk görevle aynı olmalı
        unitCode: 'KTH_1',
        city: 'Kütahya',
        hierarchyTier: 'INSTITUTION_ADMIN',
        adminRole: 'UNIT_SUPERVISOR',
        assignedGroupIdx: -1,
        permissions: ['shift.view'],
        assignments: [
          makeAssign(1),
          makeAssign(2),
          makeAssign(3),
          makeAssign(4),
          makeAssign(5),
        ],
        addedByEmail: 'superadmin@vardiya112.test',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  );

  await verifyTest(
    'HS-15b',
    '5 atamadan fazla (6 adet) assignments içeren yönetici kaydı yazılırken reddedilmeli',
    'PERMISSION_DENIED',
    async () => {
      const superDb = testEnv
        .authenticatedContext('super-uid', {
          email: 'superadmin@vardiya112.test',
          email_verified: true,
        })
        .firestore();
      const makeAssign = (idx: number) => ({
        id: `assign-${idx}`,
        tier: 'INSTITUTION_ADMIN',
        adminRole: 'UNIT_SUPERVISOR',
        city: 'Kütahya',
        unitId: `unit-${idx}`,
        unitCode: `KTH_${idx}`,
        institutionType: 'CAGRI_ALICI',
        groupIdx: -1,
        permissions: ['shift.view'],
        assignedByEmail: 'superadmin@vardiya112.test',
      });
      return setDoc(doc(superDb, 'authorizedAdmins', 'alti.atama@saglik.gov.tr'), {
        email: 'alti.atama@saglik.gov.tr',
        name: 'Altı Atamalı Yönetici',
        institutionType: 'CAGRI_ALICI',
        unitCode: 'KTH112',
        assignments: [
          makeAssign(1),
          makeAssign(2),
          makeAssign(3),
          makeAssign(4),
          makeAssign(5),
          makeAssign(6),
        ],
        addedByEmail: 'superadmin@vardiya112.test',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  );

  await testEnv.cleanup();

  console.log('\n================================================================================');
  console.log(
    `GERÇEK FIRESTORE EMULATOR SONUCU: TOPLAM ${passed + failed} TEST | BAŞARILI: ${passed} | BAŞARISIZ: ${failed}`
  );
  console.log('================================================================================');

  if (failed > 0) {
    process.exit(1);
  }
}

runRealFirestoreEmulatorTests().catch((err) => {
  console.error('Emulator test runner fatal error:', err);
  process.exit(1);
});
