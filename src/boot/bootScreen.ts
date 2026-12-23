import { LOGO_MARK } from './logoMark';

/**
 * Açılış ekranı. Tek kaynak: vite.config.ts bunu index.html'e gömer (uygulama kodu inmeden görünür),
 * MainAppSkeleton da oturum doğrulanırken aynısını çizer. Böylece ikisi arasında ekran değişmez.
 * Ölçüler HomeTab, Real3DEarth ve alt menüyle aynıdır; onlar değişirse burası da değişmeli.
 */
export type BootVariant = 'personnel' | 'admin' | 'login';

export const BOOT_THEME_KEY = 'VARDIYA_112_BOOT_THEME';
const MAX_GROUPS = 5;

export const BOOT_TEXT = {
  loading: 'Yükleniyor',
  slow: 'Bağlantı yavaş, biraz daha sürebilir',
  offline: 'İnternet yok, bağlantı bekleniyor',
  failed: 'Açılamadı. İnternetini kontrol et.',
  retry: 'Yeniden dene',
} as const;
/** Bekleme uzadığında metnin değiştiği ve düğmenin çıktığı süreler (ms). */
export const BOOT_SLOW_MS = 6000;
export const BOOT_FAILED_MS = 20000;

export const BOOT_CSS = `
.bt{--b:#090D16;--k:rgba(255,255,255,.09);--c:rgba(255,255,255,.035);--l:rgba(255,255,255,.09);--t:#F1F5F9;--m:#CBD5E1;--d:rgba(17,22,34,.95);--sky:linear-gradient(#0c1638,transparent);
position:fixed;inset:0;z-index:50;overflow:hidden;background:var(--b);color:var(--t);font:600 12px/1.4 'Plus Jakarta Sans',system-ui,-apple-system,sans-serif;user-select:none;-webkit-user-select:none}
[data-theme=light] .bt,.bt.bt-l{--b:#F8FAFC;--k:rgba(15,23,42,.10);--c:#fff;--l:#E2E8F0;--t:#0F172A;--m:#475569;--d:#fff;--sky:linear-gradient(#9fd4f5,transparent)}
.bt *{box-sizing:border-box}.bt-v{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center}
.bt i{display:block;background:var(--k);border-radius:99px}
.bt-w{animation:btWave 2s ease-in-out infinite;animation-delay:calc(var(--i)*.13s)}
.bt-p{justify-content:center;padding:env(safe-area-inset-top,0) 0 82px}
.bt-p:before{content:"";position:absolute;inset:0 0 auto;height:min(46vh,370px);background:var(--sky);opacity:.75}
.bt-g{position:relative;flex:none;width:100%;height:303px;margin:0 0 34px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;text-align:center}
.bt-logo{width:min(74vw,292px);height:auto;overflow:visible}
.bt-ray{animation:btRay 1.5s ease-in-out infinite}.bt-ray+.bt-ray{animation-delay:.18s}.bt-ray+.bt-ray+.bt-ray{animation-delay:.36s}
.bt-glow{animation:btGlow 1.5s ease-in-out infinite}
.bt-beam{animation:btBeam 1.5s ease-in-out infinite}
.bt-ecg{stroke-dasharray:22 78;animation:btEcg 1.5s linear infinite}
.bt-s{min-height:17px;max-width:210px;margin:0}
.bt-b{min-height:44px;padding:0 20px;border:0;border-radius:99px;background:#E11D48;color:#fff;font:inherit;font-size:14px;font-weight:700;cursor:pointer}
.bt-b[hidden]{display:none}
.bt-row{position:relative;flex:none;display:flex;gap:8px;width:calc(100% - 32px);max-width:384px}
.bt-c{flex:1;height:88px;border:1px solid var(--l);border-radius:16px;background:var(--c);display:flex;flex-direction:column;align-items:center;justify-content:space-between;padding:9px 0 11px;font:800 15px/1 'Outfit',system-ui,sans-serif}
.bt-c i:nth-of-type(1){width:26px;height:26px}.bt-c i:nth-of-type(2){width:62%;height:8px}
.bt-sum{height:92px;margin-top:10px;padding:18px 16px;border:1px solid var(--l);border-radius:20px;background:var(--c)}
.bt-sum div{flex:1.5;display:grid;gap:10px;align-content:center}.bt-sum div+div{flex:1}.bt-sum i{height:10px}.bt-sum i:first-child{height:15px;width:82%}
.bt-wk{height:50px;margin:15px 0 30px;padding:0 9px;justify-content:space-between;color:var(--m);font-size:11px;font-weight:700}
.bt-wk span{flex:1;display:flex;flex-direction:column;align-items:center;gap:9px}.bt-wk i{width:7px;height:7px}
.bt-n{position:absolute;bottom:calc(24px + env(safe-area-inset-bottom,0px));width:calc(100% - 24px);max-width:448px;height:58px;padding:7px;display:flex;align-items:center;gap:8px;border:1px solid var(--l);border-radius:99px;background:var(--d)}
.bt-n i{flex:1.5;height:44px}.bt-n i:nth-child(2){background:none;position:relative}.bt-n i:nth-child(2):after{content:"";position:absolute;inset:17px 24px;border-radius:9px;background:var(--k)}.bt-n i:nth-child(n+3){flex:0 0 44px}
.bt-a{align-items:stretch}.bt-a aside,.bt-a header{display:none}
.bt-t{flex:1;min-height:0;display:flex;flex-direction:column;gap:8px;padding:16px;overflow:hidden}
.bt-t div{display:flex;gap:6px;flex:none}.bt-t i{flex:1;height:30px;border-radius:7px}.bt-t i:first-child{flex:0 0 96px}
.bt-h{position:absolute;left:50%;top:44%;transform:translate(-50%,-50%);width:264px;padding:24px 16px;border-radius:24px;display:flex;flex-direction:column;align-items:center;gap:12px;text-align:center;background:var(--d);border:1px solid var(--l);box-shadow:0 20px 50px rgba(2,6,23,.35)}
.bt-f{flex:none;display:flex;justify-content:space-around;padding:10px 8px calc(10px + env(safe-area-inset-bottom,0px));border-top:1px solid var(--l);background:var(--d)}
.bt-f span{display:grid;justify-items:center;gap:7px}.bt-f i{width:20px;height:20px;border-radius:6px}.bt-f i+i{width:42px;height:7px}
.bt-x{justify-content:center;gap:18px;text-align:center;background:radial-gradient(70% 45% at 50% 38%,rgba(220,38,38,.22),transparent)}.bt-x .bt-logo{width:min(80vw,320px)}.bt-h .bt-logo{width:188px}
@media(min-width:768px){.bt-a{padding:56px 0 0 72px}.bt-a aside,.bt-a header{display:flex;position:absolute;background:var(--d)}
.bt-a aside{inset:0 auto 0 0;width:72px;flex-direction:column;align-items:center;gap:16px;padding-top:12px;border-right:1px solid var(--l)}.bt-a aside i{width:36px;height:36px;border-radius:12px}
.bt-a header{inset:0 0 auto 72px;height:56px;align-items:center;padding:0 16px;border-bottom:1px solid var(--l)}.bt-a header i{width:220px;height:14px}.bt-f{display:none}}
.bt-stop *{animation-play-state:paused!important}.bt-stop .bt-ecg,.bt-stop .bt-beam{visibility:hidden}.bt-stop .bt-ray,.bt-stop .bt-glow{opacity:.25;animation:none!important}
@keyframes btWave{0%,55%,100%{opacity:.5}18%{opacity:1}}
@keyframes btRay{0%,70%,100%{opacity:.22}25%{opacity:1}}
@keyframes btGlow{0%,75%,100%{opacity:.35}35%{opacity:1}}
@keyframes btBeam{0%{transform:translateX(-68px)}60%,100%{transform:translateX(74px)}}
@keyframes btEcg{from{stroke-dashoffset:22}to{stroke-dashoffset:-100}}
@media(prefers-reduced-motion:reduce){.bt *{animation:none!important}.bt-ecg{stroke-dasharray:none}.bt-beam{display:none}}
`;

