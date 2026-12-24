import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pushToast, toastDuration, toastTone, type ToastMessage } from '../src/utils/toast';

const toast = (id: string, type: ToastMessage['type'], message = ''): ToastMessage => ({ id, type, title: 'Kaydedildi', message });

test('olmayan işlem yeşil onay işareti almaz', () => {
  for (const title of ['Kaydedildi', 'Onayladın', 'Reddettin', 'Yerleri değişti', 'APK hazır', 'Uygulaman güncel']) {
    assert.equal(toastTone(title), 'ok', title);
  }
  for (const title of ['Kaydedilemedi', 'Personel bulunamadı', 'Grubu değişmedi', 'Sürüm numarası geçersiz', '2 hesap onaylanamadı']) {
    assert.equal(toastTone(title), 'error', title);
  }
  for (const title of ['Yeni güncelleme var', 'APK indiriliyor', 'Artık yönetici değilsin']) {
    assert.equal(toastTone(title), 'plain', title);
  }
});

test('haberler birbirini silmez, işlem sonucu hemen görünür', () => {
  const queue = [
    toast('red', 'rejected'),
    toast('duyuru', 'inbox'),
    toast('eski-sonuc', 'custom'),
    toast('yeni-sonuc', 'custom'),
    toast('nobet', 'day-start'),
  ].reduce<ToastMessage[]>(pushToast, []);
  assert.deepEqual(queue.map((t) => t.id), ['yeni-sonuc', 'red', 'duyuru', 'nobet']);
});

test('uzun yazı daha uzun durur ama sonsuza kadar değil', () => {
  assert.equal(toastDuration(toast('a', 'custom')), 3000);
  assert.equal(toastDuration(toast('b', 'inbox')), 6000);
  assert.ok(toastDuration(toast('c', 'custom', 'x'.repeat(100))) > 5000);
  assert.equal(toastDuration(toast('d', 'custom', 'x'.repeat(900))), 9000);
});