const status = `<p class="bt-s" role="status" data-bt="text">${BOOT_TEXT.loading}</p><button class="bt-b" type="button" data-bt="retry" hidden>${BOOT_TEXT.retry}</button>`;
const list = (n: number, f: (i: number) => string) => Array.from({ length: n }, (_, i) => f(i)).join('');
const wave = (i: number) => `style="--i:${i}"`;

/** Yalnızca sabit metin ve sayı içerir; kullanıcı verisi eklenmemeli (HTML olarak basılır). */
export function bootMarkup(variant: BootVariant, groupCount = MAX_GROUPS): string {
  if (variant === 'login') return `<div class="bt-v bt-x">${LOGO_MARK}${status}</div>`;
  if (variant === 'admin') {
    return `<div class="bt-v bt-a"><aside>${list(9, (i) => `<i class="bt-w" ${wave(i)}></i>`)}</aside><header><i></i></header><div class="bt-t">${list(
      24,
      (r) => `<div class="bt-w" ${wave(r % 15)}>${'<i></i>'.repeat(9)}</div>`
    )}</div><div class="bt-h">${LOGO_MARK}${status}</div><div class="bt-f">${'<span><i></i><i></i></span>'.repeat(5)}</div></div>`;
  }
  const groups = Math.min(MAX_GROUPS, Math.max(1, Math.round(groupCount) || MAX_GROUPS));
  return `<div class="bt-v bt-p"><div class="bt-g">${LOGO_MARK}${status}</div><div class="bt-row" data-bt="groups" aria-hidden="true">${list(
    groups,
    (i) => `<div class="bt-c bt-w" ${wave(i)}>${i + 1}<i></i><i></i></div>`
  )}</div><div class="bt-row bt-sum bt-w" ${wave(5)} aria-hidden="true"><div><i></i><i></i></div><div><i></i><i></i></div></div><div class="bt-row bt-wk" aria-hidden="true">${[
    'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz',
  ]
    .map((d, i) => `<span class="bt-w" ${wave(6 + i / 2)}>${d}<i></i></span>`)
    .join('')}</div><div class="bt-n" aria-hidden="true"><i></i><i></i><i></i><i></i></div></div>`;
}

/** index.html içine gömülen betik: kayıtlı temayı ve rolü seçer, bekleme uzarsa haber verir. */
const BOOT_SCRIPT = `(function(){
var h=document.documentElement,b=document.getElementById('vardiya-boot'),s={},t='';
try{s=JSON.parse(localStorage.getItem('VARDIYA_112_SETTINGS')||'{}')||{};t=localStorage.getItem('${BOOT_THEME_KEY}')||''}catch(e){}
if((t||s.theme)==='light'){h.setAttribute('data-theme','light');var c=document.querySelector('meta[name=theme-color]');if(c)c.content='#F8FAFC'}
var r=s.appRoleMode==='admin'?'admin':'personnel',v=s.onboardingCompleted&&s.verifiedAuthRole===r?r:'login';
b.querySelectorAll('template').forEach(function(e){if(e.dataset.v===v)b.replaceChildren(e.content.cloneNode(true))});
var n=Array.isArray(s.groupNames)?s.groupNames.length:0,g=b.querySelector('[data-bt=groups]');
if(g&&n>0)while(g.children.length>n)g.lastChild.remove();
var x=b.querySelector('[data-bt=text]'),y=b.querySelector('[data-bt=retry]'),done=false;
y.onclick=function(){location.reload()};
function fail(){if(done)return;done=true;x.textContent=${JSON.stringify(BOOT_TEXT.failed)};y.hidden=false;b.classList.add('bt-stop')}
setTimeout(function(){if(!done)x.textContent=navigator.onLine===false?${JSON.stringify(BOOT_TEXT.offline)}:${JSON.stringify(BOOT_TEXT.slow)}},${BOOT_SLOW_MS});
setTimeout(fail,${BOOT_FAILED_MS});window.__VARDIYA_BOOT_FAILED__=fail;
})()`;

export function renderBootIntoHtml(html: string): string {
  const variants: BootVariant[] = ['login', 'admin', 'personnel'];
  const markup = `<div class="bt" id="vardiya-boot">${variants
    .map((v) => `<template data-v="${v}">${bootMarkup(v)}</template>`)
    .join('')}</div><script>${BOOT_SCRIPT}</script>`;
  return html
    .replace('<!--boot-style-->', () => `<style>${BOOT_CSS}</style>`)
    .replace('<!--boot-screen-->', () => markup);
}
