var Uy=Object.defineProperty;var Gy=(r,e,t)=>e in r?Uy(r,e,{enumerable:!0,configurable:!0,writable:!0,value:t}):r[e]=t;var G=(r,e,t)=>Gy(r,typeof e!="symbol"?e+"":e,t);/**
 * @license
 * Copyright 2025 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */const Hy=()=>{};var SC={};/**
 * @license
 * Copyright 2017 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */const ym=function(r){const e=[];let t=0;for(let n=0;n<r.length;n++){let s=r.charCodeAt(n);s<128?e[t++]=s:s<2048?(e[t++]=s>>6|192,e[t++]=s&63|128):(s&64512)===55296&&n+1<r.length&&(r.charCodeAt(n+1)&64512)===56320?(s=65536+((s&1023)<<10)+(r.charCodeAt(++n)&1023),e[t++]=s>>18|240,e[t++]=s>>12&63|128,e[t++]=s>>6&63|128,e[t++]=s&63|128):(e[t++]=s>>12|224,e[t++]=s>>6&63|128,e[t++]=s&63|128)}return e},jy=function(r){const e=[];let t=0,n=0;for(;t<r.length;){const s=r[t++];if(s<128)e[n++]=String.fromCharCode(s);else if(s>191&&s<224){const i=r[t++];e[n++]=String.fromCharCode((s&31)<<6|i&63)}else if(s>239&&s<365){const i=r[t++],o=r[t++],a=r[t++],c=((s&7)<<18|(i&63)<<12|(o&63)<<6|a&63)-65536;e[n++]=String.fromCharCode(55296+(c>>10)),e[n++]=String.fromCharCode(56320+(c&1023))}else{const i=r[t++],o=r[t++];e[n++]=String.fromCharCode((s&15)<<12|(i&63)<<6|o&63)}}return e.join("")},Rh={byteToCharMap_:null,charToByteMap_:null,byteToCharMapWebSafe_:null,charToByteMapWebSafe_:null,ENCODED_VALS_BASE:"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789",get ENCODED_VALS(){return this.ENCODED_VALS_BASE+"+/="},get ENCODED_VALS_WEBSAFE(){return this.ENCODED_VALS_BASE+"-_."},HAS_NATIVE_SUPPORT:typeof atob=="function",encodeByteArray(r,e){if(!Array.isArray(r))throw Error("encodeByteArray takes an array as a parameter");this.init_();const t=e?this.byteToCharMapWebSafe_:this.byteToCharMap_,n=[];for(let s=0;s<r.length;s+=3){const i=r[s],o=s+1<r.length,a=o?r[s+1]:0,c=s+2<r.length,l=c?r[s+2]:0,B=i>>2,d=(i&3)<<4|a>>4;let C=(a&15)<<2|l>>6,g=l&63;c||(g=64,o||(C=64)),n.push(t[B],t[d],t[C],t[g])}return n.join("")},encodeString(r,e){return this.HAS_NATIVE_SUPPORT&&!e?btoa(r):this.encodeByteArray(ym(r),e)},decodeString(r,e){return this.HAS_NATIVE_SUPPORT&&!e?atob(r):jy(this.decodeStringToByteArray(r,e))},decodeStringToByteArray(r,e){this.init_();const t=e?this.charToByteMapWebSafe_:this.charToByteMap_,n=[];for(let s=0;s<r.length;){const i=t[r.charAt(s++)],a=s<r.length?t[r.charAt(s)]:0;++s;const l=s<r.length?t[r.charAt(s)]:64;++s;const d=s<r.length?t[r.charAt(s)]:64;if(++s,i==null||a==null||l==null||d==null)throw new qy;const C=i<<2|a>>4;if(n.push(C),l!==64){const g=a<<4&240|l>>2;if(n.push(g),d!==64){const m=l<<6&192|d;n.push(m)}}}return n},init_(){if(!this.byteToCharMap_){this.byteToCharMap_={},this.charToByteMap_={},this.byteToCharMapWebSafe_={},this.charToByteMapWebSafe_={};for(let r=0;r<this.ENCODED_VALS.length;r++)this.byteToCharMap_[r]=this.ENCODED_VALS.charAt(r),this.charToByteMap_[this.byteToCharMap_[r]]=r,this.byteToCharMapWebSafe_[r]=this.ENCODED_VALS_WEBSAFE.charAt(r),this.charToByteMapWebSafe_[this.byteToCharMapWebSafe_[r]]=r,r>=this.ENCODED_VALS_BASE.length&&(this.charToByteMap_[this.ENCODED_VALS_WEBSAFE.charAt(r)]=r,this.charToByteMapWebSafe_[this.ENCODED_VALS.charAt(r)]=r)}}};class qy extends Error{constructor(){super(...arguments),this.name="DecodeBase64StringError"}}const Ky=function(r){const e=ym(r);return Rh.encodeByteArray(e,!0)},ru=function(r){return Ky(r).replace(/\./g,"")},Dm=function(r){try{return Rh.decodeString(r,!0)}catch(e){console.error("base64Decode failed: ",e)}return null};/**
 * @license
 * Copyright 2022 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */function bh(){if(typeof self<"u")return self;if(typeof window<"u")return window;if(typeof global<"u")return global;throw new Error("Unable to locate global object.")}/**
 * @license
 * Copyright 2022 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */const Jy=()=>bh().__FIREBASE_DEFAULTS__,zy=()=>{if(typeof process>"u"||typeof SC>"u")return;const r=SC.__FIREBASE_DEFAULTS__;if(r)return JSON.parse(r)},Wy=()=>{if(typeof document>"u")return;let r;try{r=document.cookie.match(/__FIREBASE_DEFAULTS__=([^;]+)/)}catch{return}const e=r&&Dm(r[1]);return e&&JSON.parse(e)},xu=()=>{try{return Hy()||Jy()||zy()||Wy()}catch(r){console.info(`Unable to get __FIREBASE_DEFAULTS__ due to: ${r}`);return}},Tm=r=>{var e,t;return(t=(e=xu())==null?void 0:e.emulatorHosts)==null?void 0:t[r]},Am=r=>{const e=Tm(r);if(!e)return;const t=e.lastIndexOf(":");if(t<=0||t+1===e.length)throw new Error(`Invalid host ${e} with no separate hostname and port!`);const n=parseInt(e.substring(t+1),10);return e[0]==="["?[e.substring(1,t-1),n]:[e.substring(0,t),n]},Rm=()=>{var r;return(r=xu())==null?void 0:r.config},bm=r=>{var e;return(e=xu())==null?void 0:e[`_${r}`]};/**
 * @license
 * Copyright 2017 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */class Os{constructor(){this.reject=()=>{},this.resolve=()=>{},this.promise=new Promise((e,t)=>{this.resolve=e,this.reject=t})}wrapCallback(e){return(t,n)=>{t?this.reject(t):this.resolve(n),typeof e=="function"&&(this.promise.catch(()=>{}),e.length===1?e(t):e(t,n))}}}/**
 * @license
 * Copyright 2021 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */function vm(r,e){if(r.uid)throw new Error('The "uid" field is no longer supported by mockUserToken. Please use "sub" instead for Firebase Auth User ID.');const t={alg:"none",type:"JWT"},n=e||"demo-project",s=r.iat||0,i=r.sub||r.user_id;if(!i)throw new Error("mockUserToken must contain 'sub' or 'user_id' field!");const o={iss:`https://securetoken.google.com/${n}`,aud:n,iat:s,exp:s+3600,auth_time:s,sub:i,user_id:i,firebase:{sign_in_provider:"custom",identities:{}},...r};return[ru(JSON.stringify(t)),ru(JSON.stringify(o)),""].join(".")}/**
 * @license
 * Copyright 2017 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */function it(){return typeof navigator<"u"&&typeof navigator.userAgent=="string"?navigator.userAgent:""}function $y(){return typeof window<"u"&&!!(window.cordova||window.phonegap||window.PhoneGap)&&/ios|iphone|ipod|ipad|android|blackberry|iemobile/i.test(it())}function Pm(){var e;const r=(e=xu())==null?void 0:e.forceEnvironment;if(r==="node")return!0;if(r==="browser")return!1;try{return Object.prototype.toString.call(global.process)==="[object process]"}catch{return!1}}function Qy(){return typeof navigator<"u"&&navigator.userAgent==="Cloudflare-Workers"}function Yy(){const r=typeof chrome=="object"?chrome.runtime:typeof browser=="object"?browser.runtime:void 0;return typeof r=="object"&&r.id!==void 0}function Xy(){return typeof navigator=="object"&&navigator.product==="ReactNative"}function Zy(){const r=it();return r.indexOf("MSIE ")>=0||r.indexOf("Trident/")>=0}function Sm(){return!Pm()&&!!navigator.userAgent&&navigator.userAgent.includes("Safari")&&!navigator.userAgent.includes("Chrome")}function Nm(){return!Pm()&&!!navigator.userAgent&&(navigator.userAgent.includes("Safari")||navigator.userAgent.includes("WebKit"))&&!navigator.userAgent.includes("Chrome")}function Fu(){try{return typeof indexedDB=="object"}catch{return!1}}function eD(){return new Promise((r,e)=>{try{let t=!0;const n="validate-browser-context-for-indexeddb-analytics-module",s=self.indexedDB.open(n);s.onsuccess=()=>{s.result.close(),t||self.indexedDB.deleteDatabase(n),r(!0)},s.onupgradeneeded=()=>{t=!1},s.onerror=()=>{var i;e(((i=s.error)==null?void 0:i.message)||"")}}catch(t){e(t)}})}/**
 * @license
 * Copyright 2017 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */const tD="FirebaseError";class Vn extends Error{constructor(e,t,n){super(t),this.code=e,this.customData=n,this.name=tD,Object.setPrototypeOf(this,Vn.prototype),Error.captureStackTrace&&Error.captureStackTrace(this,Ki.prototype.create)}}class Ki{constructor(e,t,n){this.service=e,this.serviceName=t,this.errors=n}create(e,...t){const n=t[0]||{},s=`${this.service}/${e}`,i=this.errors[e],o=i?nD(i,n):"Error",a=`${this.serviceName}: ${o} (${s}).`;return new Vn(s,a,n)}}function nD(r,e){try{let t=0,n="";for(;t<r.length;){const s=r.indexOf("{$",t);if(s===-1){n+=r.substring(t);break}const i=r.indexOf("}",s+2);if(i===-1){n+=r.substring(t);break}const o=r.substring(s+2,i),a=e[o];n+=r.substring(t,s)+(a!=null?String(a):`<${o}?>`),t=i+1}return n}catch{return r}}function rD(r){for(const e in r)if(Object.prototype.hasOwnProperty.call(r,e))return!1;return!0}function Fr(r,e){if(r===e)return!0;const t=Object.keys(r),n=Object.keys(e);for(const s of t){if(!n.includes(s))return!1;const i=r[s],o=e[s];if(NC(i)&&NC(o)){if(!Fr(i,o))return!1}else if(i!==o)return!1}for(const s of n)if(!t.includes(s))return!1;return!0}function NC(r){return r!==null&&typeof r=="object"}/**
 * @license
 * Copyright 2017 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */function Ji(r){const e=[];for(const[t,n]of Object.entries(r))Array.isArray(n)?n.forEach(s=>{e.push(encodeURIComponent(t)+"="+encodeURIComponent(s))}):e.push(encodeURIComponent(t)+"="+encodeURIComponent(n));return e.length?"&"+e.join("&"):""}function So(r){const e={};return r.replace(/^\?/,"").split("&").forEach(n=>{if(n){const[s,i]=n.split("=");e[decodeURIComponent(s)]=decodeURIComponent(i)}}),e}function No(r){const e=r.indexOf("?");if(!e)return"";const t=r.indexOf("#",e);return r.substring(e,t>0?t:void 0)}function sD(r,e){const t=new iD(r,e);return t.subscribe.bind(t)}class iD{constructor(e,t){this.observers=[],this.unsubscribes=[],this.observerCount=0,this.task=Promise.resolve(),this.finalized=!1,this.onNoObservers=t,this.task.then(()=>{e(this)}).catch(n=>{this.error(n)})}next(e){this.forEachObserver(t=>{t.next(e)})}error(e){this.forEachObserver(t=>{t.error(e)}),this.close(e)}complete(){this.forEachObserver(e=>{e.complete()}),this.close()}subscribe(e,t,n){let s;if(e===void 0&&t===void 0&&n===void 0)throw new Error("Missing Observer.");oD(e,["next","error","complete"])?s=e:s={next:e,error:t,complete:n},s.next===void 0&&(s.next=tB),s.error===void 0&&(s.error=tB),s.complete===void 0&&(s.complete=tB);const i=this.unsubscribeOne.bind(this,this.observers.length);return this.finalized&&this.task.then(()=>{try{this.finalError?s.error(this.finalError):s.complete()}catch{}}),this.observers.push(s),i}unsubscribeOne(e){this.observers===void 0||this.observers[e]===void 0||(delete this.observers[e],this.observerCount-=1,this.observerCount===0&&this.onNoObservers!==void 0&&this.onNoObservers(this))}forEachObserver(e){if(!this.finalized)for(let t=0;t<this.observers.length;t++)this.sendOne(t,e)}sendOne(e,t){this.task.then(()=>{if(this.observers!==void 0&&this.observers[e]!==void 0)try{t(this.observers[e])}catch(n){typeof console<"u"&&console.error&&console.error(n)}})}close(e){this.finalized||(this.finalized=!0,e!==void 0&&(this.finalError=e),this.task.then(()=>{this.observers=void 0,this.onNoObservers=void 0}))}}function oD(r,e){if(typeof r!="object"||r===null)return!1;for(const t of e)if(t in r&&typeof r[t]=="function")return!0;return!1}function tB(){}/**
 * @license
 * Copyright 2019 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */const aD=1e3,cD=2,uD=14400*1e3,lD=.5;function BD(r,e=aD,t=cD){const n=e*Math.pow(t,r),s=Math.round(lD*n*(Math.random()-.5)*2);return Math.min(uD,n+s)}/**
 * @license
 * Copyright 2021 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */function he(r){return r&&r._delegate?r._delegate:r}/**
 * @license
 * Copyright 2025 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */function zr(r){try{return(r.startsWith("http://")||r.startsWith("https://")?new URL(r).hostname:r).endsWith(".cloudworkstations.dev")}catch{return!1}}async function Lu(r){return(await fetch(r,{credentials:"include"})).ok}class Nn{constructor(e,t,n){this.name=e,this.instanceFactory=t,this.type=n,this.multipleInstances=!1,this.serviceProps={},this.instantiationMode="LAZY",this.onInstanceCreated=null}setInstantiationMode(e){return this.instantiationMode=e,this}setMultipleInstances(e){return this.multipleInstances=e,this}setServiceProps(e){return this.serviceProps=e,this}setInstanceCreatedCallback(e){return this.onInstanceCreated=e,this}}/**
 * @license
 * Copyright 2019 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */const us="[DEFAULT]";/**
 * @license
 * Copyright 2019 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */class hD{constructor(e,t){this.name=e,this.container=t,this.component=null,this.instances=new Map,this.instancesDeferred=new Map,this.instancesOptions=new Map,this.onInitCallbacks=new Map}get(e){const t=this.normalizeInstanceIdentifier(e);if(!this.instancesDeferred.has(t)){const n=new Os;if(this.instancesDeferred.set(t,n),this.isInitialized(t)||this.shouldAutoInitialize())try{const s=this.getOrInitializeService({instanceIdentifier:t});s&&n.resolve(s)}catch{}}return this.instancesDeferred.get(t).promise}getImmediate(e){const t=this.normalizeInstanceIdentifier(e==null?void 0:e.identifier),n=(e==null?void 0:e.optional)??!1;if(this.isInitialized(t)||this.shouldAutoInitialize())try{return this.getOrInitializeService({instanceIdentifier:t})}catch(s){if(n)return null;throw s}else{if(n)return null;throw Error(`Service ${this.name} is not available`)}}getComponent(){return this.component}setComponent(e){if(e.name!==this.name)throw Error(`Mismatching Component ${e.name} for Provider ${this.name}.`);if(this.component)throw Error(`Component for ${this.name} has already been provided`);if(this.component=e,!!this.shouldAutoInitialize()){if(fD(e))try{this.getOrInitializeService({instanceIdentifier:us})}catch{}for(const[t,n]of this.instancesDeferred.entries()){const s=this.normalizeInstanceIdentifier(t);try{const i=this.getOrInitializeService({instanceIdentifier:s});n.resolve(i)}catch{}}}}clearInstance(e=us){this.instancesDeferred.delete(e),this.instancesOptions.delete(e),this.instances.delete(e)}async delete(){const e=Array.from(this.instances.values());await Promise.all([...e.filter(t=>"INTERNAL"in t).map(t=>t.INTERNAL.delete()),...e.filter(t=>"_delete"in t).map(t=>t._delete())])}isComponentSet(){return this.component!=null}isInitialized(e=us){return this.instances.has(e)}getOptions(e=us){return this.instancesOptions.get(e)||{}}initialize(e={}){const{options:t={}}=e,n=this.normalizeInstanceIdentifier(e.instanceIdentifier);if(this.isInitialized(n))throw Error(`${this.name}(${n}) has already been initialized`);if(!this.isComponentSet())throw Error(`Component ${this.name} has not been registered yet`);const s=this.getOrInitializeService({instanceIdentifier:n,options:t});for(const[i,o]of this.instancesDeferred.entries()){const a=this.normalizeInstanceIdentifier(i);n===a&&o.resolve(s)}return s}onInit(e,t){const n=this.normalizeInstanceIdentifier(t),s=this.onInitCallbacks.get(n)??new Set;s.add(e),this.onInitCallbacks.set(n,s);const i=this.instances.get(n);return i&&e(i,n),()=>{s.delete(e)}}invokeOnInitCallbacks(e,t){const n=this.onInitCallbacks.get(t);if(n)for(const s of n)try{s(e,t)}catch{}}getOrInitializeService({instanceIdentifier:e,options:t={}}){let n=this.instances.get(e);if(!n&&this.component&&(n=this.component.instanceFactory(this.container,{instanceIdentifier:dD(e),options:t}),this.instances.set(e,n),this.instancesOptions.set(e,t),this.invokeOnInitCallbacks(n,e),this.component.onInstanceCreated))try{this.component.onInstanceCreated(this.container,e,n)}catch{}return n||null}normalizeInstanceIdentifier(e=us){return this.component?this.component.multipleInstances?e:us:e}shouldAutoInitialize(){return!!this.component&&this.component.instantiationMode!=="EXPLICIT"}}function dD(r){return r===us?void 0:r}function fD(r){return r.instantiationMode==="EAGER"}/**
 * @license
 * Copyright 2019 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */class CD{constructor(e){this.name=e,this.providers=new Map}addComponent(e){const t=this.getProvider(e.name);if(t.isComponentSet())throw new Error(`Component ${e.name} has already been registered with ${this.name}`);t.setComponent(e)}addOrOverwriteComponent(e){this.getProvider(e.name).isComponentSet()&&this.providers.delete(e.name),this.addComponent(e)}getProvider(e){if(this.providers.has(e))return this.providers.get(e);const t=new hD(e,this);return this.providers.set(e,t),t}getProviders(){return Array.from(this.providers.values())}}/**
 * @license
 * Copyright 2017 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */var me;(function(r){r[r.DEBUG=0]="DEBUG",r[r.VERBOSE=1]="VERBOSE",r[r.INFO=2]="INFO",r[r.WARN=3]="WARN",r[r.ERROR=4]="ERROR",r[r.SILENT=5]="SILENT"})(me||(me={}));const pD={debug:me.DEBUG,verbose:me.VERBOSE,info:me.INFO,warn:me.WARN,error:me.ERROR,silent:me.SILENT},gD=me.INFO,mD={[me.DEBUG]:"log",[me.VERBOSE]:"log",[me.INFO]:"info",[me.WARN]:"warn",[me.ERROR]:"error"},ED=(r,e,...t)=>{if(e<r.logLevel)return;const n=new Date().toISOString(),s=mD[e];if(s)console[s](`[${n}]  ${r.name}:`,...t);else throw new Error(`Attempted to log a message with an invalid logType (value: ${e})`)};class Vu{constructor(e){this.name=e,this._logLevel=gD,this._logHandler=ED,this._userLogHandler=null}get logLevel(){return this._logLevel}set logLevel(e){if(!(e in me))throw new TypeError(`Invalid value "${e}" assigned to \`logLevel\``);this._logLevel=e}setLogLevel(e){this._logLevel=typeof e=="string"?pD[e]:e}get logHandler(){return this._logHandler}set logHandler(e){if(typeof e!="function")throw new TypeError("Value assigned to `logHandler` must be a function");this._logHandler=e}get userLogHandler(){return this._userLogHandler}set userLogHandler(e){this._userLogHandler=e}debug(...e){this._userLogHandler&&this._userLogHandler(this,me.DEBUG,...e),this._logHandler(this,me.DEBUG,...e)}log(...e){this._userLogHandler&&this._userLogHandler(this,me.VERBOSE,...e),this._logHandler(this,me.VERBOSE,...e)}info(...e){this._userLogHandler&&this._userLogHandler(this,me.INFO,...e),this._logHandler(this,me.INFO,...e)}warn(...e){this._userLogHandler&&this._userLogHandler(this,me.WARN,...e),this._logHandler(this,me.WARN,...e)}error(...e){this._userLogHandler&&this._userLogHandler(this,me.ERROR,...e),this._logHandler(this,me.ERROR,...e)}}const _D=(r,e)=>e.some(t=>r instanceof t);let OC,kC;function ID(){return OC||(OC=[IDBDatabase,IDBObjectStore,IDBIndex,IDBCursor,IDBTransaction])}function wD(){return kC||(kC=[IDBCursor.prototype.advance,IDBCursor.prototype.continue,IDBCursor.prototype.continuePrimaryKey])}const Om=new WeakMap,SB=new WeakMap,km=new WeakMap,nB=new WeakMap,vh=new WeakMap;function yD(r){const e=new Promise((t,n)=>{const s=()=>{r.removeEventListener("success",i),r.removeEventListener("error",o)},i=()=>{t(br(r.result)),s()},o=()=>{n(r.error),s()};r.addEventListener("success",i),r.addEventListener("error",o)});return e.then(t=>{t instanceof IDBCursor&&Om.set(t,r)}).catch(()=>{}),vh.set(e,r),e}function DD(r){if(SB.has(r))return;const e=new Promise((t,n)=>{const s=()=>{r.removeEventListener("complete",i),r.removeEventListener("error",o),r.removeEventListener("abort",o)},i=()=>{t(),s()},o=()=>{n(r.error||new DOMException("AbortError","AbortError")),s()};r.addEventListener("complete",i),r.addEventListener("error",o),r.addEventListener("abort",o)});SB.set(r,e)}let NB={get(r,e,t){if(r instanceof IDBTransaction){if(e==="done")return SB.get(r);if(e==="objectStoreNames")return r.objectStoreNames||km.get(r);if(e==="store")return t.objectStoreNames[1]?void 0:t.objectStore(t.objectStoreNames[0])}return br(r[e])},set(r,e,t){return r[e]=t,!0},has(r,e){return r instanceof IDBTransaction&&(e==="done"||e==="store")?!0:e in r}};function TD(r){NB=r(NB)}function AD(r){return r===IDBDatabase.prototype.transaction&&!("objectStoreNames"in IDBTransaction.prototype)?function(e,...t){const n=r.call(rB(this),e,...t);return km.set(n,e.sort?e.sort():[e]),br(n)}:wD().includes(r)?function(...e){return r.apply(rB(this),e),br(Om.get(this))}:function(...e){return br(r.apply(rB(this),e))}}function RD(r){return typeof r=="function"?AD(r):(r instanceof IDBTransaction&&DD(r),_D(r,ID())?new Proxy(r,NB):r)}function br(r){if(r instanceof IDBRequest)return yD(r);if(nB.has(r))return nB.get(r);const e=RD(r);return e!==r&&(nB.set(r,e),vh.set(e,r)),e}const rB=r=>vh.get(r);function bD(r,e,{blocked:t,upgrade:n,blocking:s,terminated:i}={}){const o=indexedDB.open(r,e),a=br(o);return n&&o.addEventListener("upgradeneeded",c=>{n(br(o.result),c.oldVersion,c.newVersion,br(o.transaction),c)}),t&&o.addEventListener("blocked",c=>t(c.oldVersion,c.newVersion,c)),a.then(c=>{i&&c.addEventListener("close",()=>i()),s&&c.addEventListener("versionchange",l=>s(l.oldVersion,l.newVersion,l))}).catch(()=>{}),a}const vD=["get","getKey","getAll","getAllKeys","count"],PD=["put","add","delete","clear"],sB=new Map;function xC(r,e){if(!(r instanceof IDBDatabase&&!(e in r)&&typeof e=="string"))return;if(sB.get(e))return sB.get(e);const t=e.replace(/FromIndex$/,""),n=e!==t,s=PD.includes(t);if(!(t in(n?IDBIndex:IDBObjectStore).prototype)||!(s||vD.includes(t)))return;const i=async function(o,...a){const c=this.transaction(o,s?"readwrite":"readonly");let l=c.store;return n&&(l=l.index(a.shift())),(await Promise.all([l[t](...a),s&&c.done]))[0]};return sB.set(e,i),i}TD(r=>({...r,get:(e,t,n)=>xC(e,t)||r.get(e,t,n),has:(e,t)=>!!xC(e,t)||r.has(e,t)}));/**
 * @license
 * Copyright 2019 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */class SD{constructor(e){this.container=e}getPlatformInfoString(){return this.container.getProviders().map(t=>{if(ND(t)){const n=t.getImmediate();return`${n.library}/${n.version}`}else return null}).filter(t=>t).join(" ")}}function ND(r){const e=r.getComponent();return(e==null?void 0:e.type)==="VERSION"}const OB="@firebase/app",FC="0.16.7";/**
 * @license
 * Copyright 2019 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */const On=new Vu("@firebase/app"),OD="@firebase/app-compat",kD="@firebase/analytics-compat",xD="@firebase/analytics",FD="@firebase/app-check-compat",LD="@firebase/app-check",VD="@firebase/auth",MD="@firebase/auth-compat",UD="@firebase/crashlytics",GD="@firebase/database",HD="@firebase/data-connect",jD="@firebase/database-compat",qD="@firebase/functions",KD="@firebase/functions-compat",JD="@firebase/installations",zD="@firebase/installations-compat",WD="@firebase/messaging",$D="@firebase/messaging-compat",QD="@firebase/performance",YD="@firebase/performance-compat",XD="@firebase/remote-config",ZD="@firebase/remote-config-compat",eT="@firebase/storage",tT="@firebase/storage-compat",nT="@firebase/firestore",rT="@firebase/ai",sT="@firebase/firestore-compat",iT="firebase",oT="13.4.0";/**
 * @license
 * Copyright 2019 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */const kB="[DEFAULT]",aT={[OB]:"fire-core",[OD]:"fire-core-compat",[xD]:"fire-analytics",[kD]:"fire-analytics-compat",[LD]:"fire-app-check",[FD]:"fire-app-check-compat",[VD]:"fire-auth",[MD]:"fire-auth-compat",[UD]:"fire-cls",[GD]:"fire-rtdb",[HD]:"fire-data-connect",[jD]:"fire-rtdb-compat",[qD]:"fire-fn",[KD]:"fire-fn-compat",[JD]:"fire-iid",[zD]:"fire-iid-compat",[WD]:"fire-fcm",[$D]:"fire-fcm-compat",[QD]:"fire-perf",[YD]:"fire-perf-compat",[XD]:"fire-rc",[ZD]:"fire-rc-compat",[eT]:"fire-gcs",[tT]:"fire-gcs-compat",[nT]:"fire-fst",[sT]:"fire-fst-compat",[rT]:"fire-vertex","fire-js":"fire-js",[iT]:"fire-js-all"};/**
 * @license
 * Copyright 2019 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */const na=new Map,cT=new Map,xB=new Map;function LC(r,e){try{r.container.addComponent(e)}catch(t){On.debug(`Component ${e.name} failed to register with FirebaseApp ${r.name}`,t)}}function Xn(r){const e=r.name;if(xB.has(e))return On.debug(`There were multiple attempts to register component ${e}.`),!1;xB.set(e,r);for(const t of na.values())LC(t,r);for(const t of cT.values())LC(t,r);return!0}function Wr(r,e){const t=r.container.getProvider("heartbeat").getImmediate({optional:!0});return t&&t.triggerHeartbeat(),r.container.getProvider(e)}function Xe(r){return r==null?!1:r.settings!==void 0}/**
 * @license
 * Copyright 2019 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */const uT={"no-app":"No Firebase App '{$appName}' has been created - call initializeApp() first","bad-app-name":"Illegal App name: '{$appName}'","duplicate-app":"Firebase App named '{$appName}' already exists with different {$mismatchedParam}. Existing: '{$oldValue}'. New: '{$newValue}'.","app-deleted":"Firebase App named '{$appName}' already deleted","server-app-deleted":"Firebase Server App has been deleted","no-options":"Need to provide options, when not being deployed to hosting via source.","invalid-app-argument":"firebase.{$appName}() takes either no argument or a Firebase App instance.","invalid-log-argument":"First argument to `onLog` must be null or a function.","idb-open":"Error thrown when opening IndexedDB. Original error: {$originalErrorMessage}.","idb-get":"Error thrown when reading from IndexedDB. Original error: {$originalErrorMessage}.","idb-set":"Error thrown when writing to IndexedDB. Original error: {$originalErrorMessage}.","idb-delete":"Error thrown when deleting from IndexedDB. Original error: {$originalErrorMessage}.","finalization-registry-not-supported":"FirebaseServerApp deleteOnDeref field defined but the JS runtime does not support FinalizationRegistry.","invalid-server-app-environment":"FirebaseServerApp is not for use in browser environments."},Hn=new Ki("app","Firebase",uT);/**
 * @license
 * Copyright 2019 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */class lT{constructor(e,t,n){this._isDeleted=!1,this._options={...e},this._config={...t},this._name=t.name,this._automaticDataCollectionEnabled=t.automaticDataCollectionEnabled,this._container=n,this.container.addComponent(new Nn("app",()=>this,"PUBLIC"))}get automaticDataCollectionEnabled(){return this.checkDestroyed(),this._automaticDataCollectionEnabled}set automaticDataCollectionEnabled(e){this.checkDestroyed(),this._automaticDataCollectionEnabled=e}get name(){return this.checkDestroyed(),this._name}get options(){return this.checkDestroyed(),this._options}get config(){return this.checkDestroyed(),this._config}get container(){return this._container}get isDeleted(){return this._isDeleted}set isDeleted(e){this._isDeleted=e}checkDestroyed(){if(this.isDeleted)throw Hn.create("app-deleted",{appName:this._name})}}/**
 * @license
 * Copyright 2019 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */const qs=oT;function BT(r,e={}){let t=r;typeof e!="object"&&(e={name:e});const n={name:kB,automaticDataCollectionEnabled:!0,...e},s=n.name;if(typeof s!="string"||!s)throw Hn.create("bad-app-name",{appName:String(s)});if(t||(t=Rm()),!t)throw Hn.create("no-options");const i=na.get(s);if(i)if(Fr(t,i.options)){if(Fr(n,i.config))return i;throw Hn.create("duplicate-app",{appName:s,mismatchedParam:"config",oldValue:JSON.stringify(i.config),newValue:JSON.stringify(n)})}else throw Hn.create("duplicate-app",{appName:s,mismatchedParam:"options",oldValue:JSON.stringify(i.options),newValue:JSON.stringify(t)});const o=new CD(s);for(const c of xB.values())o.addComponent(c);const a=new lT(t,n,o);return na.set(s,a),a}function ks(r=kB){const e=na.get(r);if(!e&&r===kB&&Rm())return BT();if(!e)throw Hn.create("no-app",{appName:r});return e}function xx(){return Array.from(na.values())}function gn(r,e,t){let n=aT[r]??r;t&&(n+=`-${t}`);const s=n.match(/\s|\//),i=e.match(/\s|\//);if(s||i){const o=[`Unable to register library "${n}" with version "${e}":`];s&&o.push(`library name "${n}" contains illegal characters (whitespace or "/")`),s&&i&&o.push("and"),i&&o.push(`version name "${e}" contains illegal characters (whitespace or "/")`),On.warn(o.join(" "));return}Xn(new Nn(`${n}-version`,()=>({library:n,version:e}),"VERSION"))}/**
 * @license
 * Copyright 2021 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */const hT="firebase-heartbeat-database",dT=1,ra="firebase-heartbeat-store";let iB=null;function xm(){return iB||(iB=bD(hT,dT,{upgrade:(r,e)=>{switch(e){case 0:try{r.createObjectStore(ra)}catch(t){console.warn(t)}}}}).catch(r=>{throw Hn.create("idb-open",{originalErrorMessage:r.message})})),iB}async function fT(r){try{const t=(await xm()).transaction(ra),n=await t.objectStore(ra).get(Fm(r));return await t.done,n}catch(e){if(e instanceof Vn)On.warn(e.message);else{const t=Hn.create("idb-get",{originalErrorMessage:e==null?void 0:e.message});On.warn(t.message)}}}async function VC(r,e){try{const n=(await xm()).transaction(ra,"readwrite");await n.objectStore(ra).put(e,Fm(r)),await n.done}catch(t){if(t instanceof Vn)On.warn(t.message);else{const n=Hn.create("idb-set",{originalErrorMessage:t==null?void 0:t.message});On.warn(n.message)}}}function Fm(r){return`${r.name}!${r.options.appId}`}/**
 * @license
 * Copyright 2021 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */const CT=1024,pT=30;class gT{constructor(e){this.container=e,this._heartbeatsCache=null;const t=this.container.getProvider("app").getImmediate();this._storage=new ET(t),this._heartbeatsCachePromise=this._storage.read().then(n=>(this._heartbeatsCache=n,n))}async triggerHeartbeat(){var e,t;try{const s=this.container.getProvider("platform-logger").getImmediate().getPlatformInfoString(),i=MC();if(((e=this._heartbeatsCache)==null?void 0:e.heartbeats)==null&&(this._heartbeatsCache=await this._heartbeatsCachePromise,((t=this._heartbeatsCache)==null?void 0:t.heartbeats)==null)||this._heartbeatsCache.lastSentHeartbeatDate===i||this._heartbeatsCache.heartbeats.some(o=>o.date===i))return;if(this._heartbeatsCache.heartbeats.push({date:i,agent:s}),this._heartbeatsCache.heartbeats.length>pT){const o=_T(this._heartbeatsCache.heartbeats);this._heartbeatsCache.heartbeats.splice(o,1)}return this._storage.overwrite(this._heartbeatsCache)}catch(n){On.warn(n)}}async getHeartbeatsHeader(){var e;try{if(this._heartbeatsCache===null&&await this._heartbeatsCachePromise,((e=this._heartbeatsCache)==null?void 0:e.heartbeats)==null||this._heartbeatsCache.heartbeats.length===0)return"";const t=MC(),{heartbeatsToSend:n,unsentEntries:s}=mT(this._heartbeatsCache.heartbeats),i=ru(JSON.stringify({version:2,heartbeats:n}));return this._heartbeatsCache.lastSentHeartbeatDate=t,s.length>0?(this._heartbeatsCache.heartbeats=s,await this._storage.overwrite(this._heartbeatsCache)):(this._heartbeatsCache.heartbeats=[],this._storage.overwrite(this._heartbeatsCache)),i}catch(t){return On.warn(t),""}}}function MC(){return new Date().toISOString().substring(0,10)}function mT(r,e=CT){const t=[];let n=r.slice();for(const s of r){const i=t.find(o=>o.agent===s.agent);if(i){if(i.dates.push(s.date),UC(t)>e){i.dates.pop();break}}else if(t.push({agent:s.agent,dates:[s.date]}),UC(t)>e){t.pop();break}n=n.slice(1)}return{heartbeatsToSend:t,unsentEntries:n}}class ET{constructor(e){this.app=e,this._canUseIndexedDBPromise=this.runIndexedDBEnvironmentCheck()}async runIndexedDBEnvironmentCheck(){return Fu()?eD().then(()=>!0).catch(()=>!1):!1}async read(){if(await this._canUseIndexedDBPromise){const t=await fT(this.app);return t!=null&&t.heartbeats?t:{heartbeats:[]}}else return{heartbeats:[]}}async overwrite(e){if(await this._canUseIndexedDBPromise){const n=await this.read();return VC(this.app,{lastSentHeartbeatDate:e.lastSentHeartbeatDate??n.lastSentHeartbeatDate,heartbeats:e.heartbeats})}else return}async add(e){if(await this._canUseIndexedDBPromise){const n=await this.read();return VC(this.app,{lastSentHeartbeatDate:e.lastSentHeartbeatDate??n.lastSentHeartbeatDate,heartbeats:[...n.heartbeats,...e.heartbeats]})}else return}}function UC(r){return ru(JSON.stringify({version:2,heartbeats:r})).length}function _T(r){if(r.length===0)return-1;let e=0,t=r[0].date;for(let n=1;n<r.length;n++)r[n].date<t&&(t=r[n].date,e=n);return e}/**
 * @license
 * Copyright 2019 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */function IT(r){Xn(new Nn("platform-logger",e=>new SD(e),"PRIVATE")),Xn(new Nn("heartbeat",e=>new gT(e),"PRIVATE")),gn(OB,FC,r),gn(OB,FC,"esm2020"),gn("fire-js","")}/**
 * @license
 * Copyright 2026 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */const FB="firebase-js-sdk-policy",wT=["https://www.googletagmanager.com/gtag/js","https://apis.google.com/js/api.js","https://www.google.com/recaptcha/api.js","https://www.google.com/recaptcha/enterprise.js"];let Cc,Lm=!1;function Vm(r){if(!wT.some(t=>r.startsWith(t)&&(r.length===t.length||r.charAt(t.length)==="?")))throw new TypeError(`Firebase: Refusing to load untrusted script URL: ${r}`);return r}function yT(){if(Cc===void 0){Cc=null;const r=typeof window<"u"?window.trustedTypes:void 0;if(r!=null&&r.createPolicy)try{Cc=r.createPolicy(FB,{createScriptURL:Vm})}catch{Lm=!0}}return Cc}function Ph(r,e){Vm(e);const t=yT();if(t){r.src=t.createScriptURL(e);return}try{r.src=e}catch(n){throw Lm&&On.error(`Unable to load ${e} because this page requires Trusted Types for scripts but does not allow the "${FB}" Trusted Types policy. To fix this, add "${FB}" to the trusted-types directive of the page's Content-Security-Policy.`),n}}/**
 * @license
 * Copyright 2019 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */IT("");function Mm(){return{"dependent-sdk-initialized-before-auth":"Another Firebase SDK was initialized and is trying to use Auth before Auth is initialized. Please be sure to call `initializeAuth` or `getAuth` before starting any other Firebase SDK."}}const DT=Mm,Um=new Ki("auth","Firebase",Mm());/**
 * @license
 * Copyright 2020 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */const su=new Vu("@firebase/auth");function Vc(r,...e){su.logLevel<=me.WARN&&su.warn(`Auth (${qs}): ${r}`,...e)}function Mc(r,...e){su.logLevel<=me.ERROR&&su.error(`Auth (${qs}): ${r}`,...e)}/**
 * @license
 * Copyright 2020 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */function on(r,...e){throw Sh(r,...e)}function Vt(r,...e){return Sh(r,...e)}function Mu(r,e,t){const n={...DT(),[e]:t};return new Ki("auth","Firebase",n).create(e,{appName:r.name})}function Ot(r){return Mu(r,"operation-not-supported-in-this-environment","Operations that alter the current user are not supported in conjunction with FirebaseServerApp")}function Uu(r,e,t){const n=t;if(!(e instanceof n))throw n.name!==e.constructor.name&&on(r,"argument-error"),Mu(r,"argument-error",`Type of ${e.constructor.name} does not match expected instance.Did you pass a reference from a different Auth SDK?`)}function Sh(r,...e){if(typeof r!="string"){const t=e[0],n=[...e.slice(1)];return n[0]&&(n[0].appName=r.name),r._errorFactory.create(t,...n)}return Um.create(r,...e)}function Y(r,e,...t){if(!r)throw Sh(e,...t)}function jn(r){const e="INTERNAL ASSERTION FAILED: "+r;throw Mc(e),new Error(e)}function Zn(r,e){r||jn(e)}/**
 * @license
 * Copyright 2020 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */function sa(){var r;return typeof self<"u"&&((r=self.location)==null?void 0:r.href)||""}function Nh(){return GC()==="http:"||GC()==="https:"}function GC(){var r;return typeof self<"u"&&((r=self.location)==null?void 0:r.protocol)||null}/**
 * @license
 * Copyright 2020 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */function TT(){return typeof navigator<"u"&&navigator&&"onLine"in navigator&&typeof navigator.onLine=="boolean"&&(Nh()||Yy()||"connection"in navigator)?navigator.onLine:!0}function AT(){if(typeof navigator>"u")return null;const r=navigator;return r.languages&&r.languages[0]||r.language||null}/**
 * @license
 * Copyright 2020 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */class va{constructor(e,t){this.shortDelay=e,this.longDelay=t,Zn(t>e,"Short delay should be less than long delay!"),this.isMobile=$y()||Xy()}get(){return TT()?this.isMobile?this.longDelay:this.shortDelay:Math.min(5e3,this.shortDelay)}}/**
 * @license
 * Copyright 2020 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */function Oh(r,e){Zn(r.emulator,"Emulator should always be set here");const{url:t}=r.emulator;return e?`${t}${e.startsWith("/")?e.slice(1):e}`:t}/**
 * @license
 * Copyright 2020 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */class Gm{static initialize(e,t,n){this.fetchImpl=e,t&&(this.headersImpl=t),n&&(this.responseImpl=n)}static fetch(){if(this.fetchImpl)return this.fetchImpl;if(typeof self<"u"&&"fetch"in self)return self.fetch;if(typeof globalThis<"u"&&globalThis.fetch)return globalThis.fetch;if(typeof fetch<"u")return fetch;jn("Could not find fetch implementation, make sure you call FetchProvider.initialize() with an appropriate polyfill")}static headers(){if(this.headersImpl)return this.headersImpl;if(typeof self<"u"&&"Headers"in self)return self.Headers;if(typeof globalThis<"u"&&globalThis.Headers)return globalThis.Headers;if(typeof Headers<"u")return Headers;jn("Could not find Headers implementation, make sure you call FetchProvider.initialize() with an appropriate polyfill")}static response(){if(this.responseImpl)return this.responseImpl;if(typeof self<"u"&&"Response"in self)return self.Response;if(typeof globalThis<"u"&&globalThis.Response)return globalThis.Response;if(typeof Response<"u")return Response;jn("Could not find Response implementation, make sure you call FetchProvider.initialize() with an appropriate polyfill")}}/**
 * @license
 * Copyright 2020 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */const RT={CREDENTIAL_MISMATCH:"custom-token-mismatch",MISSING_CUSTOM_TOKEN:"internal-error",INVALID_IDENTIFIER:"invalid-email",MISSING_CONTINUE_URI:"internal-error",INVALID_PASSWORD:"wrong-password",MISSING_PASSWORD:"missing-password",INVALID_LOGIN_CREDENTIALS:"invalid-credential",EMAIL_EXISTS:"email-already-in-use",PASSWORD_LOGIN_DISABLED:"operation-not-allowed",INVALID_IDP_RESPONSE:"invalid-credential",INVALID_PENDING_TOKEN:"invalid-credential",FEDERATED_USER_ID_ALREADY_LINKED:"credential-already-in-use",MISSING_REQ_TYPE:"internal-error",EMAIL_NOT_FOUND:"user-not-found",RESET_PASSWORD_EXCEED_LIMIT:"too-many-requests",EXPIRED_OOB_CODE:"expired-action-code",INVALID_OOB_CODE:"invalid-action-code",MISSING_OOB_CODE:"internal-error",CREDENTIAL_TOO_OLD_LOGIN_AGAIN:"requires-recent-login",INVALID_ID_TOKEN:"invalid-user-token",TOKEN_EXPIRED:"user-token-expired",USER_NOT_FOUND:"user-token-expired",TOO_MANY_ATTEMPTS_TRY_LATER:"too-many-requests",PASSWORD_DOES_NOT_MEET_REQUIREMENTS:"password-does-not-meet-requirements",INVALID_CODE:"invalid-verification-code",INVALID_SESSION_INFO:"invalid-verification-id",INVALID_TEMPORARY_PROOF:"invalid-credential",MISSING_SESSION_INFO:"missing-verification-id",SESSION_EXPIRED:"code-expired",MISSING_ANDROID_PACKAGE_NAME:"missing-android-pkg-name",UNAUTHORIZED_DOMAIN:"unauthorized-continue-uri",INVALID_OAUTH_CLIENT_ID:"invalid-oauth-client-id",ADMIN_ONLY_OPERATION:"admin-restricted-operation",INVALID_MFA_PENDING_CREDENTIAL:"invalid-multi-factor-session",MFA_ENROLLMENT_NOT_FOUND:"multi-factor-info-not-found",MISSING_MFA_ENROLLMENT_ID:"missing-multi-factor-info",MISSING_MFA_PENDING_CREDENTIAL:"missing-multi-factor-session",SECOND_FACTOR_EXISTS:"second-factor-already-in-use",SECOND_FACTOR_LIMIT_EXCEEDED:"maximum-second-factor-count-exceeded",BLOCKING_FUNCTION_ERROR_RESPONSE:"internal-error",RECAPTCHA_NOT_ENABLED:"recaptcha-not-enabled",MISSING_RECAPTCHA_TOKEN:"missing-recaptcha-token",INVALID_RECAPTCHA_TOKEN:"invalid-recaptcha-token",INVALID_RECAPTCHA_ACTION:"invalid-recaptcha-action",MISSING_CLIENT_TYPE:"missing-client-type",MISSING_RECAPTCHA_VERSION:"missing-recaptcha-version",INVALID_RECAPTCHA_VERSION:"invalid-recaptcha-version",INVALID_REQ_TYPE:"invalid-req-type"};/**
 * @license
 * Copyright 2020 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */const bT=["/v1/accounts:signInWithCustomToken","/v1/accounts:signInWithEmailLink","/v1/accounts:signInWithIdp","/v1/accounts:signInWithPassword","/v1/accounts:signInWithPhoneNumber","/v1/token"],vT=new va(3e4,6e4);function ot(r,e){return r.tenantId&&!e.tenantId?{...e,tenantId:r.tenantId}:e}async function at(r,e,t,n,s={}){return Hm(r,s,async()=>{let i={},o={};n&&(e==="GET"?o=n:i={body:JSON.stringify(n)});const a=Ji({...o,key:r.config.apiKey}).slice(1),c=await r._getAdditionalHeaders();c["Content-Type"]="application/json",r.languageCode&&(c["X-Firebase-Locale"]=r.languageCode);const l={method:e,headers:c,...i};return Qy()||(l.referrerPolicy="strict-origin-when-cross-origin"),r.emulatorConfig&&zr(r.emulatorConfig.host)&&(l.credentials="include"),Gm.fetch()(await jm(r,r.config.apiHost,t,a),l)})}async function Hm(r,e,t){r._canInitEmulator=!1;const n={...RT,...e};try{const s=new ST(r),i=await Promise.race([t(),s.promise]);s.clearNetworkTimeout();const o=await i.json();if("needConfirmation"in o)throw Oo(r,"account-exists-with-different-credential",o);if(i.ok&&!("errorMessage"in o))return o;{const a=i.ok?o.errorMessage:o.error.message,[c,l]=a.split(" : ");if(c==="FEDERATED_USER_ID_ALREADY_LINKED")throw Oo(r,"credential-already-in-use",o);if(c==="EMAIL_EXISTS")throw Oo(r,"email-already-in-use",o);if(c==="USER_DISABLED")throw Oo(r,"user-disabled",o);const B=n[c]||c.toLowerCase().replace(/[_\s]+/g,"-");if(l)throw Mu(r,B,l);on(r,B)}}catch(s){if(s instanceof Vn)throw s;on(r,"network-request-failed",{message:String(s)})}}async function ar(r,e,t,n,s={}){const i=await at(r,e,t,n,s);return"mfaPendingCredential"in i&&on(r,"multi-factor-auth-required",{_serverResponse:i}),i}async function jm(r,e,t,n){const s=`${e}${t}?${n}`,i=r,o=i.config.emulator?Oh(r.config,s):`${r.config.apiScheme}://${s}`;return bT.includes(t)&&(await i._persistenceManagerAvailable,i._getPersistenceType()==="COOKIE")?i._getPersistence()._getFinalTarget(o).toString():o}function PT(r){switch(r){case"ENFORCE":return"ENFORCE";case"AUDIT":return"AUDIT";case"OFF":return"OFF";default:return"ENFORCEMENT_STATE_UNSPECIFIED"}}class ST{clearNetworkTimeout(){clearTimeout(this.timer)}constructor(e){this.auth=e,this.timer=null,this.promise=new Promise((t,n)=>{this.timer=setTimeout(()=>n(Vt(this.auth,"network-request-failed")),vT.get())})}}function Oo(r,e,t){const n={appName:r.name};t.email&&(n.email=t.email),t.phoneNumber&&(n.phoneNumber=t.phoneNumber);const s=Vt(r,e,n);return s.customData._tokenResponse=t,s}/**
 * @license
 * Copyright 2020 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */function HC(r){return r!==void 0&&r.getResponse!==void 0}function jC(r){return r!==void 0&&r.enterprise!==void 0}class qm{constructor(e){if(this.siteKey="",this.recaptchaEnforcementState=[],e.recaptchaKey===void 0)throw new Error("recaptchaKey undefined");this.siteKey=e.recaptchaKey.split("/")[3],this.recaptchaEnforcementState=e.recaptchaEnforcementState}getProviderEnforcementState(e){if(!this.recaptchaEnforcementState||this.recaptchaEnforcementState.length===0)return null;for(const t of this.recaptchaEnforcementState)if(t.provider&&t.provider===e)return PT(t.enforcementState);return null}isProviderEnabled(e){return this.getProviderEnforcementState(e)==="ENFORCE"||this.getProviderEnforcementState(e)==="AUDIT"}isAnyProviderEnabled(){return this.isProviderEnabled("EMAIL_PASSWORD_PROVIDER")||this.isProviderEnabled("PHONE_PROVIDER")}}/**
 * @license
 * Copyright 2020 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */async function NT(r){return(await at(r,"GET","/v1/recaptchaParams")).recaptchaSiteKey||""}async function Km(r,e){return at(r,"GET","/v2/recaptchaConfig",ot(r,e))}/**
 * @license
 * Copyright 2020 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */async function OT(r,e){return at(r,"POST","/v1/accounts:delete",e)}async function kT(r,e){return at(r,"POST","/v1/accounts:update",e)}async function iu(r,e){return at(r,"POST","/v1/accounts:lookup",e)}/**
 * @license
 * Copyright 2020 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */function Mo(r){if(r)try{const e=new Date(Number(r));if(!isNaN(e.getTime()))return e.toUTCString()}catch{}}async function xT(r,e=!1){const t=he(r),n=await t.getIdToken(e),s=Gu(n);Y(s&&s.exp&&s.auth_time&&s.iat,t.auth,"internal-error");const i=typeof s.firebase=="object"?s.firebase:void 0,o=i==null?void 0:i.sign_in_provider;return{claims:s,token:n,authTime:Mo(oB(s.auth_time)),issuedAtTime:Mo(oB(s.iat)),expirationTime:Mo(oB(s.exp)),signInProvider:o||null,signInSecondFactor:(i==null?void 0:i.sign_in_second_factor)||null}}function oB(r){return Number(r)*1e3}function Gu(r){const[e,t,n]=r.split(".");if(e===void 0||t===void 0||n===void 0)return Mc("JWT malformed, contained fewer than 3 sections"),null;try{const s=Dm(t);return s?JSON.parse(s):(Mc("Failed to decode base64 JWT payload"),null)}catch(s){return Mc("Caught error parsing JWT payload as JSON",s==null?void 0:s.toString()),null}}function qC(r){const e=Gu(r);return Y(e,"internal-error"),Y(typeof e.exp<"u","internal-error"),Y(typeof e.iat<"u","internal-error"),Number(e.exp)-Number(e.iat)}/**
 * @license
 * Copyright 2020 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */async function xs(r,e,t=!1){if(t)return e;try{return await e}catch(n){throw Jm(n)&&r.auth.currentUser===r&&await r.auth.signOut(),n}}function Jm(r){return r instanceof Vn?r.code==="auth/user-disabled"||r.code==="auth/user-token-expired":!1}/**
 * @license
 * Copyright 2020 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */class FT{constructor(e){this.user=e,this.isRunning=!1,this.timerId=null,this.errorBackoff=3e4}_start(){this.isRunning||(this.isRunning=!0,this.schedule())}_stop(){this.isRunning&&(this.isRunning=!1,this.timerId!==null&&clearTimeout(this.timerId))}getInterval(e){if(e){const t=this.errorBackoff;return this.errorBackoff=Math.min(this.errorBackoff*2,96e4),t}else{this.errorBackoff=3e4;const n=(this.user.stsTokenManager.expirationTime??0)-Date.now()-3e5;return Math.max(0,n)}}schedule(e=!1){if(!this.isRunning)return;const t=this.getInterval(e);this.timerId=setTimeout(async()=>{await this.iteration()},t)}async iteration(){try{await this.user.getIdToken(!0)}catch(e){(e==null?void 0:e.code)==="auth/network-request-failed"&&this.schedule(!0);return}this.schedule()}}/**
 * @license
 * Copyright 2020 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */class LB{constructor(e,t){this.createdAt=e,this.lastLoginAt=t,this._initializeTime()}_initializeTime(){this.lastSignInTime=Mo(this.lastLoginAt),this.creationTime=Mo(this.createdAt)}_copy(e){this.createdAt=e.createdAt,this.lastLoginAt=e.lastLoginAt,this._initializeTime()}toJSON(){return{createdAt:this.createdAt,lastLoginAt:this.lastLoginAt}}}/**
 * @license
 * Copyright 2019 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */async function ia(r){var d;const e=r.auth,t=await r.getIdToken(),n=await xs(r,iu(e,{idToken:t}));Y(n==null?void 0:n.users.length,e,"internal-error");const s=n.users[0];r._notifyReloadListener(s);const i=(d=s.providerUserInfo)!=null&&d.length?Wm(s.providerUserInfo):[],o=LT(r.providerData,i),a=r.isAnonymous,c=!(r.email&&s.passwordHash)&&!(o!=null&&o.length),l=a?c:!1,B={uid:s.localId,displayName:s.displayName||null,photoURL:s.photoUrl||null,email:s.email||null,emailVerified:s.emailVerified||!1,phoneNumber:s.phoneNumber||null,tenantId:s.tenantId||null,providerData:o,metadata:new LB(s.createdAt,s.lastLoginAt),isAnonymous:l};Object.assign(r,B)}async function zm(r){const e=he(r);await ia(e),await e.auth._persistUserIfCurrent(e),e.auth._notifyListenersIfCurrent(e)}function LT(r,e){return[...r.filter(n=>!e.some(s=>s.providerId===n.providerId)),...e]}function Wm(r){return r.map(({providerId:e,...t})=>({providerId:e,uid:t.rawId||"",displayName:t.displayName||null,email:t.email||null,phoneNumber:t.phoneNumber||null,photoURL:t.photoUrl||null}))}/**
 * @license
 * Copyright 2020 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */async function VT(r,e){const t=await Hm(r,{},async()=>{const n=Ji({grant_type:"refresh_token",refresh_token:e}).slice(1),{tokenApiHost:s,apiKey:i}=r.config,o=await jm(r,s,"/v1/token",`key=${i}`),a=await r._getAdditionalHeaders();a["Content-Type"]="application/x-www-form-urlencoded";const c={method:"POST",headers:a,body:n};return r.emulatorConfig&&zr(r.emulatorConfig.host)&&(c.credentials="include"),Gm.fetch()(o,c)});return{accessToken:t.access_token,expiresIn:t.expires_in,refreshToken:t.refresh_token}}async function MT(r,e){return at(r,"POST","/v2/accounts:revokeToken",ot(r,e))}/**
 * @license
 * Copyright 2020 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */class fi{constructor(){this.refreshToken=null,this.accessToken=null,this.expirationTime=null}get isExpired(){return!this.expirationTime||Date.now()>this.expirationTime-3e5}updateFromServerResponse(e){Y(e.idToken,"internal-error"),Y(typeof e.idToken<"u","internal-error"),Y(typeof e.refreshToken<"u","internal-error");const t="expiresIn"in e&&typeof e.expiresIn<"u"?Number(e.expiresIn):qC(e.idToken);this.updateTokensAndExpiration(e.idToken,e.refreshToken,t)}updateFromIdToken(e){Y(e.length!==0,"internal-error");const t=qC(e);this.updateTokensAndExpiration(e,null,t)}async getToken(e,t=!1){return!t&&this.accessToken&&!this.isExpired?this.accessToken:(Y(this.refreshToken,e,"user-token-expired"),this.refreshToken?(await this.refresh(e,this.refreshToken),this.accessToken):null)}clearRefreshToken(){this.refreshToken=null}async refresh(e,t){const{accessToken:n,refreshToken:s,expiresIn:i}=await VT(e,t);this.updateTokensAndExpiration(n,s,Number(i))}updateTokensAndExpiration(e,t,n){this.refreshToken=t||null,this.accessToken=e||null,this.expirationTime=Date.now()+n*1e3}static fromJSON(e,t){const{refreshToken:n,accessToken:s,expirationTime:i}=t,o=new fi;return n&&(Y(typeof n=="string","internal-error",{appName:e}),o.refreshToken=n),s&&(Y(typeof s=="string","internal-error",{appName:e}),o.accessToken=s),i&&(Y(typeof i=="number","internal-error",{appName:e}),o.expirationTime=i),o}toJSON(){return{refreshToken:this.refreshToken,accessToken:this.accessToken,expirationTime:this.expirationTime}}_assign(e){this.accessToken=e.accessToken,this.refreshToken=e.refreshToken,this.expirationTime=e.expirationTime}_clone(){return Object.assign(new fi,this.toJSON())}_performRefresh(){return jn("not implemented")}}/**
 * @license
 * Copyright 2020 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */function pr(r,e){Y(typeof r=="string"||typeof r>"u","internal-error",{appName:e})}class fn{constructor({uid:e,auth:t,stsTokenManager:n,...s}){this.providerId="firebase",this.proactiveRefresh=new FT(this),this.reloadUserInfo=null,this.reloadListener=null,this.uid=e,this.auth=t,this.stsTokenManager=n,this.accessToken=n.accessToken,this.displayName=s.displayName||null,this.email=s.email||null,this.emailVerified=s.emailVerified||!1,this.phoneNumber=s.phoneNumber||null,this.photoURL=s.photoURL||null,this.isAnonymous=s.isAnonymous||!1,this.tenantId=s.tenantId||null,this.providerData=s.providerData?[...s.providerData]:[],this.metadata=new LB(s.createdAt||void 0,s.lastLoginAt||void 0)}async getIdToken(e){const t=await xs(this,this.stsTokenManager.getToken(this.auth,e));return Y(t,this.auth,"internal-error"),this.accessToken!==t&&(this.accessToken=t,await this.auth._persistUserIfCurrent(this),this.auth._notifyListenersIfCurrent(this)),t}getIdTokenResult(e){return xT(this,e)}reload(){return zm(this)}_assign(e){this!==e&&(Y(this.uid===e.uid,this.auth,"internal-error"),this.displayName=e.displayName,this.photoURL=e.photoURL,this.email=e.email,this.emailVerified=e.emailVerified,this.phoneNumber=e.phoneNumber,this.isAnonymous=e.isAnonymous,this.tenantId=e.tenantId,this.providerData=e.providerData.map(t=>({...t})),this.metadata._copy(e.metadata),this.stsTokenManager._assign(e.stsTokenManager))}_clone(e){const t=new fn({...this,auth:e,stsTokenManager:this.stsTokenManager._clone()});return t.metadata._copy(this.metadata),t}_onReload(e){Y(!this.reloadListener,this.auth,"internal-error"),this.reloadListener=e,this.reloadUserInfo&&(this._notifyReloadListener(this.reloadUserInfo),this.reloadUserInfo=null)}_notifyReloadListener(e){this.reloadListener?this.reloadListener(e):this.reloadUserInfo=e}_startProactiveRefresh(){this.proactiveRefresh._start()}_stopProactiveRefresh(){this.proactiveRefresh._stop()}async _updateTokensIfNecessary(e,t=!1){let n=!1;e.idToken&&e.idToken!==this.stsTokenManager.accessToken&&(this.stsTokenManager.updateFromServerResponse(e),n=!0),t&&await ia(this),await this.auth._persistUserIfCurrent(this),n&&this.auth._notifyListenersIfCurrent(this)}async delete(){if(Xe(this.auth.app))return Promise.reject(Ot(this.auth));const e=await this.getIdToken();return await xs(this,OT(this.auth,{idToken:e})),this.stsTokenManager.clearRefreshToken(),this.auth.signOut()}toJSON(){return{uid:this.uid,email:this.email||void 0,emailVerified:this.emailVerified,displayName:this.displayName||void 0,isAnonymous:this.isAnonymous,photoURL:this.photoURL||void 0,phoneNumber:this.phoneNumber||void 0,tenantId:this.tenantId||void 0,providerData:this.providerData.map(e=>({...e})),stsTokenManager:this.stsTokenManager.toJSON(),_redirectEventId:this._redirectEventId,...this.metadata.toJSON(),apiKey:this.auth.config.apiKey,appName:this.auth.name}}get refreshToken(){return this.stsTokenManager.refreshToken||""}static _fromJSON(e,t){const n=t.displayName??void 0,s=t.email??void 0,i=t.phoneNumber??void 0,o=t.photoURL??void 0,a=t.tenantId??void 0,c=t._redirectEventId??void 0,l=t.createdAt??void 0,B=t.lastLoginAt??void 0,{uid:d,emailVerified:C,isAnonymous:g,providerData:m,stsTokenManager:R}=t;Y(d&&R,e,"internal-error");const O=fi.fromJSON(this.name,R);Y(typeof d=="string",e,"internal-error"),pr(n,e.name),pr(s,e.name),Y(typeof C=="boolean",e,"internal-error"),Y(typeof g=="boolean",e,"internal-error"),pr(i,e.name),pr(o,e.name),pr(a,e.name),pr(c,e.name),pr(l,e.name),pr(B,e.name);const j=new fn({uid:d,auth:e,email:s,emailVerified:C,displayName:n,isAnonymous:g,photoURL:o,phoneNumber:i,tenantId:a,stsTokenManager:O,createdAt:l,lastLoginAt:B});return m&&Array.isArray(m)&&(j.providerData=m.map(q=>({...q}))),c&&(j._redirectEventId=c),j}static async _fromIdTokenResponse(e,t,n=!1){const s=new fi;s.updateFromServerResponse(t);const i=new fn({uid:t.localId,auth:e,stsTokenManager:s,isAnonymous:n});return await ia(i),i}static async _fromGetAccountInfoResponse(e,t,n){const s=t.users[0];Y(s.localId!==void 0,"internal-error");const i=s.providerUserInfo!==void 0?Wm(s.providerUserInfo):[],o=!(s.email&&s.passwordHash)&&!(i!=null&&i.length),a=new fi;a.updateFromIdToken(n);const c=new fn({uid:s.localId,auth:e,stsTokenManager:a,isAnonymous:o}),l={uid:s.localId,displayName:s.displayName||null,photoURL:s.photoUrl||null,email:s.email||null,emailVerified:s.emailVerified||!1,phoneNumber:s.phoneNumber||null,tenantId:s.tenantId||null,providerData:i,metadata:new LB(s.createdAt,s.lastLoginAt),isAnonymous:!(s.email&&s.passwordHash)&&!(i!=null&&i.length)};return Object.assign(c,l),c}}/**
 * @license
 * Copyright 2020 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */const KC=new Map;function qn(r){Zn(r instanceof Function,"Expected a class definition");let e=KC.get(r);return e?(Zn(e instanceof r,"Instance stored in cache mismatched with class"),e):(e=new r,KC.set(r,e),e)}/**
 * @license
 * Copyright 2019 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */class $m{constructor(){this.type="NONE",this.storage={}}async _isAvailable(){return!0}async _set(e,t){this.storage[e]=t}async _get(e){const t=this.storage[e];return t===void 0?null:t}async _remove(e){delete this.storage[e]}_addListener(e,t){}_removeListener(e,t){}}$m.type="NONE";const VB=$m;/**
 * @license
 * Copyright 2019 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */function Uc(r,e,t){return`firebase:${r}:${e}:${t}`}class Ds{constructor(e,t,n){this.persistence=e,this.auth=t,this.userKey=n;const{config:s,name:i}=this.auth;this.fullUserKey=Uc(this.userKey,s.apiKey,i),this.fullPersistenceKey=Uc("persistence",s.apiKey,i),this.boundEventHandler=t._onStorageEvent.bind(t);try{this.persistence._addListener(this.fullUserKey,this.boundEventHandler)}catch{}}setCurrentUser(e){return this.persistence._set(this.fullUserKey,e.toJSON())}async getCurrentUser(){const e=await this.persistence._get(this.fullUserKey);if(!e)return null;if(typeof e=="string"){const t=await iu(this.auth,{idToken:e}).catch(()=>{});return t?fn._fromGetAccountInfoResponse(this.auth,t,e):null}return fn._fromJSON(this.auth,e)}removeCurrentUser(){return this.persistence._remove(this.fullUserKey)}savePersistenceForRedirect(){return this.persistence._set(this.fullPersistenceKey,this.persistence.type)}async setPersistence(e){if(this.persistence===e)return;const t=await this.getCurrentUser();if(await this.removeCurrentUser(),this.persistence=e,t)return this.setCurrentUser(t)}delete(){try{this.persistence._removeListener(this.fullUserKey,this.boundEventHandler)}catch{}}static async create(e,t,n="authUser"){if(!t.length)return new Ds(qn(VB),e,n);const s=Uc(n,e.config.apiKey,e.name);let i=null,o=null;const a=new Set;for(const C of t){let g=null;try{g=await C._get(s)}catch{a.add(C);continue}try{if(g){let m;if(typeof g=="string"){const R=await iu(e,{idToken:g}).catch(()=>{});if(!R)break;m=await fn._fromGetAccountInfoResponse(e,R,g)}else m=fn._fromJSON(e,g);i=m,o=C;break}}catch{}}const c=(await Promise.all(t.map(async C=>{try{if(await C._isAvailable())return C;C._lastProbeTimedOut&&a.add(C)}catch{return}}))).filter(C=>C);let l=c[0]||qn(VB),B=null;o&&i&&(o!==l&&(B=i),l=o);const d=c.filter(C=>C._shouldAllowMigration);return!l._shouldAllowMigration||!d.length?new Ds(l,e,n):(l=d[0],B&&await l._set(s,B.toJSON()),await Promise.all(t.map(async C=>{if(C!==l&&!a.has(C))try{await C._remove(s)}catch{}})),new Ds(l,e,n))}}/**
 * @license
 * Copyright 2020 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */function JC(r){const e=r.toLowerCase();if(e.includes("opera/")||e.includes("opr/")||e.includes("opios/"))return"Opera";if(Zm(e))return"IEMobile";if(e.includes("msie")||e.includes("trident/"))return"IE";if(e.includes("edge/"))return"Edge";if(Qm(e))return"Firefox";if(e.includes("silk/"))return"Silk";if(tE(e))return"Blackberry";if(nE(e))return"Webos";if(Ym(e))return"Safari";if((e.includes("chrome/")||Xm(e))&&!e.includes("edge/"))return"Chrome";if(eE(e))return"Android";{const t=/([a-zA-Z\d\.]+)\/[a-zA-Z\d\.]*$/,n=r.match(t);if((n==null?void 0:n.length)===2)return n[1]}return"Other"}function Qm(r=it()){return/firefox\//i.test(r)}function Ym(r=it()){const e=r.toLowerCase();return e.includes("safari/")&&!e.includes("chrome/")&&!e.includes("crios/")&&!e.includes("android")}function Xm(r=it()){return/crios\//i.test(r)}function Zm(r=it()){return/iemobile/i.test(r)}function eE(r=it()){return/android/i.test(r)}function tE(r=it()){return/blackberry/i.test(r)}function nE(r=it()){return/webos/i.test(r)}function kh(r=it()){return/iphone|ipad|ipod/i.test(r)||/macintosh/i.test(r)&&/mobile/i.test(r)}function UT(r=it()){var e;return kh(r)&&!!((e=window.navigator)!=null&&e.standalone)}function GT(){return Zy()&&document.documentMode===10}function rE(r=it()){return kh(r)||eE(r)||nE(r)||tE(r)||/windows phone/i.test(r)||Zm(r)}/**
 * @license
 * Copyright 2020 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */function sE(r,e=[]){let t;switch(r){case"Browser":t=JC(it());break;case"Worker":t=`${JC(it())}-${r}`;break;default:t=r}const n=e.length?e.join(","):"FirebaseCore-web";return`${t}/JsCore/${qs}/${n}`}/**
 * @license
 * Copyright 2022 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */class HT{constructor(e){this.auth=e,this.queue=[]}pushCallback(e,t){const n=i=>new Promise((o,a)=>{try{const c=e(i);o(c)}catch(c){a(c)}});n.onAbort=t,this.queue.push(n);const s=this.queue.length-1;return()=>{this.queue[s]=()=>Promise.resolve()}}async runMiddleware(e){if(this.auth.currentUser===e)return;const t=[];try{for(const n of this.queue)await n(e),n.onAbort&&t.push(n.onAbort)}catch(n){t.reverse();for(const s of t)try{s()}catch{}throw this.auth._errorFactory.create("login-blocked",{originalMessage:n==null?void 0:n.message})}}}/**
 * @license
 * Copyright 2023 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */async function jT(r,e={}){return at(r,"GET","/v2/passwordPolicy",ot(r,e))}/**
 * @license
 * Copyright 2023 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */const qT=6;class KT{constructor(e){var n;const t=e.customStrengthOptions;this.customStrengthOptions={},this.customStrengthOptions.minPasswordLength=t.minPasswordLength??qT,t.maxPasswordLength&&(this.customStrengthOptions.maxPasswordLength=t.maxPasswordLength),t.containsLowercaseCharacter!==void 0&&(this.customStrengthOptions.containsLowercaseLetter=t.containsLowercaseCharacter),t.containsUppercaseCharacter!==void 0&&(this.customStrengthOptions.containsUppercaseLetter=t.containsUppercaseCharacter),t.containsNumericCharacter!==void 0&&(this.customStrengthOptions.containsNumericCharacter=t.containsNumericCharacter),t.containsNonAlphanumericCharacter!==void 0&&(this.customStrengthOptions.containsNonAlphanumericCharacter=t.containsNonAlphanumericCharacter),this.enforcementState=e.enforcementState,this.enforcementState==="ENFORCEMENT_STATE_UNSPECIFIED"&&(this.enforcementState="OFF"),this.allowedNonAlphanumericCharacters=((n=e.allowedNonAlphanumericCharacters)==null?void 0:n.join(""))??"",this.forceUpgradeOnSignin=e.forceUpgradeOnSignin??!1,this.schemaVersion=e.schemaVersion}validatePassword(e){const t={isValid:!0,passwordPolicy:this};return this.validatePasswordLengthOptions(e,t),this.validatePasswordCharacterOptions(e,t),t.isValid&&(t.isValid=t.meetsMinPasswordLength??!0),t.isValid&&(t.isValid=t.meetsMaxPasswordLength??!0),t.isValid&&(t.isValid=t.containsLowercaseLetter??!0),t.isValid&&(t.isValid=t.containsUppercaseLetter??!0),t.isValid&&(t.isValid=t.containsNumericCharacter??!0),t.isValid&&(t.isValid=t.containsNonAlphanumericCharacter??!0),t}validatePasswordLengthOptions(e,t){const n=this.customStrengthOptions.minPasswordLength,s=this.customStrengthOptions.maxPasswordLength;n&&(t.meetsMinPasswordLength=e.length>=n),s&&(t.meetsMaxPasswordLength=e.length<=s)}validatePasswordCharacterOptions(e,t){this.updatePasswordCharacterOptionsStatuses(t,!1,!1,!1,!1);let n;for(let s=0;s<e.length;s++)n=e.charAt(s),this.updatePasswordCharacterOptionsStatuses(t,n>="a"&&n<="z",n>="A"&&n<="Z",n>="0"&&n<="9",this.allowedNonAlphanumericCharacters.includes(n))}updatePasswordCharacterOptionsStatuses(e,t,n,s,i){this.customStrengthOptions.containsLowercaseLetter&&(e.containsLowercaseLetter||(e.containsLowercaseLetter=t)),this.customStrengthOptions.containsUppercaseLetter&&(e.containsUppercaseLetter||(e.containsUppercaseLetter=n)),this.customStrengthOptions.containsNumericCharacter&&(e.containsNumericCharacter||(e.containsNumericCharacter=s)),this.customStrengthOptions.containsNonAlphanumericCharacter&&(e.containsNonAlphanumericCharacter||(e.containsNonAlphanumericCharacter=i))}}/**
 * @license
 * Copyright 2020 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */class JT{constructor(e,t,n,s){this.app=e,this.heartbeatServiceProvider=t,this.appCheckServiceProvider=n,this.config=s,this.currentUser=null,this.emulatorConfig=null,this.operations=Promise.resolve(),this.authStateSubscription=new zC(this),this.idTokenSubscription=new zC(this),this.beforeStateQueue=new HT(this),this.redirectUser=null,this.isProactiveRefreshEnabled=!1,this.EXPECTED_PASSWORD_POLICY_SCHEMA_VERSION=1,this._canInitEmulator=!0,this._isInitialized=!1,this._deleted=!1,this._initializationPromise=null,this._popupRedirectResolver=null,this._errorFactory=Um,this._agentRecaptchaConfig=null,this._tenantRecaptchaConfigs={},this._projectPasswordPolicy=null,this._tenantPasswordPolicies={},this._resolvePersistenceManagerAvailable=void 0,this.lastNotifiedUid=void 0,this.languageCode=null,this.tenantId=null,this.settings={appVerificationDisabledForTesting:!1},this.frameworks=[],this.name=e.name,this.clientVersion=s.sdkClientVersion,this._persistenceManagerAvailable=new Promise(i=>this._resolvePersistenceManagerAvailable=i)}_initializeWithPersistence(e,t){return t&&(this._popupRedirectResolver=qn(t)),this._initializationPromise=this.queue(async()=>{var n,s,i;if(!this._deleted){try{this.persistenceManager=await Ds.create(this,e)}catch(o){Vc(`Failed to initialize persistence: ${o}`),this.persistenceManager=await Ds.create(this,[])}finally{(n=this._resolvePersistenceManagerAvailable)==null||n.call(this)}if(!this._deleted){if((s=this._popupRedirectResolver)!=null&&s._shouldInitProactively)try{await this._popupRedirectResolver._initialize(this)}catch{}try{await this.initializeCurrentUser(t)}catch(o){Vc(`Failed to initialize current user: ${o}`)}this.lastNotifiedUid=((i=this.currentUser)==null?void 0:i.uid)||null,!this._deleted&&(this._isInitialized=!0)}}}),this._initializationPromise}async _onStorageEvent(){if(this._deleted)return;const e=await this.assertedPersistence.getCurrentUser();if(!(!this.currentUser&&!e)){if(this.currentUser&&e&&this.currentUser.uid===e.uid){this._currentUser._assign(e),await this.currentUser.getIdToken();return}await this._updateCurrentUser(e,!0)}}async initializeCurrentUserFromIdToken(e){try{const t=await iu(this,{idToken:e}),n=await fn._fromGetAccountInfoResponse(this,t,e);await this.directlySetCurrentUser(n)}catch(t){console.warn("FirebaseServerApp could not login user with provided authIdToken: ",t),await this.directlySetCurrentUser(null)}}async initializeCurrentUser(e){var i;if(Xe(this.app)){const o=this.app.settings.authIdToken;return o?new Promise(a=>{setTimeout(()=>this.initializeCurrentUserFromIdToken(o).then(a,a))}):this.directlySetCurrentUser(null)}const t=await this.assertedPersistence.getCurrentUser();let n=t,s=!1;if(e&&this.config.authDomain){await this.getOrInitRedirectPersistenceManager();const o=(i=this.redirectUser)==null?void 0:i._redirectEventId,a=n==null?void 0:n._redirectEventId,c=await this.tryRedirectSignIn(e);(!o||o===a)&&(c!=null&&c.user)&&(n=c.user,s=!0)}if(!n)return this.directlySetCurrentUser(null);if(!n._redirectEventId){if(s)try{await this.beforeStateQueue.runMiddleware(n)}catch(o){n=t,this._popupRedirectResolver._overrideRedirectResult(this,()=>Promise.reject(o))}return n?this.reloadAndSetCurrentUserOrClear(n):this.directlySetCurrentUser(null)}return Y(this._popupRedirectResolver,this,"argument-error"),await this.getOrInitRedirectPersistenceManager(),this.redirectUser&&this.redirectUser._redirectEventId===n._redirectEventId?this.directlySetCurrentUser(n):this.reloadAndSetCurrentUserOrClear(n)}async tryRedirectSignIn(e){let t=null;try{t=await this._popupRedirectResolver._completeRedirectFn(this,e,!0)}catch{await this._setRedirectUser(null)}return t}async reloadAndSetCurrentUserOrClear(e){try{await ia(e)}catch(t){if(Jm(t))return this.directlySetCurrentUser(null)}return this.directlySetCurrentUser(e)}useDeviceLanguage(){this.languageCode=AT()}async _delete(){this._deleted=!0}async updateCurrentUser(e){if(Xe(this.app))return Promise.reject(Ot(this));const t=e?he(e):null;return t&&Y(t.auth.config.apiKey===this.config.apiKey,this,"invalid-user-token"),this._updateCurrentUser(t&&t._clone(this))}async _updateCurrentUser(e,t=!1){if(!this._deleted)return e&&Y(this.tenantId===e.tenantId,this,"tenant-id-mismatch"),t||await this.beforeStateQueue.runMiddleware(e),this.queue(async()=>{await this.directlySetCurrentUser(e),this.notifyAuthListeners()})}async signOut(){return Xe(this.app)?Promise.reject(Ot(this)):(await this.beforeStateQueue.runMiddleware(null),(this.redirectPersistenceManager||this._popupRedirectResolver)&&await this._setRedirectUser(null),this._updateCurrentUser(null,!0))}setPersistence(e){return Xe(this.app)?Promise.reject(Ot(this)):this.queue(async()=>{await this.assertedPersistence.setPersistence(qn(e))})}_getRecaptchaConfig(){return this.tenantId==null?this._agentRecaptchaConfig:this._tenantRecaptchaConfigs[this.tenantId]}async validatePassword(e){this._getPasswordPolicyInternal()||await this._updatePasswordPolicy();const t=this._getPasswordPolicyInternal();return t.schemaVersion!==this.EXPECTED_PASSWORD_POLICY_SCHEMA_VERSION?Promise.reject(this._errorFactory.create("unsupported-password-policy-schema-version",{})):t.validatePassword(e)}_getPasswordPolicyInternal(){return this.tenantId===null?this._projectPasswordPolicy:this._tenantPasswordPolicies[this.tenantId]}async _updatePasswordPolicy(){const e=await jT(this),t=new KT(e);this.tenantId===null?this._projectPasswordPolicy=t:this._tenantPasswordPolicies[this.tenantId]=t}_getPersistenceType(){return this.assertedPersistence.persistence.type}_getPersistence(){return this.assertedPersistence.persistence}_updateErrorMap(e){this._errorFactory=new Ki("auth","Firebase",e())}onAuthStateChanged(e,t,n){return this.registerStateListener(this.authStateSubscription,e,t,n)}beforeAuthStateChanged(e,t){return this.beforeStateQueue.pushCallback(e,t)}onIdTokenChanged(e,t,n){return this.registerStateListener(this.idTokenSubscription,e,t,n)}authStateReady(){return new Promise((e,t)=>{if(this.currentUser)e();else{const n=this.onAuthStateChanged(()=>{n(),e()},t)}})}async revokeAccessToken(e){if(this.currentUser){const t=await this.currentUser.getIdToken(),n={providerId:"apple.com",tokenType:"ACCESS_TOKEN",token:e,idToken:t};this.tenantId!=null&&(n.tenantId=this.tenantId),await MT(this,n)}}toJSON(){var e;return{apiKey:this.config.apiKey,authDomain:this.config.authDomain,appName:this.name,currentUser:(e=this._currentUser)==null?void 0:e.toJSON()}}async _setRedirectUser(e,t){const n=await this.getOrInitRedirectPersistenceManager(t);return e===null?n.removeCurrentUser():n.setCurrentUser(e)}async getOrInitRedirectPersistenceManager(e){if(!this.redirectPersistenceManager){const t=e&&qn(e)||this._popupRedirectResolver;Y(t,this,"argument-error"),this.redirectPersistenceManager=await Ds.create(this,[qn(t._redirectPersistence)],"redirectUser"),this.redirectUser=await this.redirectPersistenceManager.getCurrentUser()}return this.redirectPersistenceManager}async _redirectUserForId(e){var t,n;return this._isInitialized&&await this.queue(async()=>{}),((t=this._currentUser)==null?void 0:t._redirectEventId)===e?this._currentUser:((n=this.redirectUser)==null?void 0:n._redirectEventId)===e?this.redirectUser:null}async _persistUserIfCurrent(e){if(e===this.currentUser)return this.queue(async()=>this.directlySetCurrentUser(e))}_notifyListenersIfCurrent(e){e===this.currentUser&&this.notifyAuthListeners()}_key(){return`${this.config.authDomain}:${this.config.apiKey}:${this.name}`}_startProactiveRefresh(){this.isProactiveRefreshEnabled=!0,this.currentUser&&this._currentUser._startProactiveRefresh()}_stopProactiveRefresh(){this.isProactiveRefreshEnabled=!1,this.currentUser&&this._currentUser._stopProactiveRefresh()}get _currentUser(){return this.currentUser}notifyAuthListeners(){var t;if(!this._isInitialized)return;this.idTokenSubscription.next(this.currentUser);const e=((t=this.currentUser)==null?void 0:t.uid)??null;this.lastNotifiedUid!==e&&(this.lastNotifiedUid=e,this.authStateSubscription.next(this.currentUser))}registerStateListener(e,t,n,s){if(this._deleted)return()=>{};const i=typeof t=="function"?t:t.next.bind(t);let o=!1;const a=this._isInitialized?Promise.resolve():this._initializationPromise;if(Y(a,this,"internal-error"),a.then(()=>{o||i(this.currentUser)}).catch(c=>{if(!o)if(typeof t!="function"&&t.error)t.error(c);else if(n)n(c);else throw c}),typeof t=="function"){const c=e.addObserver(t,n,s);return()=>{o=!0,c()}}else{const c=e.addObserver(t);return()=>{o=!0,c()}}}async directlySetCurrentUser(e){if(this.currentUser&&this.currentUser!==e&&this._currentUser._stopProactiveRefresh(),e&&this.isProactiveRefreshEnabled&&e._startProactiveRefresh(),this.currentUser=e,this.persistenceManager)try{e?await this.persistenceManager.setCurrentUser(e):await this.persistenceManager.removeCurrentUser()}catch(t){const n=(t==null?void 0:t.message)||String(t),s=Mu(this,"internal-error",`An internal AuthError has occurred: ${n}`);throw s.customData={originalError:t},s}}queue(e){return this.operations=this.operations.then(e,e),this.operations}get assertedPersistence(){return Y(this.persistenceManager,this,"internal-error"),this.persistenceManager}_logFramework(e){!e||this.frameworks.includes(e)||(this.frameworks.push(e),this.frameworks.sort(),this.clientVersion=sE(this.config.clientPlatform,this._getFrameworks()))}_getFrameworks(){return this.frameworks}async _getAdditionalHeaders(){var s;const e={"X-Client-Version":this.clientVersion};this.app.options.appId&&(e["X-Firebase-gmpid"]=this.app.options.appId);const t=await((s=this.heartbeatServiceProvider.getImmediate({optional:!0}))==null?void 0:s.getHeartbeatsHeader());t&&(e["X-Firebase-Client"]=t);const n=await this._getAppCheckToken();return n&&(e["X-Firebase-AppCheck"]=n),e}async _getAppCheckToken(){var t;if(Xe(this.app)&&this.app.settings.appCheckToken)return this.app.settings.appCheckToken;const e=await((t=this.appCheckServiceProvider.getImmediate({optional:!0}))==null?void 0:t.getToken());return e!=null&&e.error&&Vc(`Error while retrieving App Check token: ${e.error}`),e==null?void 0:e.token}}function ct(r){return he(r)}class zC{constructor(e){this.auth=e,this.observer=null,this.addObserver=sD(t=>this.observer=t)}get next(){return Y(this.observer,this.auth,"internal-error"),this.observer.next.bind(this.observer)}}/**
 * @license
 * Copyright 2020 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */let Pa={async loadJS(){throw new Error("Unable to load external scripts")},recaptchaV2Script:"",recaptchaEnterpriseScript:"",gapiScript:""};function zT(r){Pa=r}function xh(r){return Pa.loadJS(r)}function WT(){return Pa.recaptchaV2Script}function $T(){return Pa.recaptchaEnterpriseScript}function QT(){return Pa.gapiScript}function iE(r){return`__${r}${Math.floor(Math.random()*1e6)}`}/**
 * @license
 * Copyright 2020 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */const YT=500,XT=6e4,pc=1e12;class ZT{constructor(e){this.auth=e,this.counter=pc,this._widgets=new Map}render(e,t){const n=this.counter;return this._widgets.set(n,new n0(e,this.auth.name,t||{})),this.counter++,n}reset(e){var n;const t=e||pc;(n=this._widgets.get(t))==null||n.delete(),this._widgets.delete(t)}getResponse(e){var n;const t=e||pc;return((n=this._widgets.get(t))==null?void 0:n.getResponse())||""}async execute(e){var n;const t=e||pc;return(n=this._widgets.get(t))==null||n.execute(),""}}class e0{constructor(){this.enterprise=new t0}ready(e){e()}execute(e,t){return Promise.resolve("token")}render(e,t){return""}}class t0{ready(e){e()}execute(e,t){return Promise.resolve("token")}render(e,t){return""}}class n0{constructor(e,t,n){this.params=n,this.timerId=null,this.deleted=!1,this.responseToken=null,this.clickHandler=()=>{this.execute()};const s=typeof e=="string"?document.getElementById(e):e;Y(s,"argument-error",{appName:t}),this.container=s,this.isVisible=this.params.size!=="invisible",this.isVisible?this.execute():this.container.addEventListener("click",this.clickHandler)}getResponse(){return this.checkIfDeleted(),this.responseToken}delete(){this.checkIfDeleted(),this.deleted=!0,this.timerId&&(clearTimeout(this.timerId),this.timerId=null),this.container.removeEventListener("click",this.clickHandler)}execute(){this.checkIfDeleted(),!this.timerId&&(this.timerId=window.setTimeout(()=>{this.responseToken=r0(50);const{callback:e,"expired-callback":t}=this.params;if(e)try{e(this.responseToken)}catch{}this.timerId=window.setTimeout(()=>{if(this.timerId=null,this.responseToken=null,t)try{t()}catch{}this.isVisible&&this.execute()},XT)},YT))}checkIfDeleted(){if(this.deleted)throw new Error("reCAPTCHA mock was already deleted!")}}function r0(r){const e=[],t="1234567890abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";for(let n=0;n<r;n++)e.push(t.charAt(Math.floor(Math.random()*t.length)));return e.join("")}/**
 * @license
 * Copyright 2022 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */const s0="recaptcha-enterprise",Uo="NO_RECAPTCHA",WC="onFirebaseAuthREInstanceReady";class Un{constructor(e){this.type=s0,this.auth=ct(e)}async verify(e="verify",t=!1){async function n(i){if(!t){if(i.tenantId==null&&i._agentRecaptchaConfig!=null)return i._agentRecaptchaConfig.siteKey;if(i.tenantId!=null&&i._tenantRecaptchaConfigs[i.tenantId]!==void 0)return i._tenantRecaptchaConfigs[i.tenantId].siteKey}return new Promise(async(o,a)=>{Km(i,{clientType:"CLIENT_TYPE_WEB",version:"RECAPTCHA_ENTERPRISE"}).then(c=>{if(c.recaptchaKey===void 0)a(new Error("recaptcha Enterprise site key undefined"));else{const l=new qm(c);return i.tenantId==null?i._agentRecaptchaConfig=l:i._tenantRecaptchaConfigs[i.tenantId]=l,o(l.siteKey)}}).catch(c=>{a(c)})})}function s(i,o,a){const c=window.grecaptcha;jC(c)?c.enterprise.ready(()=>{c.enterprise.execute(i,{action:e}).then(l=>{o(l)}).catch(()=>{o(Uo)})}):a(Error("No reCAPTCHA enterprise script loaded."))}return this.auth.settings.appVerificationDisabledForTesting?new e0().execute("siteKey",{action:"verify"}):new Promise((i,o)=>{n(this.auth).then(async a=>{if(!t&&jC(window.grecaptcha)&&Un.scriptInjectionDeferred)await Un.scriptInjectionDeferred.promise,s(a,i,o);else{if(typeof window>"u"){o(new Error("RecaptchaVerifier is only supported in browser"));return}let c=$T();c.length!==0&&(c+=a+`&onload=${WC}`),Un.scriptInjectionDeferred=new Os,window[WC]=()=>{var l;(l=Un.scriptInjectionDeferred)==null||l.resolve()},xh(c).then(()=>{var l;return(l=Un.scriptInjectionDeferred)==null?void 0:l.promise}).then(()=>{s(a,i,o)}).catch(l=>{o(l)})}}).catch(a=>{o(a)})})}}Un.scriptInjectionDeferred=null;async function wo(r,e,t,n=!1,s=!1){const i=new Un(r);let o;if(s)o=Uo;else try{o=await i.verify(t)}catch{o=await i.verify(t,!0)}const a={...e};if(t==="mfaSmsEnrollment"||t==="mfaSmsSignIn"){if("phoneEnrollmentInfo"in a){const c=a.phoneEnrollmentInfo.phoneNumber,l=a.phoneEnrollmentInfo.recaptchaToken;Object.assign(a,{phoneEnrollmentInfo:{phoneNumber:c,recaptchaToken:l,captchaResponse:o,clientType:"CLIENT_TYPE_WEB",recaptchaVersion:"RECAPTCHA_ENTERPRISE"}})}else if("phoneSignInInfo"in a){const c=a.phoneSignInInfo.recaptchaToken;Object.assign(a,{phoneSignInInfo:{recaptchaToken:c,captchaResponse:o,clientType:"CLIENT_TYPE_WEB",recaptchaVersion:"RECAPTCHA_ENTERPRISE"}})}return a}return n?Object.assign(a,{captchaResp:o}):Object.assign(a,{captchaResponse:o}),Object.assign(a,{clientType:"CLIENT_TYPE_WEB"}),Object.assign(a,{recaptchaVersion:"RECAPTCHA_ENTERPRISE"}),a}async function vr(r,e,t,n,s){var i,o;if(s==="EMAIL_PASSWORD_PROVIDER")if((i=r._getRecaptchaConfig())!=null&&i.isProviderEnabled("EMAIL_PASSWORD_PROVIDER")){const a=await wo(r,e,t,t==="getOobCode");return n(r,a)}else return n(r,e).catch(async a=>{if(a.code==="auth/missing-recaptcha-token"){console.log(`${t} is protected by reCAPTCHA Enterprise for this project. Automatically triggering the reCAPTCHA flow and restarting the flow.`);const c=await wo(r,e,t,t==="getOobCode");return n(r,c)}else return Promise.reject(a)});else if(s==="PHONE_PROVIDER")if((o=r._getRecaptchaConfig())!=null&&o.isProviderEnabled("PHONE_PROVIDER")){const a=await wo(r,e,t);return n(r,a).catch(async c=>{var l;if(((l=r._getRecaptchaConfig())==null?void 0:l.getProviderEnforcementState("PHONE_PROVIDER"))==="AUDIT"&&(c.code==="auth/missing-recaptcha-token"||c.code==="auth/invalid-app-credential")){console.log(`Failed to verify with reCAPTCHA Enterprise. Automatically triggering the reCAPTCHA v2 flow to complete the ${t} flow.`);const B=await wo(r,e,t,!1,!0);return n(r,B)}return Promise.reject(c)})}else{const a=await wo(r,e,t,!1,!0);return n(r,a)}else return Promise.reject(s+" provider is not supported.")}async function i0(r){const e=ct(r),t=await Km(e,{clientType:"CLIENT_TYPE_WEB",version:"RECAPTCHA_ENTERPRISE"}),n=new qm(t);e.tenantId==null?e._agentRecaptchaConfig=n:e._tenantRecaptchaConfigs[e.tenantId]=n,n.isAnyProviderEnabled()&&new Un(e).verify().catch(()=>{})}/**
 * @license
 * Copyright 2020 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */function o0(r,e){const t=Wr(r,"auth");if(t.isInitialized()){const s=t.getImmediate(),i=t.getOptions();if(Fr(i,e??{}))return s;on(s,"already-initialized")}return t.initialize({options:e})}function a0(r,e){const t=(e==null?void 0:e.persistence)||[],n=(Array.isArray(t)?t:[t]).map(qn);e!=null&&e.errorMap&&r._updateErrorMap(e.errorMap),r._initializeWithPersistence(n,e==null?void 0:e.popupRedirectResolver)}function MB(r,e,t){const n=ct(r);Y(/^https?:\/\//.test(e),n,"invalid-emulator-scheme");const s=!!(t!=null&&t.disableWarnings),i=oE(e),{host:o,port:a}=c0(e),c=a===null?"":`:${a}`,l={url:`${i}//${o}${c}/`},B=Object.freeze({host:o,port:a,protocol:i.replace(":",""),options:Object.freeze({disableWarnings:s})});if(!n._canInitEmulator){Y(n.config.emulator&&n.emulatorConfig,n,"emulator-config-failed"),Y(Fr(l,n.config.emulator)&&Fr(B,n.emulatorConfig),n,"emulator-config-failed");return}n.config.emulator=l,n.emulatorConfig=B,n.settings.appVerificationDisabledForTesting=!0,zr(o)?Lu(`${i}//${o}${c}`):s||u0()}function oE(r){const e=r.indexOf(":");return e<0?"":r.substr(0,e+1)}function c0(r){const e=oE(r),t=/(\/\/)?([^?#/]+)/.exec(r.substr(e.length));if(!t)return{host:"",port:null};const n=t[2].split("@").pop()||"",s=/^(\[[^\]]+\])(:|$)/.exec(n);if(s){const i=s[1];return{host:i,port:$C(n.substr(i.length+1))}}else{const[i,o]=n.split(":");return{host:i,port:$C(o)}}}function $C(r){if(!r)return null;const e=Number(r);return isNaN(e)?null:e}function u0(){function r(){const e=document.createElement("p"),t=e.style;e.innerText="Running in emulator mode. Do not use with production credentials.",t.position="fixed",t.width="100%",t.backgroundColor="#ffffff",t.border=".1em solid #000000",t.color="#b50000",t.bottom="0px",t.left="0px",t.margin="0px",t.zIndex="10000",t.textAlign="center",e.classList.add("firebase-emulator-warning"),document.body.appendChild(e)}typeof console<"u"&&typeof console.info=="function"&&console.info("WARNING: You are using the Auth Emulator, which is intended for local testing only.  Do not use with production credentials."),typeof window<"u"&&typeof document<"u"&&(document.readyState==="loading"?window.addEventListener("DOMContentLoaded",r):r())}/**
 * @license
 * Copyright 2020 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */class Hu{constructor(e,t){this.providerId=e,this.signInMethod=t}toJSON(){return jn("not implemented")}_getIdTokenResponse(e){return jn("not implemented")}_linkToIdToken(e,t){return jn("not implemented")}_getReauthenticationResolver(e){return jn("not implemented")}}/**
 * @license
 * Copyright 2020 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */async function l0(r,e){return at(r,"POST","/v1/accounts:resetPassword",ot(r,e))}async function B0(r,e){return at(r,"POST","/v1/accounts:update",e)}async function h0(r,e){return at(r,"POST","/v1/accounts:signUp",e)}async function d0(r,e){return at(r,"POST","/v1/accounts:update",ot(r,e))}/**
 * @license
 * Copyright 2020 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */async function f0(r,e){return ar(r,"POST","/v1/accounts:signInWithPassword",ot(r,e))}async function ju(r,e){return at(r,"POST","/v1/accounts:sendOobCode",ot(r,e))}async function C0(r,e){return ju(r,e)}async function p0(r,e){return ju(r,e)}async function g0(r,e){return ju(r,e)}async function m0(r,e){return ju(r,e)}/**
 * @license
 * Copyright 2020 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */async function E0(r,e){return ar(r,"POST","/v1/accounts:signInWithEmailLink",ot(r,e))}async function _0(r,e){return ar(r,"POST","/v1/accounts:signInWithEmailLink",ot(r,e))}/**
 * @license
 * Copyright 2020 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */class oa extends Hu{constructor(e,t,n,s=null){super("password",n),this._email=e,this._password=t,this._tenantId=s}static _fromEmailAndPassword(e,t){return new oa(e,t,"password")}static _fromEmailAndCode(e,t,n=null){return new oa(e,t,"emailLink",n)}toJSON(){return{email:this._email,password:this._password,signInMethod:this.signInMethod,tenantId:this._tenantId}}static fromJSON(e){const t=typeof e=="string"?JSON.parse(e):e;if(t!=null&&t.email&&(t!=null&&t.password)){if(t.signInMethod==="password")return this._fromEmailAndPassword(t.email,t.password);if(t.signInMethod==="emailLink")return this._fromEmailAndCode(t.email,t.password,t.tenantId)}return null}async _getIdTokenResponse(e){switch(this.signInMethod){case"password":const t={returnSecureToken:!0,email:this._email,password:this._password,clientType:"CLIENT_TYPE_WEB"};return vr(e,t,"signInWithPassword",f0,"EMAIL_PASSWORD_PROVIDER");case"emailLink":return E0(e,{email:this._email,oobCode:this._password});default:on(e,"internal-error")}}async _linkToIdToken(e,t){switch(this.signInMethod){case"password":const n={idToken:t,returnSecureToken:!0,email:this._email,password:this._password,clientType:"CLIENT_TYPE_WEB"};return vr(e,n,"signUpPassword",h0,"EMAIL_PASSWORD_PROVIDER");case"emailLink":return _0(e,{idToken:t,email:this._email,oobCode:this._password});default:on(e,"internal-error")}}_getReauthenticationResolver(e){return this._getIdTokenResponse(e)}}/**
 * @license
 * Copyright 2020 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */async function Ci(r,e){return ar(r,"POST","/v1/accounts:signInWithIdp",ot(r,e))}/**
 * @license
 * Copyright 2020 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */const I0="http://localhost";class kn extends Hu{constructor(){super(...arguments),this.pendingToken=null}static _fromParams(e){const t=new kn(e.providerId,e.signInMethod);return e.idToken||e.accessToken?(e.idToken&&(t.idToken=e.idToken),e.accessToken&&(t.accessToken=e.accessToken),e.nonce&&!e.pendingToken&&(t.nonce=e.nonce),e.pendingToken&&(t.pendingToken=e.pendingToken)):e.oauthToken&&e.oauthTokenSecret?(t.accessToken=e.oauthToken,t.secret=e.oauthTokenSecret):on("argument-error"),t}toJSON(){return{idToken:this.idToken,accessToken:this.accessToken,secret:this.secret,nonce:this.nonce,pendingToken:this.pendingToken,providerId:this.providerId,signInMethod:this.signInMethod}}static fromJSON(e){const t=typeof e=="string"?JSON.parse(e):e,{providerId:n,signInMethod:s,...i}=t;if(!n||!s)return null;const o=new kn(n,s);return o.idToken=i.idToken||void 0,o.accessToken=i.accessToken||void 0,o.secret=i.secret,o.nonce=i.nonce,o.pendingToken=i.pendingToken||null,o}_getIdTokenResponse(e){const t=this.buildRequest();return Ci(e,t)}_linkToIdToken(e,t){const n=this.buildRequest();return n.idToken=t,Ci(e,n)}_getReauthenticationResolver(e){const t=this.buildRequest();return t.autoCreate=!1,Ci(e,t)}buildRequest(){const e={requestUri:I0,returnSecureToken:!0};if(this.pendingToken)e.pendingToken=this.pendingToken;else{const t={};this.idToken&&(t.id_token=this.idToken),this.accessToken&&(t.access_token=this.accessToken),this.secret&&(t.oauth_token_secret=this.secret),t.providerId=this.providerId,this.nonce&&!this.pendingToken&&(t.nonce=this.nonce),e.postBody=Ji(t)}return e}}/**
 * @license
 * Copyright 2020 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */async function QC(r,e){return at(r,"POST","/v1/accounts:sendVerificationCode",ot(r,e))}async function w0(r,e){return ar(r,"POST","/v1/accounts:signInWithPhoneNumber",ot(r,e))}async function y0(r,e){const t=await ar(r,"POST","/v1/accounts:signInWithPhoneNumber",ot(r,e));if(t.temporaryProof)throw Oo(r,"account-exists-with-different-credential",t);return t}const D0={USER_NOT_FOUND:"user-not-found"};async function T0(r,e){const t={...e,operation:"REAUTH"};return ar(r,"POST","/v1/accounts:signInWithPhoneNumber",ot(r,t),D0)}/**
 * @license
 * Copyright 2020 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */class Ts extends Hu{constructor(e){super("phone","phone"),this.params=e}static _fromVerification(e,t){return new Ts({verificationId:e,verificationCode:t})}static _fromTokenResponse(e,t){return new Ts({phoneNumber:e,temporaryProof:t})}_getIdTokenResponse(e){return w0(e,this._makeVerificationRequest())}_linkToIdToken(e,t){return y0(e,{idToken:t,...this._makeVerificationRequest()})}_getReauthenticationResolver(e){return T0(e,this._makeVerificationRequest())}_makeVerificationRequest(){const{temporaryProof:e,phoneNumber:t,verificationId:n,verificationCode:s}=this.params;return e&&t?{temporaryProof:e,phoneNumber:t}:{sessionInfo:n,code:s}}toJSON(){const e={providerId:this.providerId};return this.params.phoneNumber&&(e.phoneNumber=this.params.phoneNumber),this.params.temporaryProof&&(e.temporaryProof=this.params.temporaryProof),this.params.verificationCode&&(e.verificationCode=this.params.verificationCode),this.params.verificationId&&(e.verificationId=this.params.verificationId),e}static fromJSON(e){typeof e=="string"&&(e=JSON.parse(e));const{verificationId:t,verificationCode:n,phoneNumber:s,temporaryProof:i}=e;return!n&&!t&&!s&&!i?null:new Ts({verificationId:t,verificationCode:n,phoneNumber:s,temporaryProof:i})}}/**
 * @license
 * Copyright 2020 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */function A0(r){switch(r){case"recoverEmail":return"RECOVER_EMAIL";case"resetPassword":return"PASSWORD_RESET";case"signIn":return"EMAIL_SIGNIN";case"verifyEmail":return"VERIFY_EMAIL";case"verifyAndChangeEmail":return"VERIFY_AND_CHANGE_EMAIL";case"revertSecondFactorAddition":return"REVERT_SECOND_FACTOR_ADDITION";default:return null}}function R0(r){const e=So(No(r)).link,t=e?So(No(e)).deep_link_id:null,n=So(No(r)).deep_link_id;return(n?So(No(n)).link:null)||n||t||e||r}class qu{constructor(e){const t=So(No(e)),n=t.apiKey??null,s=t.oobCode??null,i=A0(t.mode??null);Y(n&&s&&i,"argument-error"),this.apiKey=n,this.operation=i,this.code=s,this.continueUrl=t.continueUrl??null,this.languageCode=t.lang??null,this.tenantId=t.tenantId??null}static parseLink(e){const t=R0(e);try{return new qu(t)}catch{return null}}}/**
 * @license
 * Copyright 2020 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */class er{constructor(){this.providerId=er.PROVIDER_ID}static credential(e,t){return oa._fromEmailAndPassword(e,t)}static credentialWithLink(e,t){const n=qu.parseLink(t);return Y(n,"argument-error"),oa._fromEmailAndCode(e,n.code,n.tenantId)}}er.PROVIDER_ID="password";er.EMAIL_PASSWORD_SIGN_IN_METHOD="password";er.EMAIL_LINK_SIGN_IN_METHOD="emailLink";/**
 * @license
 * Copyright 2020 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */class zi{constructor(e){this.providerId=e,this.defaultLanguageCode=null,this.customParameters={}}setDefaultLanguage(e){this.defaultLanguageCode=e}setCustomParameters(e){return this.customParameters=e,this}getCustomParameters(){return this.customParameters}}/**
 * @license
 * Copyright 2019 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */class Wi extends zi{constructor(){super(...arguments),this.scopes=[]}addScope(e){return this.scopes.includes(e)||this.scopes.push(e),this}getScopes(){return[...this.scopes]}}class Ke extends Wi{static credentialFromJSON(e){const t=typeof e=="string"?JSON.parse(e):e;return Y("providerId"in t&&"signInMethod"in t,"argument-error"),kn._fromParams(t)}credential(e){return this._credential({...e,nonce:e.rawNonce})}_credential(e){return Y(e.idToken||e.accessToken,"argument-error"),kn._fromParams({...e,providerId:this.providerId,signInMethod:this.providerId})}static credentialFromResult(e){return Ke.oauthCredentialFromTaggedObject(e)}static credentialFromError(e){return Ke.oauthCredentialFromTaggedObject(e.customData||{})}static oauthCredentialFromTaggedObject({_tokenResponse:e}){if(!e)return null;const{oauthIdToken:t,oauthAccessToken:n,oauthTokenSecret:s,pendingToken:i,nonce:o,providerId:a}=e;if(!n&&!s&&!t&&!i||!a)return null;try{return new Ke(a)._credential({idToken:t,accessToken:n,nonce:o,pendingToken:i})}catch{return null}}}/**
 * @license
 * Copyright 2020 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */class en extends Wi{constructor(){super("facebook.com")}static credential(e){return kn._fromParams({providerId:en.PROVIDER_ID,signInMethod:en.FACEBOOK_SIGN_IN_METHOD,accessToken:e})}static credentialFromResult(e){return en.credentialFromTaggedObject(e)}static credentialFromError(e){return en.credentialFromTaggedObject(e.customData||{})}static credentialFromTaggedObject({_tokenResponse:e}){if(!e||!("oauthAccessToken"in e)||!e.oauthAccessToken)return null;try{return en.credential(e.oauthAccessToken)}catch{return null}}}en.FACEBOOK_SIGN_IN_METHOD="facebook.com";en.PROVIDER_ID="facebook.com";/**
 * @license
 * Copyright 2020 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */class tn extends Wi{constructor(){super("google.com"),this.addScope("profile")}static credential(e,t){return kn._fromParams({providerId:tn.PROVIDER_ID,signInMethod:tn.GOOGLE_SIGN_IN_METHOD,idToken:e,accessToken:t})}static credentialFromResult(e){return tn.credentialFromTaggedObject(e)}static credentialFromError(e){return tn.credentialFromTaggedObject(e.customData||{})}static credentialFromTaggedObject({_tokenResponse:e}){if(!e)return null;const{oauthIdToken:t,oauthAccessToken:n}=e;if(!t&&!n)return null;try{return tn.credential(t,n)}catch{return null}}}tn.GOOGLE_SIGN_IN_METHOD="google.com";tn.PROVIDER_ID="google.com";/**
 * @license
 * Copyright 2020 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */class nn extends Wi{constructor(){super("github.com")}static credential(e){return kn._fromParams({providerId:nn.PROVIDER_ID,signInMethod:nn.GITHUB_SIGN_IN_METHOD,accessToken:e})}static credentialFromResult(e){return nn.credentialFromTaggedObject(e)}static credentialFromError(e){return nn.credentialFromTaggedObject(e.customData||{})}static credentialFromTaggedObject({_tokenResponse:e}){if(!e||!("oauthAccessToken"in e)||!e.oauthAccessToken)return null;try{return nn.credential(e.oauthAccessToken)}catch{return null}}}nn.GITHUB_SIGN_IN_METHOD="github.com";nn.PROVIDER_ID="github.com";/**
 * @license
 * Copyright 2020 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */class rn extends Wi{constructor(){super("twitter.com")}static credential(e,t){return kn._fromParams({providerId:rn.PROVIDER_ID,signInMethod:rn.TWITTER_SIGN_IN_METHOD,oauthToken:e,oauthTokenSecret:t})}static credentialFromResult(e){return rn.credentialFromTaggedObject(e)}static credentialFromError(e){return rn.credentialFromTaggedObject(e.customData||{})}static credentialFromTaggedObject({_tokenResponse:e}){if(!e)return null;const{oauthAccessToken:t,oauthTokenSecret:n}=e;if(!t||!n)return null;try{return rn.credential(t,n)}catch{return null}}}rn.TWITTER_SIGN_IN_METHOD="twitter.com";rn.PROVIDER_ID="twitter.com";/**
 * @license
 * Copyright 2020 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */async function aE(r,e){return ar(r,"POST","/v1/accounts:signUp",ot(r,e))}/**
 * @license
 * Copyright 2020 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */class xn{constructor(e){this.user=e.user,this.providerId=e.providerId,this._tokenResponse=e._tokenResponse,this.operationType=e.operationType}static async _fromIdTokenResponse(e,t,n,s=!1){const i=await fn._fromIdTokenResponse(e,n,s),o=YC(n);return new xn({user:i,providerId:o,_tokenResponse:n,operationType:t})}static async _forOperation(e,t,n){await e._updateTokensIfNecessary(n,!0);const s=YC(n);return new xn({user:e,providerId:s,_tokenResponse:n,operationType:t})}}function YC(r){return r.providerId?r.providerId:"phoneNumber"in r?"phone":null}/**
 * @license
 * Copyright 2020 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */async function b0(r){var s;if(Xe(r.app))return Promise.reject(Ot(r));const e=ct(r);if(await e._initializationPromise,(s=e.currentUser)!=null&&s.isAnonymous)return new xn({user:e.currentUser,providerId:null,operationType:"signIn"});const t=await aE(e,{returnSecureToken:!0}),n=await xn._fromIdTokenResponse(e,"signIn",t,!0);return await e._updateCurrentUser(n.user),n}/**
 * @license
 * Copyright 2020 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */class ou extends Vn{constructor(e,t,n,s){super(t.code,t.message),this.operationType=n,this.user=s,Object.setPrototypeOf(this,ou.prototype),this.customData={appName:e.name,tenantId:e.tenantId??void 0,_serverResponse:t.customData._serverResponse,operationType:n}}static _fromErrorAndOperation(e,t,n,s){return new ou(e,t,n,s)}}function cE(r,e,t,n){return(e==="reauthenticate"?t._getReauthenticationResolver(r):t._getIdTokenResponse(r)).catch(i=>{throw i.code==="auth/multi-factor-auth-required"?ou._fromErrorAndOperation(r,i,e,n):i})}/**
 * @license
 * Copyright 2020 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */function uE(r){return new Set(r.map(({providerId:e})=>e).filter(e=>!!e))}/**
 * @license
 * Copyright 2019 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */async function v0(r,e){const t=he(r);await Ku(!0,t,e);const{providerUserInfo:n}=await kT(t.auth,{idToken:await t.getIdToken(),deleteProvider:[e]}),s=uE(n||[]);return t.providerData=t.providerData.filter(i=>s.has(i.providerId)),s.has("phone")||(t.phoneNumber=null),await t.auth._persistUserIfCurrent(t),t}async function lE(r,e,t=!1){const n=await xs(r,e._linkToIdToken(r.auth,await r.getIdToken()),t);return xn._forOperation(r,"link",n)}async function Ku(r,e,t){await ia(e);const n=uE(e.providerData),s=r===!1?"provider-already-linked":"no-such-provider";Y(n.has(t)===r,e.auth,s)}/**
 * @license
 * Copyright 2019 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */async function P0(r,e,t=!1){const{auth:n}=r;if(Xe(n.app))return Promise.reject(Ot(n));const s="reauthenticate";try{const i=await xs(r,cE(n,s,e,r),t);Y(i.idToken,n,"internal-error");const o=Gu(i.idToken);Y(o,n,"internal-error");const{sub:a}=o;return Y(r.uid===a,n,"user-mismatch"),xn._forOperation(r,s,i)}catch(i){throw(i==null?void 0:i.code)==="auth/user-not-found"&&on(n,"user-mismatch"),i}}/**
 * @license
 * Copyright 2020 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */async function BE(r,e,t=!1){if(Xe(r.app))return Promise.reject(Ot(r));const n="signIn",s=await cE(r,n,e),i=await xn._fromIdTokenResponse(r,n,s);return t||await r._updateCurrentUser(i.user),i}async function Ju(r,e){return BE(ct(r),e)}async function hE(r,e){const t=he(r);return await Ku(!1,t,e.providerId),lE(t,e)}/**
 * @license
 * Copyright 2020 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */async function S0(r,e){return ar(r,"POST","/v1/accounts:signInWithCustomToken",ot(r,e))}/**
 * @license
 * Copyright 2020 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */async function N0(r,e){if(Xe(r.app))return Promise.reject(Ot(r));const t=ct(r),n=await S0(t,{token:e,returnSecureToken:!0}),s=await xn._fromIdTokenResponse(t,"signIn",n);return await t._updateCurrentUser(s.user),s}/**
 * @license
 * Copyright 2020 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */function zu(r,e,t){var n;Y(((n=t.url)==null?void 0:n.length)>0,r,"invalid-continue-uri"),Y(typeof t.dynamicLinkDomain>"u"||t.dynamicLinkDomain.length>0,r,"invalid-dynamic-link-domain"),Y(typeof t.linkDomain>"u"||t.linkDomain.length>0,r,"invalid-hosting-link-domain"),e.continueUrl=t.url,e.dynamicLinkDomain=t.dynamicLinkDomain,e.linkDomain=t.linkDomain,e.canHandleCodeInApp=t.handleCodeInApp,t.iOS&&(Y(t.iOS.bundleId.length>0,r,"missing-ios-bundle-id"),e.iOSBundleId=t.iOS.bundleId),t.android&&(Y(t.android.packageName.length>0,r,"missing-android-pkg-name"),e.androidInstallApp=t.android.installApp,e.androidMinimumVersionCode=t.android.minimumVersion,e.androidPackageName=t.android.packageName)}/**
 * @license
 * Copyright 2020 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */async function Fh(r){const e=ct(r);e._getPasswordPolicyInternal()&&await e._updatePasswordPolicy()}async function O0(r,e,t){const n=ct(r),s={requestType:"PASSWORD_RESET",email:e,clientType:"CLIENT_TYPE_WEB"};t&&zu(n,s,t),await vr(n,s,"getOobCode",p0,"EMAIL_PASSWORD_PROVIDER")}async function k0(r,e,t){await l0(he(r),{oobCode:e,newPassword:t}).catch(async n=>{throw n.code==="auth/password-does-not-meet-requirements"&&Fh(r),n})}async function x0(r,e){await d0(he(r),{oobCode:e})}async function F0(r,e,t){if(Xe(r.app))return Promise.reject(Ot(r));const n=ct(r),o=await vr(n,{returnSecureToken:!0,email:e,password:t,clientType:"CLIENT_TYPE_WEB"},"signUpPassword",aE,"EMAIL_PASSWORD_PROVIDER").catch(c=>{throw c.code==="auth/password-does-not-meet-requirements"&&Fh(r),c}),a=await xn._fromIdTokenResponse(n,"signIn",o);return await n._updateCurrentUser(a.user),a}function L0(r,e,t){return Xe(r.app)?Promise.reject(Ot(r)):Ju(he(r),er.credential(e,t)).catch(async n=>{throw n.code==="auth/password-does-not-meet-requirements"&&Fh(r),n})}/**
 * @license
 * Copyright 2020 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */async function V0(r,e,t){const n=ct(r),s={requestType:"EMAIL_SIGNIN",email:e,clientType:"CLIENT_TYPE_WEB"};function i(o,a){Y(a.handleCodeInApp,n,"argument-error"),a&&zu(n,o,a)}i(s,t),await vr(n,s,"getOobCode",g0,"EMAIL_PASSWORD_PROVIDER")}function M0(r,e){const t=qu.parseLink(e);return(t==null?void 0:t.operation)==="EMAIL_SIGNIN"}async function U0(r,e,t){if(Xe(r.app))return Promise.reject(Ot(r));const n=he(r),s=er.credentialWithLink(e,t||sa());return Y(s._tenantId===(n.tenantId||null),n,"tenant-id-mismatch"),Ju(n,s)}/**
 * @license
 * Copyright 2020 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */async function G0(r,e){return at(r,"POST","/v1/accounts:createAuthUri",ot(r,e))}/**
 * @license
 * Copyright 2020 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */async function H0(r,e){const t=Nh()?sa():"http://localhost",n={identifier:e,continueUri:t},{signinMethods:s}=await G0(he(r),n);return s||[]}async function j0(r,e){const t=he(r),s={requestType:"VERIFY_EMAIL",idToken:await r.getIdToken()};e&&zu(t.auth,s,e);const{email:i}=await C0(t.auth,s);i!==r.email&&await r.reload()}async function q0(r,e,t){const n=he(r),i={requestType:"VERIFY_AND_CHANGE_EMAIL",idToken:await r.getIdToken(),newEmail:e};t&&zu(n.auth,i,t);const{email:o}=await m0(n.auth,i);o!==r.email&&await r.reload()}/**
 * @license
 * Copyright 2020 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */async function K0(r,e){return at(r,"POST","/v1/accounts:update",e)}/**
 * @license
 * Copyright 2020 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */async function J0(r,e){const{displayName:t,photoURL:n}=e;if(t===void 0&&n===void 0)return;const s=he(r),o={idToken:await s.getIdToken(),displayName:t,photoUrl:n,returnSecureToken:!0},a=await xs(s,K0(s.auth,o));s.displayName=a.displayName||null,s.photoURL=a.photoUrl||null;const c=s.providerData.find(({providerId:l})=>l==="password");c&&(c.displayName=s.displayName,c.photoURL=s.photoURL),await s._updateTokensIfNecessary(a)}function z0(r,e){const t=he(r);return Xe(t.auth.app)?Promise.reject(Ot(t.auth)):dE(t,e,null)}function W0(r,e){return dE(he(r),null,e)}async function dE(r,e,t){const{auth:n}=r,i={idToken:await r.getIdToken(),returnSecureToken:!0};e&&(i.email=e),t&&(i.password=t);const o=await xs(r,B0(n,i));await r._updateTokensIfNecessary(o,!0)}/**
 * @license
 * Copyright 2019 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */function $0(r){var s,i;if(!r)return null;const{providerId:e}=r,t=r.rawUserInfo?JSON.parse(r.rawUserInfo):{},n=r.isNewUser||r.kind==="identitytoolkit#SignupNewUserResponse";if(!e&&(r!=null&&r.idToken)){const o=(i=(s=Gu(r.idToken))==null?void 0:s.firebase)==null?void 0:i.sign_in_provider;if(o){const a=o!=="anonymous"&&o!=="custom"?o:null;return new pi(n,a)}}if(!e)return null;switch(e){case"facebook.com":return new Q0(n,t);case"github.com":return new Y0(n,t);case"google.com":return new X0(n,t);case"twitter.com":return new Z0(n,t,r.screenName||null);case"custom":case"anonymous":return new pi(n,null);default:return new pi(n,e,t)}}class pi{constructor(e,t,n={}){this.isNewUser=e,this.providerId=t,this.profile=n}}class fE extends pi{constructor(e,t,n,s){super(e,t,n),this.username=s}}class Q0 extends pi{constructor(e,t){super(e,"facebook.com",t)}}class Y0 extends fE{constructor(e,t){super(e,"github.com",t,typeof(t==null?void 0:t.login)=="string"?t==null?void 0:t.login:null)}}class X0 extends pi{constructor(e,t){super(e,"google.com",t)}}class Z0 extends fE{constructor(e,t,n){super(e,"twitter.com",t,n)}}function eA(r){const{user:e,_tokenResponse:t}=r;return e.isAnonymous&&!t?{providerId:null,isNewUser:!1,profile:null}:$0(t)}/**
 * @license
 * Copyright 2020 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */function gc(r,e){return he(r).setPersistence(e)}function tA(r,e,t,n){return he(r).onIdTokenChanged(e,t,n)}function nA(r,e,t){return he(r).beforeAuthStateChanged(e,t)}function Fx(r,e,t,n){return he(r).onAuthStateChanged(e,t,n)}function Lx(r){return he(r).signOut()}function rA(r,e){return ct(r).revokeAccessToken(e)}async function sA(r){return he(r).delete()}/**
 * @license
 * Copyright 2020 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */function XC(r,e){return at(r,"POST","/v2/accounts/mfaEnrollment:start",ot(r,e))}const au="__sak";/**
 * @license
 * Copyright 2019 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */class CE{constructor(e,t){this.storageRetriever=e,this.type=t}_isAvailable(){try{return this.storage?(this.storage.setItem(au,"1"),this.storage.removeItem(au),Promise.resolve(!0)):Promise.resolve(!1)}catch{return Promise.resolve(!1)}}_set(e,t){return this.storage.setItem(e,JSON.stringify(t)),Promise.resolve()}_get(e){const t=this.storage.getItem(e);return Promise.resolve(t?JSON.parse(t):null)}_remove(e){return this.storage.removeItem(e),Promise.resolve()}get storage(){return this.storageRetriever()}}/**
 * @license
 * Copyright 2020 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */const iA=1e3,oA=10;class pE extends CE{constructor(){super(()=>window.localStorage,"LOCAL"),this.boundEventHandler=(e,t)=>this.onStorageEvent(e,t),this.listeners={},this.localCache={},this.pollTimer=null,this.fallbackToPolling=rE(),this._shouldAllowMigration=!0}forAllChangedKeys(e){for(const t of Object.keys(this.listeners)){const n=this.storage.getItem(t),s=this.localCache[t];n!==s&&e(t,s,n)}}onStorageEvent(e,t=!1){if(!e.key){this.forAllChangedKeys((o,a,c)=>{this.notifyListeners(o,c)});return}const n=e.key;t?this.detachListener():this.stopPolling();const s=()=>{const o=this.storage.getItem(n);!t&&this.localCache[n]===o||this.notifyListeners(n,o)},i=this.storage.getItem(n);GT()&&i!==e.newValue&&e.newValue!==e.oldValue?setTimeout(s,oA):s()}notifyListeners(e,t){this.localCache[e]=t;const n=this.listeners[e];if(n)for(const s of Array.from(n))s(t&&JSON.parse(t))}startPolling(){this.stopPolling(),this.pollTimer=setInterval(()=>{this.forAllChangedKeys((e,t,n)=>{this.onStorageEvent(new StorageEvent("storage",{key:e,oldValue:t,newValue:n}),!0)})},iA)}stopPolling(){this.pollTimer&&(clearInterval(this.pollTimer),this.pollTimer=null)}attachListener(){window.addEventListener("storage",this.boundEventHandler)}detachListener(){window.removeEventListener("storage",this.boundEventHandler)}_addListener(e,t){Object.keys(this.listeners).length===0&&(this.fallbackToPolling?this.startPolling():this.attachListener()),this.listeners[e]||(this.listeners[e]=new Set,this.localCache[e]=this.storage.getItem(e)),this.listeners[e].add(t)}_removeListener(e,t){this.listeners[e]&&(this.listeners[e].delete(t),this.listeners[e].size===0&&delete this.listeners[e]),Object.keys(this.listeners).length===0&&(this.detachListener(),this.stopPolling())}async _set(e,t){await super._set(e,t),this.localCache[e]=JSON.stringify(t)}async _get(e){const t=await super._get(e);return this.localCache[e]=JSON.stringify(t),t}async _remove(e){await super._remove(e),delete this.localCache[e]}}pE.type="LOCAL";const gE=pE;/**
 * @license
 * Copyright 2020 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */class mE extends CE{constructor(){super(()=>window.sessionStorage,"SESSION")}_addListener(e,t){}_removeListener(e,t){}}mE.type="SESSION";const Lh=mE;/**
 * @license
 * Copyright 2019 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */function aA(r){return Promise.all(r.map(async e=>{try{return{fulfilled:!0,value:await e}}catch(t){return{fulfilled:!1,reason:t}}}))}/**
 * @license
 * Copyright 2019 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */class Wu{constructor(e){this.eventTarget=e,this.handlersMap={},this.boundEventHandler=this.handleEvent.bind(this)}static _getInstance(e){const t=this.receivers.find(s=>s.isListeningto(e));if(t)return t;const n=new Wu(e);return this.receivers.push(n),n}isListeningto(e){return this.eventTarget===e}async handleEvent(e){const t=e,{eventId:n,eventType:s,data:i}=t.data,o=this.handlersMap[s];if(!(o!=null&&o.size))return;t.ports[0].postMessage({status:"ack",eventId:n,eventType:s});const a=Array.from(o).map(async l=>l(t.origin,i)),c=await aA(a);t.ports[0].postMessage({status:"done",eventId:n,eventType:s,response:c})}_subscribe(e,t){Object.keys(this.handlersMap).length===0&&this.eventTarget.addEventListener("message",this.boundEventHandler),this.handlersMap[e]||(this.handlersMap[e]=new Set),this.handlersMap[e].add(t)}_unsubscribe(e,t){this.handlersMap[e]&&t&&this.handlersMap[e].delete(t),(!t||this.handlersMap[e].size===0)&&delete this.handlersMap[e],Object.keys(this.handlersMap).length===0&&this.eventTarget.removeEventListener("message",this.boundEventHandler)}}Wu.receivers=[];/**
 * @license
 * Copyright 2020 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */function $u(r="",e=10){let t="";for(let n=0;n<e;n++)t+=Math.floor(Math.random()*10);return r+t}/**
 * @license
 * Copyright 2019 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */class cA{constructor(e){this.target=e,this.handlers=new Set}removeMessageHandler(e){e.messageChannel&&(e.messageChannel.port1.removeEventListener("message",e.onMessage),e.messageChannel.port1.close()),this.handlers.delete(e)}async _send(e,t,n=50){const s=typeof MessageChannel<"u"?new MessageChannel:null;if(!s)throw new Error("connection_unavailable");let i,o;return new Promise((a,c)=>{const l=$u("",20);s.port1.start();const B=setTimeout(()=>{c(new Error("unsupported_event"))},n);o={messageChannel:s,onMessage(d){const C=d;if(C.data.eventId===l)switch(C.data.status){case"ack":clearTimeout(B),i=setTimeout(()=>{c(new Error("timeout"))},3e3);break;case"done":clearTimeout(i),a(C.data.response);break;default:clearTimeout(B),clearTimeout(i),c(new Error("invalid_response"));break}}},this.handlers.add(o),s.port1.addEventListener("message",o.onMessage),this.target.postMessage({eventType:e,eventId:l,data:t},[s.port2])}).finally(()=>{o&&this.removeMessageHandler(o)})}}/**
 * @license
 * Copyright 2020 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */function Qe(){return window}function uA(r){Qe().location.href=r}/**
 * @license
 * Copyright 2020 Google LLC.
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */function Vh(){return typeof Qe().WorkerGlobalScope<"u"&&typeof Qe().importScripts=="function"}async function lA(){if(!(navigator!=null&&navigator.serviceWorker))return null;try{return(await navigator.serviceWorker.ready).active}catch{return null}}function BA(){var r;return((r=navigator==null?void 0:navigator.serviceWorker)==null?void 0:r.controller)||null}function hA(){return Vh()?self:null}/**
 * @license
 * Copyright 2019 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */const EE="firebaseLocalStorageDb",dA=1,cu="firebaseLocalStorage",_E="fbase_key",fA=800,CA=3,ZC=800,Qu=2500,Go="DB_TIMEOUT";class Sa{constructor(e){this.request=e}toPromise(e=Qu){return new Promise((t,n)=>{let s=!1;const i=setTimeout(()=>{var o;if(!s){s=!0;try{(o=this.request.transaction)==null||o.abort()}catch{}n(new Error(Go))}},e);this.request.addEventListener("success",()=>{s||(s=!0,clearTimeout(i),t(this.request.result))}),this.request.addEventListener("error",()=>{s||(s=!0,clearTimeout(i),n(this.request.error))})})}}function Yu(r,e){return r.transaction([cu],e?"readwrite":"readonly").objectStore(cu)}function pA(){const r=indexedDB.deleteDatabase(EE);return new Sa(r).toPromise()}function IE(){const r=indexedDB.open(EE,dA);return new Promise((e,t)=>{let n=!1;const s=setTimeout(()=>{n||(n=!0,t(new Error(Go)))},Qu);r.addEventListener("error",()=>{n||(n=!0,clearTimeout(s),t(r.error))}),r.addEventListener("upgradeneeded",()=>{const i=r.result;try{i.createObjectStore(cu,{keyPath:_E})}catch(o){n||(n=!0,clearTimeout(s),t(o))}}),r.addEventListener("success",async()=>{const i=r.result;if(n){i.close();return}if(clearTimeout(s),i.objectStoreNames.contains(cu))n=!0,e(i);else{i.close();try{await pA();const o=await IE();n=!0,e(o)}catch(o){n||(n=!0,t(o))}}})})}async function ep(r,e,t,n=Qu){const s=Yu(r,!0).put({[_E]:e,value:t});return new Sa(s).toPromise(n)}async function gA(r,e){const t=Yu(r,!1).get(e),n=await new Sa(t).toPromise();return n===void 0?null:n.value}function tp(r,e,t=Qu){const n=Yu(r,!0).delete(e);return new Sa(n).toPromise(t)}class wE{registerLifecycleListeners(){typeof window<"u"&&typeof window.addEventListener=="function"&&(window.addEventListener("pagehide",this.onPageHide),window.addEventListener("pageshow",this.onPageShow))}unregisterLifecycleListeners(){typeof window<"u"&&typeof window.removeEventListener=="function"&&(window.removeEventListener("pagehide",this.onPageHide),window.removeEventListener("pageshow",this.onPageShow))}constructor(){this.type="LOCAL",this.dbPromise=null,this._shouldAllowMigration=!0,this.listeners={},this.localCache={},this.pollTimer=null,this.isClosing=!1,this.pendingWrites=0,this._lastProbeTimedOut=!1,this.receiver=null,this.sender=null,this.serviceWorkerReceiverAvailable=!1,this.activeServiceWorker=null,this.onPageHide=()=>{this.isClosing=!0,this.stopPolling(),this.dbPromise&&(this.dbPromise.then(e=>e.close()).catch(()=>{}),this.dbPromise=null)},this.onPageShow=()=>{this.isClosing&&(this.isClosing=!1,Object.keys(this.listeners).length>0&&this.startPolling())},this._workerInitializationPromise=this.initializeServiceWorkerMessaging().then(()=>{},()=>{})}async _openDb(){if(this.dbPromise)return this.dbPromise;const e=IE();return this.dbPromise=e,e.catch(()=>{this.dbPromise===e&&(this.dbPromise=null)}),e}async _withRetries(e){let t=0;for(;;){let n,s=null;try{const i=this._openDb();return s=this.dbPromise,n=await i,await e(n)}catch(i){if(n)n.close(),s&&this.dbPromise===s&&(this.dbPromise=null);else if(this.dbPromise&&this.dbPromise===s){const a=this.dbPromise;this.dbPromise=null;try{(await a).close()}catch{}}if(i instanceof Error&&i.message===Go||t++>CA)throw i}}}async initializeServiceWorkerMessaging(){return Vh()?this.initializeReceiver():this.initializeSender()}async initializeReceiver(){this.receiver=Wu._getInstance(hA()),this.receiver._subscribe("keyChanged",async(e,t)=>({keyProcessed:(await this._poll()).includes(t.key)})),this.receiver._subscribe("ping",async(e,t)=>["keyChanged"])}async initializeSender(){var t,n;if(this.activeServiceWorker=await lA(),!this.activeServiceWorker)return;this.sender=new cA(this.activeServiceWorker);const e=await this.sender._send("ping",{},800);e&&(t=e[0])!=null&&t.fulfilled&&(n=e[0])!=null&&n.value.includes("keyChanged")&&(this.serviceWorkerReceiverAvailable=!0)}async notifyServiceWorker(e){if(!(!this.sender||!this.activeServiceWorker||BA()!==this.activeServiceWorker))try{await this.sender._send("keyChanged",{key:e},this.serviceWorkerReceiverAvailable?800:50)}catch{}}async _isAvailable(){this._lastProbeTimedOut=!1;try{return indexedDB?(await this._withRetries(async e=>{await ep(e,au,"1",ZC),await tp(e,au,ZC)}),!0):!1}catch(e){this._lastProbeTimedOut=e instanceof Error&&e.message===Go}return!1}async _withPendingWrite(e){this.pendingWrites++;try{await e()}finally{this.pendingWrites--}}async _set(e,t){return this._withPendingWrite(async()=>(await this._withRetries(n=>ep(n,e,t)),this.localCache[e]=t,this.notifyServiceWorker(e)))}async _get(e){try{const t=await this._withRetries(n=>gA(n,e));return this.localCache[e]=t,t}catch(t){if(t instanceof Error&&t.message===Go&&this.localCache[e]!=null)return this.localCache[e];throw t}}async _remove(e){return this._withPendingWrite(async()=>(await this._withRetries(t=>tp(t,e)),delete this.localCache[e],this.notifyServiceWorker(e)))}async _poll(){if(this.isClosing)return[];try{const e=await this._withRetries(s=>{const i=Yu(s,!1).getAll();return new Sa(i).toPromise()});if(this.isClosing)return[];if(!e)return[];if(this.pendingWrites!==0)return[];const t=[],n=new Set;if(e.length!==0)for(const{fbase_key:s,value:i}of e)n.add(s),JSON.stringify(this.localCache[s])!==JSON.stringify(i)&&(this.notifyListeners(s,i),t.push(s));for(const s of Object.keys(this.localCache))this.localCache[s]&&!n.has(s)&&(this.notifyListeners(s,null),t.push(s));return t}catch(e){return this.isClosing||Vc(`Firebase Auth cross-tab polling failed with error: ${e}`),[]}}notifyListeners(e,t){this.localCache[e]=t;const n=this.listeners[e];if(n)for(const s of Array.from(n))s(t)}startPolling(){this.stopPolling(),this.pollTimer=setInterval(async()=>this._poll(),fA)}stopPolling(){this.pollTimer&&(clearInterval(this.pollTimer),this.pollTimer=null)}_addListener(e,t){Object.keys(this.listeners).length===0&&(this.startPolling(),this.registerLifecycleListeners()),this.listeners[e]||(this.listeners[e]=new Set,e in this.localCache||this._get(e).catch(()=>{})),this.listeners[e].add(t)}_removeListener(e,t){this.listeners[e]&&(this.listeners[e].delete(t),this.listeners[e].size===0&&delete this.listeners[e]),Object.keys(this.listeners).length===0&&(this.stopPolling(),this.unregisterLifecycleListeners())}}wE.type="LOCAL";const yE=wE;/**
 * @license
 * Copyright 2020 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */function np(r,e){return at(r,"POST","/v2/accounts/mfaSignIn:start",ot(r,e))}/**
 * @license
 * Copyright 2020 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */const aB=iE("rcb"),mA=new va(3e4,6e4);class EA{constructor(){var e;this.hostLanguage="",this.counter=0,this.librarySeparatelyLoaded=!!((e=Qe().grecaptcha)!=null&&e.render)}load(e,t=""){return Y(_A(t),e,"argument-error"),this.shouldResolveImmediately(t)&&HC(Qe().grecaptcha)?Promise.resolve(Qe().grecaptcha):new Promise((n,s)=>{const i=Qe().setTimeout(()=>{s(Vt(e,"network-request-failed"))},mA.get());Qe()[aB]=()=>{Qe().clearTimeout(i),delete Qe()[aB];const a=Qe().grecaptcha;if(!a||!HC(a)){s(Vt(e,"internal-error"));return}const c=a.render;a.render=(l,B)=>{const d=c(l,B);return this.counter++,d},this.hostLanguage=t,n(a)};const o=`${WT()}?${Ji({onload:aB,render:"explicit",hl:t})}`;xh(o).catch(()=>{clearTimeout(i),s(Vt(e,"internal-error"))})})}clearedOneInstance(){this.counter--}shouldResolveImmediately(e){var t;return!!((t=Qe().grecaptcha)!=null&&t.render)&&(e===this.hostLanguage||this.counter>0||this.librarySeparatelyLoaded)}}function _A(r){return r.length<=6&&/^\s*[a-zA-Z0-9\-]*\s*$/.test(r)}class IA{async load(e){return new ZT(e)}clearedOneInstance(){}}/**
 * @license
 * Copyright 2020 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */const Ho="recaptcha",wA={theme:"light",type:"image"};class rp{constructor(e,t,n={...wA}){this.parameters=n,this.type=Ho,this.destroyed=!1,this.widgetId=null,this.tokenChangeListeners=new Set,this.renderPromise=null,this.recaptcha=null,this.auth=ct(e),this.isInvisible=this.parameters.size==="invisible",Y(typeof document<"u",this.auth,"operation-not-supported-in-this-environment");const s=typeof t=="string"?document.getElementById(t):t;Y(s,this.auth,"argument-error"),this.container=s,this.parameters.callback=this.makeTokenCallback(this.parameters.callback),this._recaptchaLoader=this.auth.settings.appVerificationDisabledForTesting?new IA:new EA,this.validateStartingState()}async verify(){this.assertNotDestroyed();const e=await this.render(),t=this.getAssertedRecaptcha(),n=t.getResponse(e);return n||new Promise(s=>{const i=o=>{o&&(this.tokenChangeListeners.delete(i),s(o))};this.tokenChangeListeners.add(i),this.isInvisible&&t.execute(e)})}render(){try{this.assertNotDestroyed()}catch(e){return Promise.reject(e)}return this.renderPromise?this.renderPromise:(this.renderPromise=this.makeRenderPromise().catch(e=>{throw this.renderPromise=null,e}),this.renderPromise)}_reset(){this.assertNotDestroyed(),this.widgetId!==null&&this.getAssertedRecaptcha().reset(this.widgetId)}clear(){this.assertNotDestroyed(),this.destroyed=!0,this._recaptchaLoader.clearedOneInstance(),this.isInvisible||this.container.childNodes.forEach(e=>{this.container.removeChild(e)})}validateStartingState(){Y(!this.parameters.sitekey,this.auth,"argument-error"),Y(this.isInvisible||!this.container.hasChildNodes(),this.auth,"argument-error"),Y(typeof document<"u",this.auth,"operation-not-supported-in-this-environment")}makeTokenCallback(e){return t=>{if(this.tokenChangeListeners.forEach(n=>n(t)),typeof e=="function")e(t);else if(typeof e=="string"){const n=Qe()[e];typeof n=="function"&&n(t)}}}assertNotDestroyed(){Y(!this.destroyed,this.auth,"internal-error")}async makeRenderPromise(){if(await this.init(),!this.widgetId){let e=this.container;if(!this.isInvisible){const t=document.createElement("div");e.appendChild(t),e=t}this.widgetId=this.getAssertedRecaptcha().render(e,this.parameters)}return this.widgetId}async init(){Y(Nh()&&!Vh(),this.auth,"internal-error"),await yA(),this.recaptcha=await this._recaptchaLoader.load(this.auth,this.auth.languageCode||void 0);const e=await NT(this.auth);Y(e,this.auth,"internal-error"),this.parameters.sitekey=e}getAssertedRecaptcha(){return Y(this.recaptcha,this.auth,"internal-error"),this.recaptcha}}function yA(){let r=null;return new Promise(e=>{if(document.readyState==="complete"){e();return}r=()=>e(),window.addEventListener("load",r)}).catch(e=>{throw r&&window.removeEventListener("load",r),e})}/**
 * @license
 * Copyright 2020 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */class DE{constructor(e,t){this.verificationId=e,this.onConfirmation=t}confirm(e){const t=Ts._fromVerification(this.verificationId,e);return this.onConfirmation(t)}}async function DA(r,e,t){if(Xe(r.app))return Promise.reject(Ot(r));const n=ct(r),s=await Mh(n,e,he(t));return new DE(s,i=>Ju(n,i))}async function TA(r,e,t){const n=he(r);await Ku(!1,n,"phone");const s=await Mh(n.auth,e,he(t));return new DE(s,i=>hE(n,i))}async function Mh(r,e,t){var n;if(!r._getRecaptchaConfig())try{await i0(r)}catch{console.log("Failed to initialize reCAPTCHA Enterprise config. Triggering the reCAPTCHA v2 verification.")}try{let s;if(typeof e=="string"?s={phoneNumber:e}:s=e,"session"in s){const i=s.session;if("phoneNumber"in s){Y(i.type==="enroll",r,"internal-error");const o={idToken:i.credential,phoneEnrollmentInfo:{phoneNumber:s.phoneNumber,clientType:"CLIENT_TYPE_WEB"}};return(await vr(r,o,"mfaSmsEnrollment",async(B,d)=>{if(d.phoneEnrollmentInfo.captchaResponse===Uo){Y((t==null?void 0:t.type)===Ho,B,"argument-error");const C=await cB(B,d,t);return XC(B,C)}return XC(B,d)},"PHONE_PROVIDER").catch(B=>Promise.reject(B))).phoneSessionInfo.sessionInfo}else{Y(i.type==="signin",r,"internal-error");const o=((n=s.multiFactorHint)==null?void 0:n.uid)||s.multiFactorUid;Y(o,r,"missing-multi-factor-info");const a={mfaPendingCredential:i.credential,mfaEnrollmentId:o,phoneSignInInfo:{clientType:"CLIENT_TYPE_WEB"}};return(await vr(r,a,"mfaSmsSignIn",async(d,C)=>{if(C.phoneSignInInfo.captchaResponse===Uo){Y((t==null?void 0:t.type)===Ho,d,"argument-error");const g=await cB(d,C,t);return np(d,g)}return np(d,C)},"PHONE_PROVIDER").catch(d=>Promise.reject(d))).phoneResponseInfo.sessionInfo}}else{const i={phoneNumber:s.phoneNumber,clientType:"CLIENT_TYPE_WEB"};return(await vr(r,i,"sendVerificationCode",async(l,B)=>{if(B.captchaResponse===Uo){Y((t==null?void 0:t.type)===Ho,l,"argument-error");const d=await cB(l,B,t);return QC(l,d)}return QC(l,B)},"PHONE_PROVIDER").catch(l=>Promise.reject(l))).sessionInfo}}finally{t==null||t._reset()}}async function cB(r,e,t){Y(t.type===Ho,r,"argument-error");const n=await t.verify();Y(typeof n=="string",r,"argument-error");const s={...e};if("phoneEnrollmentInfo"in s){const i=s.phoneEnrollmentInfo.phoneNumber,o=s.phoneEnrollmentInfo.captchaResponse,a=s.phoneEnrollmentInfo.clientType,c=s.phoneEnrollmentInfo.recaptchaVersion;return Object.assign(s,{phoneEnrollmentInfo:{phoneNumber:i,recaptchaToken:n,captchaResponse:o,clientType:a,recaptchaVersion:c}}),s}else if("phoneSignInInfo"in s){const i=s.phoneSignInInfo.captchaResponse,o=s.phoneSignInInfo.clientType,a=s.phoneSignInInfo.recaptchaVersion;return Object.assign(s,{phoneSignInInfo:{recaptchaToken:n,captchaResponse:i,clientType:o,recaptchaVersion:a}}),s}else return Object.assign(s,{recaptchaToken:n}),s}/**
 * @license
 * Copyright 2020 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */class As{constructor(e){this.providerId=As.PROVIDER_ID,this.auth=ct(e)}verifyPhoneNumber(e,t){return Mh(this.auth,e,he(t))}static credential(e,t){return Ts._fromVerification(e,t)}static credentialFromResult(e){const t=e;return As.credentialFromTaggedObject(t)}static credentialFromError(e){return As.credentialFromTaggedObject(e.customData||{})}static credentialFromTaggedObject({_tokenResponse:e}){if(!e)return null;const{phoneNumber:t,temporaryProof:n}=e;return t&&n?Ts._fromTokenResponse(t,n):null}}As.PROVIDER_ID="phone";As.PHONE_SIGN_IN_METHOD="phone";/**
 * @license
 * Copyright 2021 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */function Na(r,e){return e?qn(e):(Y(r._popupRedirectResolver,r,"argument-error"),r._popupRedirectResolver)}/**
 * @license
 * Copyright 2019 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */class Uh extends Hu{constructor(e){super("custom","custom"),this.params=e}_getIdTokenResponse(e){return Ci(e,this._buildIdpRequest())}_linkToIdToken(e,t){return Ci(e,this._buildIdpRequest(t))}_getReauthenticationResolver(e){return Ci(e,this._buildIdpRequest())}_buildIdpRequest(e){const t={requestUri:this.params.requestUri,sessionId:this.params.sessionId,postBody:this.params.postBody,tenantId:this.params.tenantId,pendingToken:this.params.pendingToken,returnSecureToken:!0,returnIdpCredential:!0};return e&&(t.idToken=e),t}}function AA(r){return BE(r.auth,new Uh(r),r.bypassAuthState)}function RA(r){const{auth:e,user:t}=r;return Y(t,e,"internal-error"),P0(t,new Uh(r),r.bypassAuthState)}async function bA(r){const{auth:e,user:t}=r;return Y(t,e,"internal-error"),lE(t,new Uh(r),r.bypassAuthState)}/**
 * @license
 * Copyright 2020 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */class TE{constructor(e,t,n,s,i=!1){this.auth=e,this.resolver=n,this.user=s,this.bypassAuthState=i,this.pendingPromise=null,this.eventManager=null,this.filter=Array.isArray(t)?t:[t]}execute(){return new Promise(async(e,t)=>{this.pendingPromise={resolve:e,reject:t};try{if(this.eventManager=await this.resolver._initialize(this.auth),!this.pendingPromise||(await this.onExecution(),!this.pendingPromise))return;this.eventManager.registerConsumer(this)}catch(n){this.pendingPromise&&this.reject(n)}})}async onAuthEvent(e){if(!this.pendingPromise)return;const{urlResponse:t,sessionId:n,postBody:s,tenantId:i,error:o,type:a}=e;if(o){this.reject(o);return}const c={auth:this.auth,requestUri:t,sessionId:n,tenantId:i||void 0,postBody:s||void 0,user:this.user,bypassAuthState:this.bypassAuthState};try{this.resolve(await this.getIdpTask(a)(c))}catch(l){this.reject(l)}}onError(e){this.reject(e)}getIdpTask(e){switch(e){case"signInViaPopup":case"signInViaRedirect":return AA;case"linkViaPopup":case"linkViaRedirect":return bA;case"reauthViaPopup":case"reauthViaRedirect":return RA;default:on(this.auth,"internal-error")}}resolve(e){Zn(this.pendingPromise,"Pending promise was never set"),this.pendingPromise.resolve(e),this.unregisterAndCleanUp()}reject(e){Zn(this.pendingPromise,"Pending promise was never set"),this.pendingPromise.reject(e),this.unregisterAndCleanUp()}unregisterAndCleanUp(){this.eventManager&&this.eventManager.unregisterConsumer(this),this.pendingPromise=null,this.cleanUp()}}/**
 * @license
 * Copyright 2020 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */const vA=new va(2e3,1e4);async function PA(r,e,t){if(Xe(r.app))return Promise.reject(Vt(r,"operation-not-supported-in-this-environment"));const n=ct(r);Uu(r,e,zi);const s=Na(n,t);return new Dr(n,"signInViaPopup",e,s).executeNotNull()}async function SA(r,e,t){const n=he(r);Uu(n.auth,e,zi);const s=Na(n.auth,t);return new Dr(n.auth,"linkViaPopup",e,s,n).executeNotNull()}class Dr extends TE{constructor(e,t,n,s,i){super(e,t,s,i),this.provider=n,this.authWindow=null,this.pollId=null,Dr.currentPopupAction&&Dr.currentPopupAction.cancel(),Dr.currentPopupAction=this}async executeNotNull(){const e=await this.execute();return Y(e,this.auth,"internal-error"),e}async onExecution(){Zn(this.filter.length===1,"Popup operations only handle one event");const e=$u();this.authWindow=await this.resolver._openPopup(this.auth,this.provider,this.filter[0],e),this.authWindow.associatedEvent=e,this.resolver._originValidation(this.auth).catch(t=>{this.reject(t)}),this.resolver._isIframeWebStorageSupported(this.auth,t=>{t||this.reject(Vt(this.auth,"web-storage-unsupported"))}),this.pollUserCancellation()}get eventId(){var e;return((e=this.authWindow)==null?void 0:e.associatedEvent)||null}cancel(){this.reject(Vt(this.auth,"cancelled-popup-request"))}cleanUp(){this.authWindow&&this.authWindow.close(),this.pollId&&window.clearTimeout(this.pollId),this.authWindow=null,this.pollId=null,Dr.currentPopupAction=null}pollUserCancellation(){const e=()=>{var t,n;if((n=(t=this.authWindow)==null?void 0:t.window)!=null&&n.closed){this.pollId=window.setTimeout(()=>{this.pollId=null,this.reject(Vt(this.auth,"popup-closed-by-user"))},8e3);return}this.pollId=window.setTimeout(e,vA.get())};e()}}Dr.currentPopupAction=null;/**
 * @license
 * Copyright 2020 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */const NA="pendingRedirect",Gc=new Map;class OA extends TE{constructor(e,t,n=!1){super(e,["signInViaRedirect","linkViaRedirect","reauthViaRedirect","unknown"],t,void 0,n),this.eventId=null}async execute(){let e=Gc.get(this.auth._key());if(!e){try{const n=await kA(this.resolver,this.auth)?await super.execute():null;e=()=>Promise.resolve(n)}catch(t){e=()=>Promise.reject(t)}Gc.set(this.auth._key(),e)}return this.bypassAuthState||Gc.set(this.auth._key(),()=>Promise.resolve(null)),e()}async onAuthEvent(e){if(e.type==="signInViaRedirect")return super.onAuthEvent(e);if(e.type==="unknown"){this.resolve(null);return}if(e.eventId){const t=await this.auth._redirectUserForId(e.eventId);if(t)return this.user=t,super.onAuthEvent(e);this.resolve(null)}}async onExecution(){}cleanUp(){}}async function kA(r,e){const t=bE(e),n=RE(r);if(!await n._isAvailable())return!1;const s=await n._get(t)==="true";return await n._remove(t),s}async function AE(r,e){return RE(r)._set(bE(e),"true")}function xA(r,e){Gc.set(r._key(),e)}function RE(r){return qn(r._redirectPersistence)}function bE(r){return Uc(NA,r.config.apiKey,r.name)}/**
 * @license
 * Copyright 2020 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */function FA(r,e,t){return LA(r,e,t)}async function LA(r,e,t){if(Xe(r.app))return Promise.reject(Ot(r));const n=ct(r);Uu(r,e,zi),await n._initializationPromise;const s=Na(n,t);return await AE(s,n),s._openRedirect(n,e,"signInViaRedirect")}function VA(r,e,t){return MA(r,e,t)}async function MA(r,e,t){const n=he(r);Uu(n.auth,e,zi),await n.auth._initializationPromise;const s=Na(n.auth,t);await Ku(!1,n,e.providerId),await AE(s,n.auth);const i=await GA(n);return s._openRedirect(n.auth,e,"linkViaRedirect",i)}async function UA(r,e){return await ct(r)._initializationPromise,vE(r,e,!1)}async function vE(r,e,t=!1){if(Xe(r.app))return Promise.reject(Ot(r));const n=ct(r),s=Na(n,e),o=await new OA(n,s,t).execute();return o&&!t&&(delete o.user._redirectEventId,await n._persistUserIfCurrent(o.user),await n._setRedirectUser(null,e)),o}async function GA(r){const e=$u(`${r.uid}:::`);return r._redirectEventId=e,await r.auth._setRedirectUser(r),await r.auth._persistUserIfCurrent(r),e}/**
 * @license
 * Copyright 2020 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */const HA=600*1e3;class jA{constructor(e){this.auth=e,this.cachedEventUids=new Set,this.consumers=new Set,this.queuedRedirectEvent=null,this.hasHandledPotentialRedirect=!1,this.lastProcessedEventTime=Date.now()}registerConsumer(e){this.consumers.add(e),this.queuedRedirectEvent&&this.isEventForConsumer(this.queuedRedirectEvent,e)&&(this.sendToConsumer(this.queuedRedirectEvent,e),this.saveEventToCache(this.queuedRedirectEvent),this.queuedRedirectEvent=null)}unregisterConsumer(e){this.consumers.delete(e)}onEvent(e){if(this.hasEventBeenHandled(e))return!1;let t=!1;return this.consumers.forEach(n=>{this.isEventForConsumer(e,n)&&(t=!0,this.sendToConsumer(e,n),this.saveEventToCache(e))}),this.hasHandledPotentialRedirect||!qA(e)||(this.hasHandledPotentialRedirect=!0,t||(this.queuedRedirectEvent=e,t=!0)),t}sendToConsumer(e,t){var n;if(e.error&&!PE(e)){const s=((n=e.error.code)==null?void 0:n.split("auth/")[1])||"internal-error";t.onError(Vt(this.auth,s))}else t.onAuthEvent(e)}isEventForConsumer(e,t){const n=t.eventId===null||!!e.eventId&&e.eventId===t.eventId;return t.filter.includes(e.type)&&n}hasEventBeenHandled(e){return Date.now()-this.lastProcessedEventTime>=HA&&this.cachedEventUids.clear(),this.cachedEventUids.has(sp(e))}saveEventToCache(e){this.cachedEventUids.add(sp(e)),this.lastProcessedEventTime=Date.now()}}function sp(r){return[r.type,r.eventId,r.sessionId,r.tenantId].filter(e=>e).join("-")}function PE({type:r,error:e}){return r==="unknown"&&(e==null?void 0:e.code)==="auth/no-auth-event"}function qA(r){switch(r.type){case"signInViaRedirect":case"linkViaRedirect":case"reauthViaRedirect":return!0;case"unknown":return PE(r);default:return!1}}/**
 * @license
 * Copyright 2020 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */async function KA(r,e={}){return at(r,"GET","/v1/projects",e)}/**
 * @license
 * Copyright 2020 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */const JA=/^\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}$/,zA=/^https?/;async function WA(r){if(r.config.emulator)return;const{authorizedDomains:e}=await KA(r);for(const t of e)try{if($A(t))return}catch{}on(r,"unauthorized-domain")}function $A(r){const e=sa(),{protocol:t,hostname:n}=new URL(e);if(r.startsWith("chrome-extension://")){const o=new URL(r);return o.hostname===""&&n===""?t==="chrome-extension:"&&r.replace("chrome-extension://","")===e.replace("chrome-extension://",""):t==="chrome-extension:"&&o.hostname===n}if(!zA.test(t))return!1;if(JA.test(r))return n===r;const s=r.replace(/\./g,"\\.");return new RegExp("^(.+\\."+s+"|"+s+")$","i").test(n)}/**
 * @license
 * Copyright 2020 Google LLC.
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */const QA=new va(3e4,6e4);function ip(){const r=Qe().___jsl;if(r!=null&&r.H){for(const e of Object.keys(r.H))if(r.H[e].r=r.H[e].r||[],r.H[e].L=r.H[e].L||[],r.H[e].r=[...r.H[e].L],r.CP)for(let t=0;t<r.CP.length;t++)r.CP[t]=null}}function YA(r){return new Promise((e,t)=>{var s,i,o;function n(){ip(),gapi.load("gapi.iframes",{callback:()=>{e(gapi.iframes.getContext())},ontimeout:()=>{ip(),t(Vt(r,"network-request-failed"))},timeout:QA.get()})}if((i=(s=Qe().gapi)==null?void 0:s.iframes)!=null&&i.Iframe)e(gapi.iframes.getContext());else if((o=Qe().gapi)!=null&&o.load)n();else{const a=iE("iframefcb");return Qe()[a]=()=>{gapi.load?n():t(Vt(r,"network-request-failed"))},xh(`${QT()}?onload=${a}`).catch(c=>t(c))}}).catch(e=>{throw Hc=null,e})}let Hc=null;function XA(r){return Hc=Hc||YA(r),Hc}/**
 * @license
 * Copyright 2020 Google LLC.
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */const ZA=new va(5e3,15e3),eR="__/auth/iframe",tR="emulator/auth/iframe",nR={style:{position:"absolute",top:"-100px",width:"1px",height:"1px"},"aria-hidden":"true",tabindex:"-1"},rR=new Map([["identitytoolkit.googleapis.com","p"],["staging-identitytoolkit.sandbox.googleapis.com","s"],["test-identitytoolkit.sandbox.googleapis.com","t"]]);function sR(r){const e=r.config;Y(e.authDomain,r,"auth-domain-config-required");const t=e.emulator?Oh(e,tR):`https://${r.config.authDomain}/${eR}`,n={apiKey:e.apiKey,appName:r.name,v:qs},s=rR.get(r.config.apiHost);s&&(n.eid=s);const i=r._getFrameworks();return i.length&&(n.fw=i.join(",")),`${t}?${Ji(n).slice(1)}`}async function iR(r){const e=await XA(r),t=Qe().gapi;return Y(t,r,"internal-error"),e.open({where:document.body,url:sR(r),messageHandlersFilter:t.iframes.CROSS_ORIGIN_IFRAMES_FILTER,attributes:nR,dontclear:!0},n=>new Promise(async(s,i)=>{await n.restyle({setHideOnLeave:!1});const o=Vt(r,"network-request-failed"),a=Qe().setTimeout(()=>{i(o)},ZA.get());function c(){Qe().clearTimeout(a),s(n)}n.ping(c).then(c,()=>{i(o)})}))}/**
 * @license
 * Copyright 2020 Google LLC.
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */const oR={location:"yes",resizable:"yes",statusbar:"yes",toolbar:"no"},aR=500,cR=600,uR="_blank",lR="http://localhost";class op{constructor(e){this.window=e,this.associatedEvent=null}close(){if(this.window)try{this.window.close()}catch{}}}function BR(r,e,t,n=aR,s=cR){const i=Math.max((window.screen.availHeight-s)/2,0).toString(),o=Math.max((window.screen.availWidth-n)/2,0).toString();let a="";const c={...oR,width:n.toString(),height:s.toString(),top:i,left:o},l=it().toLowerCase();t&&(a=Xm(l)?uR:t),Qm(l)&&(e=e||lR,c.scrollbars="yes");const B=Object.entries(c).reduce((C,[g,m])=>`${C}${g}=${m},`,"");if(UT(l)&&a!=="_self")return hR(e||"",a),new op(null);const d=window.open(e||"",a,B);Y(d,r,"popup-blocked");try{d.focus()}catch{}return new op(d)}function hR(r,e){const t=document.createElement("a");t.href=r,t.target=e;const n=document.createEvent("MouseEvent");n.initMouseEvent("click",!0,!0,window,1,0,0,0,0,!1,!1,!1,!1,1,null),t.dispatchEvent(n)}/**
 * @license
 * Copyright 2021 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */const dR="__/auth/handler",fR="emulator/auth/handler",CR=encodeURIComponent("fac");async function ap(r,e,t,n,s,i){Y(r.config.authDomain,r,"auth-domain-config-required"),Y(r.config.apiKey,r,"invalid-api-key");const o={apiKey:r.config.apiKey,appName:r.name,authType:t,redirectUrl:n,v:qs,eventId:s};if(e instanceof zi){e.setDefaultLanguage(r.languageCode),o.providerId=e.providerId||"",rD(e.getCustomParameters())||(o.customParameters=JSON.stringify(e.getCustomParameters()));for(const[B,d]of Object.entries({}))o[B]=d}if(e instanceof Wi){const B=e.getScopes().filter(d=>d!=="");B.length>0&&(o.scopes=B.join(","))}r.tenantId&&(o.tid=r.tenantId);const a=o;for(const B of Object.keys(a))a[B]===void 0&&delete a[B];const c=await r._getAppCheckToken(),l=c?`#${CR}=${encodeURIComponent(c)}`:"";return`${pR(r)}?${Ji(a).slice(1)}${l}`}function pR({config:r}){return r.emulator?Oh(r,fR):`https://${r.authDomain}/${dR}`}/**
 * @license
 * Copyright 2020 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */const uB="webStorageSupport";class gR{constructor(){this.eventManagers={},this.iframes={},this.originValidationPromises={},this._redirectPersistence=Lh,this._completeRedirectFn=vE,this._overrideRedirectResult=xA}async _openPopup(e,t,n,s){var o;Zn((o=this.eventManagers[e._key()])==null?void 0:o.manager,"_initialize() not called before _openPopup()");const i=await ap(e,t,n,sa(),s);return BR(e,i,$u())}async _openRedirect(e,t,n,s){await this._originValidation(e);const i=await ap(e,t,n,sa(),s);return uA(i),new Promise(()=>{})}_initialize(e){const t=e._key();if(this.eventManagers[t]){const{manager:s,promise:i}=this.eventManagers[t];return s?Promise.resolve(s):(Zn(i,"If manager is not set, promise should be"),i)}const n=this.initAndGetManager(e);return this.eventManagers[t]={promise:n},n.catch(()=>{delete this.eventManagers[t]}),n}async initAndGetManager(e){const t=await iR(e),n=new jA(e);return t.register("authEvent",s=>(Y(s==null?void 0:s.authEvent,e,"invalid-auth-event"),{status:n.onEvent(s.authEvent)?"ACK":"ERROR"}),gapi.iframes.CROSS_ORIGIN_IFRAMES_FILTER),this.eventManagers[e._key()]={manager:n},this.iframes[e._key()]=t,n}_isIframeWebStorageSupported(e,t){this.iframes[e._key()].send(uB,{type:uB},s=>{var o;const i=(o=s==null?void 0:s[0])==null?void 0:o[uB];i!==void 0&&t(!!i),on(e,"internal-error")},gapi.iframes.CROSS_ORIGIN_IFRAMES_FILTER)}_originValidation(e){const t=e._key();return this.originValidationPromises[t]||(this.originValidationPromises[t]=WA(e)),this.originValidationPromises[t]}get _shouldInitProactively(){return rE()||Ym()||kh()}}const mR=gR;var cp="@firebase/auth",up="1.13.11";/**
 * @license
 * Copyright 2020 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */class ER{constructor(e){this.auth=e,this.internalListeners=new Map}getUid(){var e;return this.assertAuthConfigured(),((e=this.auth.currentUser)==null?void 0:e.uid)||null}async getToken(e){return this.assertAuthConfigured(),await this.auth._initializationPromise,this.auth.currentUser?{accessToken:await this.auth.currentUser.getIdToken(e)}:null}addAuthTokenListener(e){if(this.assertAuthConfigured(),this.internalListeners.has(e))return;const t=this.auth.onIdTokenChanged(n=>{e((n==null?void 0:n.stsTokenManager.accessToken)||null)});this.internalListeners.set(e,t),this.updateProactiveRefresh()}removeAuthTokenListener(e){this.assertAuthConfigured();const t=this.internalListeners.get(e);t&&(this.internalListeners.delete(e),t(),this.updateProactiveRefresh())}assertAuthConfigured(){Y(this.auth._initializationPromise,"dependent-sdk-initialized-before-auth")}updateProactiveRefresh(){this.internalListeners.size>0?this.auth._startProactiveRefresh():this.auth._stopProactiveRefresh()}}/**
 * @license
 * Copyright 2020 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */function _R(r){switch(r){case"Node":return"node";case"ReactNative":return"rn";case"Worker":return"webworker";case"Cordova":return"cordova";case"WebExtension":return"web-extension";default:return}}function IR(r){Xn(new Nn("auth",(e,{options:t})=>{const n=e.getProvider("app").getImmediate(),s=e.getProvider("heartbeat"),i=e.getProvider("app-check-internal"),{apiKey:o,authDomain:a}=n.options;Y(o&&!o.includes(":"),"invalid-api-key",{appName:n.name});const c={apiKey:o,authDomain:a,clientPlatform:r,apiHost:"identitytoolkit.googleapis.com",tokenApiHost:"securetoken.googleapis.com",apiScheme:"https",sdkClientVersion:sE(r)},l=new JT(n,s,i,c);return a0(l,t),l},"PUBLIC").setInstantiationMode("EXPLICIT").setInstanceCreatedCallback((e,t,n)=>{e.getProvider("auth-internal").initialize()})),Xn(new Nn("auth-internal",e=>{const t=ct(e.getProvider("auth").getImmediate());return(n=>new ER(n))(t)},"PRIVATE").setInstantiationMode("EXPLICIT")),gn(cp,up,_R(r)),gn(cp,up,"esm2020")}/**
 * @license
 * Copyright 2026 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */function wR(){var r;return((r=document.getElementsByTagName("head"))==null?void 0:r[0])??document}function yR(r){return new Promise((e,t)=>{const n=document.createElement("script");try{Ph(n,r)}catch(s){t(s);return}n.onload=e,n.onerror=s=>{const i=Vt("internal-error");i.customData=s,t(i)},n.type="text/javascript",n.charset="UTF-8",wR().appendChild(n)})}/**
 * @license
 * Copyright 2021 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */const DR=300,TR=bm("authIdTokenMaxAge")||DR;let lp=null;const AR=r=>async e=>{const t=e&&await e.getIdTokenResult(),n=t&&(new Date().getTime()-Date.parse(t.issuedAtTime))/1e3;if(n&&n>TR)return;const s=t==null?void 0:t.token;lp!==s&&(lp=s,await fetch(r,{method:s?"POST":"DELETE",headers:s?{Authorization:`Bearer ${s}`}:{}}))};function In(r=ks()){const e=Wr(r,"auth");if(e.isInitialized())return e.getImmediate();const t=o0(r,{popupRedirectResolver:mR,persistence:[yE,gE,Lh]}),n=bm("authTokenSyncURL");if(n&&typeof isSecureContext=="boolean"&&isSecureContext){const i=new URL(n,location.origin);if(location.origin===i.origin){const o=AR(i.toString());nA(t,o,()=>o(t.currentUser)),tA(t,a=>o(a))}}const s=Tm("auth");return s&&MB(t,`http://${s}`),t}zT({loadJS:yR,gapiScript:"https://apis.google.com/js/api.js",recaptchaV2Script:"https://www.google.com/recaptcha/api.js",recaptchaEnterpriseScript:"https://www.google.com/recaptcha/enterprise.js?render="});IR("Browser");const RR="modulepreload",bR=function(r){return"/"+r},Bp={},Gh=function(e,t,n){let s=Promise.resolve();if(t&&t.length>0){let o=function(l){return Promise.all(l.map(B=>Promise.resolve(B).then(d=>({status:"fulfilled",value:d}),d=>({status:"rejected",reason:d}))))};document.getElementsByTagName("link");const a=document.querySelector("meta[property=csp-nonce]"),c=(a==null?void 0:a.nonce)||(a==null?void 0:a.getAttribute("nonce"));s=o(t.map(l=>{if(l=bR(l),l in Bp)return;Bp[l]=!0;const B=l.endsWith(".css"),d=B?'[rel="stylesheet"]':"";if(document.querySelector(`link[href="${l}"]${d}`))return;const C=document.createElement("link");if(C.rel=B?"stylesheet":RR,B||(C.as="script"),C.crossOrigin="",C.href=l,c&&C.setAttribute("nonce",c),document.head.appendChild(C),B)return new Promise((g,m)=>{C.addEventListener("load",g),C.addEventListener("error",()=>m(new Error(`Unable to preload CSS for ${l}`)))})}))}function i(o){const a=new Event("vite:preloadError",{cancelable:!0});if(a.payload=o,window.dispatchEvent(a),!a.defaultPrevented)throw o}return s.then(o=>{for(const a of o||[])a.status==="rejected"&&i(a.reason);return e().catch(i)})};var vR="firebase",PR="13.4.0";/**
 * @license
 * Copyright 2020 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */gn(vR,PR,"app");var hp=typeof globalThis<"u"?globalThis:typeof window<"u"?window:typeof global<"u"?global:typeof self<"u"?self:{};/** @license
Copyright The Closure Library Authors.
SPDX-License-Identifier: Apache-2.0
*/var Pr,SE;(function(){var r;/** @license

 Copyright The Closure Library Authors.
 SPDX-License-Identifier: Apache-2.0
*/function e(D,E){function y(){}y.prototype=E.prototype,D.F=E.prototype,D.prototype=new y,D.prototype.constructor=D,D.D=function(v,A,S){for(var w=Array(arguments.length-2),et=2;et<arguments.length;et++)w[et-2]=arguments[et];return E.prototype[A].apply(v,w)}}function t(){this.blockSize=-1}function n(){this.blockSize=-1,this.blockSize=64,this.g=Array(4),this.C=Array(this.blockSize),this.o=this.h=0,this.u()}e(n,t),n.prototype.u=function(){this.g[0]=1732584193,this.g[1]=4023233417,this.g[2]=2562383102,this.g[3]=271733878,this.o=this.h=0};function s(D,E,y){y||(y=0);const v=Array(16);if(typeof E=="string")for(var A=0;A<16;++A)v[A]=E.charCodeAt(y++)|E.charCodeAt(y++)<<8|E.charCodeAt(y++)<<16|E.charCodeAt(y++)<<24;else for(A=0;A<16;++A)v[A]=E[y++]|E[y++]<<8|E[y++]<<16|E[y++]<<24;E=D.g[0],y=D.g[1],A=D.g[2];let S=D.g[3],w;w=E+(S^y&(A^S))+v[0]+3614090360&4294967295,E=y+(w<<7&4294967295|w>>>25),w=S+(A^E&(y^A))+v[1]+3905402710&4294967295,S=E+(w<<12&4294967295|w>>>20),w=A+(y^S&(E^y))+v[2]+606105819&4294967295,A=S+(w<<17&4294967295|w>>>15),w=y+(E^A&(S^E))+v[3]+3250441966&4294967295,y=A+(w<<22&4294967295|w>>>10),w=E+(S^y&(A^S))+v[4]+4118548399&4294967295,E=y+(w<<7&4294967295|w>>>25),w=S+(A^E&(y^A))+v[5]+1200080426&4294967295,S=E+(w<<12&4294967295|w>>>20),w=A+(y^S&(E^y))+v[6]+2821735955&4294967295,A=S+(w<<17&4294967295|w>>>15),w=y+(E^A&(S^E))+v[7]+4249261313&4294967295,y=A+(w<<22&4294967295|w>>>10),w=E+(S^y&(A^S))+v[8]+1770035416&4294967295,E=y+(w<<7&4294967295|w>>>25),w=S+(A^E&(y^A))+v[9]+2336552879&4294967295,S=E+(w<<12&4294967295|w>>>20),w=A+(y^S&(E^y))+v[10]+4294925233&4294967295,A=S+(w<<17&4294967295|w>>>15),w=y+(E^A&(S^E))+v[11]+2304563134&4294967295,y=A+(w<<22&4294967295|w>>>10),w=E+(S^y&(A^S))+v[12]+1804603682&4294967295,E=y+(w<<7&4294967295|w>>>25),w=S+(A^E&(y^A))+v[13]+4254626195&4294967295,S=E+(w<<12&4294967295|w>>>20),w=A+(y^S&(E^y))+v[14]+2792965006&4294967295,A=S+(w<<17&4294967295|w>>>15),w=y+(E^A&(S^E))+v[15]+1236535329&4294967295,y=A+(w<<22&4294967295|w>>>10),w=E+(A^S&(y^A))+v[1]+4129170786&4294967295,E=y+(w<<5&4294967295|w>>>27),w=S+(y^A&(E^y))+v[6]+3225465664&4294967295,S=E+(w<<9&4294967295|w>>>23),w=A+(E^y&(S^E))+v[11]+643717713&4294967295,A=S+(w<<14&4294967295|w>>>18),w=y+(S^E&(A^S))+v[0]+3921069994&4294967295,y=A+(w<<20&4294967295|w>>>12),w=E+(A^S&(y^A))+v[5]+3593408605&4294967295,E=y+(w<<5&4294967295|w>>>27),w=S+(y^A&(E^y))+v[10]+38016083&4294967295,S=E+(w<<9&4294967295|w>>>23),w=A+(E^y&(S^E))+v[15]+3634488961&4294967295,A=S+(w<<14&4294967295|w>>>18),w=y+(S^E&(A^S))+v[4]+3889429448&4294967295,y=A+(w<<20&4294967295|w>>>12),w=E+(A^S&(y^A))+v[9]+568446438&4294967295,E=y+(w<<5&4294967295|w>>>27),w=S+(y^A&(E^y))+v[14]+3275163606&4294967295,S=E+(w<<9&4294967295|w>>>23),w=A+(E^y&(S^E))+v[3]+4107603335&4294967295,A=S+(w<<14&4294967295|w>>>18),w=y+(S^E&(A^S))+v[8]+1163531501&4294967295,y=A+(w<<20&4294967295|w>>>12),w=E+(A^S&(y^A))+v[13]+2850285829&4294967295,E=y+(w<<5&4294967295|w>>>27),w=S+(y^A&(E^y))+v[2]+4243563512&4294967295,S=E+(w<<9&4294967295|w>>>23),w=A+(E^y&(S^E))+v[7]+1735328473&4294967295,A=S+(w<<14&4294967295|w>>>18),w=y+(S^E&(A^S))+v[12]+2368359562&4294967295,y=A+(w<<20&4294967295|w>>>12),w=E+(y^A^S)+v[5]+4294588738&4294967295,E=y+(w<<4&4294967295|w>>>28),w=S+(E^y^A)+v[8]+2272392833&4294967295,S=E+(w<<11&4294967295|w>>>21),w=A+(S^E^y)+v[11]+1839030562&4294967295,A=S+(w<<16&4294967295|w>>>16),w=y+(A^S^E)+v[14]+4259657740&4294967295,y=A+(w<<23&4294967295|w>>>9),w=E+(y^A^S)+v[1]+2763975236&4294967295,E=y+(w<<4&4294967295|w>>>28),w=S+(E^y^A)+v[4]+1272893353&4294967295,S=E+(w<<11&4294967295|w>>>21),w=A+(S^E^y)+v[7]+4139469664&4294967295,A=S+(w<<16&4294967295|w>>>16),w=y+(A^S^E)+v[10]+3200236656&4294967295,y=A+(w<<23&4294967295|w>>>9),w=E+(y^A^S)+v[13]+681279174&4294967295,E=y+(w<<4&4294967295|w>>>28),w=S+(E^y^A)+v[0]+3936430074&4294967295,S=E+(w<<11&4294967295|w>>>21),w=A+(S^E^y)+v[3]+3572445317&4294967295,A=S+(w<<16&4294967295|w>>>16),w=y+(A^S^E)+v[6]+76029189&4294967295,y=A+(w<<23&4294967295|w>>>9),w=E+(y^A^S)+v[9]+3654602809&4294967295,E=y+(w<<4&4294967295|w>>>28),w=S+(E^y^A)+v[12]+3873151461&4294967295,S=E+(w<<11&4294967295|w>>>21),w=A+(S^E^y)+v[15]+530742520&4294967295,A=S+(w<<16&4294967295|w>>>16),w=y+(A^S^E)+v[2]+3299628645&4294967295,y=A+(w<<23&4294967295|w>>>9),w=E+(A^(y|~S))+v[0]+4096336452&4294967295,E=y+(w<<6&4294967295|w>>>26),w=S+(y^(E|~A))+v[7]+1126891415&4294967295,S=E+(w<<10&4294967295|w>>>22),w=A+(E^(S|~y))+v[14]+2878612391&4294967295,A=S+(w<<15&4294967295|w>>>17),w=y+(S^(A|~E))+v[5]+4237533241&4294967295,y=A+(w<<21&4294967295|w>>>11),w=E+(A^(y|~S))+v[12]+1700485571&4294967295,E=y+(w<<6&4294967295|w>>>26),w=S+(y^(E|~A))+v[3]+2399980690&4294967295,S=E+(w<<10&4294967295|w>>>22),w=A+(E^(S|~y))+v[10]+4293915773&4294967295,A=S+(w<<15&4294967295|w>>>17),w=y+(S^(A|~E))+v[1]+2240044497&4294967295,y=A+(w<<21&4294967295|w>>>11),w=E+(A^(y|~S))+v[8]+1873313359&4294967295,E=y+(w<<6&4294967295|w>>>26),w=S+(y^(E|~A))+v[15]+4264355552&4294967295,S=E+(w<<10&4294967295|w>>>22),w=A+(E^(S|~y))+v[6]+2734768916&4294967295,A=S+(w<<15&4294967295|w>>>17),w=y+(S^(A|~E))+v[13]+1309151649&4294967295,y=A+(w<<21&4294967295|w>>>11),w=E+(A^(y|~S))+v[4]+4149444226&4294967295,E=y+(w<<6&4294967295|w>>>26),w=S+(y^(E|~A))+v[11]+3174756917&4294967295,S=E+(w<<10&4294967295|w>>>22),w=A+(E^(S|~y))+v[2]+718787259&4294967295,A=S+(w<<15&4294967295|w>>>17),w=y+(S^(A|~E))+v[9]+3951481745&4294967295,D.g[0]=D.g[0]+E&4294967295,D.g[1]=D.g[1]+(A+(w<<21&4294967295|w>>>11))&4294967295,D.g[2]=D.g[2]+A&4294967295,D.g[3]=D.g[3]+S&4294967295}n.prototype.v=function(D,E){E===void 0&&(E=D.length);const y=E-this.blockSize,v=this.C;let A=this.h,S=0;for(;S<E;){if(A==0)for(;S<=y;)s(this,D,S),S+=this.blockSize;if(typeof D=="string"){for(;S<E;)if(v[A++]=D.charCodeAt(S++),A==this.blockSize){s(this,v),A=0;break}}else for(;S<E;)if(v[A++]=D[S++],A==this.blockSize){s(this,v),A=0;break}}this.h=A,this.o+=E},n.prototype.A=function(){var D=Array((this.h<56?this.blockSize:this.blockSize*2)-this.h);D[0]=128;for(var E=1;E<D.length-8;++E)D[E]=0;E=this.o*8;for(var y=D.length-8;y<D.length;++y)D[y]=E&255,E/=256;for(this.v(D),D=Array(16),E=0,y=0;y<4;++y)for(let v=0;v<32;v+=8)D[E++]=this.g[y]>>>v&255;return D};function i(D,E){var y=a;return Object.prototype.hasOwnProperty.call(y,D)?y[D]:y[D]=E(D)}function o(D,E){this.h=E;const y=[];let v=!0;for(let A=D.length-1;A>=0;A--){const S=D[A]|0;v&&S==E||(y[A]=S,v=!1)}this.g=y}var a={};function c(D){return-128<=D&&D<128?i(D,function(E){return new o([E|0],E<0?-1:0)}):new o([D|0],D<0?-1:0)}function l(D){if(isNaN(D)||!isFinite(D))return d;if(D<0)return O(l(-D));const E=[];let y=1;for(let v=0;D>=y;v++)E[v]=D/y|0,y*=4294967296;return new o(E,0)}function B(D,E){if(D.length==0)throw Error("number format error: empty string");if(E=E||10,E<2||36<E)throw Error("radix out of range: "+E);if(D.charAt(0)=="-")return O(B(D.substring(1),E));if(D.indexOf("-")>=0)throw Error('number format error: interior "-" character');const y=l(Math.pow(E,8));let v=d;for(let S=0;S<D.length;S+=8){var A=Math.min(8,D.length-S);const w=parseInt(D.substring(S,S+A),E);A<8?(A=l(Math.pow(E,A)),v=v.j(A).add(l(w))):(v=v.j(y),v=v.add(l(w)))}return v}var d=c(0),C=c(1),g=c(16777216);r=o.prototype,r.m=function(){if(R(this))return-O(this).m();let D=0,E=1;for(let y=0;y<this.g.length;y++){const v=this.i(y);D+=(v>=0?v:4294967296+v)*E,E*=4294967296}return D},r.toString=function(D){if(D=D||10,D<2||36<D)throw Error("radix out of range: "+D);if(m(this))return"0";if(R(this))return"-"+O(this).toString(D);const E=l(Math.pow(D,6));var y=this;let v="";for(;;){const A=oe(y,E).g;y=j(y,A.j(E));let S=((y.g.length>0?y.g[0]:y.h)>>>0).toString(D);if(y=A,m(y))return S+v;for(;S.length<6;)S="0"+S;v=S+v}},r.i=function(D){return D<0?0:D<this.g.length?this.g[D]:this.h};function m(D){if(D.h!=0)return!1;for(let E=0;E<D.g.length;E++)if(D.g[E]!=0)return!1;return!0}function R(D){return D.h==-1}r.l=function(D){return D=j(this,D),R(D)?-1:m(D)?0:1};function O(D){const E=D.g.length,y=[];for(let v=0;v<E;v++)y[v]=~D.g[v];return new o(y,~D.h).add(C)}r.abs=function(){return R(this)?O(this):this},r.add=function(D){const E=Math.max(this.g.length,D.g.length),y=[];let v=0;for(let A=0;A<=E;A++){let S=v+(this.i(A)&65535)+(D.i(A)&65535),w=(S>>>16)+(this.i(A)>>>16)+(D.i(A)>>>16);v=w>>>16,S&=65535,w&=65535,y[A]=w<<16|S}return new o(y,y[y.length-1]&-2147483648?-1:0)};function j(D,E){return D.add(O(E))}r.j=function(D){if(m(this)||m(D))return d;if(R(this))return R(D)?O(this).j(O(D)):O(O(this).j(D));if(R(D))return O(this.j(O(D)));if(this.l(g)<0&&D.l(g)<0)return l(this.m()*D.m());const E=this.g.length+D.g.length,y=[];for(var v=0;v<2*E;v++)y[v]=0;for(v=0;v<this.g.length;v++)for(let A=0;A<D.g.length;A++){const S=this.i(v)>>>16,w=this.i(v)&65535,et=D.i(A)>>>16,Yt=D.i(A)&65535;y[2*v+2*A]+=w*Yt,q(y,2*v+2*A),y[2*v+2*A+1]+=S*Yt,q(y,2*v+2*A+1),y[2*v+2*A+1]+=w*et,q(y,2*v+2*A+1),y[2*v+2*A+2]+=S*et,q(y,2*v+2*A+2)}for(D=0;D<E;D++)y[D]=y[2*D+1]<<16|y[2*D];for(D=E;D<2*E;D++)y[D]=0;return new o(y,0)};function q(D,E){for(;(D[E]&65535)!=D[E];)D[E+1]+=D[E]>>>16,D[E]&=65535,E++}function X(D,E){this.g=D,this.h=E}function oe(D,E){if(m(E))throw Error("division by zero");if(m(D))return new X(d,d);if(R(D))return E=oe(O(D),E),new X(O(E.g),O(E.h));if(R(E))return E=oe(D,O(E)),new X(O(E.g),E.h);if(D.g.length>30){if(R(D)||R(E))throw Error("slowDivide_ only works with positive integers.");for(var y=C,v=E;v.l(D)<=0;)y=ue(y),v=ue(v);var A=Be(y,1),S=Be(v,1);for(v=Be(v,2),y=Be(y,2);!m(v);){var w=S.add(v);w.l(D)<=0&&(A=A.add(y),S=w),v=Be(v,1),y=Be(y,1)}return E=j(D,A.j(E)),new X(A,E)}for(A=d;D.l(E)>=0;){for(y=Math.max(1,Math.floor(D.m()/E.m())),v=Math.ceil(Math.log(y)/Math.LN2),v=v<=48?1:Math.pow(2,v-48),S=l(y),w=S.j(E);R(w)||w.l(D)>0;)y-=v,S=l(y),w=S.j(E);m(S)&&(S=C),A=A.add(S),D=j(D,w)}return new X(A,D)}r.B=function(D){return oe(this,D).h},r.and=function(D){const E=Math.max(this.g.length,D.g.length),y=[];for(let v=0;v<E;v++)y[v]=this.i(v)&D.i(v);return new o(y,this.h&D.h)},r.or=function(D){const E=Math.max(this.g.length,D.g.length),y=[];for(let v=0;v<E;v++)y[v]=this.i(v)|D.i(v);return new o(y,this.h|D.h)},r.xor=function(D){const E=Math.max(this.g.length,D.g.length),y=[];for(let v=0;v<E;v++)y[v]=this.i(v)^D.i(v);return new o(y,this.h^D.h)};function ue(D){const E=D.g.length+1,y=[];for(let v=0;v<E;v++)y[v]=D.i(v)<<1|D.i(v-1)>>>31;return new o(y,D.h)}function Be(D,E){const y=E>>5;E%=32;const v=D.g.length-y,A=[];for(let S=0;S<v;S++)A[S]=E>0?D.i(S+y)>>>E|D.i(S+y+1)<<32-E:D.i(S+y);return new o(A,D.h)}n.prototype.digest=n.prototype.A,n.prototype.reset=n.prototype.u,n.prototype.update=n.prototype.v,SE=n,o.prototype.add=o.prototype.add,o.prototype.multiply=o.prototype.j,o.prototype.modulo=o.prototype.B,o.prototype.compare=o.prototype.l,o.prototype.toNumber=o.prototype.m,o.prototype.toString=o.prototype.toString,o.prototype.getBits=o.prototype.i,o.fromNumber=l,o.fromString=B,Pr=o}).apply(typeof hp<"u"?hp:typeof self<"u"?self:typeof window<"u"?window:{});function mt(r,e,t,n){if(t==="a"&&!n)throw new TypeError("Private accessor was defined without a getter");if(typeof e=="function"?r!==e||!n:!e.has(r))throw new TypeError("Cannot read private member from an object whose class did not declare it");return t==="m"?n:t==="a"?n.call(r):n?n.value:e.get(r)}var mc=typeof globalThis<"u"?globalThis:typeof window<"u"?window:typeof global<"u"?global:typeof self<"u"?self:{};/** @license
Copyright The Closure Library Authors.
SPDX-License-Identifier: Apache-2.0
*/var NE,ko,OE,jc,UB,kE,xE,FE;(function(){var r,e=Object.defineProperty;function t(u){u=[typeof globalThis=="object"&&globalThis,u,typeof window=="object"&&window,typeof self=="object"&&self,typeof mc=="object"&&mc];for(var h=0;h<u.length;++h){var f=u[h];if(f&&f.Math==Math)return f}throw Error("Cannot find global object")}var n=t(this);function s(u,h){if(h)e:{var f=n;u=u.split(".");for(var p=0;p<u.length-1;p++){var N=u[p];if(!(N in f))break e;f=f[N]}u=u[u.length-1],p=f[u],h=h(p),h!=p&&h!=null&&e(f,u,{configurable:!0,writable:!0,value:h})}}s("Symbol.dispose",function(u){return u||Symbol("Symbol.dispose")}),s("Array.prototype.values",function(u){return u||function(){return this[Symbol.iterator]()}}),s("Object.entries",function(u){return u||function(h){var f=[],p;for(p in h)Object.prototype.hasOwnProperty.call(h,p)&&f.push([p,h[p]]);return f}});/** @license

 Copyright The Closure Library Authors.
 SPDX-License-Identifier: Apache-2.0
*/var i=i||{},o=this||self;function a(u){var h=typeof u;return h=="object"&&u!=null||h=="function"}function c(u,h,f){return u.call.apply(u.bind,arguments)}function l(u,h,f){return l=c,l.apply(null,arguments)}function B(u,h){var f=Array.prototype.slice.call(arguments,1);return function(){var p=f.slice();return p.push.apply(p,arguments),u.apply(this,p)}}function d(u,h){function f(){}f.prototype=h.prototype,u.Z=h.prototype,u.prototype=new f,u.prototype.constructor=u,u.Ob=function(p,N,k){for(var Q=Array(arguments.length-2),fe=2;fe<arguments.length;fe++)Q[fe-2]=arguments[fe];return h.prototype[N].apply(p,Q)}}var C=typeof AsyncContext<"u"&&typeof AsyncContext.Snapshot=="function"?u=>u&&AsyncContext.Snapshot.wrap(u):u=>u;function g(u){const h=u.length;if(h>0){const f=Array(h);for(let p=0;p<h;p++)f[p]=u[p];return f}return[]}function m(u,h){for(let p=1;p<arguments.length;p++){const N=arguments[p];var f=typeof N;if(f=f!="object"?f:N?Array.isArray(N)?"array":f:"null",f=="array"||f=="object"&&typeof N.length=="number"){f=u.length||0;const k=N.length||0;u.length=f+k;for(let Q=0;Q<k;Q++)u[f+Q]=N[Q]}else u.push(N)}}class R{constructor(h,f){this.i=h,this.j=f,this.h=0,this.g=null}get(){let h;return this.h>0?(this.h--,h=this.g,this.g=h.next,h.next=null):h=this.i(),h}}function O(u){o.setTimeout(()=>{throw u},0)}function j(){var u=D;let h=null;return u.g&&(h=u.g,u.g=u.g.next,u.g||(u.h=null),h.next=null),h}class q{constructor(){this.h=this.g=null}add(h,f){const p=X.get();p.set(h,f),this.h?this.h.next=p:this.g=p,this.h=p}}var X=new R(()=>new oe,u=>u.reset());class oe{constructor(){this.next=this.g=this.h=null}set(h,f){this.h=h,this.g=f,this.next=null}reset(){this.next=this.g=this.h=null}}let ue,Be=!1,D=new q,E=()=>{const u=Promise.resolve(void 0);ue=()=>{u.then(y)}};function y(){for(var u;u=j();){try{u.h.call(u.g)}catch(f){O(f)}var h=X;h.j(u),h.h<100&&(h.h++,u.next=h.g,h.g=u)}Be=!1}function v(){this.u=this.u,this.C=this.C}v.prototype.u=!1,v.prototype.dispose=function(){this.u||(this.u=!0,this.N())},v.prototype[Symbol.dispose]=function(){this.dispose()},v.prototype.N=function(){if(this.C)for(;this.C.length;)this.C.shift()()};function A(u,h){this.type=u,this.g=this.target=h,this.defaultPrevented=!1}A.prototype.h=function(){this.defaultPrevented=!0};var S=(function(){if(!o.addEventListener||!Object.defineProperty)return!1;var u=!1,h=Object.defineProperty({},"passive",{get:function(){u=!0}});try{const f=()=>{};o.addEventListener("test",f,h),o.removeEventListener("test",f,h)}catch{}return u})();function w(u){return/^[\s\xa0]*$/.test(u)}function et(u,h){A.call(this,u?u.type:""),this.relatedTarget=this.g=this.target=null,this.button=this.screenY=this.screenX=this.clientY=this.clientX=0,this.key="",this.metaKey=this.shiftKey=this.altKey=this.ctrlKey=!1,this.state=null,this.pointerId=0,this.pointerType="",this.i=null,u&&this.init(u,h)}d(et,A),et.prototype.init=function(u,h){const f=this.type=u.type,p=u.changedTouches&&u.changedTouches.length?u.changedTouches[0]:null;this.target=u.target||u.srcElement,this.g=h,h=u.relatedTarget,h||(f=="mouseover"?h=u.fromElement:f=="mouseout"&&(h=u.toElement)),this.relatedTarget=h,p?(this.clientX=p.clientX!==void 0?p.clientX:p.pageX,this.clientY=p.clientY!==void 0?p.clientY:p.pageY,this.screenX=p.screenX||0,this.screenY=p.screenY||0):(this.clientX=u.clientX!==void 0?u.clientX:u.pageX,this.clientY=u.clientY!==void 0?u.clientY:u.pageY,this.screenX=u.screenX||0,this.screenY=u.screenY||0),this.button=u.button,this.key=u.key||"",this.ctrlKey=u.ctrlKey,this.altKey=u.altKey,this.shiftKey=u.shiftKey,this.metaKey=u.metaKey,this.pointerId=u.pointerId||0,this.pointerType=u.pointerType,this.state=u.state,this.i=u,u.defaultPrevented&&et.Z.h.call(this)},et.prototype.h=function(){et.Z.h.call(this);const u=this.i;u.preventDefault?u.preventDefault():u.returnValue=!1};var Yt="closure_listenable_"+(Math.random()*1e6|0),cy=0;function uy(u,h,f,p,N){this.listener=u,this.proxy=null,this.src=h,this.type=f,this.capture=!!p,this.ha=N,this.key=++cy,this.da=this.fa=!1}function ec(u){u.da=!0,u.listener=null,u.proxy=null,u.src=null,u.ha=null}function tc(u,h,f){for(const p in u)h.call(f,u[p],p,u)}function ly(u,h){for(const f in u)h.call(void 0,u[f],f,u)}function Pf(u){const h={};for(const f in u)h[f]=u[f];return h}const Sf="constructor hasOwnProperty isPrototypeOf propertyIsEnumerable toLocaleString toString valueOf".split(" ");function Nf(u,h){let f,p;for(let N=1;N<arguments.length;N++){p=arguments[N];for(f in p)u[f]=p[f];for(let k=0;k<Sf.length;k++)f=Sf[k],Object.prototype.hasOwnProperty.call(p,f)&&(u[f]=p[f])}}function nc(u){this.src=u,this.g={},this.h=0}nc.prototype.add=function(u,h,f,p,N){const k=u.toString();u=this.g[k],u||(u=this.g[k]=[],this.h++);const Q=Nl(u,h,p,N);return Q>-1?(h=u[Q],f||(h.fa=!1)):(h=new uy(h,this.src,k,!!p,N),h.fa=f,u.push(h)),h};function Sl(u,h){const f=h.type;if(f in u.g){var p=u.g[f],N=Array.prototype.indexOf.call(p,h,void 0),k;(k=N>=0)&&Array.prototype.splice.call(p,N,1),k&&(ec(h),u.g[f].length==0&&(delete u.g[f],u.h--))}}function Nl(u,h,f,p){for(let N=0;N<u.length;++N){const k=u[N];if(!k.da&&k.listener==h&&k.capture==!!f&&k.ha==p)return N}return-1}var Ol="closure_lm_"+(Math.random()*1e6|0),kl={};function Of(u,h,f,p,N){if(Array.isArray(h)){for(let k=0;k<h.length;k++)Of(u,h[k],f,p,N);return null}return f=Ff(f),u&&u[Yt]?u.J(h,f,a(p)?!!p.capture:!1,N):By(u,h,f,!1,p,N)}function By(u,h,f,p,N,k){if(!h)throw Error("Invalid event type");const Q=a(N)?!!N.capture:!!N;let fe=Fl(u);if(fe||(u[Ol]=fe=new nc(u)),f=fe.add(h,f,p,Q,k),f.proxy)return f;if(p=hy(),f.proxy=p,p.src=u,p.listener=f,u.addEventListener)S||(N=Q),N===void 0&&(N=!1),u.addEventListener(h.toString(),p,N);else if(u.attachEvent)u.attachEvent(xf(h.toString()),p);else if(u.addListener&&u.removeListener)u.addListener(p);else throw Error("addEventListener and attachEvent are unavailable.");return f}function hy(){function u(f){return h.call(u.src,u.listener,f)}const h=dy;return u}function kf(u,h,f,p,N){if(Array.isArray(h))for(var k=0;k<h.length;k++)kf(u,h[k],f,p,N);else p=a(p)?!!p.capture:!!p,f=Ff(f),u&&u[Yt]?(u=u.i,k=String(h).toString(),k in u.g&&(h=u.g[k],f=Nl(h,f,p,N),f>-1&&(ec(h[f]),Array.prototype.splice.call(h,f,1),h.length==0&&(delete u.g[k],u.h--)))):u&&(u=Fl(u))&&(h=u.g[h.toString()],u=-1,h&&(u=Nl(h,f,p,N)),(f=u>-1?h[u]:null)&&xl(f))}function xl(u){if(typeof u!="number"&&u&&!u.da){var h=u.src;if(h&&h[Yt])Sl(h.i,u);else{var f=u.type,p=u.proxy;h.removeEventListener?h.removeEventListener(f,p,u.capture):h.detachEvent?h.detachEvent(xf(f),p):h.addListener&&h.removeListener&&h.removeListener(p),(f=Fl(h))?(Sl(f,u),f.h==0&&(f.src=null,h[Ol]=null)):ec(u)}}}function xf(u){return u in kl?kl[u]:kl[u]="on"+u}function dy(u,h){if(u.da)u=!0;else{h=new et(h,this);const f=u.listener,p=u.ha||u.src;u.fa&&xl(u),u=f.call(p,h)}return u}function Fl(u){return u=u[Ol],u instanceof nc?u:null}var Ll="__closure_events_fn_"+(Math.random()*1e9>>>0);function Ff(u){return typeof u=="function"?u:(u[Ll]||(u[Ll]=function(h){return u.handleEvent(h)}),u[Ll])}function wt(){v.call(this),this.i=new nc(this),this.M=this,this.G=null}d(wt,v),wt.prototype[Yt]=!0,wt.prototype.removeEventListener=function(u,h,f,p){kf(this,u,h,f,p)};function vt(u,h){var f,p=u.G;if(p)for(f=[];p;p=p.G)f.push(p);if(u=u.M,p=h.type||h,typeof h=="string")h=new A(h,u);else if(h instanceof A)h.target=h.target||u;else{var N=h;h=new A(p,u),Nf(h,N)}N=!0;let k,Q;if(f)for(Q=f.length-1;Q>=0;Q--)k=h.g=f[Q],N=rc(k,p,!0,h)&&N;if(k=h.g=u,N=rc(k,p,!0,h)&&N,N=rc(k,p,!1,h)&&N,f)for(Q=0;Q<f.length;Q++)k=h.g=f[Q],N=rc(k,p,!1,h)&&N}wt.prototype.N=function(){if(wt.Z.N.call(this),this.i){var u=this.i;for(const h in u.g){const f=u.g[h];for(let p=0;p<f.length;p++)ec(f[p]);delete u.g[h],u.h--}}this.G=null},wt.prototype.J=function(u,h,f,p){return this.i.add(String(u),h,!1,f,p)},wt.prototype.K=function(u,h,f,p){return this.i.add(String(u),h,!0,f,p)};function rc(u,h,f,p){if(h=u.i.g[String(h)],!h)return!0;h=h.concat();let N=!0;for(let k=0;k<h.length;++k){const Q=h[k];if(Q&&!Q.da&&Q.capture==f){const fe=Q.listener,tt=Q.ha||Q.src;Q.fa&&Sl(u.i,Q),N=fe.call(tt,p)!==!1&&N}}return N&&!p.defaultPrevented}function fy(u,h){if(typeof u!="function")if(u&&typeof u.handleEvent=="function")u=l(u.handleEvent,u);else throw Error("Invalid listener argument");return Number(h)>2147483647?-1:o.setTimeout(u,h||0)}function Lf(u){u.g=fy(()=>{u.g=null,u.i&&(u.i=!1,Lf(u))},u.l);const h=u.h;u.h=null,u.m.apply(null,h)}class Cy extends v{constructor(h,f){super(),this.m=h,this.l=f,this.h=null,this.i=!1,this.g=null}j(h){this.h=arguments,this.g?this.i=!0:Lf(this)}N(){super.N(),this.g&&(o.clearTimeout(this.g),this.g=null,this.i=!1,this.h=null)}}function io(u){v.call(this),this.h=u,this.g={}}d(io,v);var Vf=[];function Mf(u){tc(u.g,function(h,f){this.g.hasOwnProperty(f)&&xl(h)},u),u.g={}}io.prototype.N=function(){io.Z.N.call(this),Mf(this)},io.prototype.handleEvent=function(){throw Error("EventHandler.handleEvent not implemented")};var Vl=o.JSON.stringify,py=o.JSON.parse,gy=class{stringify(u){return o.JSON.stringify(u,void 0)}parse(u){return o.JSON.parse(u,void 0)}};function Uf(){}function Gf(){}var oo={OPEN:"a",hb:"b",ERROR:"c",tb:"d"};function Ml(){A.call(this,"d")}d(Ml,A);function Ul(){A.call(this,"c")}d(Ul,A);var rs={},Hf=null;function sc(){return Hf=Hf||new wt}rs.Ia="serverreachability";function jf(u){A.call(this,rs.Ia,u)}d(jf,A);function ao(u){const h=sc();vt(h,new jf(h))}rs.STAT_EVENT="statevent";function qf(u,h){A.call(this,rs.STAT_EVENT,u),this.stat=h}d(qf,A);function Pt(u){const h=sc();vt(h,new qf(h,u))}rs.Ja="timingevent";function Kf(u,h){A.call(this,rs.Ja,u),this.size=h}d(Kf,A);function co(u,h){if(typeof u!="function")throw Error("Fn must not be null and must be a function");return o.setTimeout(function(){u()},h)}function uo(){this.g=!0}uo.prototype.ua=function(){this.g=!1};function my(u,h,f,p,N,k){u.info(function(){if(u.g)if(k){var Q="",fe=k.split("&");for(let Pe=0;Pe<fe.length;Pe++){var tt=fe[Pe].split("=");if(tt.length>1){const lt=tt[0];tt=tt[1];const _n=lt.split("_");Q=_n.length>=2&&_n[1]=="type"?Q+(lt+"="+tt+"&"):Q+(lt+"=redacted&")}}}else Q=null;else Q=k;return"XMLHTTP REQ ("+p+") [attempt "+N+"]: "+h+`
`+f+`
`+Q})}function Ey(u,h,f,p,N,k,Q){u.info(function(){return"XMLHTTP RESP ("+p+") [ attempt "+N+"]: "+h+`
`+f+`
`+k+" "+Q})}function Ws(u,h,f,p){u.info(function(){return"XMLHTTP TEXT ("+h+"): "+Iy(u,f)+(p?" "+p:"")})}function _y(u,h){u.info(function(){return"TIMEOUT: "+h})}uo.prototype.info=function(){};function Iy(u,h){if(!u.g)return h;if(!h)return null;try{const k=JSON.parse(h);if(k){for(u=0;u<k.length;u++)if(Array.isArray(k[u])){var f=k[u];if(!(f.length<2)){var p=f[1];if(Array.isArray(p)&&!(p.length<1)){var N=p[0];if(N!="noop"&&N!="stop"&&N!="close")for(let Q=1;Q<p.length;Q++)p[Q]=""}}}}return Vl(k)}catch{return h}}var ic={NO_ERROR:0,cb:1,qb:2,pb:3,kb:4,ob:5,rb:6,Ga:7,TIMEOUT:8,ub:9},Jf={ib:"complete",Fb:"success",ERROR:"error",Ga:"abort",xb:"ready",yb:"readystatechange",TIMEOUT:"timeout",sb:"incrementaldata",wb:"progress",lb:"downloadprogress",Nb:"uploadprogress"},zf;function Gl(){}d(Gl,Uf),Gl.prototype.g=function(){return new XMLHttpRequest},zf=new Gl;function lo(u){return encodeURIComponent(String(u))}function wy(u){var h=1;u=u.split(":");const f=[];for(;h>0&&u.length;)f.push(u.shift()),h--;return u.length&&f.push(u.join(":")),f}function lr(u,h,f,p){this.j=u,this.i=h,this.l=f,this.S=p||1,this.V=new io(this),this.H=45e3,this.J=null,this.o=!1,this.u=this.B=this.A=this.M=this.F=this.T=this.D=null,this.G=[],this.g=null,this.C=0,this.m=this.v=null,this.X=-1,this.K=!1,this.P=0,this.O=null,this.W=this.L=this.U=this.R=!1,this.h=new Wf}function Wf(){this.i=null,this.g="",this.h=!1}var $f={},Hl={};function jl(u,h,f){u.M=1,u.A=ac(En(h)),u.u=f,u.R=!0,Qf(u,null)}function Qf(u,h){u.F=Date.now(),oc(u),u.B=En(u.A);var f=u.B,p=u.S;Array.isArray(p)||(p=[String(p)]),uC(f.i,"t",p),u.C=0,f=u.j.L,u.h=new Wf,u.g=RC(u.j,f?h:null,!u.u),u.P>0&&(u.O=new Cy(l(u.Y,u,u.g),u.P)),h=u.V,f=u.g,p=u.ba;var N="readystatechange";Array.isArray(N)||(N&&(Vf[0]=N.toString()),N=Vf);for(let k=0;k<N.length;k++){const Q=Of(f,N[k],p||h.handleEvent,!1,h.h||h);if(!Q)break;h.g[Q.key]=Q}h=u.J?Pf(u.J):{},u.u?(u.v||(u.v="POST"),h["Content-Type"]="application/x-www-form-urlencoded",u.g.ea(u.B,u.v,u.u,h)):(u.v="GET",u.g.ea(u.B,u.v,null,h)),ao(),my(u.i,u.v,u.B,u.l,u.S,u.u)}lr.prototype.ba=function(u){u=u.target;const h=this.O;h&&dr(u)==3?h.j():this.Y(u)},lr.prototype.Y=function(u){try{if(u==this.g)e:{const fe=dr(this.g),tt=this.g.ya(),Pe=this.g.ca();if(!(fe<3)&&(fe!=3||this.g&&(this.h.h||this.g.la()||pC(this.g)))){this.K||fe!=4||tt==7||(tt==8||Pe<=0?ao(3):ao(2)),ql(this);var h=this.g.ca();this.X=h;var f=yy(this);if(this.o=h==200,Ey(this.i,this.v,this.B,this.l,this.S,fe,h),this.o){if(this.U&&!this.L){t:{if(this.g){var p,N=this.g;if((p=N.g?N.g.getResponseHeader("X-HTTP-Initial-Response"):null)&&!w(p)){var k=p;break t}}k=null}if(u=k)Ws(this.i,this.l,u,"Initial handshake response via X-HTTP-Initial-Response"),this.L=!0,Kl(this,u);else{this.o=!1,this.m=3,Pt(12),ss(this),Bo(this);break e}}if(this.R){u=!0;let lt;for(;!this.K&&this.C<f.length;)if(lt=Dy(this,f),lt==Hl){fe==4&&(this.m=4,Pt(14),u=!1),Ws(this.i,this.l,null,"[Incomplete Response]");break}else if(lt==$f){this.m=4,Pt(15),Ws(this.i,this.l,f,"[Invalid Chunk]"),u=!1;break}else Ws(this.i,this.l,lt,null),Kl(this,lt);if(Yf(this)&&this.C!=0&&(this.h.g=this.h.g.slice(this.C),this.C=0),fe!=4||f.length!=0||this.h.h||(this.m=1,Pt(16),u=!1),this.o=this.o&&u,!u)Ws(this.i,this.l,f,"[Invalid Chunked Response]"),ss(this),Bo(this);else if(f.length>0&&!this.W){this.W=!0;var Q=this.j;Q.g==this&&Q.aa&&!Q.P&&(Q.j.info("Great, no buffering proxy detected. Bytes received: "+f.length),Zl(Q),Q.P=!0,Pt(11))}}else Ws(this.i,this.l,f,null),Kl(this,f);fe==4&&ss(this),this.o&&!this.K&&(fe==4?yC(this.j,this):(this.o=!1,oc(this)))}else Vy(this.g),h==400&&f.indexOf("Unknown SID")>0?(this.m=3,Pt(12)):(this.m=0,Pt(13)),ss(this),Bo(this)}}}catch{}finally{}};function yy(u){if(!Yf(u))return u.g.la();const h=pC(u.g);if(h==="")return"";let f="";const p=h.length,N=dr(u.g)==4;if(!u.h.i){if(typeof TextDecoder>"u")return ss(u),Bo(u),"";u.h.i=new o.TextDecoder}for(let k=0;k<p;k++)u.h.h=!0,f+=u.h.i.decode(h[k],{stream:!(N&&k==p-1)});return h.length=0,u.h.g+=f,u.C=0,u.h.g}function Yf(u){return u.g?u.v=="GET"&&u.M!=2&&u.j.Aa:!1}function Dy(u,h){var f=u.C,p=h.indexOf(`
`,f);return p==-1?Hl:(f=Number(h.substring(f,p)),isNaN(f)?$f:(p+=1,p+f>h.length?Hl:(h=h.slice(p,p+f),u.C=p+f,h)))}lr.prototype.cancel=function(){this.K=!0,ss(this)};function oc(u){u.T=Date.now()+u.H,Xf(u,u.H)}function Xf(u,h){if(u.D!=null)throw Error("WatchDog timer not null");u.D=co(l(u.aa,u),h)}function ql(u){u.D&&(o.clearTimeout(u.D),u.D=null)}lr.prototype.aa=function(){this.D=null;const u=Date.now();u-this.T>=0?(_y(this.i,this.B),this.M!=2&&(ao(),Pt(17)),ss(this),this.m=2,Bo(this)):Xf(this,this.T-u)};function Bo(u){u.j.I==0||u.K||yC(u.j,u)}function ss(u){ql(u);var h=u.O;h&&typeof h.dispose=="function"&&h.dispose(),u.O=null,Mf(u.V),u.g&&(h=u.g,u.g=null,h.abort(),h.dispose())}function Kl(u,h){try{var f=u.j;if(f.I!=0&&(f.g==u||Jl(f.h,u))){if(!u.L&&Jl(f.h,u)&&f.I==3){try{var p=f.Ba.g.parse(h)}catch{p=null}if(Array.isArray(p)&&p.length==3){var N=p;if(N[0]==0){e:if(!f.v){if(f.g)if(f.g.F+3e3<u.F)hc(f),lc(f);else break e;Xl(f),Pt(18)}}else f.xa=N[1],0<f.xa-f.K&&N[2]<37500&&f.F&&f.A==0&&!f.C&&(f.C=co(l(f.Va,f),6e3));tC(f.h)<=1&&f.ta&&(f.ta=void 0)}else os(f,11)}else if((u.L||f.g==u)&&hc(f),!w(h))for(N=f.Ba.g.parse(h),h=0;h<N.length;h++){let Pe=N[h];const lt=Pe[0];if(!(lt<=f.K))if(f.K=lt,Pe=Pe[1],f.I==2)if(Pe[0]=="c"){f.M=Pe[1],f.ba=Pe[2];const _n=Pe[3];_n!=null&&(f.ka=_n,f.j.info("VER="+f.ka));const as=Pe[4];as!=null&&(f.za=as,f.j.info("SVER="+f.za));const fr=Pe[5];fr!=null&&typeof fr=="number"&&fr>0&&(p=1.5*fr,f.O=p,f.j.info("backChannelRequestTimeoutMs_="+p)),p=f;const Cr=u.g;if(Cr){const fc=Cr.g?Cr.g.getResponseHeader("X-Client-Wire-Protocol"):null;if(fc){var k=p.h;k.g||fc.indexOf("spdy")==-1&&fc.indexOf("quic")==-1&&fc.indexOf("h2")==-1||(k.j=k.l,k.g=new Set,k.h&&(zl(k,k.h),k.h=null))}if(p.G){const eB=Cr.g?Cr.g.getResponseHeader("X-HTTP-Session-Id"):null;eB&&(p.wa=eB,xe(p.J,p.G,eB))}}f.I=3,f.l&&f.l.ra(),f.aa&&(f.T=Date.now()-u.F,f.j.info("Handshake RTT: "+f.T+"ms")),p=f;var Q=u;if(p.na=AC(p,p.L?p.ba:null,p.W),Q.L){nC(p.h,Q);var fe=Q,tt=p.O;tt&&(fe.H=tt),fe.D&&(ql(fe),oc(fe)),p.g=Q}else IC(p);f.i.length>0&&Bc(f)}else Pe[0]!="stop"&&Pe[0]!="close"||os(f,7);else f.I==3&&(Pe[0]=="stop"||Pe[0]=="close"?Pe[0]=="stop"?os(f,7):Yl(f):Pe[0]!="noop"&&f.l&&f.l.qa(Pe),f.A=0)}}ao(4)}catch{}}var Ty=class{constructor(u,h){this.g=u,this.map=h}};function Zf(u){this.l=u||10,o.PerformanceNavigationTiming?(u=o.performance.getEntriesByType("navigation"),u=u.length>0&&(u[0].nextHopProtocol=="hq"||u[0].nextHopProtocol=="h2")):u=!!(o.chrome&&o.chrome.loadTimes&&o.chrome.loadTimes()&&o.chrome.loadTimes().wasFetchedViaSpdy),this.j=u?this.l:1,this.g=null,this.j>1&&(this.g=new Set),this.h=null,this.i=[]}function eC(u){return u.h?!0:u.g?u.g.size>=u.j:!1}function tC(u){return u.h?1:u.g?u.g.size:0}function Jl(u,h){return u.h?u.h==h:u.g?u.g.has(h):!1}function zl(u,h){u.g?u.g.add(h):u.h=h}function nC(u,h){u.h&&u.h==h?u.h=null:u.g&&u.g.has(h)&&u.g.delete(h)}Zf.prototype.cancel=function(){if(this.i=rC(this),this.h)this.h.cancel(),this.h=null;else if(this.g&&this.g.size!==0){for(const u of this.g.values())u.cancel();this.g.clear()}};function rC(u){if(u.h!=null)return u.i.concat(u.h.G);if(u.g!=null&&u.g.size!==0){let h=u.i;for(const f of u.g.values())h=h.concat(f.G);return h}return g(u.i)}var sC=RegExp("^(?:([^:/?#.]+):)?(?://(?:([^\\\\/?#]*)@)?([^\\\\/?#]*?)(?::([0-9]+))?(?=[\\\\/?#]|$))?([^?#]+)?(?:\\?([^#]*))?(?:#([\\s\\S]*))?$");function Ay(u,h){if(u){u=u.split("&");for(let f=0;f<u.length;f++){const p=u[f].indexOf("=");let N,k=null;p>=0?(N=u[f].substring(0,p),k=u[f].substring(p+1)):N=u[f],h(N,k?decodeURIComponent(k.replace(/\+/g," ")):"")}}}function Br(u){this.g=this.o=this.j="",this.u=null,this.m=this.h="",this.l=!1;let h;u instanceof Br?(this.l=u.l,ho(this,u.j),this.o=u.o,this.g=u.g,fo(this,u.u),this.h=u.h,Wl(this,lC(u.i)),this.m=u.m):u&&(h=String(u).match(sC))?(this.l=!1,ho(this,h[1]||"",!0),this.o=Co(h[2]||""),this.g=Co(h[3]||"",!0),fo(this,h[4]),this.h=Co(h[5]||"",!0),Wl(this,h[6]||"",!0),this.m=Co(h[7]||"")):(this.l=!1,this.i=new go(null,this.l))}Br.prototype.toString=function(){const u=[];var h=this.j;h&&u.push(po(h,iC,!0),":");var f=this.g;return(f||h=="file")&&(u.push("//"),(h=this.o)&&u.push(po(h,iC,!0),"@"),u.push(lo(f).replace(/%25([0-9a-fA-F]{2})/g,"%$1")),f=this.u,f!=null&&u.push(":",String(f))),(f=this.h)&&(this.g&&f.charAt(0)!="/"&&u.push("/"),u.push(po(f,f.charAt(0)=="/"?vy:by,!0))),(f=this.i.toString())&&u.push("?",f),(f=this.m)&&u.push("#",po(f,Sy)),u.join("")},Br.prototype.resolve=function(u){const h=En(this);let f=!!u.j;f?ho(h,u.j):f=!!u.o,f?h.o=u.o:f=!!u.g,f?h.g=u.g:f=u.u!=null;var p=u.h;if(f)fo(h,u.u);else if(f=!!u.h){if(p.charAt(0)!="/")if(this.g&&!this.h)p="/"+p;else{var N=h.h.lastIndexOf("/");N!=-1&&(p=h.h.slice(0,N+1)+p)}if(N=p,N==".."||N==".")p="";else if(N.indexOf("./")!=-1||N.indexOf("/.")!=-1){p=N.lastIndexOf("/",0)==0,N=N.split("/");const k=[];for(let Q=0;Q<N.length;){const fe=N[Q++];fe=="."?p&&Q==N.length&&k.push(""):fe==".."?((k.length>1||k.length==1&&k[0]!="")&&k.pop(),p&&Q==N.length&&k.push("")):(k.push(fe),p=!0)}p=k.join("/")}else p=N}return f?h.h=p:f=u.i.toString()!=="",f?Wl(h,lC(u.i)):f=!!u.m,f&&(h.m=u.m),h};function En(u){return new Br(u)}function ho(u,h,f){u.j=f?Co(h,!0):h,u.j&&(u.j=u.j.replace(/:$/,""))}function fo(u,h){if(h){if(h=Number(h),isNaN(h)||h<0)throw Error("Bad port number "+h);u.u=h}else u.u=null}function Wl(u,h,f){h instanceof go?(u.i=h,Ny(u.i,u.l)):(f||(h=po(h,Py)),u.i=new go(h,u.l))}function xe(u,h,f){u.i.set(h,f)}function ac(u){return xe(u,"zx",Math.floor(Math.random()*2147483648).toString(36)+Math.abs(Math.floor(Math.random()*2147483648)^Date.now()).toString(36)),u}function Co(u,h){return u?h?decodeURI(u.replace(/%25/g,"%2525")):decodeURIComponent(u):""}function po(u,h,f){return typeof u=="string"?(u=encodeURI(u).replace(h,Ry),f&&(u=u.replace(/%25([0-9a-fA-F]{2})/g,"%$1")),u):null}function Ry(u){return u=u.charCodeAt(0),"%"+(u>>4&15).toString(16)+(u&15).toString(16)}var iC=/[#\/\?@]/g,by=/[#\?:]/g,vy=/[#\?]/g,Py=/[#\?@]/g,Sy=/#/g;function go(u,h){this.h=this.g=null,this.i=u||null,this.j=!!h}function is(u){u.g||(u.g=new Map,u.h=0,u.i&&Ay(u.i,function(h,f){u.add(decodeURIComponent(h.replace(/\+/g," ")),f)}))}r=go.prototype,r.add=function(u,h){is(this),this.i=null,u=$s(this,u);let f=this.g.get(u);return f||this.g.set(u,f=[]),f.push(h),this.h+=1,this};function oC(u,h){is(u),h=$s(u,h),u.g.has(h)&&(u.i=null,u.h-=u.g.get(h).length,u.g.delete(h))}function aC(u,h){return is(u),h=$s(u,h),u.g.has(h)}r.forEach=function(u,h){is(this),this.g.forEach(function(f,p){f.forEach(function(N){u.call(h,N,p,this)},this)},this)};function cC(u,h){is(u);let f=[];if(typeof h=="string")aC(u,h)&&(f=f.concat(u.g.get($s(u,h))));else for(u=Array.from(u.g.values()),h=0;h<u.length;h++)f=f.concat(u[h]);return f}r.set=function(u,h){return is(this),this.i=null,u=$s(this,u),aC(this,u)&&(this.h-=this.g.get(u).length),this.g.set(u,[h]),this.h+=1,this},r.get=function(u,h){return u?(u=cC(this,u),u.length>0?String(u[0]):h):h};function uC(u,h,f){oC(u,h),f.length>0&&(u.i=null,u.g.set($s(u,h),g(f)),u.h+=f.length)}r.toString=function(){if(this.i)return this.i;if(!this.g)return"";const u=[],h=Array.from(this.g.keys());for(let p=0;p<h.length;p++){var f=h[p];const N=lo(f);f=cC(this,f);for(let k=0;k<f.length;k++){let Q=N;f[k]!==""&&(Q+="="+lo(f[k])),u.push(Q)}}return this.i=u.join("&")};function lC(u){const h=new go;return h.i=u.i,u.g&&(h.g=new Map(u.g),h.h=u.h),h}function $s(u,h){return h=String(h),u.j&&(h=h.toLowerCase()),h}function Ny(u,h){h&&!u.j&&(is(u),u.i=null,u.g.forEach(function(f,p){const N=p.toLowerCase();p!=N&&(oC(this,p),uC(this,N,f))},u)),u.j=h}function Oy(u,h){const f=new uo;if(o.Image){const p=new Image;p.onload=B(hr,f,"TestLoadImage: loaded",!0,h,p),p.onerror=B(hr,f,"TestLoadImage: error",!1,h,p),p.onabort=B(hr,f,"TestLoadImage: abort",!1,h,p),p.ontimeout=B(hr,f,"TestLoadImage: timeout",!1,h,p),o.setTimeout(function(){p.ontimeout&&p.ontimeout()},1e4),p.src=u}else h(!1)}function ky(u,h){const f=new uo,p=new AbortController,N=setTimeout(()=>{p.abort(),hr(f,"TestPingServer: timeout",!1,h)},1e4);fetch(u,{signal:p.signal}).then(k=>{clearTimeout(N),k.ok?hr(f,"TestPingServer: ok",!0,h):hr(f,"TestPingServer: server error",!1,h)}).catch(()=>{clearTimeout(N),hr(f,"TestPingServer: error",!1,h)})}function hr(u,h,f,p,N){try{N&&(N.onload=null,N.onerror=null,N.onabort=null,N.ontimeout=null),p(f)}catch{}}function xy(){this.g=new gy}function $l(u){this.i=u.Sb||null,this.h=u.ab||!1}d($l,Uf),$l.prototype.g=function(){return new cc(this.i,this.h)};function cc(u,h){wt.call(this),this.H=u,this.o=h,this.m=void 0,this.status=this.readyState=0,this.responseType=this.responseText=this.response=this.statusText="",this.onreadystatechange=null,this.A=new Headers,this.h=null,this.F="GET",this.D="",this.g=!1,this.B=this.j=this.l=null,this.v=new AbortController}d(cc,wt),r=cc.prototype,r.open=function(u,h){if(this.readyState!=0)throw this.abort(),Error("Error reopening a connection");this.F=u,this.D=h,this.readyState=1,Eo(this)},r.send=function(u){if(this.readyState!=1)throw this.abort(),Error("need to call open() first. ");if(this.v.signal.aborted)throw this.abort(),Error("Request was aborted.");this.g=!0;const h={headers:this.A,method:this.F,credentials:this.m,cache:void 0,signal:this.v.signal};u&&(h.body=u),(this.H||o).fetch(new Request(this.D,h)).then(this.Pa.bind(this),this.ga.bind(this))},r.abort=function(){this.response=this.responseText="",this.A=new Headers,this.status=0,this.v.abort(),this.j&&this.j.cancel("Request was aborted.").catch(()=>{}),this.readyState>=1&&this.g&&this.readyState!=4&&(this.g=!1,mo(this)),this.readyState=0},r.Pa=function(u){if(this.g&&(this.l=u,this.h||(this.status=this.l.status,this.statusText=this.l.statusText,this.h=u.headers,this.readyState=2,Eo(this)),this.g&&(this.readyState=3,Eo(this),this.g)))if(this.responseType==="arraybuffer")u.arrayBuffer().then(this.Na.bind(this),this.ga.bind(this));else if(typeof o.ReadableStream<"u"&&"body"in u){if(this.j=u.body.getReader(),this.o){if(this.responseType)throw Error('responseType must be empty for "streamBinaryChunks" mode responses.');this.response=[]}else this.response=this.responseText="",this.B=new TextDecoder;BC(this)}else u.text().then(this.Oa.bind(this),this.ga.bind(this))};function BC(u){u.j.read().then(u.Ma.bind(u)).catch(u.ga.bind(u))}r.Ma=function(u){if(this.g){if(this.o&&u.value)this.response.push(u.value);else if(!this.o){var h=u.value?u.value:new Uint8Array(0);(h=this.B.decode(h,{stream:!u.done}))&&(this.response=this.responseText+=h)}u.done?mo(this):Eo(this),this.readyState==3&&BC(this)}},r.Oa=function(u){this.g&&(this.response=this.responseText=u,mo(this))},r.Na=function(u){this.g&&(this.response=u,mo(this))},r.ga=function(){this.g&&mo(this)};function mo(u){u.readyState=4,u.l=null,u.j=null,u.B=null,Eo(u)}r.setRequestHeader=function(u,h){this.A.append(u,h)},r.getResponseHeader=function(u){return this.h&&this.h.get(u.toLowerCase())||""},r.getAllResponseHeaders=function(){if(!this.h)return"";const u=[],h=this.h.entries();for(var f=h.next();!f.done;)f=f.value,u.push(f[0]+": "+f[1]),f=h.next();return u.join(`\r
`)};function Eo(u){u.onreadystatechange&&u.onreadystatechange.call(u)}Object.defineProperty(cc.prototype,"withCredentials",{get:function(){return this.m==="include"},set:function(u){this.m=u?"include":"same-origin"}});function hC(u){let h="";return tc(u,function(f,p){h+=p,h+=":",h+=f,h+=`\r
`}),h}function Ql(u,h,f){e:{for(p in f){var p=!1;break e}p=!0}p||(f=hC(f),typeof u=="string"?f!=null&&lo(f):xe(u,h,f))}function Ue(u){wt.call(this),this.headers=new Map,this.L=u||null,this.h=!1,this.g=null,this.D="",this.o=0,this.l="",this.j=this.B=this.v=this.A=!1,this.m=null,this.F="",this.H=!1}d(Ue,wt);var Fy=/^https?$/i,Ly=["POST","PUT"];r=Ue.prototype,r.Fa=function(u){this.H=u},r.ea=function(u,h,f,p){if(this.g)throw Error("[goog.net.XhrIo] Object is active with another request="+this.D+"; newUri="+u);h=h?h.toUpperCase():"GET",this.D=u,this.l="",this.o=0,this.A=!1,this.h=!0,this.g=this.L?this.L.g():zf.g(),this.g.onreadystatechange=C(l(this.Ca,this));try{this.B=!0,this.g.open(h,String(u),!0),this.B=!1}catch(k){dC(this,k);return}if(u=f||"",f=new Map(this.headers),p)if(Object.getPrototypeOf(p)===Object.prototype)for(var N in p)f.set(N,p[N]);else if(typeof p.keys=="function"&&typeof p.get=="function")for(const k of p.keys())f.set(k,p.get(k));else throw Error("Unknown input type for opt_headers: "+String(p));p=Array.from(f.keys()).find(k=>k.toLowerCase()=="content-type"),N=o.FormData&&u instanceof o.FormData,!(Array.prototype.indexOf.call(Ly,h,void 0)>=0)||p||N||f.set("Content-Type","application/x-www-form-urlencoded;charset=utf-8");for(const[k,Q]of f)this.g.setRequestHeader(k,Q);this.F&&(this.g.responseType=this.F),"withCredentials"in this.g&&this.g.withCredentials!==this.H&&(this.g.withCredentials=this.H);try{this.m&&(clearTimeout(this.m),this.m=null),this.v=!0,this.g.send(u),this.v=!1}catch(k){dC(this,k)}};function dC(u,h){u.h=!1,u.g&&(u.j=!0,u.g.abort(),u.j=!1),u.l=h,u.o=5,fC(u),uc(u)}function fC(u){u.A||(u.A=!0,vt(u,"complete"),vt(u,"error"))}r.abort=function(u){this.g&&this.h&&(this.h=!1,this.j=!0,this.g.abort(),this.j=!1,this.o=u||7,vt(this,"complete"),vt(this,"abort"),uc(this))},r.N=function(){this.g&&(this.h&&(this.h=!1,this.j=!0,this.g.abort(),this.j=!1),uc(this,!0)),Ue.Z.N.call(this)},r.Ca=function(){this.u||(this.B||this.v||this.j?CC(this):this.Xa())},r.Xa=function(){CC(this)};function CC(u){if(u.h&&typeof i<"u"){if(u.v&&dr(u)==4)setTimeout(u.Ca.bind(u),0);else if(vt(u,"readystatechange"),dr(u)==4){u.h=!1;try{const k=u.ca();e:switch(k){case 200:case 201:case 202:case 204:case 206:case 304:case 1223:var h=!0;break e;default:h=!1}var f;if(!(f=h)){var p;if(p=k===0){let Q=String(u.D).match(sC)[1]||null;!Q&&o.self&&o.self.location&&(Q=o.self.location.protocol.slice(0,-1)),p=!Fy.test(Q?Q.toLowerCase():"")}f=p}if(f)vt(u,"complete"),vt(u,"success");else{u.o=6;try{var N=dr(u)>2?u.g.statusText:""}catch{N=""}u.l=N+" ["+u.ca()+"]",fC(u)}}finally{uc(u)}}}}function uc(u,h){if(u.g){u.m&&(clearTimeout(u.m),u.m=null);const f=u.g;u.g=null,h||vt(u,"ready");try{f.onreadystatechange=null}catch{}}}r.isActive=function(){return!!this.g};function dr(u){return u.g?u.g.readyState:0}r.ca=function(){try{return dr(this)>2?this.g.status:-1}catch{return-1}},r.la=function(){try{return this.g?this.g.responseText:""}catch{return""}},r.La=function(u){if(this.g){var h=this.g.responseText;return u&&h.indexOf(u)==0&&(h=h.substring(u.length)),py(h)}};function pC(u){try{if(!u.g)return null;if("response"in u.g)return u.g.response;switch(u.F){case"":case"text":return u.g.responseText;case"arraybuffer":if("mozResponseArrayBuffer"in u.g)return u.g.mozResponseArrayBuffer}return null}catch{return null}}function Vy(u){const h={};u=(u.g&&dr(u)>=2&&u.g.getAllResponseHeaders()||"").split(`\r
`);for(let p=0;p<u.length;p++){if(w(u[p]))continue;var f=wy(u[p]);const N=f[0];if(f=f[1],typeof f!="string")continue;f=f.trim();const k=h[N]||[];h[N]=k,k.push(f)}ly(h,function(p){return p.join(", ")})}r.ya=function(){return this.o},r.Ha=function(){return typeof this.l=="string"?this.l:String(this.l)};function _o(u,h,f){return f&&f.internalChannelParams&&f.internalChannelParams[u]||h}function gC(u){this.za=0,this.i=[],this.j=new uo,this.ba=this.na=this.J=this.W=this.g=this.wa=this.G=this.H=this.u=this.U=this.o=null,this.Ya=this.V=0,this.Sa=_o("failFast",!1,u),this.F=this.C=this.v=this.m=this.l=null,this.X=!0,this.xa=this.K=-1,this.Y=this.A=this.D=0,this.Qa=_o("baseRetryDelayMs",5e3,u),this.Za=_o("retryDelaySeedMs",1e4,u),this.Ta=_o("forwardChannelMaxRetries",2,u),this.va=_o("forwardChannelRequestTimeoutMs",2e4,u),this.ma=u&&u.xmlHttpFactory||void 0,this.Ua=u&&u.Rb||void 0,this.Aa=u&&u.useFetchStreams||!1,this.O=void 0,this.L=u&&u.supportsCrossDomainXhr||!1,this.M="",this.h=new Zf(u&&u.concurrentRequestLimit),this.Ba=new xy,this.S=u&&u.fastHandshake||!1,this.R=u&&u.encodeInitMessageHeaders||!1,this.S&&this.R&&(this.R=!1),this.Ra=u&&u.Pb||!1,u&&u.ua&&this.j.ua(),u&&u.forceLongPolling&&(this.X=!1),this.aa=!this.S&&this.X&&u&&u.detectBufferingProxy||!1,this.ia=void 0,u&&u.longPollingTimeout&&u.longPollingTimeout>0&&(this.ia=u.longPollingTimeout),this.ta=void 0,this.T=0,this.P=!1,this.ja=this.B=null}r=gC.prototype,r.ka=8,r.I=1,r.connect=function(u,h,f,p){Pt(0),this.W=u,this.H=h||{},f&&p!==void 0&&(this.H.OSID=f,this.H.OAID=p),this.F=this.X,this.J=AC(this,null,this.W),Bc(this)};function Yl(u){if(mC(u),u.I==3){var h=u.V++,f=En(u.J);if(xe(f,"SID",u.M),xe(f,"RID",h),xe(f,"TYPE","terminate"),Io(u,f),h=new lr(u,u.j,h),h.M=2,h.A=ac(En(f)),f=!1,o.navigator&&o.navigator.sendBeacon)try{f=o.navigator.sendBeacon(h.A.toString(),"")}catch{}!f&&o.Image&&(new Image().src=h.A,f=!0),f||(h.g=RC(h.j,null),h.g.ea(h.A)),h.F=Date.now(),oc(h)}TC(u)}function lc(u){u.g&&(Zl(u),u.g.cancel(),u.g=null)}function mC(u){lc(u),u.v&&(o.clearTimeout(u.v),u.v=null),hc(u),u.h.cancel(),u.m&&(typeof u.m=="number"&&o.clearTimeout(u.m),u.m=null)}function Bc(u){if(!eC(u.h)&&!u.m){u.m=!0;var h=u.Ea;ue||E(),Be||(ue(),Be=!0),D.add(h,u),u.D=0}}function My(u,h){return tC(u.h)>=u.h.j-(u.m?1:0)?!1:u.m?(u.i=h.G.concat(u.i),!0):u.I==1||u.I==2||u.D>=(u.Sa?0:u.Ta)?!1:(u.m=co(l(u.Ea,u,h),DC(u,u.D)),u.D++,!0)}r.Ea=function(u){if(this.m)if(this.m=null,this.I==1){if(!u){this.V=Math.floor(Math.random()*1e5),u=this.V++;const N=new lr(this,this.j,u);let k=this.o;if(this.U&&(k?(k=Pf(k),Nf(k,this.U)):k=this.U),this.u!==null||this.R||(N.J=k,k=null),this.S)e:{for(var h=0,f=0;f<this.i.length;f++){t:{var p=this.i[f];if("__data__"in p.map&&(p=p.map.__data__,typeof p=="string")){p=p.length;break t}p=void 0}if(p===void 0)break;if(h+=p,h>4096){h=f;break e}if(h===4096||f===this.i.length-1){h=f+1;break e}}h=1e3}else h=1e3;h=_C(this,N,h),f=En(this.J),xe(f,"RID",u),xe(f,"CVER",22),this.G&&xe(f,"X-HTTP-Session-Id",this.G),Io(this,f),k&&(this.R?h="headers="+lo(hC(k))+"&"+h:this.u&&Ql(f,this.u,k)),zl(this.h,N),this.Ra&&xe(f,"TYPE","init"),this.S?(xe(f,"$req",h),xe(f,"SID","null"),N.U=!0,jl(N,f,null)):jl(N,f,h),this.I=2}}else this.I==3&&(u?EC(this,u):this.i.length==0||eC(this.h)||EC(this))};function EC(u,h){var f;h?f=h.l:f=u.V++;const p=En(u.J);xe(p,"SID",u.M),xe(p,"RID",f),xe(p,"AID",u.K),Io(u,p),u.u&&u.o&&Ql(p,u.u,u.o),f=new lr(u,u.j,f,u.D+1),u.u===null&&(f.J=u.o),h&&(u.i=h.G.concat(u.i)),h=_C(u,f,1e3),f.H=Math.round(u.va*.5)+Math.round(u.va*.5*Math.random()),zl(u.h,f),jl(f,p,h)}function Io(u,h){u.H&&tc(u.H,function(f,p){xe(h,p,f)}),u.l&&tc({},function(f,p){xe(h,p,f)})}function _C(u,h,f){f=Math.min(u.i.length,f);const p=u.l?l(u.l.Ka,u.l,u):null;e:{var N=u.i;let fe=-1;for(;;){const tt=["count="+f];fe==-1?f>0?(fe=N[0].g,tt.push("ofs="+fe)):fe=0:tt.push("ofs="+fe);let Pe=!0;for(let lt=0;lt<f;lt++){var k=N[lt].g;const _n=N[lt].map;if(k-=fe,k<0)fe=Math.max(0,N[lt].g-100),Pe=!1;else try{k="req"+k+"_"||"";try{var Q=_n instanceof Map?_n:Object.entries(_n);for(const[as,fr]of Q){let Cr=fr;a(fr)&&(Cr=Vl(fr)),tt.push(k+as+"="+encodeURIComponent(Cr))}}catch(as){throw tt.push(k+"type="+encodeURIComponent("_badmap")),as}}catch{p&&p(_n)}}if(Pe){Q=tt.join("&");break e}}Q=void 0}return u=u.i.splice(0,f),h.G=u,Q}function IC(u){if(!u.g&&!u.v){u.Y=1;var h=u.Da;ue||E(),Be||(ue(),Be=!0),D.add(h,u),u.A=0}}function Xl(u){return u.g||u.v||u.A>=3?!1:(u.Y++,u.v=co(l(u.Da,u),DC(u,u.A)),u.A++,!0)}r.Da=function(){if(this.v=null,wC(this),this.aa&&!(this.P||this.g==null||this.T<=0)){var u=4*this.T;this.j.info("BP detection timer enabled: "+u),this.B=co(l(this.Wa,this),u)}},r.Wa=function(){this.B&&(this.B=null,this.j.info("BP detection timeout reached."),this.j.info("Buffering proxy detected and switch to long-polling!"),this.F=!1,this.P=!0,Pt(10),lc(this),wC(this))};function Zl(u){u.B!=null&&(o.clearTimeout(u.B),u.B=null)}function wC(u){u.g=new lr(u,u.j,"rpc",u.Y),u.u===null&&(u.g.J=u.o),u.g.P=0;var h=En(u.na);xe(h,"RID","rpc"),xe(h,"SID",u.M),xe(h,"AID",u.K),xe(h,"CI",u.F?"0":"1"),!u.F&&u.ia&&xe(h,"TO",u.ia),xe(h,"TYPE","xmlhttp"),Io(u,h),u.u&&u.o&&Ql(h,u.u,u.o),u.O&&(u.g.H=u.O);var f=u.g;u=u.ba,f.M=1,f.A=ac(En(h)),f.u=null,f.R=!0,Qf(f,u)}r.Va=function(){this.C!=null&&(this.C=null,lc(this),Xl(this),Pt(19))};function hc(u){u.C!=null&&(o.clearTimeout(u.C),u.C=null)}function yC(u,h){var f=null;if(u.g==h){hc(u),Zl(u),u.g=null;var p=2}else if(Jl(u.h,h))f=h.G,nC(u.h,h),p=1;else return;if(u.I!=0){if(h.o)if(p==1){f=h.u?h.u.length:0,h=Date.now()-h.F;var N=u.D;p=sc(),vt(p,new Kf(p,f)),Bc(u)}else IC(u);else if(N=h.m,N==3||N==0&&h.X>0||!(p==1&&My(u,h)||p==2&&Xl(u)))switch(f&&f.length>0&&(h=u.h,h.i=h.i.concat(f)),N){case 1:os(u,5);break;case 4:os(u,10);break;case 3:os(u,6);break;default:os(u,2)}}}function DC(u,h){let f=u.Qa+Math.floor(Math.random()*u.Za);return u.isActive()||(f*=2),f*h}function os(u,h){if(u.j.info("Error code "+h),h==2){var f=l(u.bb,u),p=u.Ua;const N=!p;p=new Br(p||"//www.google.com/images/cleardot.gif"),o.location&&o.location.protocol=="http"||ho(p,"https"),ac(p),N?Oy(p.toString(),f):ky(p.toString(),f)}else Pt(2);u.I=0,u.l&&u.l.pa(h),TC(u),mC(u)}r.bb=function(u){u?(this.j.info("Successfully pinged google.com"),Pt(2)):(this.j.info("Failed to ping google.com"),Pt(1))};function TC(u){if(u.I=0,u.ja=[],u.l){const h=rC(u.h);(h.length!=0||u.i.length!=0)&&(m(u.ja,h),m(u.ja,u.i),u.h.i.length=0,g(u.i),u.i.length=0),u.l.oa()}}function AC(u,h,f){var p=f instanceof Br?En(f):new Br(f);if(p.g!="")h&&(p.g=h+"."+p.g),fo(p,p.u);else{var N=o.location;p=N.protocol,h=h?h+"."+N.hostname:N.hostname,N=+N.port;const k=new Br(null);p&&ho(k,p),h&&(k.g=h),N&&fo(k,N),f&&(k.h=f),p=k}return f=u.G,h=u.wa,f&&h&&xe(p,f,h),xe(p,"VER",u.ka),Io(u,p),p}function RC(u,h,f){if(h&&!u.L)throw Error("Can't create secondary domain capable XhrIo object.");return h=u.Aa&&!u.ma?new Ue(new $l({ab:f})):new Ue(u.ma),h.Fa(u.L),h}r.isActive=function(){return!!this.l&&this.l.isActive(this)};function bC(){}r=bC.prototype,r.ra=function(){},r.qa=function(){},r.pa=function(){},r.oa=function(){},r.isActive=function(){return!0},r.Ka=function(){};function dc(){}dc.prototype.g=function(u,h){return new Gt(u,h)};function Gt(u,h){wt.call(this),this.g=new gC(h),this.l=u,this.h=h&&h.messageUrlParams||null,u=h&&h.messageHeaders||null,h&&h.clientProtocolHeaderRequired&&(u?u["X-Client-Protocol"]="webchannel":u={"X-Client-Protocol":"webchannel"}),this.g.o=u,u=h&&h.initMessageHeaders||null,h&&h.messageContentType&&(u?u["X-WebChannel-Content-Type"]=h.messageContentType:u={"X-WebChannel-Content-Type":h.messageContentType}),h&&h.sa&&(u?u["X-WebChannel-Client-Profile"]=h.sa:u={"X-WebChannel-Client-Profile":h.sa}),this.g.U=u,(u=h&&h.Qb)&&!w(u)&&(this.g.u=u),this.A=h&&h.supportsCrossDomainXhr||!1,this.v=h&&h.sendRawJson||!1,(h=h&&h.httpSessionIdParam)&&!w(h)&&(this.g.G=h,u=this.h,u!==null&&h in u&&(u=this.h,h in u&&delete u[h])),this.j=new Qs(this)}d(Gt,wt),Gt.prototype.m=function(){this.g.l=this.j,this.A&&(this.g.L=!0),this.g.connect(this.l,this.h||void 0)},Gt.prototype.close=function(){Yl(this.g)},Gt.prototype.o=function(u){var h=this.g;if(typeof u=="string"){var f={};f.__data__=u,u=f}else this.v&&(f={},f.__data__=Vl(u),u=f);h.i.push(new Ty(h.Ya++,u)),h.I==3&&Bc(h)},Gt.prototype.N=function(){this.g.l=null,delete this.j,Yl(this.g),delete this.g,Gt.Z.N.call(this)};function vC(u){Ml.call(this),u.__headers__&&(this.headers=u.__headers__,this.statusCode=u.__status__,delete u.__headers__,delete u.__status__);var h=u.__sm__;if(h){e:{for(const f in h){u=f;break e}u=void 0}(this.i=u)&&(u=this.i,h=h!==null&&u in h?h[u]:void 0),this.data=h}else this.data=u}d(vC,Ml);function PC(){Ul.call(this),this.status=1}d(PC,Ul);function Qs(u){this.g=u}d(Qs,bC),Qs.prototype.ra=function(){vt(this.g,"a")},Qs.prototype.qa=function(u){vt(this.g,new vC(u))},Qs.prototype.pa=function(u){vt(this.g,new PC)},Qs.prototype.oa=function(){vt(this.g,"b")},dc.prototype.createWebChannel=dc.prototype.g,Gt.prototype.send=Gt.prototype.o,Gt.prototype.open=Gt.prototype.m,Gt.prototype.close=Gt.prototype.close,FE=function(){return new dc},xE=function(){return sc()},kE=rs,UB={jb:0,mb:1,nb:2,Hb:3,Mb:4,Jb:5,Kb:6,Ib:7,Gb:8,Lb:9,PROXY:10,NOPROXY:11,Eb:12,Ab:13,Bb:14,zb:15,Cb:16,Db:17,fb:18,eb:19,gb:20},ic.NO_ERROR=0,ic.TIMEOUT=8,ic.HTTP_ERROR=6,jc=ic,Jf.COMPLETE="complete",OE=Jf,Gf.EventType=oo,oo.OPEN="a",oo.CLOSE="b",oo.ERROR="c",oo.MESSAGE="d",wt.prototype.listen=wt.prototype.J,ko=Gf,Ue.prototype.listenOnce=Ue.prototype.K,Ue.prototype.getLastError=Ue.prototype.Ha,Ue.prototype.getLastErrorCode=Ue.prototype.ya,Ue.prototype.getStatus=Ue.prototype.ca,Ue.prototype.getResponseJson=Ue.prototype.La,Ue.prototype.getResponseText=Ue.prototype.la,Ue.prototype.send=Ue.prototype.ea,Ue.prototype.setWithCredentials=Ue.prototype.Fa,NE=Ue}).apply(typeof mc<"u"?mc:typeof self<"u"?self:typeof window<"u"?window:{});/*!
* re2js
* RE2JS is the JavaScript port of RE2, a regular expression engine that provides linear time matching
*
* @version v2.10.0
* @author Oleksii Vasyliev
* @homepage https://github.com/le0pard/re2js#readme
* @repository [object Object]
* @license MIT
*/var Se,M=(Se=class{},G(Se,"FOLD_CASE",1),G(Se,"LITERAL",2),G(Se,"CLASS_NL",4),G(Se,"DOT_NL",8),G(Se,"ONE_LINE",16),G(Se,"NON_GREEDY",32),G(Se,"PERL_X",64),G(Se,"UNICODE_GROUPS",128),G(Se,"WAS_DOLLAR",256),G(Se,"LOOKBEHIND",512),G(Se,"MATCH_NL",Se.CLASS_NL|Se.DOT_NL),G(Se,"PERL",Se.CLASS_NL|Se.ONE_LINE|Se.PERL_X|Se.UNICODE_GROUPS),G(Se,"POSIX",0),G(Se,"UNANCHORED",0),G(Se,"ANCHOR_START",1),G(Se,"ANCHOR_BOTH",2),Se);const Ys={CASE_INSENSITIVE:1,DOTALL:2,MULTILINE:4,DISABLE_UNICODE_GROUPS:8,LONGEST_MATCH:16,LOOKBEHINDS:512},aa=128,GB=new Int32Array(aa),HB=new Int32Array(aa),Ec=65535;for(let r=0;r<aa;r++)r>=97&&r<=122?GB[r]=r-32:GB[r]=r,r>=65&&r<=90?HB[r]=r+32:HB[r]=r;var PB,V=(PB=class{static toUpperCase(r){if(r<aa)return GB[r];const e=String.fromCodePoint(r).toUpperCase(),t=e.codePointAt(0)>Ec?2:1;if(e.length>t)return r;const n=String.fromCodePoint(e.codePointAt(0)).toLowerCase(),s=n.codePointAt(0)>Ec?2:1;return n.length>s||n.codePointAt(0)!==r?r:e.codePointAt(0)}static toLowerCase(r){if(r<aa)return HB[r];const e=String.fromCodePoint(r).toLowerCase(),t=e.codePointAt(0)>Ec?2:1;if(e.length>t)return r;const n=String.fromCodePoint(e.codePointAt(0)).toUpperCase(),s=n.codePointAt(0)>Ec?2:1;return n.length>s||n.codePointAt(0)!==r?r:e.codePointAt(0)}},G(PB,"CODES",Object.freeze({"\x07":7,"\b":8,"	":9,"\n":10,"\v":11,"\f":12,"\r":13," ":32,'"':34,$:36,"&":38,"'":39,"(":40,")":41,"*":42,"+":43,"-":45,".":46,0:48,1:49,2:50,3:51,4:52,5:53,6:54,7:55,8:56,9:57,":":58,"<":60,">":62,"?":63,A:65,B:66,C:67,F:70,P:80,Q:81,U:85,Z:90,"[":91,"\\":92,"]":93,"^":94,_:95,"`":96,a:97,b:98,f:102,i:105,m:109,n:110,r:114,s:115,t:116,v:118,x:120,z:122,"{":123,"|":124,"}":125})),PB),_=class{constructor(r,e=!1){this.data=r,this.isStride1=e,this.SIZE=e?2:3}getLo(r){return this.data[r*this.SIZE]}getHi(r){return this.data[r*this.SIZE+1]}getStride(r){return this.isStride1?1:this.data[r*this.SIZE+2]}get length(){return this.data.length/this.SIZE}};const SR="ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+-",LE=new Uint8Array(256);for(let r=0;r<64;r++)LE[SR.charCodeAt(r)]=r;const VE=r=>{const e=[];let t=0,n=0;for(let s=0;s<r.length;s++){const i=LE[r.charCodeAt(s)];t|=(i&31)<<n,(i&32)===0?(e.push(t),t=0,n=0):n+=5}return e},I=(r,e)=>{const t=VE(r),n=e?t.length/2:t.length/3,s=new Uint32Array(n*3);let i=0,o=0;for(let a=0;a<n;a++)i+=t[o++],s[a*3]=i,i+=t[o++],s[a*3+1]=i,s[a*3+2]=e?1:t[o++];return s},NR=r=>{const e=VE(r),t=new Map;let n=0;for(let s=0;s<e.length;s+=2){n+=e[s];const i=e[s+1],o=i>>>1^-(i&1);t.set(n,n+o)}return t};var _c=class{constructor(r){this.initializer=r,this.cache=new Map}has(r){return Object.hasOwn(this.initializer,r)}get(r){if(this.cache.has(r))return this.cache.get(r);const e=this.has(r)?this.initializer[r]():null;return this.cache.set(r,e),e}},Ir,Ht=(Ir=class{static get CASE_ORBIT(){return this._CASE_ORBIT||(this._CASE_ORBIT=NR("rCgCIgCY+rQI4QiCuuBLgCBgCBgCBgCBgCBgCBgCBgCBgCBgCBgCBgCBgCBgCBgCBgCBgCBgCBgCBgCBgCBgCBgCCgCBgCBgCBgCBgCBgCBgCB+7OB-BB-BB-BB-BB-BBskQB-BB-BB-BB-BB-BB-BB-BB-BB-BB-BB-BB-BB-BB-BB-BB-BB-BC-BB-BB-BB-BB-BB-BB-BByHBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBDCBBBCBBBCBBCCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBCCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBxHBCBBBCBBBCBBB3SBmMBkNBCBBBCBBB8MBCBBB6MB6MBCBBC+EB0MB2MBCBBB6MB+MBiGBmNBiNBCBBBmKBikzCBmNBqNBkIBsNBCBBBCBBBCBBB0NBCBBB0NDCBBB0NBCBBByNByNBCBBBCBBB2NBCBBDCBBCwDFCBCBDBCBCBDBCBCBDBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBB9EBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBCCBCBDBCBBBhGBvDBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBjICCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBH2iVBCBBBlKBwiVB+jVB+jVBCBBBlMBqEBuEBCBBBCBBBCBBBCBBBCBBB+hVB4hVB8hVBjNB7MC5MB5MCzMC1MB+0yCE5MB20yCC9MBu2yCBwyyCBo0yCChNBlNBo0yCBu-UBi0yCDlNC6-UBpNDrNIu+UDzNCm0yCBzNE0yyCBzNBpEBxNBxNBtEG1NLqxyCBkxyCnFoFrBCBBBCBBDCBBEkIBkIBkICoHHsCCqCBqCBqCCgEC+DB+DBmkOBgCBgCBgCBgCBgCBgCBgCBgCBgCBgCBgCBgCBgCBgCBgCBgCBgCC+BBgCBgCBgCBgCBgCBgCBgCBgCBrCBpCBpCBpCBmjOB-BB8BB-BB-BBgEB-BB-BByBBqgOBsDB-BBtwBB-BB-BB-BBsBBgDBCB-BB-BB-BBeB-BB-BB61OB-BB-BB-DB9DB9DBQB7DBmCE9CBrDBPBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBrFB-EBOBnHB3FB-FCCBBBNBCBBCjIBjIBjIBgFBgFBgFBgFBgFBgFBgFBgFBgFBgFBgFBgFBgFBgFBgFBgFBgCBgCBgCBgCBgCBgCBgCBgCBgCBgCBgCBgCBgCBgCBgCBgCBgCBgCBgCBgCBgCBgCBgCBgCBgCBgCBgCBgCBgCBgCBgCBgCB-BB-BB8kMB-BB6kMB-BB-BB-BB-BB-BB-BB-BB-BB-BBokMB-BB-BBkkMBkkMB-BB-BB-BB-BB-BB-BB-BB4jMB-BB-BB-BB-BB-BB-EB-EB-EB-EB-EB-EB-EB-EB-EB-EB-EB-EB-EB-EB-EB-EBCBBBCBoiMBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBJCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBeBCBBBCBBBCBBBCBBBCBBBCBBBCBBBdBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBCgDBgDBgDBgDBgDBgDBgDBgDBgDBgDBgDBgDBgDBgDBgDBgDBgDBgDBgDBgDBgDBgDBgDBgDBgDBgDBgDBgDBgDBgDBgDBgDBgDBgDBgDBgDBgDBgDL-CB-CB-CB-CB-CB-CB-CB-CB-CB-CB-CB-CB-CB-CB-CB-CB-CB-CB-CB-CB-CB-CB-CB-CB-CB-CB-CB-CB-CB-CB-CB-CB-CB-CB-CB-CB-CB-C64CgmOBgmOBgmOBgmOBgmOBgmOBgmOBgmOBgmOBgmOBgmOBgmOBgmOBgmOBgmOBgmOBgmOBgmOBgmOBgmOBgmOBgmOBgmOBgmOBgmOBgmOBgmOBgmOBgmOBgmOBgmOBgmOBgmOBgmOBgmOBgmOBgmOBgmOCgmOGgmODg8FBg8FBg8FBg8FBg8FBg8FBg8FBg8FBg8FBg8FBg8FBg8FBg8FBg8FBg8FBg8FBg8FBg8FBg8FBg8FBg8FBg8FBg8FBg8FBg8FBg8FBg8FBg8FBg8FBg8FBg8FBg8FBg8FBg8FBg8FBg8FBg8FBg8FBg8FBg8FBg8FBg8FBg8FDg8FBg8FBg8FhVg9rCBg9rCBg9rCBg9rCBg9rCBg9rCBg9rCBg9rCBg9rCBg9rCBg9rCBg9rCBg9rCBg9rCBg9rCBg9rCBg9rCBg9rCBg9rCBg9rCBg9rCBg9rCBg9rCBg9rCBg9rCBg9rCBg9rCBg9rCBg9rCBg9rCBg9rCBg9rCBg9rCBg9rCBg9rCBg9rCBg9rCBg9rCBg9rCBg9rCBg9rCBg9rCBg9rCBg9rCBg9rCBg9rCBg9rCBg9rCBg9rCBg9rCBg9rCBg9rCBg9rCBg9rCBg9rCBg9rCBg9rCBg9rCBg9rCBg9rCBg9rCBg9rCBg9rCBg9rCBg9rCBg9rCBg9rCBg9rCBg9rCBg9rCBg9rCBg9rCBg9rCBg9rCBg9rCBg9rCBg9rCBg9rCBg9rCBg9rCBQBQBQBQBQBQDPBPBPBPBPBPjkC7mMB5mMBnmMBjmMBCBlmMB3lMBpiMBk8kCBCBBG-7FB-7FB-7FB-7FB-7FB-7FB-7FB-7FB-7FB-7FB-7FB-7FB-7FB-7FB-7FB-7FB-7FB-7FB-7FB-7FB-7FB-7FB-7FB-7FB-7FB-7FB-7FB-7FB-7FB-7FB-7FB-7FB-7FB-7FB-7FB-7FB-7FB-7FB-7FB-7FB-7FB-7FB-7FD-7FB-7FB-7F6FoglCEsuHRwjlCyDCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCB0DBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBG1DD97OCCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBQBQBQBQBQBQBQBQBPBPBPBPBPBPBPBPBQBQBQBQBQBQDPBPBPBPBPBPDQBQBQBQBQBQBQBQBPBPBPBPBPBPBPBPBQBQBQBQBQBQBQBQBPBPBPBPBPBPBPBPBQBQBQBQBQBQDPBPBPBPBPBPEQCQCQCQCPCPCPCPBQBQBQBQBQBQBQBQBPBPBPBPBPBPBPBPB0EB0EBsFBsFBsFBsFBoGBoGBgIBgIBgHBgHB8HB8HDQBQBQBQBQBQBQBQBPBPBPBPBPBPBPBPBQBQBQBQBQBQBQBQBPBPBPBPBPBPBPBPBQBQBQBQBQBQBQBQBPBPBPBPBPBPBPBPBQBQCSFPBPBzEBzEBRCxnOFSFrFBrFBrFBrFBREQBQClkOFPBPBnGBnGFQBQCljOCODPBPB-GB-GBNHSF-HB-HB7HB7HBRqJ53OE9tQBrmQH4Bc3BSgBBgBBgBBgBBgBBgBBgBBgBBgBBgBBgBBgBBgBBgBBgBBgBBfBfBfBfBfBfBfBfBfBfBfBfBfBfBfBfECBByZ0BB0BB0BB0BB0BB0BB0BB0BB0BB0BB0BB0BB0BB0BB0BB0BB0BB0BB0BB0BB0BB0BB0BB0BB0BB0BBzBBzBBzBBzBBzBBzBBzBBzBBzBBzBBzBBzBBzBBzBBzBBzBBzBBzBBzBBzBBzBBzBBzBBzBBzBBzB34BgDBgDBgDBgDBgDBgDBgDBgDBgDBgDBgDBgDBgDBgDBgDBgDBgDBgDBgDBgDBgDBgDBgDBgDBgDBgDBgDBgDBgDBgDBgDBgDBgDBgDBgDBgDBgDBgDBgDBgDBgDBgDBgDBgDBgDBgDBgDBgDB-CB-CB-CB-CB-CB-CB-CB-CB-CB-CB-CB-CB-CB-CB-CB-CB-CB-CB-CB-CB-CB-CB-CB-CB-CB-CB-CB-CB-CB-CB-CB-CB-CB-CB-CB-CB-CB-CB-CB-CB-CB-CB-CB-CB-CB-CB-CB-CBCBBBt-UBruHBt+UB1iVBviVBCBBBCBBBCBBB3hVB5-UB9hVB7hVCCBBCCBBI9jVB9jVBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBICBBBCBBECBBN-lOB-lOB-lOB-lOB-lOB-lOB-lOB-lOB-lOB-lOB-lOB-lOB-lOB-lOB-lOB-lOB-lOB-lOB-lOB-lOB-lOB-lOB-lOB-lOB-lOB-lOB-lOB-lOB-lOB-lOB-lOB-lOB-lOB-lOB-lOB-lOB-lOB-lOC-lOG-lOzoeCBBBCBBBCBBBCBBBCBBBCBl8kCBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBTCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBnECBBBCBBBCBBBCBBBCBBBCBBBCBBDCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBKCBBBCBBBnglCBCBBBCBBBCBBBCBBBCBBECBBBvyyCDCBBBCBBBgDCCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBn0yCB90yCB10yCBh0yCBn0yCCjxyCBzyyCBpxyCBg6BBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBB-CBl0yCBvjlCBCBBBCBBBt2yCBCBBBCBBBCBBBCBBBCBBBCBBBCBBBCBBBhkzCZCBB9a-5Bd-8rCB-8rCB-8rCB-8rCB-8rCB-8rCB-8rCB-8rCB-8rCB-8rCB-8rCB-8rCB-8rCB-8rCB-8rCB-8rCB-8rCB-8rCB-8rCB-8rCB-8rCB-8rCB-8rCB-8rCB-8rCB-8rCB-8rCB-8rCB-8rCB-8rCB-8rCB-8rCB-8rCB-8rCB-8rCB-8rCB-8rCB-8rCB-8rCB-8rCB-8rCB-8rCB-8rCB-8rCB-8rCB-8rCB-8rCB-8rCB-8rCB-8rCB-8rCB-8rCB-8rCB-8rCB-8rCB-8rCB-8rCB-8rCB-8rCB-8rCB-8rCB-8rCB-8rCB-8rCB-8rCB-8rCB-8rCB-8rCB-8rCB-8rCB-8rCB-8rCB-8rCB-8rCB-8rCB-8rCB-8rCB-8rCB-8rCB-8rCm6TCBB7gBgCBgCBgCBgCBgCBgCBgCBgCBgCBgCBgCBgCBgCBgCBgCBgCBgCBgCBgCBgCBgCBgCBgCBgCBgCBgCH-BB-BB-BB-BB-BB-BB-BB-BB-BB-BB-BB-BB-BB-BB-BB-BB-BB-BB-BB-BB-BB-BB-BB-BB-BB-BmlBwCBwCBwCBwCBwCBwCBwCBwCBwCBwCBwCBwCBwCBwCBwCBwCBwCBwCBwCBwCBwCBwCBwCBwCBwCBwCBwCBwCBwCBwCBwCBwCBwCBwCBwCBwCBwCBwCBwCBwCBvCBvCBvCBvCBvCBvCBvCBvCBvCBvCBvCBvCBvCBvCBvCBvCBvCBvCBvCBvCBvCBvCBvCBvCBvCBvCBvCBvCBvCBvCBvCBvCBvCBvCBvCBvCBvCBvCBvCBvChDwCBwCBwCBwCBwCBwCBwCBwCBwCBwCBwCBwCBwCBwCBwCBwCBwCBwCBwCBwCBwCBwCBwCBwCBwCBwCBwCBwCBwCBwCBwCBwCBwCBwCBwCBwCFvCBvCBvCBvCBvCBvCBvCBvCBvCBvCBvCBvCBvCBvCBvCBvCBvCBvCBvCBvCBvCBvCBvCBvCBvCBvCBvCBvCBvCBvCBvCBvCBvCBvCBvCBvC1DuCBuCBuCBuCBuCBuCBuCBuCBuCBuCBuCCuCBuCBuCBuCBuCBuCBuCBuCBuCBuCBuCBuCBuCBuCBuCCuCBuCBuCBuCBuCBuCBuCCuCBuCCtCBtCBtCBtCBtCBtCBtCBtCBtCBtCBtCCtCBtCBtCBtCBtCBtCBtCBtCBtCBtCBtCBtCBtCBtCBtCCtCBtCBtCBtCBtCBtCBtCCtCBtCk2BgEBgEBgEBgEBgEBgEBgEBgEBgEBgEBgEBgEBgEBgEBgEBgEBgEBgEBgEBgEBgEBgEBgEBgEBgEBgEBgEBgEBgEBgEBgEBgEBgEBgEBgEBgEBgEBgEBgEBgEBgEBgEBgEBgEBgEBgEBgEBgEBgEBgEBgEO-DB-DB-DB-DB-DB-DB-DB-DB-DB-DB-DB-DB-DB-DB-DB-DB-DB-DB-DB-DB-DB-DB-DB-DB-DB-DB-DB-DB-DB-DB-DB-DB-DB-DB-DB-DB-DB-DB-DB-DB-DB-DB-DB-DB-DB-DB-DB-DB-DB-DB-D+CgCBgCBgCBgCBgCBgCBgCBgCBgCBgCBgCBgCBgCBgCBgCBgCBgCBgCBgCBgCBgCBgCL-BB-BB-BB-BB-BB-BB-BB-BB-BB-BB-BB-BB-BB-BB-BB-BB-BB-BB-BB-BB-BB-B74CgCBgCBgCBgCBgCBgCBgCBgCBgCBgCBgCBgCBgCBgCBgCBgCBgCBgCBgCBgCBgCBgCBgCBgCBgCBgCBgCBgCBgCBgCBgCBgCB-BB-BB-BB-BB-BB-BB-BB-BB-BB-BB-BB-BB-BB-BB-BB-BB-BB-BB-BB-BB-BB-BB-BB-BB-BB-BB-BB-BB-BB-BB-BB-BhrVgCBgCBgCBgCBgCBgCBgCBgCBgCBgCBgCBgCBgCBgCBgCBgCBgCBgCBgCBgCBgCBgCBgCBgCBgCBgCBgCBgCBgCBgCBgCBgCB-BB-BB-BB-BB-BB-BB-BB-BB-BB-BB-BB-BB-BB-BB-BB-BB-BB-BB-BB-BB-BB-BB-BB-BB-BB-BB-BB-BB-BB-BB-BB-BhB2BB2BB2BB2BB2BB2BB2BB2BB2BB2BB2BB2BB2BB2BB2BB2BB2BB2BB2BB2BB2BB2BB2BB2BB2BD1BB1BB1BB1BB1BB1BB1BB1BB1BB1BB1BB1BB1BB1BB1BB1BB1BB1BB1BB1BB1BB1BB1BB1BB1BtxekCBkCBkCBkCBkCBkCBkCBkCBkCBkCBkCBkCBkCBkCBkCBkCBkCBkCBkCBkCBkCBkCBkCBkCBkCBkCBkCBkCBkCBkCBkCBkCBkCBkCBjCBjCBjCBjCBjCBjCBjCBjCBjCBjCBjCBjCBjCBjCBjCBjCBjCBjCBjCBjCBjCBjCBjCBjCBjCBjCBjCBjCBjCBjCBjCBjCBjCBjC")),this._CASE_ORBIT}static get Print(){return this._Print||(this._Print=new _(I("hB9CBjBLBCpWBDFBFGBCCCBSBCsMBClBBDxBBDCBC2BBJaBFFBSVBC-FBCvBBD6BBDkDBP6BBDwBBDOBCbBDCCBJBGfBIqCBCgFBCHBDBBDVBCGBCEEBCBDIBDBBDDBJFFBCCBDBDYBDCBCFBFBBDVBCGBCBBCBBCBBDCCBDBFBBDCBEIIBCBCIIBPBLCBCIBCCBCVBCGBCBBCEBDJBCCBCCBDQQBCBDLBIGBCCBCHBDBBDVBCGBCBBCEBDIBDBBDCBICBFBBCEBDRBLBBCFBECBCDBEBBCCCBEEBEEBBBELBFEBECBCDBDHHPUBGMBCCBCWBCPBDIBCCBCDBIBBCCBCBBDDBDJBIVBCCBCWBCJBCEBDIBCCBCDBIBBGCBCDBDJBCCBNMBCCBCyBBCCBCFBFPBDZBCCBCRBEXBCIBCDDBFBEFFBEBCCCBGBHJBDCBN5BBFcBmBBBCCCBDBCXBCCCBVBDEBCCCBFBCJBDDBhBnCBCjBBFmBBCjBBCOBCMBmBlGBCGGD4LBCDBDGBCCCBCBDoBBCDBDgBBCDBDGBCCCBCBDOBC4BBCDBDiCBDfBEZBH1CBDFBD-TBCbBE4CBIVBKXBKTBNMBCCBCBBN9CBDJBHJBHNBCKBH4CBIqBBGlCBLeBCLBFLBFEEBoBBDEBMrBBFZBHKBE9BBDgCBCcBDKBHJBHNBDtBBDLBVsCBClFBJ7BBEOBE9BBGqBBDKBJqBBG1QBDFBDlBBDFBDHBCGCBdBD0BBCOBCNBDFBCSBDCBCIBSXBJuBBSBBDaBCMBEhBBPgBBQrEBF5UBXKBWz4BBD9LBGsBBCGGD3BBIBBPXBKGBCGBCGBCGBCGBCGBCGBCGBC9DBjBZBC4CBN1GBbPBC+BBC1CBDmDBGqBBC9CBC1CBKvBBCszcBE2BBK7KBV3FBJ8GBV7BBEJBH3BBJlCBJLBHzDBMdBEtCBCKBFgBBC2BBKNBDJBDmDBZbBLFBDFBDFBKGBCGBC7BBF9DBDJBHj9KBNWBFwBBloItLBDpDBnBGBNEBGZBCEBCCCBCCBCCBoUBhBpBBHyBBCSBCDBFEBCmEBF9FBEFBDFBDFBDCBEGBCGBOBBDLBCZBCSBCBBCOBDNBjB6DBGCBFsBBE3CBCMBEwBwBBsBBjEcBEwBBQbBFjBBKdBGqBBGdBCkBBFNBrB9EBDJBHjBBFjBBFnBBJzBBMLBCOBCGBCBBCKBCOBCGBCBBEzBBN2JBKVBLHBZFBCpBBCIBmCFBDCCBqBBCBBEDDBVBCnCBJIBxBSBCBBGgBBEaBGaBnB3BBFTBDxBBCBBGHBCCBCcBDCBFJBIIBI-BBhBmBBFLBK1BBEcBDaBGZBIDBNGBxCoCB4ByBBOyBBItBBJJBHlBBEcBJBBxGeBCpBBCCBDBBRFBJIBiBtBBJpBBXZBnBbBVWBKtCBFjBBK9BBCEBOYBIJBH0BBCRBJmBBK-CBCTBMRBCuBB-BGBCCCBCBCOBCKBH6BBGJBHDBCHBDBBDVBCGBCBBCEBCJBDBBDCBDHHGGBDGBEEBMJBCDDClBBCJBCDDCDBCJBCBBJBBe7CBCEBfnCBJJBnF1BBDlBBjBkCBMJBHMBU5BBHJBHTBdaBDOBFWB6F7BBlDyCBNHBDDDBGBCBBCdBCBBDLBKJBnCHBDtBBDKBcnCBJyCBOoCBIJB3CHB5ChBBPJBHIBCsBBCNBLcBEfBDVBCNBqCGBCBBCrBBECCBCCBHBJJBHFBCBBCkBBCBBCFBIJBHrBBFJB3HYBIQBCoBBEcB2CQQBwBBO6cBnDuDBCEBMjGBtyCiDBOvhBBRVBL68DBGmSB61G5BBn2B4RBIeBCJBFwCBCJBHdBDFBLlCBLJBCGBCUBGSBxN5BBnG6CBGYBDYBtBqCBF4BBIQBhCEBMGBK1mHBqBfBiDyDB+vIDBCGBCBBCiJBQeeBBBDPPBCBJrMBloCqDBGMBEIBIJBDDBh7D8HBEzNBHWBQQBQtBBDWBKzDB9B1HBLmBBDpCBJvDBWlCB7DTBNTBN2CBKYBoE0CBCmCBCBBDDDBDDBCBCLBCCCBFBCgCBCDBDHBCGBCbBCDBCEBCEEBFBCzKBDjJBD9VBQEBCOBxiBeBHFB2GGBCQBDGBCBBCEBG9BBiBxDxDBrBBENBDJBFBBhKeBS5BBGxOxOBoBB3GqBBFhGhGBdBCVBJBBhHGBCDBCBBCOBCkGBDPBqBrCBFJBFBByYjCBtC8BBjGDBCaBCBBCDDCJBCDBCCCHFFCECBBBCBBCDDCICBCCDDBCGBCDBCDBCCCBIBCQBGCBCEBCQB1BBBvIrBBFjDBNOBDOBCOBCkBBLtFB5BcBOrBBFIBIBBPFB7E4eBEQBEMBE5GBHLBFQQBKBF3BBJJBHnBBJdBDLBFBBPIBoB3KBJNBDMBEKBE4BBCFFBOBDLBFJBIyEBCmDBmgB-2pBBhB9oEBDt0FBDwpHBQtTBjtC9QBjvBq6EBGppIBnkzVvHB",!1))),this._Print}},G(Ir,"_CASE_ORBIT",null),G(Ir,"_Print",null),G(Ir,"CATEGORIES",new _c({C:()=>new _(I("AfBgDgBBOrWrWBHHBCBICCVuMuMnBBBzBBBE4B4BBGBcDBHQBXhGhGxBBB8BBBmDNB8BBByBBBQddBCCMEBhBGBsCiFiFJBBDBBXIICCBFBBKBBDBBFHBCDBDGGBaaBEEHDBDBBXIIDGDBCCGDBDBBECBCGBFCCBFBSJBEKKEXXIDDGBBLIEBCCBNBFBBNGBIEEJBBDBBXIIDGGBKKBDDBEEBFBEDBDGGBTTBIBDHHBBBEFFBBBDCCDCBDCBECBNDBGCBEFFBCCBEBCNBWEBOEEYRRBKKEFFBFBDEEDBBFBBLGBXEEYLLGBBKEEFGBDEBEFFBLLELBOEE0BEEHDBRBBbEETCBZKKCBBICBCDBHCCJFBLBBELB7BDBekBBDCCGZZCYYBGGCIILBBFfBpClBlBBCBoBlBlBQOOBjBBnGCCBDBCBB6LFFBIICFFBqBqBFBBiBFFBIICFFBQQ6BFFBkCkCBhBhBBBBbFB3CBBHBB+UCB6CGBXIBZIBVLBOEEDLB-CBBLFBLFBPMMBEB6CGBsBEBnCJBgBNNBCBNDBCCBrBBBGKBtBDBbFBMCB-BBBiCeeBMMBEBLFBPBBvBBBNTBuCnFnFBGB9BCBQCB-BEBsBBBMHBsBEB3QBBHBBnBBBHBBJGCgBBB2BQQPBBHUUBEEKMMBDBbEByBPBDBBcOOBBBjBNBiBOBtEDB7UVBMUB14BBB-LEBuBCCBDBCBB5BGBDNBZIBI4BI-DhBBb6C6CBKB3GZBxC3C3CBoDoDBDBsB-C-C3CIBxBuzcuzcBBB4BIB9KTB5FHB+GTB9BCBLFB5BHBnCHBNFB1DKBfCBvCMMBCBiB4B4BBHBPBBLBBoDXBdJBHBBHBBHIBIII9BDB-DBBLFBl9KLBYDByBjoIBvLBBrDlBBILBGEBbGGCGDrUfBrBFB0BUUFDBGoEoEBCB-FCBHBBHBBHBBECBIIIBLBDBBNbbUDDQBBPhBB8DEBEDBuBCB5COOBBBCuBBvBhEBeCByBOBdDBlBIBfEBsBEBfmBmBBCBPpBB-EBBLFBlBDBlBDBpBHB1BKBNQQIDDMQQIDDBBB1BLB4JIBXJBJXBHrBrBKkCBHBBCtBtBDCBCBBYpCpCBGBKvBBUDDBDBiBCBcEBclBB5BDBVBBzBDDBDBJEEeBBEDBLGBKGBhCfBoBDBNIB3BCBeBBcEBbGBFLBIvCBqC2BB0BMB0BGBvBHBLFBnBCBeHBDvGBgBrBrBEBBDPBHHBKgBBvBHBrBVBblBBdTBYIBvCDBlBIB-BGGBLBaGBLFB2BTTBGBoBIBhDVVBJBTwBwBB8BBICCFQQMFB8BEBLFBFJJBDDBXXIDDGLLBDDBEEBCCBEBCEBIBBICBGKBLCCBCCnBLLCBBCFFLDDBGBDcB9CGGBcBpCHBLlFB3BBBnBhBBmCKBLFBOSB7BFBLFBVbBcBBQDBY4FB9BjDB0CLBJBBCBBJDDfDDBNNBHBLlCBJBBvBBBMaBpCHB0CMBqCGBL1CBJ3CBjBNBLFBKuBuBPJBeCBhBBBXPPBnCBIDDtBCBCDDKHBLFBHDDmBDDHGBLFBtBDBL1HBaGBSqBqBBBBe0CBCOBzBMB8clDBwDGGBJBlGryCBkDMBxhBPBXJB88DEBoS41GB7Bl2BB6RGBgBLLBCByCLLBEBfBBHJBnCJBLIIWEBUvNB7BlGB8CEBaBBarBBsCDB6BGBS-BBGKBIIB3mHoBBhBgDB0D8vIBFIIDkJkJBNBCcBEBBCNBFHBtMjoCBsDEBOCBKGBLBBF-6DB+HCB1NFBYOBSOBvBBBYIB1D7BB3HJBoBBBrCHBxDUBnC5DBVLBVLB4CIBamEB2CoCoCDBBCBBDBBFNNCIIiCFFBJJIddFGGCCBI1K1KBlJlJB-V-VBNBGQQBuiBBgBFBH0GBISSBIIDGGBDB-BgBBCvDBuBCBPBBLDBD-JBgBQB7BEBCvOBrB1GBsBDBC-FBgBXXBGBD-GBIFFDQQmGBBRoBBtCDBLDBDwYBlCrCB+BhGBFccDCCBCCLFFCCCBEBCDBCECEDDCBBCICDCCBFFIKFCLLSEBEGGSzBBDtIBtBDBlDLBQBBQQQmBJBvF3BBeMBtBDBKGBDNBH5EB6eCBSCBOCB7GFBNDBCOBNDB5BHBLFBpBHBfBBNDBDNBKmBB5KHBPBBOCBMCB6BCCBCBRBBNDBLGB0EoDoDBjgBBh3pBfB-oEBBv0FBBypHOBvThtCB-QhvBBs6EEBrpIlkzVBxHvw-FB",!1)),Cc:()=>new _(I("AfgDgB",!0)),Cf:()=>new _(I("tFzqBzqBBEBXhGhGyBhMhMBxCxCs5D9-B9-BBDBbEByBEBCJBw03B6H6HBBBimEQQj7IPBhjiBDBwmFHBn0rYffB+CB",!1)),Cn:()=>new _(I("4bBBHDBICCVuMuMnBBBzBBBE4B4BBGBcDBHKBvI9B9BBmDmDBMB8BBByBBBQddBCCMEBjBEBuHJJBDDBXXICCBBBFBBKBBDBBFHBCDBDGGBaaBEEHDBDBBXIIDGDBCCGDBDBBECBCGBFCCBFBSJBEKKEXXIDDGBBLIEBCCBNBFBBNGBIEEJBBDBBXIIDGGBKKBDDBEEBFBEDBDGGBTTBIBDHHBBBEFFBBBDCCDCBDCBECBNDBGCBEFFBCCBEBCNBWEBOEEYRRBKKEFFBFBDEEDBBFBBLGBXEEYLLGBBKEEFGBDEBEFFBLLELBOEE0BEEHDBRBBbEETCBZKKCBBICBCDBHCCJFBLBBELB7BDBekBBDCCGZZCYYBGGCIILBBFfBpClBlBBCBoBlBlBQOOBjBBnGCCBDBCBB6LFFBIICFFBqBqBFBBiBFFBIICFFBQQ6BFFBkCkCBhBhBBBBbFB3CBBHBB+UCB6CGBXIBZIBVLBOEEDLB-CBBLFBLFBbFB6CGBsBEBnCJBgBNNBCBNDBCCBrBBBGKBtBDBbFBMCB-BBBiCeeBMMBEBLFBPBBvBBBNTBuCnFnFBGB9BCBQCB-BEBsBBBMHBsBEB3QBBHBBnBBBHBBJGCgBBB2BQQPBBHUUBEEKmDmDNBBcOOBBBjBNBiBOBtEDB7UVBMUB14BBB-LEBuBCCBDBCBB5BGBDNBZIBI4BI-DhBBb6C6CBKB3GZBxC3C3CBoDoDBDBsB-C-C3CIBxBuzcuzcBBB4BIB9KTB5FHB+GTB9BCBLFB5BHBnCHBNFB1DKBfCBvCMMBCBiB4B4BBHBPBBLBBoDXBdJBHBBHBBHIBIII9BDB-DBBLFBl9KLBYDByBDBvzIBBrDlBBILBGEBbGGCGDrUfBrBFB0BUUFDBGoEoEBCC-FCBHBBHBBHBBECBIIIBIBGBBNbbUDDQBBPhBB8DEBEDBuBCB5COOBBBCuBBvBhEBeCByBOBdDBlBIBfEBsBEBfmBmBBCBPpBB-EBBLFBlBDBlBDBpBHB1BKBNQQIDDMQQIDDBBB1BLB4JIBXJBJXBHrBrBKkCBHBBCtBtBDCBCBBYpCpCBGBKvBBUDDBDBiBCBcEBclBB5BDBVBBzBDDBDBJEEeBBEDBLGBKGBhCfBoBDBNIB3BCBeBBcEBbGBFLBIvCBqC2BB0BMB0BGBvBHBLFBnBCBeHBDvGBgBrBrBEBBDPBHHBKgBBvBHBrBVBblBBdTBYIBvCDBlBIBlCJBCBBaGBLFB2BTTBGBoBIBhDVVBJBTwBwBB8BBICCFQQMFB8BEBLFBFJJBDDBXXIDDGLLBDDBEEBCCBEBCEBIBBICBGKBLCCBCCnBLLCBBCFFLDDBGBDcB9CGGBcBpCHBLlFB3BBBnBhBBmCKBLFBOSB7BFBLFBVbBcBBQDBY4FB9BjDB0CLBJBBCBBJDDfDDBNNBHBLlCBJBBvBBBMaBpCHB0CMBqCGBL1CBJ3CBjBNBLFBKuBuBPJBeCBhBBBXPPBnCBIDDtBCBCDDKHBLFBHDDmBDDHGBLFBtBDBL1HBaGBSqBqBBBBe0CBCOBzBMB8clDBwDGGBJBlGryCBkDMB3iBJB88DEBoS41GB7Bl2BB6RGBgBLLBCByCLLBEBfBBHJBnCJBLIIWEBUvNB7BlGB8CEBaBBarBBsCDB6BGBS-BBGKBIIB3mHoBBhBgDB0D8vIBFIIDkJkJBNBCcBEBBCNBFHBtMjoCBsDEBOCBKGBLBBJ76DB+HCB1NFBYOBSOBvBBBYIB1D7BB3HJBoBBBjGUBnC5DBVLBVLB4CIBamEB2CoCoCDBBCBBDBBFNNCIIiCFFBJJIddFGGCCBI1K1KBlJlJB-V-VBNBGQQBuiBBgBFBH0GBISSBIIDGGBDB-BgBBCvDBuBCBPBBLDBD-JBgBQB7BEBCvOBrB1GBsBDBC-FBgBXXBGBD-GBIFFDQQmGBBRoBBtCDBLDBDwYBlCrCB+BhGBFccDCCBCCLFFCCCBEBCDBCECEDDCBBCICDCCBFFIKFCLLSEBEGGSzBBDtIBtBDBlDLBQBBQQQmBJBvF3BBeMBtBDBKGBDNBH5EB6eCBSCBOCB7GFBNDBCOBNDB5BHBLFBpBHBfBBNDBDNBKmBB5KHBPBBOCBMCB6BCCBCBRBBNDBLGB0EoDoDBjgBBh3pBfB-oEBBv0FBBypHOBvThtCB-QhvBBs6EEBrpIm8yVBCdBhD-DBxHvw-BB---BBB---BBB",!1)),Co:()=>new _(I("gg4B-nGh4hc9--BD9--B",!0)),Cs:()=>new _(I("gg2B--B",!0)),L:()=>new _(I("hCZBHZBwBLLFGGBVBCeBCpOBFLBPEBICCiEEBCBBDDBCHHCCBCCCBSBCyCBCqEBJlFBClBBDHHBnBBoCaBFDBuBqBBkBBBCiDBCQQBIIBLLBBBDRRCdBe4CBMZZBfBKBBFGGBUBFKKEYYBXBIKBGXBCGBRpBB7B1BBETTIJBQPBFHBDBBDVBCGBCEEBCBERROBBCCBPBBLJJBEBFBBDVBCGBCBBCBBCBBgBDBCUUBBBRIBCCBCVBCGBCBBCEBETTQBBYMMBGBDBBDVBCGBCBBCEBEffBCCBBBQSSCFBECBCDBEBBCCCBEEBEEBBBELBX1B1BBGBCCBCWBCPBEbbBBBCBBDBBfFFBGBCCBCWBCJBCEBEffBBBCBBQBBSIBCCBCoBBDRRGCBJCBZFBGRBEXBCIBCDDBFB7BvBBCBBNGB7BBBCCCBDBCXBCCCBIBCBBKDDBDBCWWBCBhBgCgCBGBCjBBcEB0DqBBVRRBEBFDBEEEBIIBBBFMBNSSBkBBCGGDqBBCsKBCDBDGBCCCBCBDoBBCDBDgBBCDBDGBCCCBCBDOBC4BBCDBDiCBmBPBR1CBDFBErTBDQBCZBGqCBHHBIRBOSBPRBPMBCCBQzBBkBFFkC4CBIEBDhBBCGGBkCBLeByBdBDEBMrBBFZB3BWBK0BBzC+C+CBtBBSHB3BdBOBBLrBBbjBBqBCBLjBBDKBGqBBDCBqBDBCFBCBBEGGB+FBhC1IBDFBDlBBDFBDHBCGCBdBD0BBCGBCEEBBBCGBEDBDFBFMBGCBCGB1DOORMBmDFFDJBCEEBDBHGCBCBCKBDDBGEBF1B1BB8zC8zCBjHBHDBEBBNlBBCGGD3BBIRRBVBKGBCGBCGBCGBCGBCGBCGBCGBxC2O2OBrBrBBDBGBBF1CBHCBC5CBCDBGqBBC9CBSfBxBPBhQ-tGBhCs0VBkCtBBDsIBEPBLBBVuBBReBDlCByBIBDmDBDxCBVQBCCBCDBCWBezBBPxBB-BFBECCBMMBaBLWBacBIuBBdRRBDBCJBLEBCoBBYCBCHBVWBEEEBwBBCEEBDDBDBDCCZCBDKBICBNFBDFBDFBKGBCGBCqBBCNBHyDBej9KBNWBFwBBloItLBDpDBnBGBNEBGCCBIBCMBCEBCCCBCCBCCBqDBiBqLBT-BBD1BBpBLB1DEBCmEBlBZBHZBM4CBEFBDFBDFBDCBkBLBCZBCSBCBBCOBDNBjB6DBmMcBEwBBwBfBOTBCHBHlBBLdBDjBBFHBxB9EBTjBBFjBBFnBBJzBBNKBCOBCGBCBBCKBCOBCGBCBBEzBBN2JBKVBLHBZFBCpBBCIBmCFBDCCBqBBCBBEDDBVBLWBKeBiCSBCBBLVBLZBHZBnB3BBHBBhCQQBCBCCBCcBrBcBEcBkBHBCbBc1BBLVBLSBORBvDoCB4ByBBOyBBOjBBnBbBKWB7HpBBHBBRFB5BcBLJJBUBrBRBvBUBcWBN0BB6BBBDOOBrBBhBYBbjBBeDDJiBBENNBuBBPDBWCCkBRBCYBUBBgCGBCCCBCBCOBCJBIuBBnBHBDBBDVBCGBCBBCEBETTNEBfJBCDDClBBCaaCtBtBBzBBTDBVCBfvBBVBBC5F5FBtBBqBDBlBvBBV8B8BBpBBOoCoCBZBmBGB6FrBB1D-BBgBHBDDDBGBCBBCXBQCC-CHBDmBBRCCdLLBmBBIWWMtBBUTTBnCBoGgBBgBIBCkBBSyByBBcBxDGBCBBClBBWaaBEBCBBCfBPYYBqBBlISBQCCBLBChBB9DwCwCB4cBnHjGBtyCgDBQvhBBSFBa68DBGmSB61GdBj3B4RBIeBSuCBSdBTvBBRDBgBUBGSBxNsBB0G-BBhBYBDYBtBqCBGjCjCBLBhCBBCPPBNNB0mHBqBfBiDyDB+vIDBCGBCBBCiJBQeeBBBDPPBCBJrMBloCqDBGMBEIBIJBn7F0CBCmCBCBBDDDBDDBCBCLBCCCBFBCgCBCDBDHBCGBCbBCDBCEBCEEBFBCzKBDYBCYBCeBCYBCeBCYBCeBCYBCeBCYBCHB15BeBHFBmI9BBzEsBBLGBRiKiKBcBTrBBlPbBlHdBDwGwGBdBCCBCBBCGBDEBKBBhHGBCDBCBBCOBCkGB8BjCBI1lB1lBBCBCaBCBBCDDCJBCDBCCCHFFCECBBBCBBCDDCICBCCDDBCGBCDBCDBCCCBIBCQBGCBCEBCQBlqE-2pBBhB9oEBDt0FBDwpHBQtTBjtC9QBjvBq6EBGppIB",!1)),LC:()=>new _(I("hCZBHZB7BLLBVBCeBCiGBCDBFvGBDZBhGDBDBBECBCHHCCBCCCBSBCyCBCqEBJlFBClBBKoBB44ClBBCGGDqBBDCBhV1CBDFBjkCKBGqBBDCBhCrBBgCMBChBBmD1IBDFBDlBBDFBDHBCGCBdBD0BBCGBCEEBBBCGBEDBDFBFMBGCBCGBmIFFDJBCEEBDBHGCBCBCFBFDDBCBGEBF1B1BB8zC8zCB6DBDmDBHDBEBBNlBBCGGzoetBBTbBnEtCBCWBEDBCsCBZBBE2Z2ZBpBBGIBIvCBh6TGBNEBqgBZBHZBmlBvCBhDjBBFjBB1DKBCOBCGBCBBCKBCOBCGBCBBk2ByBBOyBB+CVBLVB74C-BBhrV-BBhBYBDYBtpZ0CBCmCBCBBDDDBDDBCBCLBCCCBFBCgCBCDBDHBCGBCbBCDBCEBCEEBFBCzKBDYBCYBCeBCYBCeBCYBCeBCYBCeBCYBCHB15BJBCTBHFB2uCjCB",!1)),Ll:()=>new _(I("hDZB7BqBqBBWBCHBC2BCBQCBuBCDECBBBDCCDEEBFFDEEBBBDDDCCCDCCBCCDEECDDBDDBBBHGDCOCBSCBDDCEEC4BCBFBDDDBCCFICBjCBDZBiGCCEEEBBBTccBhBBCBBECBCWCBDBCGDB0B0BBuBBCgBCK0BCDMCBgDCxBoBBo6CqBBDCB5XFBjkCIBC2D2DBqBBgCMBChBBnD0ECBHBCgDCBHBJFBLHBJHBJFBLHBJHBJNBDHBJHBJHBJEBCBBHEEBBBCBBJDBDBBJHBLCBCBBzIEEBEEcKFDBBJDBF2B2Bs1CvBBCEEBGCFCCBCCBEBGiDCBIICFFNlBBCGG0oesBCUaCoEMCBBBC+BCBGBCCCDICFCCDCCBBBCSCGGGCMCFCCDOCbEE2ZqBBGIBIvCBh6TGBNEBqhBZBumBnBBpEjBB8EKBCOBCGBCBBk4ByBB+DVB75CfBhsVfB8BYBnqZZBbGBCRBbZBbDBCCCBFBCKBbZBbZBbZBbZBbZBbZBbZBbZBbbBdYBCFBbYBCFBbYBCFBbYBCFBbYBCFBC15B15BBIBCTBHFB4vChBB",!1)),Lm:()=>new _(I("wVRBFLBPEBICCmEGG-OnHnHlFBBuIBBFgBgBKEEhFoFoF1mBgEgE2R72B72BsDkTkTxOFBvF+BBOjBjBBjBByVOORMBg-CBByHgGgG2OsBsBBDBGiDiDB+C+CBBB34bjnBjnBBEBvIzDzDdBB6DIBxCYYpDDBEBB2OXXqEtDtDWBBoDDBKngVngVuBBBh-BFBCpBBCIB0sBhBhB2K04D04DnrTDB9PCBpBBBnRMBhCBBCPPB9-P9-PBCBCGBCBByhM9BBqGGBud0Q0QsSAB",!1)),Lo:()=>new _(I("qFQQhIFFBCBxGBB7ZaBFDBuBfBCJBkBBBCiDBCZZBLLBBBDRRCdBe4CBMZZBfBWVBrBYBIKBGXBCGBRoBB8B1BBETTIJBROBFHBDBBDVBCGBCEEBCBERROBBCCBPBBLJJBEBFBBDVBCGBCBBCBBCBBgBDBCUUBBBRIBCCBCVBCGBCBBCEBETTQBBYMMBGBDBBDVBCGBCBBCEBEffBCCBBBQSSCFBECBCDBEBBCCCBEEBEEBBBELBX1B1BBGBCCBCWBCPBEbbBBBCBBDBBfFFBGBCCBCWBCJBCEBEffBBBCBBQBBSIBCCBCoBBDRRGCBJCBZFBGRBEXBCIBCDDBFB7BvBBCBBNFB8BBBCCCBDBCXBCCCBIBCBBKDDBDBYDBhBgCgCBGBCjBBcEB0DqBBVRRBEBFDBEEEBIIBBBFMBNyDyDBnKBCDBDGBCCCBCBDoBBCDBDgBBCDBDGBCCCBCBDOBC4BBCDBDiCBmBPByDrTBDQBCZBGqCBHHBIRBOSBPRBPMBCCBQzBBpBkCkCBhBBC0BBIEBDhBBCGGBkCBLeByBdBDEBMrBBFZB3BWBK0BBxFuBBSHB3BdBOBBLrBBbjBBqBCBLdByDDBCFBCBBE7hB7hBBCB4-C3BBZWBKGBCGBCGBCGBCGBCGBCGBCGBoR2B2BF1CBJCCB4CBFGGBpBBC9CBSfBxBPBhQ-tGBhC0wUBC2jBBkCnBBJrIBFPBLBBjCyByBBkCBqFoDoDEGBCCBCDBCWBezBBPxBB-BFBECCBMMBaBLWBacBIuBBuBEBDIBLEBCoBBYCBCHBVPBCFBEEEBwBBCEEBDDBDBDCCZBBEKBIPPBEBDFBDFBKGBCGByEiBBej9KBNWBFwBBloItLBDpDBkCCCBIBCMBCEBCCCBCCBCCBqDBiBqLBT-BBD1BBpBLB1DEBCmEBqDJBCsBBDeBEFBDFBDFBDCBkBLBCZBCSBCBBCOBDNBjB6DBmMcBEwBBwBfBOTBCHBHlBBLdBDjBBFHBhEtCBjDnBBJzBB9CzBBN2JBKVBLHB5EFBDCCBqBBCBBEDDBVBLWBKeBiCSBCBBLVBLZBHZBnB3BBHBBhCQQBCBCCBCcBrBcBEcBkBHBCbBc1BBLVBLSBORBvDoCB4FjBBnBDBCxJxJBoBBHBBRCBCBB5BcBLJJBUBrBRBvBUBcWBN0BB6BBBDOOBrBBhBYBbjBBeDDJiBBENNBuBBPDBWCCkBRBCYBUBBgCGBCCCBCBCOBCJBIuBBnBHBDBBDVBCGBCBBCEBETTNEBfJBCDDClBBCaaCtBtBBzBBTDBVCBfvBBVBBC5F5FBtBBqBDBlBvBBV8B8BBpBBOoCoCBZBmBGB6FrBB0GHBDDDBGBCBBCXBQCC-CHBDmBBRCCdLLBmBBIWWMtBBUTTBnCBoGgBBgBIBCkBBSyByBBcBxDGBCBBClBBWaaBEBCBBCfBPYYBnBBCBBlISBQCCBLBChBB9DwCwCB4cBnHjGBtyCgDBQvhBBSFBa68DBGmSB61GdBj3B4RBIeBSuCBSdBTvBB0BUBGSB0NnBB2MqCBGwFwFB0mHBqBfBiDyDBuwIiJBQeeBBBDPPBCBJrMBloCqDBGMBEIBIJBxzI2P2PBrBBiBiKiKBcBTrBBlPaBmHdBDwGwGBdBCCBCBBCGBDEBKiHiHBFBCDBCBBCOBCkGB8pBDBCaBCBBCDDCJBCDBCCCHFFCECBBBCBBCDDCICBCCDDBCGBCDBCDBCCCBIBCQBGCBCEBCQBlqE-2pBBhB9oEBDt0FBDwpHBQtTBjtC9QBjvBq6EBGppIB",!1)),Lt:()=>new _(I("lOGDnB2sH2sHBGBJHBJHBNQQwBAB",!1)),Lu:()=>new _(I("hCZBmDWBCGBiB2BCDOCDuBCBECEBBCCCBCCBBBDDBCBBCCBEBBCBBCECBCCDCCBCCBBBCCCBEEIJDCMCDQCDDDCCBC4BCIBBCBBDCCBCBCGCiJCCEJJHCCBBBCCCBCCBPBCIBkBDDBBBEWCGDDCBBDyBBxBgBCK2BCBMCD+CCDlBBq6ClBBCGGzW1CB0kCHHBpBBDCBhK0ECKgDCKHBJFBLHBJHBJFBMGCJHBpCDBNDBNDBNEBMDBnIFFECBDCBDEEBDBHGCBCBDDBLBBG+B+B9zCvBBxBCCBBBDGCBCBCDDJCBCgDCJCCFuqeuqeCqBCUaCoEMCE8BCLECBICFCCDCCEUCBDBCEBCOCBCBCCCBQCZs5Vs5VBYBmmBnBBpEjBB9EKBCOBCGBCBBr3ByBB+EVB75CfBhsVfBhCYBoqZZBbZBbZBbCCBGDBDDBCBCHBbZBbBBCDBDHBCGBcBBCDBCEBCEEBFBcZBbZBbZBbZBbZBbZBfYBiBYBiBYBiBYBiBYBiB2pE2pEBgBB",!1)),M:()=>new _(I("gYvDB0IGBoIsBBCCCBCCBCCpCKBxBUBRmDmDBFBDFBDBBCDBkBffBZB8CKB7BIBKZZBCBCIBCCBCEBsBCB8BIBrBXBCgBB3BCBCRBCGBLBBeCB5BCCBFBDBBDCBKLLBbbDCB5BCCBDBFBBDCBEffBEEMCB5BCCBGBCCBCCBVBBXFBCCB5BCCBFBDBBDCBICBLBBf8B8BBDBECBCDBKpBpBBDB4BCCBFBCCBCDBIBBMBBeCB5BCCBFBCCBCDBIBBMBBQNNBCB4BBBCGBCCBCDBKLLBeeBBBnCFFBEBCCCBGBTBB+BDDBFBNHBjDDDBHBMGBqCBBcECFBByBTBCBBGKBCjBBKlDlDBSBYDBFCBCCBDGBEDBOLBCLLBCBgWCBzdDBdCBeBBfBBhCfBKuBuBBBBC2D2DBjBjB3DLBFLB8GEB6BJBCcBDxBxBBsBBDLBVEBwBQBnBIBNCBfMB5BNBxBTB5ECBCUBFHHDCBnG-BBxWgBB--CCBuEhDhDBeBrRFBqDBB1udDBCJBhBBBxCBBxIEEFYYBDBF0C0CBzBzBBQBbRBOnBnBBGBaMBtBDBwBNBlBkCkCBMBNJJBuBuBBBBzBCCBBBDBBGBBCqBqBBDBGBBtHHBCBBx5TiXiXBOBRPBuejHjH2EEBn0BCBCBBGDBpBCBFmFmFB+R+RBCBiCEB+JBBuCFBnCKByBDB7DCB2BOBqBDDBLLBCBuBKBI+B+BBBBlBNBRBBtBNNBBBxBNBJDBCBB9CLBHDD+ELBWDB4BBBCGBDBBDCBKLLBDDBFBEEBkCIBCDDCDBCEBCPPBzCzCBQBYyCyCBSBsHGBDIBcBBzCQBrDMBmDOBhIOB2HFBCBBDDBCCCBuEuEBFBDGBEddBIBpBGBCDBJKKBJBvBPBnGHBoGHBCHBzCVBCNB7DFBECCBCCBFBCjCjCBDBCBBCEB8KDBKBBCxBxBBFBEEBYmnFmnFHOBpmLRBhuCEB8BGB5gBCCB1BBIDByCMMBslTslTBizEizEBsBBDWB-QEBEFBJHBDGBfDB1ECB89B2BBFxBBJPPXEBCOBxqBGBCQBDGBCBBCEBlDhFhFBFB4L+B+BBCB9PDB-HBB0HDDIBBG7O7OBFBuDGB29lYvHB",!1)),Mc:()=>new _(I("joC4B4BDCBJDBCBBzBBB7BCBHBBDBBLsBsB7BCBjC7B7BBBBJCCB2B2BB7B7BCHHBDDBLLnDBBCBBECBCCBLqBqBBBB+BDB+BBB7BCCBDBDBBCBBKBBdPPB7B7BBBBGCBCCBLrBrBBsCsCBBBHHBTBBrKBBgCsFsFBFFHDDBaaBLLBBBDGBWBBDFBDLLBBB5zBffiEIIBGBCBB7KDBDCBFBBCFBhHBB7BCCKCCBJJBEByExBxBGCCBDBCBB+BffFBBD9B9BDCBCEEBxBxBBGBJBBsFWW35EBB0-dBBD5C5CBzBzBBOBvEBBwBxBxBBFFBDDBBBvDBBDBBZuBuBCuDuDDBBGuHuHBCCBCCBCC0gZCCgEuBuBBBBFBB0DZZB8B8BxBCBKBBO+C+CBBBEBBCrFrFBBBgBBB7BBBCDBDBBDCBKLLB1C1CBBBIDDCDBCBBCmDmDBBBJBBErDrDBBBHCCBCBDuHuHBBBHDBDyDyDBBBJBBCuDuDCBBHoDoDCBBFmImIBBBK4H4HBEBCBBFDDCvEvEBBBJDBF1C1CeBB-BqGqGECCoGPPrDIID2G2GBDBFBBC-K-KBNNxBBBJBBCpvQpvQBBBlxD2BBpDBB0rYBBHFB",!1)),Me:()=>new _(I("okBBB1xF-wB-wBBCBCCBsshBCB",!1)),Mn:()=>new _(I("gYvDB0IEBqIsBBCCCBCCBCCpCKBxBUBRmDmDBFBDFBDBBCDBkBffBZB8CKB7BIBKZZBCBCIBCCBCEBsBCB8BIBrBXBCfB4BCCFHBFEEBFBLBBe7B7BFDBJVVBbbDBB6BFFBFFBDDBBBEffBEEMBB6BFFBDBCBBFVVBXXBEBC7B7BDCCBCBJIIBMMBff+BNNzBEE4BCCBBBGCBCDBIBBMBBe7B7BDHHGBBVBBdBB6BBBFDBJVVBeepCIIBBBC7C7CDGBNHBjDDDBHBMGBqCBBcEC4BNBCEBCBBGKBCjBBKnDnDBCBCFBCBBDBBaBBFCBRDBODDBHHQgWgWBBBzdCBeBBfBBfBBhCBBCGBJDDBJBKuBuBBBBC2D2DBjBjB3DCBFBBKHHBBB8GBBD7B7BCGBCCCDHBHJBDxBxBBMBCeBDLBVDBxBCCBDBCGGpBIBNBBhBDBDBBCCB5BCCBEECCB7BHBDBB5ECBCMBCGBFHHEBBnG-BBxWMBFEEBKB--CCBuEhDhDBeBrRDBsDBB1udFFBIBhBBBxCBBxIEEFaaBGG4EBBbRBOnBnBBGBaKBvBCBxBDDBCBDBBoBkCkCBEBDBBDBBNJJwB0B0BCCBDBBGBBCrBrBBJJvHDDFx5Tx5TiXPBRPBuejHjH2EEBn0BCBCBBGDBpBCBFmFmFB+R+RBCBiCEB+JBBuCFBnCKByBDB8D3B3BBNBqBDDBLLBBByBDBDBBI+B+BBBBlBEBCHB-BNNB1B1BBHBLDBDgDgDBBBDCCBHHD+E+EEHBWBB6BBBEmBmBBFBEEBnCFBOECPBB2CHBDCBCYY1CFBCFFBCCBvHvHBCBHBBCBBcBB2CHBDCCBrDrDCDDBEBCmDmDCDDBCBCEBkIIBCBBhIBBCFFxEDBDBBFhBhBBIBpBFBDDBJKKBEBDCBvBMBCBBnGCCBBBCqGqGBFBCFBCzCzCBUBDGBCBBCBB7DFBECCBCCBFBCpCpCBEEC8K8KBMMB1B1BBDBGCCYmnFmnFHOBpmLLBECBhuCEB8BGB5gBgCgCBCByC5lT5lTBizEizEBsBBDWBhRCBSHBDGBfDB1ECB89B2BBFxBBJPPXEBCOBxqBGBCQBDGBCBBCEBlDhFhFBFB4L+B+BBCB9PDB-HBB0HDDIBBG7O7OBFBuDGB29lYvHB",!1)),N:()=>new _(I("wBJB5DBBGDDBBBitBJBnEJBnGJB9MJB3DJBFFBtDJB3DJB3DJBDFBvDMB0DJBJGBoDJBpDGBISBuDJBhDJB3DJBnCTBtIJBnCJBwWTBybCBwHJBHJBXJBtJJBhEKBmFJBHJB3FJB3CJBnEJBHJB3gBEEBEBHJBnGyBBDEB3W7BBvCVB3TdBqrBqYqYaIBPCB4KDBrEJBfHBCOBhBJBoBOBh7cJB9FJBhKFB7EJBnBJBnGJBXJB3CJB3MJB34UJBuPsBBN4BBSBB2KaBlBDBeJJnEEBrGJBvdHBaGBoBIBsCEBXFBhFBBDPBDtBBhCIB1BBBfCBsCEBpDHBZHBqBGBrKFBxBJBHJB3IeB-EJBrBDBxDGBnEdBhEJB9BJBxEJBITB8HJB3KJB3DJB3LJBnDJBHTBtCLBlNSB+CJB3UJB3CcBkHJBnCJB3BJBnLJBnDUBshBuDBimPJBnpCJB3CJBnEJBCGBvQJBnIWB+KCB6nXJBnuBTBNTBtDYB2iBxBBhqCJBnNJB3PJB4HJBtWIBhEJB4Y6BBCCBCDBtCsBBCOBjeMBk3CJB",!1)),Nd:()=>new _(I("wBJnxBJnEJnGJ9MJ3DJ3DJ3DJ3DJ3DJ3DJ3DJ3DJ3DJhDJ3DJnCJ3IJnCJn6BJnBJtJJhEJnFJHJ3FJ3CJnEJHJnuiBJnVJnBJnGJXJ3CJ3MJ34UJnsBJnkCJHJ9YJhEJ9BJxEJ3IJ3KJ3DJ3LJnDJHTtCJnNJnDJ3UJ3CJ3HJnCJ3BJnLJ3uQJnpCJ3CJnEJ3QJ37XJ12CxBhqCJnNJ3PJ4HJ2aJ30EJ",!0)),Nl:()=>new _(I("u3FCBwzCiBBDDB-zDaaBHBPCBs1dJBxyW0BBtOJJnEEBrhIuDBm8SCB",!1)),No:()=>new _(I("yFBBGDDBBB2pCFB5LFB5DCBmEGB6GGBSIByNJB2hBTB0jBJBhP20B20BEFBHJBnGPBqB3W3WB6BBvCVB3TdBqrB1kB1kBBCBrEJBfHBCOBhBJBoBOBxrdFBymWsBBiCDBSBB2KaBlBDB1pBHBaGBoBIBsCEBXFBhFBBDPBDtBBhCIB1BBBfCBsCEBpDHBZHBqBGBrKFBhLeB-EJBrBDBxDGBnETB8LTBmqBBBvNIBobSB0aUBn8SGB-YWBqhZTBNTBtDYBvqFIBid6BBCCBCDBtCsBBCOBjeMB",!1)),P:()=>new _(I("hBCBCFBCDBLBBEBBbCBCccCkBkBGEELBBEEE-VJJzOFBqBBB0BCCDDDtBBBVBBCBBOCCBBBrCDBnDsBsBBMBqHCB3BOBgBmImIBLLtE5D5D6DnMnMNwLwL7CLLBpFpFBNBCmBmBBCBoCrCrCBDBFBBwDFBsFlTlTBHB4EuTuTtBBBvCCBoCBB+ECBCCBmBKB6JBB5GBBhEGBCFBhFBBLGBdCB9DDB8BEB-BBBhCHBM9Z9ZBWBJTBCMBCLBfBBPBB6TDBeBB+hBNBwCBBgBJB0MVBgCDBhBBB8XDBCBBxDwEwEBtBBCfBDLBkNCBFJBDLBRNNjD7C7CjgdBBuICBkDLL0DFB9LDB3CBBpBCBCyByBBwBwBiDMBRBB9DDB-DBBRBB6HzqUzqUBxGxGBIBXiBBCNBCFFCBB2ECBCFBCDBLBBEBBbCBCccCCCBFB7MCB9UxBxB-MoXoXoGgBgBxIIBnBxDxDBFBjCGB6CDByO-J-JjBlElEBDBtBDB+FGBuDBBCDB-DDBxBBBwCDBFOOCCB5CFBsDrJrJBCCBzDzDBDBLBBCpDpD7HWBqDCBdMBtCjEjEBBB9HpIpIBBB8E9C9CBGB0CCBCEB+CJB4GgDgDBDBrBBBmUBBrCMBwFxjBxjBBDB97CBB8zOBBmEiCiCBDBJpRpRBBBoJDBoK9lT9lTovHEB07C-a-aBAB",!1)),Pc:()=>new _(I("-Cg-Hg-HBUU-u3BBBZCBwHAB",!1)),Pd:()=>new _(I("tB9qB9qB0BiyDiyDmgBqgCqgCBEBiwDDDgBBBFdd-NUUwDxszBxszBBmBmBLqFqFhzD-J-J",!1)),Pe:()=>new _(I("pB0B0BgB+1D+1DC-6B-6BqtC4B4BQ7T7TCff-hBMCxChBhBCGC1MUChCCCiBmhBmhBCECtBGCtNICEGCDBB-ozB6G6GeOCESSCCCrF0B0BgBGD",!1)),Pf:()=>new _(I("7F+6H+6HEddpuDCCFDDQEE",!1)),Pi:()=>new _(I("rFt7Ht7HDBBDaapuDCCFDDQEE",!1)),Po:()=>new _(I("hBCBCCBDECBLLBEEBcclCGGPBBI-V-VJzOzOBEBqB3B3BDDDtBBBVBBCBBOCCBBBrCDBnDsBsBBMBqHCB3BOBgBmImIBLLtE5D5D6DnMnMNwLwL7CLLBpFpFBNBCxDxDrCEBFBBwDFBsFlTlTBHBmY9D9DBBBoCBB+ECBCCBmBFBCDB6JBB5GBBhEGBCFBhFBBLGBdCB9DDB8BEB-BBBhCHBMjajaBJJBGBJIBDDBDCBEKBCCCBIB7kDDBCBBxDwEwEBFFBBBDDDBHBCBBCDDBLLBDBCJBDDBCCCBLBDCBtNCB6B+F+FjgdBBuICBkDLL0DFB9LDB3CBBpBCBCyByBBwBwBiDMBRBB9DDB-DBBRBB6HlxUlxUBFBDXXVBBDDBECBCDBICBHCCB2E2EBBBCCBDECBLLBEEBcclBDDB7M7MBBB9UxBxB-MoXoXoGgBgBxIIBnBxDxDBFBjCGB6CDB0ZlElEBDBtBDB+FGBuDBBCDB-DDBxBBBwCDBFOOCCB5CFBsDrJrJBCCBzDzDBDBLBBCpDpD7HWBqDCBdMBtCjEjEBBB9HpIpIBBB8E9C9CBGB0CCBCEB+CJB4GgDgDBDBrBBBmUBBrCMBwFxjBxjBBDB97CBB8zOBBmEiCiCBDBJpRpRBBBoJDBoK9lT9lTovHEB07C-a-aBAB",!1)),Ps:()=>new _(I("oBzBzBgB-1D-1DC-6B-6B-rCEEnB4B4BQ7T7TCff-hBMCxChBhBCGC1MUChCCCiBmhBmhBCECaTTCECtNICEGCDipzBipzB4GeeCMCESSCCCrFzBzBgBEEDAB",!1)),S:()=>new _(I("kBHHRCBgBCCcCCkBEBCBBDCCBCBDEEfgBgBrODBNNBGGBCCCBPB2DPPBxDxDsErIrIBBB3DCBDDDBvGvGLUUB4H4HIBBpEqLqLBHHB2H2H-DjEjEBGBlEwGwGqBmGmGiGCBQCCBBBDFBVECmEHBCFBCBBGDBmGBBxXJB0WuLuLlL+E+EBgBBiLJBKIBhiBCCBBBMCBOCBOCBOBBmCOOoBCBOCBUhBB-BBBCDBCBBLCCBBBGFBCECFMMBFFBDBGDBC7B7BBFFB2LBFcBD+HBXKByCtCBXnTBtBwBBDeBLyMBX+BBFfBD1LBDpEBmHFBmLBBvBZBC4CBN1GBbPBFOOBNNWBBHBB8CBB0HBBFJBhBlBBKRRBdBMdBJQQBeBLmBBQ-JBhuG-BBx0V2BB6RWBKBBoDBB+EDBLDB+RCBiHPPB+9T+9TpEgBBuLPBhCBB3BHBtBDBjDCCBBBD7E7EHRRBBBgBCCcCCiEGBCGBOBB6JIB6BQBDCBCMBEwBwBBrBB7zBBBwSmWmWBiKiKBGBnjC2kC2kCBbBr6SDBG3qU3qUk7DvHBLCBEzNBHWBQQBgDzDB9B1HBLmBBD7BBGCBXBBIdBF8BBWhCBE7F7FB1CBrbaagBaagBaagBaagBaa9B-PB4BDBzBHBCNBCBBp2BwNwNttCEE+DiOiOBvIvIBqBBFjDBNOBDOBCOBCkBBYgFB5BcBOrBBFIBIBBPFB7E4eBEQBEMBE5GBHLBFQQBKBF3BBJJBHnBBJdBDLBFBBPIBoB3KBJNBDMBEKBE4BBCFFBOBDLBFJBIyEBC7CBLAB",!1)),Sc:()=>new _(I("kB+D+DBCBqnB8D8DzPBBzPBBI2H2HoImSmS8sClmClmCBgBB37hBkuVkuVtD7E7E8GBBEBB3-HDB-4wBxtCxtC",!1)),Sk:()=>new _(I("+CCCoCHHFEEqQDBNNBGGBCCCBPB2DPPBjoBjoB15FCCBBBMCBOCBOCBOBB9kEBBkzdWBKBBoDBBxePPBniUniUBPB8bCCjF4g9B4g9BBDB",!1)),Sm:()=>new _(I("rBRRBBB+BCCuBFFmBgBgB-XwQwQBBB8xGOOoBCBOCBsEoBoBBDBHlClCBDBGBBFGDIgBgBBDDCgBgBBqIBhBBB7CffBXBpBFB2OKK3BHBwDxKxKBDBDeBLPBhIiEBX+BBFfBDhIBxBUBDFB9+zB5Z5ZCCBlFRRBBB+BCCkEHHBCBitDBBhrwBx+Bx+BagBgBagBgBagBgBagBgBat5Ft5FB-uC-uCBHB",!1)),So:()=>new _(I("mFDDFCCyerIrIBgEgEBvGvGLUUB4H4HkQ2L2LjEFBClElEwGqBqBoMCBQCCBBBDFBVECmEHBCFBCBBGDBmGBBxXJB0WzWzW+EhBBiLJBKIBksBBBCDBCBBLCCBHHBEBCECFMMBPPCBBC7B7BBKKBDBDDBCBBCBBCGBCeBDBBCCCBdBtIHBFTBDGBDwCBCdBanBBHnCBXKByCtCBX2FBCIBC1BBJuDBC3HBtBrBBhC-HBhQvBBWBBHmBBDpEBmHFBmLBBvBZBC4CBN1GBbPBFOOBNNWBBHBBxKBBFJBhBlBBKRRBdBMdBJQQBeBLmBBQ-JBhuG-BBx0V2BBibDBLBBC+R+RBBBqqUPBuLPBhCBB3BHBuBCBlPEEFBBOBB6JIB6BQBDCBCMBEwBwBBrBB7zBBBwSpgBpgBBGBnjC2kC2kCBGBFQBr6SDBG3qU3qUk7DvHBLCBEzNBHWBQPBhDzDB9B1HBLmBBD7BBGCBXBBIdBF8BBWhCBE7F7FB1CBqlB-PB4BDBzBHBCNBCBBp2B96C96CiEyWyWBqBBFjDBNOBDOBCOBCkBBYgFB5BcBOrBBFIBIBBPFB7E6HBG4WBEQBEMBE5GBHLBFQQBKBF3BBJJBHnBBJdBDLBFBB-B3KBJNBDMBEKBE4BBCFFBOBDLBFJBIyEBC7CBLAB",!1)),Z:()=>new _(I("gBgEgEgvFgsCgsCBJBeBBGwBwBh9DAB",!1)),Zl:()=>new _(I("ohIA",!0)),Zp:()=>new _(I("phIA",!0)),Zs:()=>new _(I("gBgEgEgvFgsCgsCBJBlBwBwBh9DAB",!1)),ASCII_Hex_Digit:()=>new _(I("wBJIFbF",!0)),Alphabetic:()=>new _(I("hCZBHZBwBLLFGGBVBCeBCpOBFLBPEBICC3CeeBQBCBBDDBCHHCCBCCCBSBCyCBCqEBJlFBClBBDHHBnBBoBNBCCCBCCBCCJaBFDBeKBG3BBCGBPlDBCHBFHBFCBLCBDRRBuBBOkDBZgBBKBBFGGBWBDSBUYBIKBGXBCGBIJJBoBBLLBEGBHrCBCPBCCBFOBOSBCHBDBBDVBCGBCEEBCBEHBDBBDBBCJJFBBCEBNBBLFFBBBCFBFBBDVBCGBCBBCBBCBBFEBFBBDBBFIIBCBCSSBEBMCBCIBCCBCVBCGBCBBCEBEIBCCBCBBEQQBCBWDBFCBCHBDBBDVBCGBCBBCEBEHBDBBDBBKBBFBBCEBORRBCCBEBECBCDBEBBCCCBEEBEEBBBELBFEBECBCCBEHHpBMBCCBCWBCPBEHBCCBCCBJBBCCBCBBDDBdDBCHBCCBCWBCJBCEBEHBCCBCCBJBBGCBCDBOCBNMBCCBCoBBDHBCCBCCBCGGBCBIEBXFBCCBCRBEXBCIBCDDBFBJFBCCCBGBTBBO5BBGGBH0B0BBECBDBCXBCCCBRBCCBDEBCHHPDBhBgCgCBGBCjBBFSBFPBCjBBkC2BBCDDBDBR-BBLDBDlBBCGGDqBBCsKBCDBDGBCCCBCBDoBBCDBDgBBCDBDGBCCCBCBDOBC4BBCDBDiCBmBPBR1CBDFBErTBDQBCZBGqCBEKBITBMUBNTBNMBCCBCBBNzBBDSBPFFkC4CBIqBBGlCBLeBCLBFIBYdBDEBMrBBFZB3BbBF+BBDTBzBYYBMMBBByBzBBCOBCHB0BpBBDDBLrBBCKBP2BBXCBLjBBDKBGqBBDCBqBDBCFBCBBEGGB+FBUhBBM1IBDFBDlBBDFBDHBCGCBdBD0BBCGBCEEBBBCGBEDBDFBFMBGCBCGB1DOORMBmDFFDJBCEEBDBHGCBCBCKBDDBGEBFSSBnBBuZzBB34BkHBHDBEBBNlBBCGGD3BBIRRBVBKGBCGBCGBCGBCGBCGBCGBCGBCfBwB2O2OBBBaIBIEBDEBF1CBHCBC5CBCDBGqBBC9CBSfBxBPBhQ-tGBhCs0VBkCtBBDsIBEPBLBBVuBBGHBEwDBoBIBDmDBDxCBVUBCgBBZzBBNjCBCtBtBBEBECCBBBLgBBGiBBOcBEyBBCLBQRRBOBLEBC2BBKNBTWBEkCBCCCZCBDPBDDBMFBDFBDFBKGBCGBCqBBCNBH6DBWj9KBNWBFwBBloItLBDpDBnBGBNEBGLBCMBCEBCCCBCCBCCBqDBiBqLBT-BBD1BBpBLB1DEBCmEBlBZBHZBM4CBEFBDFBDFBDCBkBLBCZBCSBCBBCOBDNBjB6DBmC0BBsIcBEwBBwBfBOdBGqBBGdBDjBBFHBCEBrB9EBTjBBFjBBFnBBJzBBNKBCOBCGBCBBCKBCOBCGBCBBEzBBN2JBKVBLHBZFBCpBBCIBmCFBDCCBqBBCBBEDDBVBLWBKeBiCSBCBBLVBLZBHZBnB3BBHBBhCDBCBBGHBCCBCcBrBcBEcBkBHBCbBc1BBLVBLSBORBvDoCB4ByBBOyBBOnBBjBbBEGGBVB7HpBBCBBEBBRFBzBCBEcBLJJBUBrBRBvBUBcWBKlCBsBEBL4BBKOOBXBYyBBSDBJiBBEKKB+BBCDBKBBLCCkBRBChBBDHHBCB-BGBCCCBCBCOBCJBI4BBYDBCHBDBBDVBCGBCBBCEBEHBDBBDBBEHHGGBdJBCDDClBBCJBCDDCDBCBBECCtBhCBCCBCDBVCBfhCBDBBC5F5FB0BBDGBaFBjB+BBCEE8B1BBDoCoCBZBDNBWGB6F4BBoD-BBgBHBDDDBGBCBBCdBCBBDBBDDB+CHBDtBBDFBCCCBccBxBBDJBSnCBGTTBnCBoDHB5CgBBgBIBCsBBCGBCyByBBcBDVBCNBqCGBCBBCrBBECCBCCBBBCDDBZZBEBCBBCkBBCBBCDBCYYBqBBlIWBKQBCoBBECBwDwCwCB4cBnDuDBSjGBtyCgDBQvhBBSFBa68DBGmSB61GuBBy2B4RBIeBSuCBSdBTvBBRDBgBUBGSBxNsBB0G-BBhBYBDYBtBqCBF4BBIQBhCBBCNNBFBK1mHBqBfBiDyDB+vIDBCGBCBBCiJBQeeBBBDPPBCBJrMBloCqDBGMBEIBIJBFi7Fi7FBzCBCmCBCBBDDDBDDBCBCLBCCCBFBCgCBCDBDHBCGBCbBCDBCEBCEEBFBCzKBDYBCYBCeBCYBCeBCYBCeBCYBCeBCYBCHB15BeBHFB2GGBCQBDGBCBBCEBG9BBiBxDxDBrBBLGBRiKiKBcBTrBBlPbBlHdBDwGwGBdBCVBJBBhHGBCDBCBBCOBCkGB8BjCBEEE1lBDBCaBCBBCDDCJBCDBCCCHFFCECBBBCBBCDDCICBCCDDBCGBCDBCDBCCCBIBCQBGCBCEBCQB1TZBHZBHZB3zD-2pBBhB9oEBDt0FBDwpHBQtTBjtC9QBjvBq6EBGppIB",!1)),Dash:()=>new _(I("tB9qB9qB0BiyDiyDmgBqgCqgCBEB+BoBoBQnMnMlgDDDgBBBFdd-NUUwDxszBxszBBmBmBLqFqFhzD-J-J",!1)),Emoji:()=>new _(I("jBHHGJBwDFFu8HNN5GXX7CFBQBBwLBBNnFnFaKBFCBoGoHoHBLLK7B7BBCBCEBKGDBDDFDDCBBDIEBJJBBBGCCGLBMBBDCCBCCTDDBTTBEBCCCBEEBGGDBBFBBMBBGBBDGGBECBVVBGGBEBCDBDFFDDDBEBCDDCCCHEEHLLBQQDFFCFFBBBCMMBxBxBBBBKeP1LBBwOCBUBB0BFF7mBNN6SCCrrvDrGrGhFBBNBBPDDBIBsCZBCBBYVVDIBWBBvFhBBDvDBDBBCCBDyCBDCBCmIBC+BBMFBCXBIBBDHBNDDBCBDFFBOOBDDJBBKGGBBBNCBJCBDCCFHHEHHB0CBxBlCBGHBDDBEJBECCBEEDJBkHLBF8I8IBtBBCJBC4FBxDMBEKBE4BBCFFBOBDLBFJB",!1)),Emoji_Component:()=>new _(I("jBHHGJB0+H2G2Gsp3B3+8B3+8BBYB8PEBxtBDBtzhY-CB",!1)),Emoji_Modifier:()=>new _(I("7-8DE",!0)),Emoji_Modifier_Base:()=>new _(I("9wJ8G8GRDB4jzD9B9BBBBDDDBBB2DBBDKBWSBEFFBBBCCBICCZqGqGBFFWFFBvFvFBBBEEB0CRRBBBKMMgSDDJHBHKKBIBDCB5B+B+BBCCBCCSCBCMBmHCBrBIB",!1)),Emoji_Presentation:()=>new _(I("64IBBuGDBEDDqQBBWBBzBLBsBUUOJJBSSBGGBJJGWWIBBCFFDIIFBBdkBkBCFFBBBC+B+BBBBZPP8aBB0BFFvlxDrGrG-FDDBIBsCZBCZZVDDBDBCCBWBBvFgBBNIBClCBCVBNqBBFEBNQBEEEBlCBCCCB5FBD+BBODBCXBTbbBOO3C0CBxBlCBHEEBBBDDBEDBMBBIIBkHLBF8I8IBtBBCJBC4FBxDMBEKBE4BBCFFBOBDLBFJB",!1)),Extended_Pictographic:()=>new _(I("pFFFu8HNN5GXX7CFBQBBwLBBNnFnFaKBFCBoGoHoHBLLK7B7BBCBCEBKGDBDDFDDCBBDIEBJJBBBGCCGLBMBBDCCBCCTDDBTTBEBCCCBEEBGGDBBFBBMBBGBBDGGBECBVVBGGBEBCDBDFFDDDBEBCDDCCCHEEHLLBQQDFFCFFBBBCMMBxBxBBBBKeP1LBBwOCBUBB0BFF7mBNN6SCCrrvDoBoBBCBlDLBQBBQPPBmBmBBIBxDBBNBBPDDBIBU3BBcOBLVVDIBCDBKWBH7FBDvDBDBBCCBDyCBDCBCDBG9HBC+BBMFBCXBIBBDHBNDDBCBDFFBOOBDDJBBKGGBBBNCBJCBDCCFHHEHHB0CBxBlCBGHBDQBECCBEBDMB7GlBBNDB5BHBLFBpBHBfBBNDBDNBKmBBNuBBCJBC4FB5CHBPxEBhI9fB",!1)),Hex_Digit:()=>new _(I("wBJIFbFq1-BJIFbF",!0)),Lowercase:()=>new _(I("hDZBwBLLFlBlBBWBCHBC2BCBQCBuBCDECBBBDCCDEEBFFDEEBBBDDDCCCDCCBCCDEECDDBDDBBBHGDCOCBSCBDDCEEC4BCBFBDDDBCCFICBjCBDiBBIBBfEBhDsBsBCEEDDBTccBhBBCBBECBCWCBDBCGDB0B0BBuBBCgBCK0BCDMCBgDCxBoBBo6CqBBCDB5XFBjkCIBC2D2DB+FBiC0ECBHBCgDCBHBJFBLHBJHBJFBLHBJHBJNBDHBJHBJHBJEBCBBHEEBBBCBBJDBDBBJHBLCBCBB6DOORMBuDEEBEEcKFDBBJDBFiBiBBOBFsasaBYBn6BvBBCEEBGCFCCBCCBGBEiDCBIICFFNlBBCGG0oesBCUaCBBBmEMCBBBC8BCBIBCCCDICFCCDCCBBBCSCGGGCMCFCCDOCWDBCCCBBB2ZqBBCNBHvCBh6TGBNEBqhBZBumBnBBpEjBB8EKBCOBCGBCBBkODDBBBCpBBCIBmoByBB+DVB75CfBhsVfB8BYBnqZZBbGBCRBbZBbDBCCCBFBCKBbZBbZBbZBbZBbZBbZBbZBbZBbbBdYBCFBbYBCFBbYBCFBbYBCFBbYBCFBC15B15BBIBCTBHFBmI9BB1lChBB",!1)),Math:()=>new _(I("rBRRBBBgBeeCuBuBFmBmBgB5W5WBBBDbbBDDBBBwQCBuwGccBBBMEEOPPBCBWEBMEBiCMBFEEBFFBDBTFFDJBCDDBEBHEEBDDBCCBBBCFBENBClClCBWBCFBCBBFBBFfBCHHBPPBqIBJDBVBB7CffBZBCZZMGB+NBBNJBFFBFBBDBBEEBPCCDFBMHBGBB6BCCeDBKCBxK-BBhI-PBxBUBDFB9+zB4Z4ZBEBCjFjFRCBeCCeCCkEHHBCBitDBBhrwBwoBwoBBzCBCmCBCBBDDDBDDBCBCLBCCCBFBCgCBCDBDHBCGBCbBCDBCEBCEEBFBCzKBDjJBDxBBhwFDBCaBCBBCDDCJBCDBCCCHFFCECBBBCBBCDDCICBCCDDBCGBCDBCDBCCCBIBCQBGCBCEBCQB1BBB-uCIB",!1)),Quotation_Mark:()=>new _(I("iBFFkEQQ96HHBaBBowDqOqOBCBOCBixzBDB+FFF7CBB",!1)),Terminal_Punctuation:()=>new _(I("hBLLCMMBEE-ZJJiQ6B6BpCPPCCB1FsBsBBJBCsHsHB3B3BBEBCHBgBmImIB1nB1nBBtFtFFFB4JBB2YHBmY9D9DBBBoCBB+ECBEoBoBBCBDBB7JBBjLDBjFBBLBBCCBeCB8FEB-BBBldYYBKKBBBwlDCBzJOOFLLCBBEBBtNBB8ndBBuICBkHEB-LBB3CBBgD4E4EBBB0ECBgERRB6H6HnxUDDB6B6BBBBCDBqFLLCMMBEEiCDD7hBxBxBnkBoGoG3JBB5EFBlCFB6CDB5dEBtBDB+FGBxDDBgECBiEBBHRRB5C5CBDBtDrJrJB2D2DBBBNBBnLDBEOBqDBB6HCBmQCC8HBB4CBBFBB-MCBuBmUmUBrCrCBspBspBBDB6vRBBmEiCiCBBBLqRqRBoJoJBnwTnwTovHDB",!1)),Uppercase:()=>new _(I("hCZBmDWBCGBiB2BCDOCDuBCBECEBBCCCBCCBBBDDBCBBCCBEBBCBBCECBCCDCCBCCBBBCCCBEEIJDCMCDQCDDDCCBC4BCIBBCBBDCCBCBCGCiJCCEJJHCCBBBCCCBCCBPBCIBkBDDBBBEWCGDDCBBDyBBxBgBCK2BCBMCD+CCDlBBq6ClBBCGGzW1CB0kCHHBpBBDCBhK0ECKgDCKHBJFBLHBJHBJFBMGCJHBpCDBNDBNDBNEBMDBnIFFECBDCBDEEBDBHGCBCBDDBLBBGbbBOBUzZzZBYBx5BvBBxBCCBBBDGCBCBCDDJCBCgDCJCCFuqeuqeCqBCUaCoEMCE8BCLECBICFCCDCCEUCBDBCEBCOCBCBCCCBQCZs5Vs5VBYBmmBnBBpEjBB9EKBCOBCGBCBBr3ByBB+EVB75CfBhsVfBhCYBoqZZBbZBbZBbCCBGDBDDBCBCHBbZBbBBCDBDHBCGBcBBCDBCEBCEEBFBcZBbZBbZBbZBbZBbZBfYBiBYBiBYBiBYBiBYBiB2pE2pEBgBBvgCZBHZBHZB",!1)),White_Space:()=>new _(I("JEBTlDlDbgvFgvFgsCKBeBBGwBwBh9DAB",!1))})),G(Ir,"SCRIPTS",new _c({Adlam:()=>new _(I("go6DrCFJFB",!0)),Ahom:()=>new _(I("g4lCaDOFW",!0)),Anatolian_Hieroglyphs:()=>new _(I("ggxCmS",!0)),Arabic:()=>new _(I("gwBEBCFBCNBCCBCfBCJBMZBCrDBChBBxCvBBxHhBBGqCBCcBxy8BtPBDvEBhBPBxDEBCmEBk7DeBkCFBJIBiBFBh43BDBCaBCBBCDDCJBCDBCCCHFFCECBBBCBBCDDCICBCCDDBCGBCDBCDBCCCBIBCQBGCBCEBCQB1BBB",!1)),Armenian:()=>new _(I("xpBlBDxBDCks9BE",!0)),Avestan:()=>new _(I("g4iC1BEG",!0)),Balinese:()=>new _(I("g4GsCCxB",!0)),Bamum:()=>new _(I("g1pB3CpowB4R",!0)),Bassa_Vah:()=>new _(I("w26CdDF",!0)),Batak:()=>new _(I("g+GzBJD",!0)),Bengali:()=>new _(I("gsCDBCHBDBBDVBCGBCEEBCBDIBDBBDDBJFFBCCBDBDYB",!1)),Beria_Erfe:()=>new _(I("g17CYDY",!0)),Bhaiksuki:()=>new _(I("ggnCICsBCNLc",!0)),Bopomofo:()=>new _(I("qXB6wLqBxDf",!0)),Brahmi:()=>new _(I("ggkCtCFjBKA",!0)),Braille:()=>new _(I("ggK-H",!0)),Buginese:()=>new _(I("gwGbDB",!0)),Buhid:()=>new _(I("g6FT",!0)),Canadian_Aboriginal:()=>new _(I("ggF-TxRlC7tgCP",!0)),Carian:()=>new _(I("g1gCwB",!0)),Caucasian_Albanian:()=>new _(I("wphCzBMA",!0)),Chakma:()=>new _(I("gokC0BCR",!0)),Cham:()=>new _(I("gwqB2BKNDJDD",!0)),Cherokee:()=>new _(I("g9E1CDFz7lBvC",!0)),Chorasmian:()=>new _(I("w9jCb",!0)),Common:()=>new _(I("AgCBbFBbuBBCOBCEBYgBgBiOmBBGEBDTB1DKKHCC+THHPEEhB9E9ElQiEiEB6mB6mB2MDBjJwvBwvBBBBoCBBsGBBCumBumBOIIBCBCFBCCBDmYmYBKBD2CBCKBEKBCOBShBB-BlBBCCBDFBCaBCQBqBCBF5UBXKBW-cBhIzTBDpEBhQ9CBzMUBCCCBXBQHBFDB8CBBE7C7CB0E0EBOBhBlBBKxBxBB+BBgBwCBwB5C5CBmFBhuG-BBhoWhBBnDCBmFJB1HhFhFsMPPBzuUzuUBxGxGBIBXiBBCSBCDB0ECCBeBbFBbKBLuBuBBhChCBFBCGBLEBjICBFsBBEIBxCMB0BsBBlHaBltuBDB96D8HBEzNBHWBQQBgDzDB9B1HBLmBBD9BBEQBJBBIdBF8BB2GTBNTBN2CBKYBoE0CBCmCBCBBDDDBDDBCBCLBCCCBFBCgCBCDBDHBCGBCbBCDBCEBCEEBFBCzKBDjJBDxBByjFjCBtC8BBjWrBBFjDBNOBDOBCOBCkBBLtFB5BZBCBBOrBBFIBIBBPFB7E4eBEQBEMBE5GBHLBFQQBKBF3BBJJBHnBBJdBDLBFBBPIBoB3KBJNBDMBEKBE4BBCFFBOBDLBFJBIyEBCmDBnghYffB+CB",!1)),Coptic:()=>new _(I("ifNxkKzDGG",!0)),Cuneiform:()=>new _(I("ggoC5cnDuDCEMjG",!0)),Cypriot:()=>new _(I("ggiCFBDCCBqBBCBBEDD",!1)),Cypro_Minoan:()=>new _(I("w8rCiD",!0)),Cyrillic:()=>new _(I("ggBkEBDoFBx6FKBhFtCtCojEfBhie-CBv8VBBhw4B9BBiBAB",!1)),Deseret:()=>new _(I("gghCvC",!0)),Devanagari:()=>new _(I("goCwCFODZh7nBfhwcJ",!0)),Dives_Akuru:()=>new _(I("gomCGBDDDBGBCBBCdBCBBDLBKJB",!1)),Dogra:()=>new _(I("ggmC7B",!0)),Duployan:()=>new _(I("ggvDqDGMEIIJDD",!0)),Egyptian_Hieroglyphs:()=>new _(I("ggsC1iBL68D",!0)),Elbasan:()=>new _(I("gohCnB",!0)),Elymaic:()=>new _(I("g-jCW",!0)),Ethiopic:()=>new _(I("gwEoCBCDBDGBCCCBCBDoBBCDBDgBBCDBDGBCCCBCBDOBC4BBCDBDiCBDfBEZBnvGWBKGBCGBCGBCGBCGBCGBCGBCGBjpfFBDFBDFBKGBCGBylvCGBCDBCBBCOB",!1)),Garay:()=>new _(I("gqjClBEcJB",!0)),Georgian:()=>new _(I("glElBBCGGDqBBCDBx8CqBBDCBhiElBBCGG",!1)),Glagolitic:()=>new _(I("ggL-Ch9sDGCQDGCBCE",!0)),Gothic:()=>new _(I("w5gCa",!0)),Grantha:()=>new _(I("g4kCDBCHBDBBDVBCGBCBBCEBDIBDBBDCBDHHGGBDGBEEB",!1)),Greek:()=>new _(I("wbDBCCBDDBCFFCCCBBBCCCBSBC+BBPPBnpGEBzBEBFEB1ChKhKBUBDFBDlBBDFBDHBCGCBdBD0BBCOBCNBDFBCSBDCBCIBoJ-xiB-xiB7uVuCBSgj0Bgj0BBkCB",!1)),Gujarati:()=>new _(I("h0CCBCIBCCBCVBCGBCBBCEBDJBCCBCCBDQQBCBDLBIGB",!1)),Gunjala_Gondi:()=>new _(I("grnCFCBCkBCBCFIJ",!0)),Gurmukhi:()=>new _(I("hwCCBCFBFBBDVBCGBCBBCBBCBBDCCBDBFBBDCBEIIBCBCIIBPB",!1)),Gurung_Khema:()=>new _(I("go4C5B",!0)),Han:()=>new _(I("g0LZBC4CBN1GBwBCCaIBPDBle-tGBhC-vUBhoWtLBDpDBpodBBNGBqgkB-2pBBhB9oEBDt0FBDwpHBQtTBjtC9QBjvBq6EBGppIB",!1)),Hangul:()=>new _(I("goE-HvxHBiI9CyDeiCei3dckUj9KNWFwBl9JeEFDFDFDC",!0)),Hanifi_Rohingya:()=>new _(I("gojCnBJJ",!0)),Hanunoo:()=>new _(I("g5FU",!0)),Hatran:()=>new _(I("gniCSCBGE",!0)),Hebrew:()=>new _(I("xsB2BBJaBFFBpp9BZBCEBCCCBCCBCCBIB",!1)),Hiragana:()=>new _(I("hiM1CBHCBi7-C+IBTeeBBBulQAB",!1)),Imperial_Aramaic:()=>new _(I("giiCVCI",!0)),Inherited:()=>new _(I("gYvDB2IBBlOKBbhXhXBCB8qEtBBDLBlPCBCMBCGBFHHEBBnG-BBtQBBjGgBB65DDBsDBBmrzBPBRNBwejHjH7iEl+uBl+uBBsBBDWBhRCBSHBDGBfDBz6rYvHB",!1)),Inscriptional_Pahlavi:()=>new _(I("g7iCSGH",!0)),Inscriptional_Parthian:()=>new _(I("g6iCVDH",!0)),Javanese:()=>new _(I("gsqBtCDJFB",!0)),Kaithi:()=>new _(I("gkkCiCLA",!0)),Kannada:()=>new _(I("gkDMCCCWCJCEDICCCDIBGCCDDJCC",!0)),Katakana:()=>new _(I("hlM5CBDCBxHPBxGuBBC3CBvgzBJBCsBBzisBDBCGBCBBCgJgJBBBzBPPBCB",!1)),Kawi:()=>new _(I("g4nCQCoBEc",!0)),Kayah_Li:()=>new _(I("goqBtBCA",!0)),Kharoshthi:()=>new _(I("gwiCDCBGHCCCcDCFJII",!0)),Khitan_Small_Script:()=>new _(I("k-7C84G84GB0OBqBAB",!1)),Khmer:()=>new _(I("g8F9CDJHJnPf",!0)),Khojki:()=>new _(I("gwkCRCuB",!0)),Khudawadi:()=>new _(I("w1kC6BGJ",!0)),Kirat_Rai:()=>new _(I("gq7C5B",!0)),Lao:()=>new _(I("h0DBBCCCBDBCXBCCCBVBDEBCCCBFBCJBDDB",!1)),Latin:()=>new _(I("hCZBHZBwBQQGWBCeBCgOBoBEB8wGlBBHwBBGDBGMBClCBiC-HByLOORMBuEBBHccSoBB42CfBj1elDBExCBVOBxZqBBCIBCDB38TGB7gBZBHZBmhCFBCpBBCIBm61BeBHFB",!1)),Lepcha:()=>new _(I("ggH3BEOEC",!0)),Limbu:()=>new _(I("goGeBCLBFLBFEEBKB",!1)),Linear_A:()=>new _(I("gwhC2JKVLH",!0)),Linear_B:()=>new _(I("gggCLCZCSCBCODNjB6D",!0)),Lisu:()=>new _(I("wmpBvBx1eA",!0)),Lycian:()=>new _(I("g0gCc",!0)),Lydian:()=>new _(I("gpiCZGA",!0)),Mahajani:()=>new _(I("wqkCmB",!0)),Makasar:()=>new _(I("g3nCY",!0)),Malayalam:()=>new _(I("goDMCCCyBCCCFFPDZ",!0)),Mandaic:()=>new _(I("giCbDA",!0)),Manichaean:()=>new _(I("g2iCmBFL",!0)),Marchen:()=>new _(I("wjnCfDVCN",!0)),Masaram_Gondi:()=>new _(I("gonCGBCBBCrBBECCBCCBHBJJB",!1)),Medefaidrin:()=>new _(I("gy7C6C",!0)),Meetei_Mayek:()=>new _(I("g3qBWqGtBDJ",!0)),Mende_Kikakui:()=>new _(I("gg6DkGDP",!0)),Meroitic_Cursive:()=>new _(I("gtiCXFTDtB",!0)),Meroitic_Hieroglyphs:()=>new _(I("gsiCf",!0)),Miao:()=>new _(I("g47CqCF4BIQ",!0)),Modi:()=>new _(I("gwlCkCMJ",!0)),Mongolian:()=>new _(I("ggGBBDCCBSBH4CBIqBB2t-BMB",!1)),Mro:()=>new _(I("gy6CeCJFB",!0)),Multani:()=>new _(I("g0kCGBCCCBCBCOBCKB",!1)),Myanmar:()=>new _(I("ggE-EhqmBeiDfxibT",!0)),Nabataean:()=>new _(I("gkiCeJI",!0)),Nag_Mundari:()=>new _(I("wm5DpB",!0)),Nandinagari:()=>new _(I("gtmCHDtBDK",!0)),New_Tai_Lue:()=>new _(I("gsGrBFZHKEB",!0)),Newa:()=>new _(I("gglC7CCE",!0)),Nko:()=>new _(I("g+B6BDC",!0)),Nushu:()=>new _(I("h-7CvsQvsQBqMB",!1)),Nyiakeng_Puachue_Hmong:()=>new _(I("go4DsBENDJFB",!0)),Ogham:()=>new _(I("g0Fc",!0)),Ol_Chiki:()=>new _(I("wiHvB",!0)),Ol_Onal:()=>new _(I("wu5DqBFA",!0)),Old_Hungarian:()=>new _(I("gkjCyBOyBIF",!0)),Old_Italic:()=>new _(I("g4gCjBKC",!0)),Old_North_Arabian:()=>new _(I("g0iCf",!0)),Old_Permic:()=>new _(I("w6gCqB",!0)),Old_Persian:()=>new _(I("g9gCjBFN",!0)),Old_Sogdian:()=>new _(I("g4jCnB",!0)),Old_South_Arabian:()=>new _(I("gziCf",!0)),Old_Turkic:()=>new _(I("ggjCoC",!0)),Old_Uyghur:()=>new _(I("w7jCZ",!0)),Oriya:()=>new _(I("h4CCCHDBDVCGCBCEDIDBDCICFBCEDR",!0)),Osage:()=>new _(I("wlhCjBFjB",!0)),Osmanya:()=>new _(I("gkhCdDJ",!0)),Pahawh_Hmong:()=>new _(I("g46ClCLJCGCUGS",!0)),Palmyrene:()=>new _(I("gjiCf",!0)),Pau_Cin_Hau:()=>new _(I("g2mC4B",!0)),Phags_Pa:()=>new _(I("giqB3B",!0)),Phoenician:()=>new _(I("goiCbEA",!0)),Psalter_Pahlavi:()=>new _(I("g8iCRIDNG",!0)),Rejang:()=>new _(I("wpqBjBMA",!0)),Runic:()=>new _(I("g1FqCEK",!0)),Samaritan:()=>new _(I("ggCtBDO",!0)),Saurashtra:()=>new _(I("gkqBlCJL",!0)),Sharada:()=>new _(I("gskC-ChsCH",!0)),Shavian:()=>new _(I("wihCvB",!0)),Siddham:()=>new _(I("gslC1BDlB",!0)),Sidetic:()=>new _(I("gqiCZ",!0)),SignWriting:()=>new _(I("gg2DrUQECO",!0)),Sinhala:()=>new _(I("hsDCBCRBEXBCIBCDDBFBEFFBEBCCCBGBHJBDCBt-gCTB",!1)),Sogdian:()=>new _(I("w5jCpB",!0)),Sora_Sompeng:()=>new _(I("wmkCYIJ",!0)),Soyombo:()=>new _(I("wymCyC",!0)),Sundanese:()=>new _(I("g8G-BhIH",!0)),Sunuwar:()=>new _(I("g+mChBPJ",!0)),Syloti_Nagri:()=>new _(I("ggqBsB",!0)),Syriac:()=>new _(I("g4BNC7BDCxIK",!0)),Tagalog:()=>new _(I("g4FVKA",!0)),Tagbanwa:()=>new _(I("g7FMCCCB",!0)),Tai_Le:()=>new _(I("wqGdDE",!0)),Tai_Tham:()=>new _(I("gxG+BCcDKHJHN",!0)),Tai_Viet:()=>new _(I("g0qBiCZE",!0)),Tai_Yo:()=>new _(I("g25DeCVJB",!0)),Takri:()=>new _(I("g0lC5BHJ",!0)),Tamil:()=>new _(I("i8CBBCFBECBCDBEBBCCCBEEBEEBBBELBFEBECBCDBDHHPUBm+kCxBBOAB",!1)),Tangsa:()=>new _(I("wz6CuCCJ",!0)),Tangut:()=>new _(I("g-7CgBgBB+3GBhQeBiDyDB",!1)),Telugu:()=>new _(I("ggDMCCCWCPDICCCDIBCCCBDDDJII",!0)),Thaana:()=>new _(I("g8BxB",!0)),Thai:()=>new _(I("hwD5BGb",!0)),Tibetan:()=>new _(I("g4DnCCjBFmBCjBCOCGFB",!0)),Tifinagh:()=>new _(I("wpL3BIBPA",!0)),Tirhuta:()=>new _(I("gklCnCJJ",!0)),Todhri:()=>new _(I("guhCzB",!0)),Tolong_Siki:()=>new _(I("wtnCrBFJ",!0)),Toto:()=>new _(I("w04De",!0)),Tulu_Tigalari:()=>new _(I("g8kCJBCDDClBBCJBCDDCDBCJBCBBJBB",!1)),Ugaritic:()=>new _(I("g8gCdCA",!0)),Unknown:()=>new _(I("4bBBHDBICCVuMuMnBBBzBBBE4B4BBGBcDBHKBvI9B9BBmDmDBMB8BBByBBBQddBCCMEBjBEBuHJJBDDBXXICCBBBFBBKBBDBBFHBCDBDGGBaaBEEHDBDBBXIIDGDBCCGDBDBBECBCGBFCCBFBSJBEKKEXXIDDGBBLIEBCCBNBFBBNGBIEEJBBDBBXIIDGGBKKBDDBEEBFBEDBDGGBTTBIBDHHBBBEFFBBBDCCDCBDCBECBNDBGCBEFFBCCBEBCNBWEBOEEYRRBKKEFFBFBDEEDBBFBBLGBXEEYLLGBBKEEFGBDEBEFFBLLELBOEE0BEEHDBRBBbEETCBZKKCBBICBCDBHCCJFBLBBELB7BDBekBBDCCGZZCYYBGGCIILBBFfBpClBlBBCBoBlBlBQOOBjBBnGCCBDBCBB6LFFBIICFFBqBqBFBBiBFFBIICFFBQQ6BFFBkCkCBhBhBBBBbFB3CBBHBB+UCB6CGBXIBZIBVLBOEEDLB-CBBLFBLFBbFB6CGBsBEBnCJBgBNNBCBNDBCCBrBBBGKBtBDBbFBMCB-BBBiCeeBMMBEBLFBPBBvBBBNTBuCnFnFBGB9BCBQCB-BEBsBBBMHBsBEB3QBBHBBnBBBHBBJGCgBBB2BQQPBBHUUBEEKmDmDNBBcOOBBBjBNBiBOBtEDB7UVBMUB14BBB-LEBuBCCBDBCBB5BGBDNBZIBI4BI-DhBBb6C6CBKB3GZBxC3C3CBoDoDBDBsB-C-C3CIBxBuzcuzcBBB4BIB9KTB5FHB+GTB9BCBLFB5BHBnCHBNFB1DKBfCBvCMMBCBiB4B4BBHBPBBLBBoDXBdJBHBBHBBHIBIII9BDB-DBBLFBl9KLBYDByBjoIBvLBBrDlBBILBGEBbGGCGDrUfBrBFB0BUUFDBGoEoEBCC-FCBHBBHBBHBBECBIIIBIBGBBNbbUDDQBBPhBB8DEBEDBuBCB5COOBBBCuBBvBhEBeCByBOBdDBlBIBfEBsBEBfmBmBBCBPpBB-EBBLFBlBDBlBDBpBHB1BKBNQQIDDMQQIDDBBB1BLB4JIBXJBJXBHrBrBKkCBHBBCtBtBDCBCBBYpCpCBGBKvBBUDDBDBiBCBcEBclBB5BDBVBBzBDDBDBJEEeBBEDBLGBKGBhCfBoBDBNIB3BCBeBBcEBbGBFLBIvCBqC2BB0BMB0BGBvBHBLFBnBCBeHBDvGBgBrBrBEBBDPBHHBKgBBvBHBrBVBblBBdTBYIBvCDBlBIBlCJBCBBaGBLFB2BTTBGBoBIBhDVVBJBTwBwBB8BBICCFQQMFB8BEBLFBFJJBDDBXXIDDGLLBDDBEEBCCBEBCEBIBBICBGKBLCCBCCnBLLCBBCFFLDDBGBDcB9CGGBcBpCHBLlFB3BBBnBhBBmCKBLFBOSB7BFBLFBVbBcBBQDBY4FB9BjDB0CLBJBBCBBJDDfDDBNNBHBLlCBJBBvBBBMaBpCHB0CMBqCGBL1CBJ3CBjBNBLFBKuBuBPJBeCBhBBBXPPBnCBIDDtBCBCDDKHBLFBHDDmBDDHGBLFBtBDBL1HBaGBSqBqBBBBe0CBCOBzBMB8clDBwDGGBJBlGryCBkDMB3iBJB88DEBoS41GB7Bl2BB6RGBgBLLBCByCLLBEBfBBHJBnCJBLIIWEBUvNB7BlGB8CEBaBBarBBsCDB6BGBS-BBGKBIIB3mHoBBhBgDB0D8vIBFIIDkJkJBNBCcBEBBCNBFHBtMjoCBsDEBOCBKGBLBBJ76DB+HCB1NFBYOBSOBvBBBYIB1D7BB3HJBoBBBjGUBnC5DBVLBVLB4CIBamEB2CoCoCDBBCBBDBBFNNCIIiCFFBJJIddFGGCCBI1K1KBlJlJB-V-VBNBGQQBuiBBgBFBH0GBISSBIIDGGBDB-BgBBCvDBuBCBPBBLDBD-JBgBQB7BEBCvOBrB1GBsBDBC-FBgBXXBGBD-GBIFFDQQmGBBRoBBtCDBLDBDwYBlCrCB+BhGBFccDCCBCCLFFCCCBEBCDBCECEDDCBBCICDCCBFFIKFCLLSEBEGGSzBBDtIBtBDBlDLBQBBQQQmBJBvF3BBeMBtBDBKGBDNBH5EB6eCBSCBOCB7GFBNDBCOBNDB5BHBLFBpBHBfBBNDBDNBKmBB5KHBPBBOCBMCB6BCCBCBRBBNDBLGB0EoDoDBjgBBh3pBfB-oEBBv0FBBypHOBvThtCB-QhvBBs6EEBrpIm8yVBCdBhD-DBxHvw-FB",!1)),Vai:()=>new _(I("gopBrJ",!0)),Vithkuqi:()=>new _(I("wrhCKCOCGCBCKCOCGCB",!0)),Wancho:()=>new _(I("g24D5BGA",!0)),Warang_Citi:()=>new _(I("glmCyCNA",!0)),Yezidi:()=>new _(I("g0jCpBCCDB",!0)),Yi:()=>new _(I("ggoBskBE2B",!0)),Zanabazar_Square:()=>new _(I("gwmCnC",!0))})),G(Ir,"FOLD_CATEGORIES",new _c({L:()=>new _(I("laA",!0)),LC:()=>new _(I("laA",!0)),Ll:()=>new _(I("hCZBmDWBCGBiBuBCEECDOCDuBCBECEBBCCCBCCBBBDDBCBBCCBEBBCBBCECBCCDCCBCCBBBCCCBEEIBBCBBCBBCOCDQCDBBCCCBBBC4BCIBBCBBDCCBCBCGC3HrBrBCEEJHHCCBCCCBCCBPBCIBkBJJCUCGDDCBBDyBBxBgBCK2BCBMCD+CCDlBBq6ClBBCGGzW1CB0kCHHBpBBDCBhK0ECKgDCKHBJFBLHBJHBJFBMGCJHBZHBJHBJHBJEBMEBMDBNEBMEBqJEEBHHxC9zC9zCBuBBxBCCBBBDGCBCBCDDJCBCgDCJCCFuqeuqeCqBCUaCoEMCE8BCLECBICFCCDCCEUCBDBCEBCOCBCBCCCBQCZs5Vs5VBYBmmBnBBpEjBB9EKBCOBCGBCBBr3ByBB+EVB75CfBhsVfBhCYBoyehBB",!1)),Lt:()=>new _(I("kOCCBCCBCClBCCtsHHBJHBJHBMQQwBAB",!1)),Lu:()=>new _(I("hDZB7BqBqBBWBCHBCuBCEECDOCDsBCDECBBBDCCDEEGDDECBDDDCCCDFFDEECDDECCGBBCBBCBBCOCBSCDBBCEECkBCEQCJDDBCCFICBEBCBBCCCBEEBCCBCBCEBDCCBDDIDDCBBEFBGLLBnFnFsBCCEEEBBBvBDBCdBCBBECBCWCBDBCGD1BvBBCgBCK0BCDMCBgDCyBlBBq6CqBBDCB5XFBjkCIBCvHvHERRzD0ECGGGC8CCBHBJFBLHBJHBJFBMGCJHBJNBzBBBNSSBPPBEEpL2B2Bs1CvBBCEEBGCHDDLiDCJCCFNNBkBBCGG0oesBCUaCoEMCE8BCLCCDICFFFCBBDSCMOCFCCDOCb9a9advCBi8UZBumBnBBpEjBB8EKBCOBCGBCBBk4ByBB+DVB75CfBhsVfB8BYBvyehBB",!1)),M:()=>new _(I("5cgBgBlgHAB",!1)),Mn:()=>new _(I("5cgBgBlgHAB",!1)),Emoji:()=>new _(I("8mJA",!0)),Extended_Pictographic:()=>new _(I("8mJA",!0)),Lowercase:()=>new _(I("hCZBmDWBCGBiBuBCEECDOCDuBCBECEBBCCCBCCBBBDDBCBBCCBEBBCBBCECBCCDCCBCCBBBCCCBEEIBBCBBCBBCOCDQCDBBCCCBBBC4BCIBBCBBDCCBCBCGCiJCCEJJHCCBBBCCCBCCBPBCIBkBJJCUCGDDCBBDyBBxBgBCK2BCBMCD+CCDlBBq6ClBBCGGzW1CB0kCHHBpBBDCBhK0ECKgDCKHBJFBLHBJHBJFBMGCJHBZHBJHBJHBJEBMEBMDBNEBMEBqJEEBHHuBPBUzZzZBYBx5BvBBxBCCBBBDGCBCBCDDJCBCgDCJCCFuqeuqeCqBCUaCoEMCE8BCLECBICFCCDCCEUCBDBCEBCOCBCBCCCBQCZs5Vs5VBYBmmBnBBpEjBB9EKBCOBCGBCBBr3ByBB+EVB75CfBhsVfBhCYBoyehBB",!1)),Math:()=>new _(I("ycGDCHHFMMDDDCHHFAB",!1)),Uppercase:()=>new _(I("hDZB7BqBqBBWBCHBCuBCEECDOCDsBCDECBBBDCCDEEGDDECBDDDCCCDFFDEECDDECCGBBCBBCBBCOCBSCDBBCEECkBCEQCJDDBCCFICBEBCBBCCCBEEBCCBCBCEBDCCBDDIDDCBBEFBGLLBnFnFsBCCEEEBBBvBDBCdBCBBECBCWCBDBCGD1BvBBCgBCK0BCDMCBgDCyBlBBq6CqBBDCB5XFBjkCIBCvHvHERRzD0ECGGGC8CCBHBJFBLHBJHBJFBMGCJHBJNBzBBBNSSBPPBEEpLiBiBBOBFsasaBYBn6BvBBCEEBGCHDDLiDCJCCFNNBkBBCGG0oesBCUaCoEMCE8BCLCCDICFFFCBBDSCMOCFCCDOCb9a9advCBi8UZBumBnBBpEjBB8EKBCOBCGBCBBk4ByBB+DVB75CfBhsVfB8BYBvyehBB",!1))})),G(Ir,"FOLD_SCRIPT",new _c({Common:()=>new _(I("8cgBgB",!1)),Greek:()=>new _(I("1FwUwU",!1)),Inherited:()=>new _(I("5cgBgBlgHAB",!1))})),Ir),Ae,ee=(Ae=class{static isUnsearchable(e){return e===Ae.RUNE_ERROR||e>=Ae.MIN_HIGH_SURROGATE&&e<=Ae.MAX_LOW_SURROGATE}static is32(e,t){let n=0,s=e.length;for(;n<s;){const i=n+Math.floor((s-n)/2),o=e.getLo(i),a=e.getHi(i);if(o<=t&&t<=a){const c=e.getStride(i);return(t-o)%c===0}t<o?s=i:n=i+1}return!1}static is(e,t){if(t<=Ae.MAX_LATIN1){for(let n=0;n<e.length;n++){if(t>e.getHi(n))continue;const s=e.getLo(n);if(t<s)return!1;const i=e.getStride(n);return(t-s)%i===0}return!1}return e.length>0&&t>=e.getLo(0)&&Ae.is32(e,t)}static isPrint(e){return e<=Ae.MAX_LATIN1?e>=32&&e<Ae.MAX_ASCII||e>=161&&e!==173:Ae.is(Ht.Print,e)}static simpleFold(e){if(Ht.CASE_ORBIT.has(e))return Ht.CASE_ORBIT.get(e);if(e<=Ae.MAX_ASCII){const t=V.toLowerCase(e);return t!==e?t:V.toUpperCase(e)}return e}static equalsIgnoreCase(e,t){if(e===t)return!0;if(e<0||t<0)return!1;if(e<=Ae.MAX_ASCII&&t<=Ae.MAX_ASCII)return 65<=e&&e<=90&&(e|=32),65<=t&&t<=90&&(t|=32),e===t;for(let n=Ae.simpleFold(e);n!==e;n=Ae.simpleFold(n))if(n===t)return!0;return!1}},G(Ae,"MAX_RUNE",1114111),G(Ae,"RUNE_ERROR",65533),G(Ae,"MAX_ASCII",127),G(Ae,"MAX_LATIN1",255),G(Ae,"MAX_BMP",65535),G(Ae,"MIN_FOLD",65),G(Ae,"MAX_FOLD",125251),G(Ae,"MIN_HIGH_SURROGATE",55296),G(Ae,"MAX_HIGH_SURROGATE",56319),G(Ae,"MIN_LOW_SURROGATE",56320),G(Ae,"MAX_LOW_SURROGATE",57343),G(Ae,"MIN_SUPPLEMENTARY_CODE_POINT",65536),Ae),Oa=class extends Error{constructor(r){super(r),this.name="RE2JSException"}},Oe=class extends Oa{constructor(r,e=null){let t=`error parsing regexp: ${r}`;e&&(t+=`: \`${e}\``),super(t),this.name="RE2JSSyntaxException",this.message=t,this.error=r,this.input=e}getDescription(){return this.error}getPattern(){return this.input}},lB=class extends Oa{constructor(r){super(r),this.name="RE2JSCompileException"}},kt=class extends Oa{constructor(r){super(r),this.name="RE2JSGroupException"}},OR=class extends Oa{constructor(r){super(r),this.name="RE2JSFlagsException"}},uu=class extends Oa{constructor(r){super(r),this.name="RE2JSInternalException"}};const Hh=256,ME=new Uint8Array(Hh);for(let r=0;r<Hh;r++)ME[r]=97<=r&&r<=122||65<=r&&r<=90||48<=r&&r<=57||r===95?1:0;let BB=null,hB=null;var Te,$=(Te=class{static emptyInts(){return[]}static isString(e){return typeof e=="string"||Object.prototype.toString.call(e)==="[object String]"}static typeName(e){return e===null||typeof e!="object"&&typeof e!="function"?e===null?"null":typeof e:Object.prototype.toString.call(e).slice(8,-1)}static checkPattern(e){if(!Te.isString(e))throw new TypeError(`The pattern must be a string, not ${Te.typeName(e)} (RE2JS.translateRegExp() converts a RegExp)`)}static checkInput(e){if(!Te.isString(e)&&!Te.isByteArray(e))throw new TypeError(`The input must be a string or a byte array (Uint8Array or number[]), not ${Te.typeName(e)}`)}static checkFlags(e){if(!Number.isInteger(e)||(e&-544)!==0)throw new OR("Flags should only be a combination of MULTILINE, DOTALL, CASE_INSENSITIVE, DISABLE_UNICODE_GROUPS, LONGEST_MATCH, LOOKBEHINDS")}static isByteArray(e){return Array.isArray(e)||Object.prototype.toString.call(e)==="[object Uint8Array]"}static isalnum(e){return V.CODES[0]<=e&&e<=V.CODES[9]||V.CODES.a<=e&&e<=V.CODES.z||V.CODES.A<=e&&e<=V.CODES.Z}static unhex(e){return V.CODES[0]<=e&&e<=V.CODES[9]?e-V.CODES[0]:V.CODES.a<=e&&e<=V.CODES.f?e-V.CODES.a+10:V.CODES.A<=e&&e<=V.CODES.F?e-V.CODES.A+10:-1}static escapeRune(e){let t="";if(ee.isPrint(e))Te.METACHARACTERS.indexOf(String.fromCodePoint(e))>=0&&(t+="\\"),t+=String.fromCodePoint(e);else switch(e){case V.CODES['"']:t+='\\"';break;case V.CODES["\\"]:t+="\\\\";break;case V.CODES["	"]:t+="\\t";break;case V.CODES[`
`]:t+="\\n";break;case V.CODES["\r"]:t+="\\r";break;case V.CODES["\b"]:t+="\\b";break;case V.CODES["\f"]:t+="\\f";break;default:{let n=e.toString(16);e<256?(t+="\\x",n.length===1&&(t+="0"),t+=n):t+=`\\x{${n}}`;break}}return t}static stringToRunes(e){const t=String(e),n=[];let s=0;for(;s<t.length;){const i=t.codePointAt(s);n.push(i),s+=i>ee.MAX_BMP?2:1}return new Int32Array(n)}static runeToString(e){return String.fromCodePoint(e)}static isWordRune(e){return e<Hh?ME[e]===1:!1}static emptyOpContext(e,t){let n=0;return e<0&&(n|=Te.EMPTY_BEGIN_TEXT|Te.EMPTY_BEGIN_LINE),e===10&&(n|=Te.EMPTY_BEGIN_LINE),t<0&&(n|=Te.EMPTY_END_TEXT|Te.EMPTY_END_LINE),t===10&&(n|=Te.EMPTY_END_LINE),Te.isWordRune(e)!==Te.isWordRune(t)?n|=Te.EMPTY_WORD_BOUNDARY:n|=Te.EMPTY_NO_WORD_BOUNDARY,n}static quoteMeta(e){return e.split("").map(t=>Te.METACHARACTERS.indexOf(t)>=0?`\\${t}`:t).join("")}static charCount(e){return e>ee.MAX_BMP?2:1}static toArray(e){const t=e.length,n=new Array(t);for(let s=0;s<t;s++)n[s]=e[s];return n}static stringToUtf8ByteArray(e){if(globalThis.TextEncoder)return BB||(BB=new TextEncoder),BB.encode(e);{let t=[],n=0;for(let s=0;s<e.length;s++){let i=e.charCodeAt(s);i<128?t[n++]=i:i<2048?(t[n++]=i>>6|192,t[n++]=i&63|128):(i&64512)===ee.MIN_HIGH_SURROGATE&&s+1<e.length&&(e.charCodeAt(s+1)&64512)===ee.MIN_LOW_SURROGATE?(i=ee.MIN_SUPPLEMENTARY_CODE_POINT+((i&1023)<<10)+(e.charCodeAt(++s)&1023),t[n++]=i>>18|240,t[n++]=i>>12&63|128,t[n++]=i>>6&63|128,t[n++]=i&63|128):(t[n++]=i>>12|224,t[n++]=i>>6&63|128,t[n++]=i&63|128)}return t}}static utf8ByteArrayToString(e){if(globalThis.TextDecoder){hB||(hB=new TextDecoder("utf-8"));const t=e instanceof Uint8Array?e:new Uint8Array(e);return hB.decode(t)}else{let t=[],n=0,s=0;for(;n<e.length;){let i=e[n++];if(i<128)t[s++]=String.fromCharCode(i);else if(i>191&&i<224){let o=e[n++];t[s++]=String.fromCharCode((i&31)<<6|o&63)}else if(i>239&&i<365){let o=e[n++],a=e[n++],c=e[n++],l=((i&7)<<18|(o&63)<<12|(a&63)<<6|c&63)-ee.MIN_SUPPLEMENTARY_CODE_POINT;t[s++]=String.fromCharCode(ee.MIN_HIGH_SURROGATE+(l>>10)),t[s++]=String.fromCharCode(ee.MIN_LOW_SURROGATE+(l&1023))}else{let o=e[n++],a=e[n++];t[s++]=String.fromCharCode((i&15)<<12|(o&63)<<6|a&63)}}return t.join("")}}},G(Te,"METACHARACTERS","\\.+*?()|[]{}^$"),G(Te,"EMPTY_BEGIN_LINE",1),G(Te,"EMPTY_END_LINE",2),G(Te,"EMPTY_BEGIN_TEXT",4),G(Te,"EMPTY_END_TEXT",8),G(Te,"EMPTY_WORD_BOUNDARY",16),G(Te,"EMPTY_NO_WORD_BOUNDARY",32),G(Te,"EMPTY_ALL",-1),Te);const UE=(r=[],e=0)=>{const t=Object.create(null);for(let n=0;n<r.length;n++){const s=r[n],i=e+n;t[s]=i,t[i]=s}return Object.freeze(t)};var Rr,Fs=(Rr=class{getEncoding(){throw Error("not implemented")}asCharSequence(){throw Error("not implemented")}asBytes(){throw Error("not implemented")}length(){throw Error("not implemented")}isUTF8Encoding(){return this.getEncoding()===Rr.Encoding.UTF_8}isUTF16Encoding(){return this.getEncoding()===Rr.Encoding.UTF_16}},G(Rr,"Encoding",UE(["UTF_16","UTF_8"])),Rr),dp=class extends Fs{constructor(r=null){super(),this.bytes=r}getEncoding(){return Fs.Encoding.UTF_8}asCharSequence(){return $.utf8ByteArrayToString(this.bytes)}asBytes(){return this.bytes}length(){return this.bytes.length}},kR=class extends Fs{constructor(r=null){super(),this.charSequence=r}getEncoding(){return Fs.Encoding.UTF_16}asCharSequence(){return this.charSequence}asBytes(){return $.stringToUtf8ByteArray(this.charSequence.toString())}length(){return this.charSequence.length}},ms=class{static utf16(r){return $.checkInput(r),new kR(r)}static utf8(r){return $.isByteArray(r)?new dp(r):new dp($.stringToUtf8ByteArray(r))}},Nt=class{static EOF(){return-8}constructor(){this.start=0,this.end=0}canCheckPrefix(){return!0}endPos(){return this.end-this.start}hasString(){return!1}hasAnyString(){return!1}prefixLength(){return 0}},hn,xR=(hn=class extends Nt{constructor(e,t=0,n=e.length){super(),this.bytes=e,this.start=t,this.end=n}hasString(e,t){const n=e.bytes;if(n.length===0)return!0;const s=this.indexOf(this.bytes,n,this.start+t);return s!==-1&&s<=this.end-n.length}hasAnyString(e,t){return e.automaton8().searchUTF8(this.bytes,this.start+t,this.end)}step(e){if(e+=this.start,e>=this.end)return Nt.EOF();const t=this.bytes[e]&255;if(t<128)return t<<3|1;let n,s,i=128,o=191;if(t>=194&&t<=223)n=2,s=t&31;else if(t>=224&&t<=239)n=3,s=t&15,t===224?i=160:t===237&&(o=159);else if(t>=240&&t<=244)n=4,s=t&7,t===240?i=144:t===244&&(o=143);else return hn.RUNE_ERROR_STEP;if(e+n>this.end)return hn.RUNE_ERROR_STEP;const a=this.bytes[e+1]&255;if(a<i||a>o)return hn.RUNE_ERROR_STEP;if(s=s<<6|a&63,n>2){const c=this.bytes[e+2]&255;if((c&192)!==128)return hn.RUNE_ERROR_STEP;if(s=s<<6|c&63,n>3){const l=this.bytes[e+3]&255;if((l&192)!==128)return hn.RUNE_ERROR_STEP;s=s<<6|l&63}}return s<<3|n}index(e,t){t+=this.start;const n=this.indexOf(this.bytes,e.prefixUTF8,t);return n<0?n:n-t}context(e){e+=this.start;let t=-1;if(e>this.start&&e<=this.end){let s=e-1;if(t=this.bytes[s--],t>=128){let i=e-4;for(i<this.start&&(i=this.start);s>=i&&(this.bytes[s]&192)===128;)s--;s<this.start&&(s=this.start);const o=this.step(s-this.start);t=s+(o&7)===e?o>>3:ee.RUNE_ERROR}}const n=e<this.end?this.step(e-this.start)>>3:-1;return $.emptyOpContext(t,n)}indexOf(e,t,n=0){let s=t.length;if(s===0)return n<=this.end?n:-1;const i=t[0];let o=this.end-s;const a=typeof e.indexOf=="function";let c=n;for(;c<=o;){if(a){if(c=e.indexOf(i,c),c===-1||c>o)return-1}else{for(;c<=o&&e[c]!==i;)c++;if(c>o)return-1}let l=!0;for(let B=1;B<s;B++)if(e[c+B]!==t[B]){l=!1;break}if(l)return c;c++}return-1}prefixLength(e){return e.prefixUTF8.length}},G(hn,"RUNE_ERROR_STEP",ee.RUNE_ERROR<<3|1),hn),FR=class extends Nt{constructor(r,e=0,t=r.length){super(),this.charSequence=r,this.start=e,this.end=t}hasString(r,e){const t=this.charSequence.indexOf(r.str,this.start+e);return t!==-1&&t<=this.end-r.str.length}hasAnyString(r,e){return r.automaton16().searchUTF16(this.charSequence,this.start+e,this.end)}step(r){if(r+=this.start,r>=this.end)return Nt.EOF();const e=this.charSequence.charCodeAt(r);if(e<ee.MIN_HIGH_SURROGATE||e>ee.MAX_HIGH_SURROGATE||r+1>=this.end)return e<<3|1;const t=this.charSequence.charCodeAt(r+1);return t>=ee.MIN_LOW_SURROGATE&&t<=ee.MAX_LOW_SURROGATE?(e-ee.MIN_HIGH_SURROGATE)*1024+(t-ee.MIN_LOW_SURROGATE)+ee.MIN_SUPPLEMENTARY_CODE_POINT<<3|2:e<<3|1}index(r,e){e+=this.start;const t=this.charSequence.indexOf(r.prefix,e);return t<0||t>this.end-r.prefix.length?-1:t-e}context(r){r+=this.start;const e=r>this.start&&r<=this.end?this.charSequence.charCodeAt(r-1):-1,t=r<this.end?this.charSequence.charCodeAt(r):-1;return $.emptyOpContext(e,t)}prefixLength(r){return r.prefix.length}},Fe=class{static fromUTF8(r,e=0,t=r.length){return new xR(r,e,t)}static fromUTF16(r,e=0,t=void 0){return $.checkInput(r),new FR(r,e,t??r.length)}},ws,fp=(ws=class{static quoteReplacement(e,t=!1){return t?e.indexOf("\\")<0&&e.indexOf("$")<0?e:e.split("").map(n=>{const s=n.codePointAt(0);return s===V.CODES["\\"]||s===V.CODES.$?`\\${n}`:n}).join(""):e.indexOf("$")<0?e:e.split("").map(n=>n.codePointAt(0)===V.CODES.$?"$$":n).join("")}constructor(e,t){if(e===null)throw new Error("pattern is null");this.patternInput=e;const n=this.patternInput.re2();this.patternGroupCount=n.numberOfCapturingGroups(),this.groups=[],this.namedGroups=n.namedGroups,this.hasNamedGroups=Object.keys(this.namedGroups).length>0,this.numberOfInstructions=n.numberOfInstructions(),this.lookbehindState=null,t instanceof Fs?this.resetMatcherInput(t):$.isByteArray(t)?this.resetMatcherInput(ms.utf8(t)):this.resetMatcherInput(ms.utf16(t))}pattern(){return this.patternInput}reset(){return this.matcherInputLength=this.matcherInput.length(),this.appendPos=0,this.hasMatch=!1,this.hasGroups=!1,this.anchorFlag=0,this}resetMatcherInput(e){if(e===null)throw new Error("input is null");return e instanceof Fs||($.isByteArray(e)?e=ms.utf8(e):e=ms.utf16(e)),this.matcherInput=e,this.lookbehindState!==null?this.lookbehindState.reset():this.lookbehindState=this.patternInput.re2().createLookbehindState(),this.reset(),this}start(e=0){if(typeof e=="string"){const t=this.namedGroups[e];if(!Number.isFinite(t))throw new kt(`group '${e}' not found`);e=t}return this.loadGroup(e),this.groups[2*e]}end(e=0){if(typeof e=="string"){const t=this.namedGroups[e];if(!Number.isFinite(t))throw new kt(`group '${e}' not found`);e=t}return this.loadGroup(e),this.groups[2*e+1]}programSize(){return this.numberOfInstructions}group(e=0){if(typeof e=="string"){const s=this.namedGroups[e];if(!Number.isFinite(s))throw new kt(`group '${e}' not found`);e=s}const t=this.start(e),n=this.end(e);return t<0&&n<0?null:this.substring(t,n)}getNamedGroups(){if(!this.hasMatch)throw new kt("perhaps no match attempted");const e=Object.create(null);for(const t of Object.keys(this.namedGroups))e[t]=this.group(t);return e}groupCount(){return this.patternGroupCount}loadGroup(e){if(!Number.isInteger(e)||e<0||e>this.patternGroupCount)throw new kt(`Group index out of bounds: ${e}`);if(!this.hasMatch)throw new kt("perhaps no match attempted");if(e===0||this.hasGroups)return;const t=this.matcherInputLength,n=this.patternInput.re2().matchMachineInput(this.matcherInput,this.groups[0],t,this.anchorFlag,1+this.patternGroupCount,this.lookbehindState);if(!n[0])throw new kt("inconsistency in matching group data");this.groups=n[1],this.hasGroups=!0}matches(){return this.genMatch(0,M.ANCHOR_BOTH)}lookingAt(){return this.genMatch(0,M.ANCHOR_START)}find(e=null){if(e!==null){if(!Number.isInteger(e)||e<0||e>this.matcherInputLength)throw new kt(`start index out of bounds: ${e}`);return this.reset(),this.genMatch(e,0)}if(e=0,this.hasMatch&&(e=this.groups[1],this.groups[0]===this.groups[1])){const t=(this.matcherInput.isUTF16Encoding()?Fe.fromUTF16(this.matcherInput.asCharSequence(),0,this.matcherInputLength):Fe.fromUTF8(this.matcherInput.asBytes(),0,this.matcherInputLength)).step(e);t<0?e++:e+=t&7}return this.genMatch(e,M.UNANCHORED)}genMatch(e,t){const n=this.patternInput.re2().matchMachineInput(this.matcherInput,e,this.matcherInputLength,t,1,this.lookbehindState);return n[0]?(this.groups=n[1],this.hasMatch=!0,this.hasGroups=this.patternGroupCount===0,this.anchorFlag=t,!0):(this.hasMatch=!1,!1)}substring(e,t){return this.matcherInput.isUTF8Encoding()?$.utf8ByteArrayToString(this.matcherInput.asBytes().slice(e,t)):this.matcherInput.asCharSequence().substring(e,t).toString()}inputLength(){return this.matcherInputLength}appendReplacement(e,t=!1){let n="";const s=this.start(),i=this.end();return this.appendPos<s&&(n+=this.substring(this.appendPos,s)),this.appendPos=i,n+=t?this.appendReplacementInternalJava(e):this.appendReplacementInternalJs(e),n}appendReplacementInternalJava(e){let t="",n=0;const s=e.length;let i=0;for(;i<s;){const o=e.codePointAt(i);if(o===V.CODES["\\"]){if(n<i&&(t+=e.substring(n,i)),i++,i>=s)throw new kt("character to be escaped is missing");n=i,i++;continue}if(o===V.CODES.$){if(n<i&&(t+=e.substring(n,i)),i+1>=s)throw new kt("Illegal group reference: group index is missing");const a=e.codePointAt(i+1);if(V.CODES[0]<=a&&a<=V.CODES[9]){let c=a-V.CODES[0],l=i+2;for(;l<s;l++){const d=e.codePointAt(l);if(d<V.CODES[0]||d>V.CODES[9]||c*10+d-V.CODES[0]>this.patternGroupCount)break;c=c*10+d-V.CODES[0]}if(c>this.patternGroupCount)throw new kt(`n > number of groups: ${c}`);const B=this.group(c);B!==null&&(t+=B),i=l,n=i}else if(a===V.CODES["{"]){let c=i+2;for(;c<s&&e.codePointAt(c)!==V.CODES["}"];)c++;if(c>=s)throw new kt("named capture group is missing trailing '}'");const l=e.substring(i+2,c),B=this.group(l);B!==null&&(t+=B),i=c+1,n=i}else throw new kt("Illegal group reference");continue}i++}return n<s&&(t+=e.substring(n,s)),t}appendReplacementInternalJs(e){const t=o=>o>=48&&o<=57,n=this.patternGroupCount;let s="",i=0;for(;i<e.length;){const o=e.indexOf("$",i);if(o<0)break;s+=e.substring(i,o),i=o;const a=e.charCodeAt(i+1);if(a===V.CODES.$)s+="$",i+=2;else if(a===V.CODES["&"])s+=this.group(0),i+=2;else if(a===V.CODES["`"])s+=this.substring(0,this.start(0)),i+=2;else if(a===V.CODES["'"])s+=this.substring(this.end(0),this.matcherInputLength),i+=2;else if(t(a)){let c=1,l=a-48;const B=e.charCodeAt(i+2);if(t(B)&&l*10+B-48<=n&&(c=2,l=l*10+B-48),l>=1&&l<=n){const d=this.group(l);d!==null&&(s+=d)}else s+=e.substring(i,i+1+c);i+=1+c}else if(a===V.CODES["<"]&&this.hasNamedGroups){const c=e.indexOf(">",i+2);if(c<0)s+="$<",i+=2;else{const l=e.substring(i+2,c);if(Object.hasOwn(this.namedGroups,l)){const B=this.group(l);B!==null&&(s+=B)}i=c+1}}else s+="$",i+=1}return s+e.substring(i)}appendTail(){return this.substring(this.appendPos,this.matcherInputLength)}replaceAll(e,t=!1){return this.replace(e,!0,t)}replaceFirst(e,t=!1){return this.replace(e,!1,t)}replace(e,t=!0,n=!1){let s="";this.reset();const i=typeof e=="function";let o=null;if(i){if(this.groupCount()>=ws.MAX_REPLACER_ARGS)throw new kt("Too many capture groups to safely invoke replacer function");o=this.matcherInput.isUTF8Encoding()?this.matcherInput.asBytes():this.matcherInput.asCharSequence()}for(;this.find()&&(s+=i?this.appendReplacementFunc(e,o):this.appendReplacement(e,n),!!t););return s+=this.appendTail(),s}appendReplacementFunc(e,t){let n="";const s=this.start(),i=this.end();this.appendPos<s&&(n+=this.substring(this.appendPos,s)),this.appendPos=i;const o=this.matchArray();return o.push(s,t),this.hasNamedGroups&&o.push(this.namedGroupsObject()),n+=String(e(...o)),n}matchArray(){const e=[this.group(0)];for(let t=1;t<=this.patternGroupCount;t++){const n=this.group(t);e.push(n===null?void 0:n)}return e}namedGroupsObject(){if(!this.hasNamedGroups)return;const e=this.getNamedGroups();for(const t in e)e[t]===null&&(e[t]=void 0);return e}},G(ws,"MAX_REPLACER_ARGS",65535),ws),_e,x=(_e=class{static isRuneOp(e){return _e.RUNE<=e&&e<=_e.RUNE_ANY_NOT_NL}static escapeRunes(e){let t='"';for(let n of e)t+=$.escapeRune(n);return t+='"',t}constructor(e){this.op=e,this.out=0,this.arg=0,this.runes=new Int32Array(0),this.next=null}matchRune(e){if(this.runes.length===1){const o=this.runes[0];return(this.arg&M.FOLD_CASE)!==0?ee.equalsIgnoreCase(o,e):e===o}const t=this.runes.length;if(t===0)return!1;if(t===2||t===4||t===6||t===8){for(let o=0;o<t;o+=2){if(e<this.runes[o])return!1;if(e<=this.runes[o+1])return!0}return!1}let n=0,s=t>>1;for(;s>1;){const o=s>>1;n+=this.runes[n+o<<1]<=e?o:0,s-=o}n+=this.runes[n<<1]<=e?1:0;const i=n-1;return i>=0&&e<=this.runes[i<<1|1]}matchRunePos(e){if(this.runes.length===1){const o=this.runes[0];return(this.arg&M.FOLD_CASE)!==0?ee.equalsIgnoreCase(o,e)?0:-1:e===o?0:-1}const t=this.runes.length;if(t===0)return-1;if(t===2||t===4||t===6||t===8){for(let o=0;o<t;o+=2){if(e<this.runes[o])return-1;if(e<=this.runes[o+1])return Math.floor(o/2)}return-1}let n=0,s=t>>1;for(;s>1;){const o=s>>1;n+=this.runes[n+o<<1]<=e?o:0,s-=o}n+=this.runes[n<<1]<=e?1:0;const i=n-1;return i>=0&&e<=this.runes[i<<1|1]?i:-1}toString(){switch(this.op){case _e.ALT:return`alt -> ${this.out}, ${this.arg}`;case _e.ALT_MATCH:return`altmatch -> ${this.out}, ${this.arg}`;case _e.CAPTURE:return`cap ${this.arg} -> ${this.out}`;case _e.EMPTY_WIDTH:return`empty ${this.arg} -> ${this.out}`;case _e.MATCH:return`match${this.arg!==0?` ${this.arg}`:""}`;case _e.FAIL:return"fail";case _e.NOP:return`nop -> ${this.out}`;case _e.LB_WRITE:return`lbwrite ${this.arg} -> ${this.out}`;case _e.LB_CHECK:return`lbcheck ${this.arg} -> ${this.out}`;case _e.RUNE:return this.runes===null?"rune <null>":["rune ",_e.escapeRunes(this.runes),(this.arg&M.FOLD_CASE)!==0?"/i":""," -> ",this.out].join("");case _e.RUNE1:return`rune1 ${_e.escapeRunes(this.runes)} -> ${this.out}`;case _e.RUNE_ANY:return`any -> ${this.out}`;case _e.RUNE_ANY_NOT_NL:return`anynotnl -> ${this.out}`;default:throw new Error("unhandled case in Inst.toString")}}},G(_e,"ALT",1),G(_e,"ALT_MATCH",2),G(_e,"CAPTURE",3),G(_e,"EMPTY_WIDTH",4),G(_e,"FAIL",5),G(_e,"MATCH",6),G(_e,"NOP",7),G(_e,"RUNE",8),G(_e,"RUNE1",9),G(_e,"RUNE_ANY",10),G(_e,"RUNE_ANY_NOT_NL",11),G(_e,"LB_WRITE",12),G(_e,"LB_CHECK",13),_e),ys,Cp=(ys=class{constructor(e){this.sparse=new Int32Array(e),this.densePcs=new Int32Array(e),this.denseCaps=null,this.size=0,this.ncap=0,this.mainThreads=0}init(e){this.ncap=e;const t=Math.min(this.densePcs.length,ys.INITIAL_THREADS)*e;(!this.denseCaps||this.denseCaps.length<t)&&(this.denseCaps=new Int32Array(t))}growCaps(e){const t=this.densePcs.length*this.ncap,n=new Int32Array(Math.min(t,Math.max(e,2*this.denseCaps.length)));n.set(this.denseCaps),this.denseCaps=n}contains(e){const t=this.sparse[e];return t<this.size&&this.densePcs[t]===e}isEmpty(){return this.size===0}add(e){const t=this.size++;return this.sparse[e]=t,this.densePcs[t]=e,t}clear(){this.size=0,this.mainThreads=0}toString(){let e="{";for(let t=0;t<this.size;t++)t!==0&&(e+=", "),e+=this.densePcs[t];return e+="}",e}},G(ys,"INITIAL_THREADS",32),ys),LR=class{constructor(r){this.pos=-1,this.pcs=new Int32Array(r.numInst()),this.size=0,this.lbTable=new Int32Array(r.numLb+1)}reset(){this.pos=-1,this.size=0}},VR=class GE{static fromRE2(e){const t=new GE;return t.prog=e.prog,t.re2=e,t.q0=new Cp(t.prog.numInst()),t.q1=new Cp(t.prog.numInst()),t.addStack=new Int32Array(2*(t.prog.numInst()+1)),t.matched=!1,t.matchcap=new Int32Array(t.prog.numCap<2?2:t.prog.numCap),t.ncap=0,t}constructor(){this.prog=null,this.re2=null,this.q0=null,this.q1=null,this.addStack=null,this.matched=!1,this.matchcap=null,this.ncap=0,this.lbTable=null}init(e){this.ncap=e,e>this.matchcap.length?this.matchcap=new Int32Array(e).fill(-1):this.matchcap.fill(-1),this.q0.init(e),this.q1.init(e),this.prog.numLb>0&&((!this.lbTable||this.lbTable.length<this.prog.numLb+1)&&(this.lbTable=new Int32Array(this.prog.numLb+1)),this.lbTable.fill(-1))}submatches(){return this.ncap===0?$.emptyInts():$.toArray(this.matchcap.subarray(0,this.ncap))}match(e,t,n,s=null){const i=this.re2.cond;if(i===$.EMPTY_ALL||(n===M.ANCHOR_START||n===M.ANCHOR_BOTH)&&t!==0)return!1;this.matched=!1,this.matchcap.fill(-1);const o=this.prog.numLb>0,a=t;let c=t,l=!1;o&&(s!==null&&s.pos>=0&&s.pos<=t?(c=s.pos,l=!0):c=0);let B=o&&s!==null,d=this.q0,C=this.q1,g=e.step(c),m=g>>3,R=g&7,O=-1,j=0;g!==Nt.EOF()&&(g=e.step(c+R),O=g>>3,j=g&7);let q;for(c===0?q=$.emptyOpContext(-1,m):q=e.context(c),o&&(l?this.restoreLookbehinds(s,d,q):this.spawnLookbehinds(d,c,q));;){if(d.mainThreads===0){if((i&$.EMPTY_BEGIN_TEXT)!==0&&c!==0||(n===M.ANCHOR_START||n===M.ANCHOR_BOTH)&&c!==0||this.matched)break;if(this.prog.numLb===0&&d.isEmpty()&&this.re2.prefix.length!==0&&O!==this.re2.prefixRune&&e.canCheckPrefix()){const ue=e.index(this.re2,c);if(ue<0)break;c+=ue,g=e.step(c),m=g>>3,R=g&7,g=e.step(c+R),O=g>>3,j=g&7,q=e.context(c)}}c>=a&&(B&&(this.saveLookbehinds(s,d,c),B=!1),!this.matched&&(c===0||n===M.UNANCHORED)&&(this.ncap>0&&(this.matchcap[0]=c),this.add(d,this.prog.start,c,this.matchcap,0,q)));const X=c+R;if(q=e.context(X),this.step(d,C,c,X,m,q,n,c===e.endPos()),R===0||this.ncap===0&&this.matched)break;c+=R,m=O,R=j,m!==-1&&(g=e.step(c+R),O=g>>3,j=g&7);const oe=d;d=C,C=oe}return d.clear(),C.clear(),this.matched}matchSet(e,t,n){const s=this.re2.cond;if(s===$.EMPTY_ALL)return[];if((n===M.ANCHOR_START||n===M.ANCHOR_BOTH)&&t!==0)return[];let i=this.prog.numLb>0?0:t,o=t,a=this.q0,c=this.q1,l=e.step(i),B=l>>3,d=l&7,C=-1,g=0;l!==Nt.EOF()&&(l=e.step(i+d),C=l>>3,g=l&7);let m=i===0?$.emptyOpContext(-1,B):e.context(i);const R=new Set;for(this.prog.numLb>0&&this.spawnLookbehinds(a,i,m);!(a.mainThreads===0&&((s&$.EMPTY_BEGIN_TEXT)!==0&&i!==0||(n===M.ANCHOR_START||n===M.ANCHOR_BOTH)&&i!==0));){(i===0||n===M.UNANCHORED)&&i>=o&&this.add(a,this.prog.start,i,this.matchcap,0,m);const O=i+d;m=e.context(O);for(let q=0;q<a.size;q++){const X=a.densePcs[q],oe=this.prog.inst[X],ue=q*this.ncap;let Be=!1;switch(oe.op){case x.MATCH:if(n===M.ANCHOR_BOTH&&i!==e.endPos())break;R.add(oe.arg);break;case x.RUNE:Be=oe.matchRune(B);break;case x.RUNE1:Be=B===oe.runes[0];break;case x.RUNE_ANY:Be=!0;break;case x.RUNE_ANY_NOT_NL:Be=B!==10;break;default:continue}Be&&this.add(c,oe.out,O,a.denseCaps,ue,m)}if(a.clear(),d===0)break;i+=d,B=C,d=g,B!==-1&&(l=e.step(i+d),C=l>>3,g=l&7);const j=a;a=c,c=j}return c.clear(),Array.from(R).sort((O,j)=>O-j)}step(e,t,n,s,i,o,a,c){const l=this.re2.longest;for(let B=0;B<e.size;B++){const d=e.densePcs[B],C=B*this.ncap;if(l&&this.matched&&this.ncap>0&&this.matchcap[0]<e.denseCaps[C])continue;const g=this.prog.inst[d];let m=!1;switch(g.op){case x.MATCH:if(a===M.ANCHOR_BOTH&&!c)break;if(this.ncap>0&&(!l||!this.matched||this.matchcap[1]<n)){e.denseCaps[C+1]=n;for(let R=0;R<this.ncap;R++)this.matchcap[R]=e.denseCaps[C+R]}l||(e.size=0),this.matched=!0;break;case x.RUNE:m=g.matchRune(i);break;case x.RUNE1:m=i===g.runes[0];break;case x.RUNE_ANY:m=!0;break;case x.RUNE_ANY_NOT_NL:m=i!==10;break;default:continue}m&&this.add(t,g.out,s,e.denseCaps,C,o)}e.clear()}spawnLookbehinds(e,t,n){for(let s=0;s<this.prog.lbStarts.length;s++)this.add(e,this.prog.lbStarts[s],t,this.matchcap,0,n)}restoreLookbehinds(e,t,n){this.lbTable.set(e.lbTable);for(let s=0;s<e.size;s++)this.add(t,e.pcs[s],e.pos,this.matchcap,0,n)}saveLookbehinds(e,t,n){let s=0;for(let i=0;i<t.size;i++){const o=t.densePcs[i];this.prog.lbInst[o]===1&&x.isRuneOp(this.prog.inst[o].op)&&(e.pcs[s++]=o)}e.size=s,e.pos=n,e.lbTable.set(this.lbTable)}add(e,t,n,s,i,o){const a=this.addStack;let c=0;for(;;){for(;t!==0&&!e.contains(t);){const B=e.add(t),d=this.prog.inst[t];switch(d.op){case x.FAIL:t=0;break;case x.ALT:case x.ALT_MATCH:a[c++]=d.arg,a[c++]=0,t=d.out;break;case x.EMPTY_WIDTH:t=(d.arg&~o)===0?d.out:0;break;case x.NOP:t=d.out;break;case x.CAPTURE:d.arg<this.ncap&&(a[c++]=-d.arg-1,a[c++]=s[i+d.arg],s[i+d.arg]=n),t=d.out;break;case x.LB_WRITE:this.lbTable[Math.abs(d.arg)]=n,t=d.out;break;case x.LB_CHECK:d.arg>0?t=this.lbTable[d.arg]===n?d.out:0:t=this.lbTable[-d.arg]!==n?d.out:0;break;case x.MATCH:case x.RUNE:case x.RUNE1:case x.RUNE_ANY:case x.RUNE_ANY_NOT_NL:if(this.prog.lbInst[t]===0&&e.mainThreads++,this.ncap>0){const C=B*this.ncap;C+this.ncap>e.denseCaps.length&&e.growCaps(C+this.ncap);for(let g=0;g<this.ncap;g++)e.denseCaps[C+g]=s[i+g]}t=0;break;default:throw new uu("unhandled")}}if(c===0)return;c-=2;const l=a[c];l<0?(s[i-l-1]=a[c+1],t=0):t=l}}};const MR=(r,e,t)=>{let n=-2128831035;for(let s=0;s<r.length;s++)n^=r[s],n=Math.imul(n,16777619);n^=e,n=Math.imul(n,16777619);for(let s=0;s<t.length;s++)n^=t[s],n=Math.imul(n,16777619);return n},pp=(r,e)=>{if(r.length!==e.length)return!1;for(let t=0;t<r.length;t++)if(r[t]!==e[t])return!1;return!0},gp=(r,e,t,n)=>r.flag===t&&pp(r.nfaStates,e)&&pp(r.matchIDs,n),dB=[],yo=-1;var Ic=class{constructor(r,e,t){this.nfaStates=r,this.flag=e,this.isMatch=(e&HE.FLAG_MATCH)!==0,this.matchIDs=t,this.next=null,this.nextAnchored=null}},De,HE=(De=class{constructor(e,t=8388608){this.prog=e,this.maxMem=t,this.stateCache=new Map,this.stateCount=0,this.startStates=new Map,this.failed=!1;for(let n=0;n<e.numInst();n++){const s=e.getInst(n).op;if(s===x.LB_WRITE||s===x.LB_CHECK){this.failed=!0;break}}this.computeRuneClasses(),this.stateBudget=t,this.memBudget=t}computeRuneClasses(){const e=new Set,t=(s,i)=>{e.add(s),e.add(i+1)};for(let s=0;s<this.prog.numInst();s++){const i=this.prog.getInst(s);switch(i.op){case x.RUNE:case x.RUNE1:if(i.runes.length===1){if(t(i.runes[0],i.runes[0]),(i.arg&M.FOLD_CASE)!==0)for(let o=ee.simpleFold(i.runes[0]);o!==i.runes[0];o=ee.simpleFold(o))t(o,o)}else for(let o=0;o<i.runes.length;o+=2)t(i.runes[o],i.runes[o+1]);break;case x.RUNE_ANY_NOT_NL:t(10,10);break;case x.EMPTY_WIDTH:(i.arg&($.EMPTY_BEGIN_LINE|$.EMPTY_END_LINE))!==0&&t(10,10),(i.arg&($.EMPTY_WORD_BOUNDARY|$.EMPTY_NO_WORD_BOUNDARY))!==0&&(t(48,57),t(65,90),t(95,95),t(97,122))}}e.delete(0),this.classBounds=Int32Array.from(e).sort(),this.numClasses=this.classBounds.length+1;const n=new Int32Array(ee.MAX_LATIN1+1);for(let s=0;s<=ee.MAX_LATIN1;s++)n[s]=this.searchClass(s);this.latin1Class=n}runeClass(e){return e<=ee.MAX_LATIN1?this.latin1Class[e]:this.searchClass(e)}searchClass(e){const t=this.classBounds;let n=0,s=t.length;for(;n<s;){const i=n+s>>1;t[i]<=e?n=i+1:s=i}return n}closure(e,t){const n=new Set,s=Array.from(e);let i=0;for(;s.length>0;){const o=s.pop();if(o===0||n.has(o))continue;n.add(o);const a=this.prog.getInst(o);switch(a.op){case x.ALT:case x.ALT_MATCH:s.push(a.out),s.push(a.arg);break;case x.NOP:case x.CAPTURE:s.push(a.out);break;case x.EMPTY_WIDTH:i|=a.arg,(a.arg&~t)===0&&s.push(a.out)}}return{pcs:Array.from(n).sort((o,a)=>o-a),needflags:i}}getState(e,t,n){const s=MR(e,t,n),i=this.stateCache.get(s);if(i instanceof Ic){if(gp(i,e,t,n))return i}else if(i!==void 0){for(let c=0;c<i.length;c++)if(gp(i[c],e,t,n))return i[c]}const o=De.stateCost(e,n);if(this.memBudget<o)return null;this.memBudget-=o;const a=new Ic(e,t,n);return i===void 0?this.stateCache.set(s,a):i instanceof Ic?this.stateCache.set(s,[i,a]):i.push(a),this.stateCount++,a}static stateCost(e,t){const n=t.length===0?0:De.ARRAY_OVERHEAD+De.ELEMENT_SIZE*t.length;return De.STATE_OVERHEAD+De.ELEMENT_SIZE*e.length+n}*cachedStates(){for(const e of this.stateCache.values())e instanceof Ic?yield e:yield*e}makeState(e,t,n){const s=this.closure(e,t&De.FLAG_EMPTY_MASK);let i=t;return s.needflags===0&&(i&=De.FLAG_MATCH),i|=s.needflags<<De.FLAG_NEED_SHIFT,this.getState(s.pcs,i,n)}allocTable(e,t){const n=this.numClasses+1,s=De.TABLE_OVERHEAD+De.ELEMENT_SIZE*n;if(this.memBudget<s)return null;this.memBudget-=s;const i=new Array(n).fill(null);return t===M.UNANCHORED?e.next=i:e.nextAnchored=i,i}clearCache(){this.stateCache.clear(),this.stateCount=0,this.startStates.clear(),this.memBudget=this.stateBudget}resetCache(e){return this.clearCache(),this.getState(e.nfaStates,e.flag,e.matchIDs)}step(e,t,n,s){let i=s===M.UNANCHORED?e.next:e.nextAnchored;if(i!==null){const q=i[t];if(q!==null)return q}else if(i=this.allocTable(e,s),i===null)return null;const o=e.flag>>>De.FLAG_NEED_SHIFT,a=e.flag&De.FLAG_EMPTY_MASK;let c=a,l=0;n===10&&(c|=$.EMPTY_END_LINE,l|=$.EMPTY_BEGIN_LINE),n===yo&&(c|=$.EMPTY_END_LINE|$.EMPTY_END_TEXT);const B=(e.flag&De.FLAG_LAST_WORD)!==0,d=n!==yo&&$.isWordRune(n);c|=d===B?$.EMPTY_NO_WORD_BOUNDARY:$.EMPTY_WORD_BOUNDARY;let C=e.nfaStates;(c&~a&o)!==0&&(C=this.closure(C,c).pcs);const g=[];let m=!1,R=dB;for(let q=0;q<C.length;q++){const X=this.prog.getInst(C[q]);X.op===x.MATCH?(m||(m=!0,R=[]),R.push(X.arg)):n!==yo&&x.isRuneOp(X.op)&&X.matchRune(n)&&g.push(X.out)}R.length>1&&R.sort((q,X)=>q-X),s===M.UNANCHORED&&n!==yo&&g.push(this.prog.start);let O=l;m&&(O|=De.FLAG_MATCH),d&&(O|=De.FLAG_LAST_WORD);const j=this.makeState(g,O,R);return j===null?null:(i[t]=j,j)}start(e,t){const n=e.context(t);let s;if((n&$.EMPTY_BEGIN_TEXT)!==0)s=$.EMPTY_BEGIN_TEXT|$.EMPTY_BEGIN_LINE;else if((n&$.EMPTY_BEGIN_LINE)!==0)s=$.EMPTY_BEGIN_LINE;else{const o=e.step(t),a=o>=0&&$.isWordRune(o>>3);s=(n&$.EMPTY_WORD_BOUNDARY)!==0!==a?De.FLAG_LAST_WORD:0}let i=this.startStates.get(s);if(i===void 0){if(i=this.makeState([this.prog.start],s,dB),i===null&&(this.clearCache(),i=this.makeState([this.prog.start],s,dB),i===null))return null;this.startStates.set(s,i)}return i}stepOrReset(e,t,n,s,i,o){let a=this.step(e,t,n,s);if(a!==null)return a;if(o.resetPos>=0&&i-o.resetPos<De.PROGRESS_PER_STATE*this.stateCount)return null;o.resetPos=i;const c=this.resetCache(e);return c===null?null:(a=this.step(c,t,n,s),a)}run(e,t,n,s,i){const o=e.endPos(),a=this.latin1Class,c=n===M.UNANCHORED,l={resetPos:-1};let B=t;for(;B<o;){const d=e.step(B),C=d>>3,g=d&7;if(g===0)break;const m=C<=ee.MAX_LATIN1?a[C]:this.runeClass(C);let R=c&&s.next!==null?s.next[m]:null;if(R===null&&(R=this.stepOrReset(s,m,C,n,B,l),R===null))return null;if(s=R,s.isMatch&&i(s,!1))return!0;if(!c&&s.nfaStates.length===0)return!1;B+=g}return s=this.stepOrReset(s,this.numClasses,yo,n,B,l),s===null?null:s.isMatch&&i(s,!0)}match(e,t,n){if(this.failed)return null;if((n===M.ANCHOR_START||n===M.ANCHOR_BOTH)&&t!==0)return!1;const s=this.start(e,t);return s===null?null:this.run(e,t,n,s,(i,o)=>n!==M.ANCHOR_BOTH||o)}matchSet(e,t,n){if(this.failed)return null;if((n===M.ANCHOR_START||n===M.ANCHOR_BOTH)&&t!==0)return[];const s=this.start(e,t);if(s===null)return null;const i=new Set,o=(a,c)=>{if(n!==M.ANCHOR_BOTH||c)for(let l=0;l<a.matchIDs.length;l++)i.add(a.matchIDs[l]);return!1};return this.run(e,t,n,s,o)===null?null:Array.from(i).sort((a,c)=>a-c)}},G(De,"FLAG_EMPTY_MASK",255),G(De,"FLAG_MATCH",256),G(De,"FLAG_LAST_WORD",512),G(De,"FLAG_NEED_SHIFT",16),G(De,"STATE_OVERHEAD",150),G(De,"ARRAY_OVERHEAD",40),G(De,"ELEMENT_SIZE",8),G(De,"TABLE_OVERHEAD",48),G(De,"PROGRESS_PER_STATE",10),De);const UR=32,GR=500,fB=256,HR=262144;var jR=class{constructor(){this.end=0,this.cap=new Int32Array(0),this.matchcap=new Int32Array(0),this.ncap=0,this.jobPc=new Int32Array(fB),this.jobArg=new Uint8Array(fB),this.jobPos=new Int32Array(fB),this.jobLen=0,this.visited=new Uint32Array(0)}reset(r,e,t){this.end=e,this.jobLen=0,this.ncap=t;const n=r.numInst()*(e+1)+UR-1>>>5;this.visited.length<n?this.visited=new Uint32Array(n):this.visited.fill(0,0,n),this.cap.length<t?this.cap=new Int32Array(t).fill(-1):this.cap.fill(-1,0,t),this.matchcap.length<t?this.matchcap=new Int32Array(t).fill(-1):this.matchcap.fill(-1,0,t)}shouldVisit(r,e){const t=r*(this.end+1)+e,n=t>>>5,s=1<<(t&31);return(this.visited[n]&s)!==0?!1:(this.visited[n]|=s,!0)}push(r,e,t,n){if(r.prog.getInst(e).op!==x.FAIL&&(n||this.shouldVisit(e,t))){if(this.jobLen>=this.jobPc.length){const s=this.jobPc.length*2,i=new Int32Array(s);i.set(this.jobPc),this.jobPc=i;const o=new Uint8Array(s);o.set(this.jobArg),this.jobArg=o;const a=new Int32Array(s);a.set(this.jobPos),this.jobPos=a}this.jobPc[this.jobLen]=e,this.jobArg[this.jobLen]=n?1:0,this.jobPos[this.jobLen]=t,this.jobLen++}}tryBacktrack(r,e,t,n,s){const i=r.longest;for(this.push(r,t,n,!1);this.jobLen>0;){this.jobLen--;let o=this.jobPc[this.jobLen],a=this.jobArg[this.jobLen]===1,c=this.jobPos[this.jobLen],l=!0;for(;!(!l&&!this.shouldVisit(o,c));){l=!1;const B=r.prog.getInst(o);switch(B.op){case x.FAIL:break;case x.ALT:if(a){a=!1,o=B.arg;continue}else{this.push(r,o,c,!0),o=B.out;continue}case x.ALT_MATCH:{const d=r.prog.getInst(B.out);if(x.isRuneOp(d.op)){this.push(r,B.arg,c,!1),o=B.arg,c=this.end;continue}this.push(r,B.out,this.end,!1),o=B.out;continue}case x.RUNE:{const d=e.step(c);if(d===Nt.EOF()||!B.matchRune(d>>3))break;c+=d&7,o=B.out;continue}case x.RUNE1:{const d=e.step(c);if(d===Nt.EOF()||d>>3!==B.runes[0])break;c+=d&7,o=B.out;continue}case x.RUNE_ANY_NOT_NL:{const d=e.step(c);if(d===Nt.EOF()||d>>3===10)break;c+=d&7,o=B.out;continue}case x.RUNE_ANY:{const d=e.step(c);if(d===Nt.EOF())break;c+=d&7,o=B.out;continue}case x.CAPTURE:if(a){this.cap[B.arg]=c;break}else{B.arg<this.ncap&&(this.push(r,o,this.cap[B.arg],!0),this.cap[B.arg]=c),o=B.out;continue}case x.EMPTY_WIDTH:{const d=e.context(c);if((B.arg&~d)!==0)break;o=B.out;continue}case x.NOP:o=B.out;continue;case x.MATCH:{if(s===M.ANCHOR_BOTH&&c!==this.end)break;if(this.ncap===0)return!0;this.ncap>1&&(this.cap[1]=c);const d=this.matchcap[1];if((d===-1||i&&c>0&&c>d)&&this.matchcap.set(this.cap),!i||c===this.end)return!0;break}case x.LB_WRITE:case x.LB_CHECK:throw new uu("Backtracker cannot evaluate Lookbehind instructions");default:throw new uu("bad inst")}break}}return i&&this.matchcap.length>1&&this.matchcap[1]>=0}};const wc=[];var yc=class jE{static shouldBacktrack(e){return e.numInst()<=GR}static maxBitStateLen(e){return jE.shouldBacktrack(e)?Math.floor(HR/e.numInst()):0}static execute(e,t,n,s,i){const o=e.cond;if(o===$.EMPTY_ALL||(s===M.ANCHOR_START||s===M.ANCHOR_BOTH)&&n!==0||(o&$.EMPTY_BEGIN_TEXT)!==0&&n!==0)return null;const a=wc.length>0?wc.pop():new jR,c=t.endPos();a.reset(e.prog,c,i);let l=!1;if((o&$.EMPTY_BEGIN_TEXT)!==0||s===M.ANCHOR_START||s===M.ANCHOR_BOTH)a.ncap>0&&(a.cap[0]=n),a.tryBacktrack(e,t,e.prog.start,n,s)&&(l=!0);else{let d=-1;for(;n<=c&&d!==0;n+=d){if(e.prefix.length>0){const g=t.index(e,n);if(g<0)break;n+=g}if(a.ncap>0&&(a.cap[0]=n),a.tryBacktrack(e,t,e.prog.start,n,s)){l=!0;break}const C=t.step(n);d=C===Nt.EOF()?0:C&7}}if(!l)return wc.push(a),null;const B=i===0?[]:$.toArray(a.matchcap.subarray(0,i));return wc.push(a),B}},mp=class{constructor(r){this.sparse=new Uint32Array(r),this.dense=new Uint32Array(r),this.size=0,this.nextIndex=0}empty(){return this.nextIndex>=this.size}next(){return this.dense[this.nextIndex++]}clear(){this.size=0,this.nextIndex=0}contains(r){return r<this.sparse.length&&this.sparse[r]<this.size&&this.dense[this.sparse[r]]===r}insert(r){this.contains(r)||this.insertNew(r)}insertNew(r){r>=this.sparse.length||(this.sparse[r]=this.size,this.dense[this.size]=r,this.size++)}};const qR=(r,e,t,n)=>{const s=r.length,i=e.length;let o=0,a=0;const c=[],l=[];let B=!0,d=-1;const C=g=>{const m=g?r:e,R=g?o:a,O=g?t:n;return d>0&&m[R]<=c[d]?!1:(c.push(m[R],m[R+1]),g?o+=2:a+=2,d+=2,l.push(O),!0)};for(;o<s||a<i;)if(a>=i?B=C(!0):o>=s||e[a]<r[o]?B=C(!1):B=C(!0),!B)return null;return{merged:c,next:l}};var KR=class{constructor(r){this.start=r.start,this.numCap=r.numCap,this.inst=new Array(r.inst.length);for(let e=0;e<r.inst.length;e++){const t=r.inst[e],n=new x(t.op);n.out=t.out,n.arg=t.arg,n.runes=t.runes?new Int32Array(t.runes):new Int32Array(0),n.next=null,this.inst[e]=n}}};const JR=r=>{const e=new KR(r);for(let t=0;t<e.inst.length;t++){const n=e.inst[t];if(n.op!==x.ALT&&n.op!==x.ALT_MATCH)continue;let s="out",i="arg",o=e.inst[n[i]];if(o.op!==x.ALT&&o.op!==x.ALT_MATCH&&(s="arg",i="out",o=e.inst[n[i]],o.op!==x.ALT&&o.op!==x.ALT_MATCH))continue;const a=e.inst[n[s]];if(a.op===x.ALT||a.op===x.ALT_MATCH)continue;let c="out",l="arg",B=!1;o.out===t?B=!0:o.arg===t&&(B=!0,c="arg",l="out"),B&&(o[c]=n[s]),n[s]===o[c]&&(n[i]=o[l])}return e},zR=r=>{if(r.inst.length>=1e3)return null;const e=new mp(r.inst.length),t=new mp(r.inst.length),n=new Array(r.inst.length),s=new Array(r.inst.length).fill(!1),i=o=>{let a=!0;const c=r.inst[o];if(t.contains(o))return!0;switch(t.insert(o),c.op){case x.ALT:case x.ALT_MATCH:{a=i(c.out)&&i(c.arg);let l=s[c.out],B=s[c.arg];if(l&&B)return!1;if(B){const m=c.out;c.out=c.arg,c.arg=m;const R=l;l=B,B=R}l&&(s[o]=!0,c.op=x.ALT_MATCH);const d=n[c.out]||[],C=n[c.arg]||[],g=qR(d,C,c.out,c.arg);if(!g)return!1;n[o]=new Int32Array(g.merged),c.next=new Uint32Array(g.next);break}case x.CAPTURE:case x.EMPTY_WIDTH:case x.NOP:a=i(c.out),s[o]=s[c.out],n[o]=n[c.out]?new Int32Array(n[c.out]):new Int32Array(0),c.next=new Uint32Array(Math.floor(n[o].length/2)+1).fill(c.out);break;case x.MATCH:case x.FAIL:s[o]=c.op===x.MATCH;break;case x.RUNE:{if(s[o]=!1,c.next&&c.next.length>0)break;if(e.insert(c.out),!c.runes||c.runes.length===0){n[o]=new Int32Array(0),c.next=new Uint32Array([c.out]);break}let l=[];if(c.runes.length===1&&(c.arg&M.FOLD_CASE)!==0){const B=c.runes[0];l.push(B,B);for(let d=ee.simpleFold(B);d!==B;d=ee.simpleFold(d))l.push(d,d);l.sort((d,C)=>d-C)}else for(let B=0;B<c.runes.length;B++)l.push(c.runes[B]);n[o]=new Int32Array(l),c.next=new Uint32Array(Math.floor(l.length/2)+1).fill(c.out),c.op=x.RUNE;break}case x.RUNE1:{if(s[o]=!1,c.next&&c.next.length>0)break;e.insert(c.out);let l=[];if((c.arg&M.FOLD_CASE)!==0){const B=c.runes[0];l.push(B,B);for(let d=ee.simpleFold(B);d!==B;d=ee.simpleFold(d))l.push(d,d);l.sort((d,C)=>d-C)}else l.push(c.runes[0],c.runes[0]);n[o]=new Int32Array(l),c.next=new Uint32Array(Math.floor(l.length/2)+1).fill(c.out),c.op=x.RUNE;break}case x.RUNE_ANY:if(s[o]=!1,c.next&&c.next.length>0)break;e.insert(c.out),n[o]=new Int32Array([0,ee.MAX_RUNE]),c.next=new Uint32Array([c.out]);break;case x.RUNE_ANY_NOT_NL:if(s[o]=!1,c.next&&c.next.length>0)break;e.insert(c.out),n[o]=new Int32Array([0,9,11,ee.MAX_RUNE]),c.next=new Uint32Array(Math.floor(n[o].length/2)+1).fill(c.out)}return a};for(e.clear(),e.insert(r.start);!e.empty();)if(t.clear(),!i(e.next()))return null;for(let o=0;o<r.inst.length;o++)n[o]&&(r.inst[o].runes=n[o]);return r},WR=(r,e)=>{for(let t=0;t<e.inst.length;t++){const n=e.inst[t];switch(n.op){case x.ALT:case x.ALT_MATCH:case x.RUNE:break;case x.CAPTURE:case x.EMPTY_WIDTH:case x.NOP:case x.MATCH:case x.FAIL:r.inst[t].next=null;break;case x.RUNE1:case x.RUNE_ANY:case x.RUNE_ANY_NOT_NL:r.inst[t].next=null,r.inst[t].op=n.op,r.inst[t].runes=n.runes?new Int32Array(n.runes):new Int32Array(0)}}};var Ep=class qE{static compile(e){if(e.start===0||e.numLb>0)return null;const t=e.inst[e.start];if(t.op!==x.EMPTY_WIDTH||(t.arg&$.EMPTY_BEGIN_TEXT)===0)return null;let n=!1;for(let i=0;i<e.inst.length;i++)if(e.inst[i].op===x.ALT||e.inst[i].op===x.ALT_MATCH){n=!0;break}for(let i=0;i<e.inst.length;i++){const o=e.inst[i],a=e.inst[o.out].op;switch(o.op){case x.ALT:case x.ALT_MATCH:if(a===x.MATCH||e.inst[o.arg].op===x.MATCH)return null;break;case x.EMPTY_WIDTH:if(a===x.MATCH){if((o.arg&$.EMPTY_END_TEXT)===$.EMPTY_END_TEXT)continue;return null}break;default:if(a===x.MATCH&&n)return null}}let s=JR(e);return s=zR(s),s!==null&&WR(s,e),s}static next(e,t){const n=e.matchRunePos(t);return n>=0?e.next[n]:e.op===x.ALT_MATCH?e.out:0}static execute(e,t,n,s,i){const o=e.onepass;if(!o)return null;const a=new Int32Array(i).fill(-1);let c=!1,l=t.step(n),B=l>>3,d=l&7,C=Nt.EOF(),g=-1,m=0;l!==Nt.EOF()&&(C=t.step(n+d),C!==Nt.EOF()&&(g=C>>3,m=C&7));let R=n===0?$.emptyOpContext(-1,B):t.context(n),O=o.start,j;for(;;){switch(j=o.inst[O],O=j.out,j.op){case x.MATCH:return s===M.ANCHOR_BOTH&&n!==t.endPos()?null:(c=!0,a.length>0&&(a[0]=0,a[1]=n),i===0?[]:$.toArray(a));case x.RUNE:if(!j.matchRune(B))return null;break;case x.RUNE1:if(B!==j.runes[0])return null;break;case x.RUNE_ANY:break;case x.RUNE_ANY_NOT_NL:if(B===10)return null;break;case x.ALT:case x.ALT_MATCH:O=qE.next(j,B);continue;case x.FAIL:return null;case x.NOP:continue;case x.EMPTY_WIDTH:if((j.arg&~R)!==0)return null;continue;case x.CAPTURE:j.arg<a.length&&(a[j.arg]=n);continue;default:throw new uu("bad inst")}if(d===0)break;R=$.emptyOpContext(B,g),n+=d,B=g,d=m,B!==-1&&(C=t.step(n+d),C!==Nt.EOF()?(g=C>>3,m=C&7):(g=-1,m=0))}return c?i===0?[]:$.toArray(a):null}},re,T=(re=class{static isPseudoOp(e){return e>=re.Op.LEFT_PAREN}static emptySubs(){return[]}static quoteIfHyphen(e){return e===V.CODES["-"]?"\\":""}static fromRegexp(e){const t=new re(e.op);return t.flags=e.flags,t.subs=e.subs,t.runes=e.runes,t.cap=e.cap,t.min=e.min,t.max=e.max,t.name=e.name,t.namedGroups=e.namedGroups,t.lb=e.lb,t}constructor(e){this.op=e,this.flags=0,this.subs=re.emptySubs(),this.runes=new Int32Array(0),this.min=0,this.max=0,this.cap=0,this.name=null,this.namedGroups=Object.create(null),this.lb=0}reinit(){this.flags=0,this.subs=re.emptySubs(),this.runes=new Int32Array(0),this.cap=0,this.min=0,this.max=0,this.name=null,this.namedGroups=Object.create(null),this.lb=0}toString(){return this.appendTo()}appendTo(){let e="";switch(this.op){case re.Op.NO_MATCH:e+="[^\\x00-\\x{10FFFF}]";break;case re.Op.EMPTY_MATCH:e+="(?:)";break;case re.Op.STAR:case re.Op.PLUS:case re.Op.QUEST:case re.Op.REPEAT:{const t=this.subs[0];switch(t.op>re.Op.CAPTURE||t.op===re.Op.LITERAL&&t.runes.length>1?e+=`(?:${t.appendTo()})`:e+=t.appendTo(),this.op){case re.Op.STAR:e+="*";break;case re.Op.PLUS:e+="+";break;case re.Op.QUEST:e+="?";break;case re.Op.REPEAT:e+=`{${this.min}`,this.min!==this.max&&(e+=",",this.max>=0&&(e+=this.max)),e+="}"}(this.flags&M.NON_GREEDY)!==0&&(e+="?");break}case re.Op.CONCAT:for(let t of this.subs)t.op===re.Op.ALTERNATE?e+=`(?:${t.appendTo()})`:e+=t.appendTo();break;case re.Op.ALTERNATE:{let t="";for(let n of this.subs)e+=t,t="|",e+=n.appendTo();break}case re.Op.LITERAL:(this.flags&M.FOLD_CASE)!==0&&(e+="(?i:");for(let t of this.runes)e+=$.escapeRune(t);(this.flags&M.FOLD_CASE)!==0&&(e+=")");break;case re.Op.ANY_CHAR_NOT_NL:e+="(?-s:.)";break;case re.Op.ANY_CHAR:e+="(?s:.)";break;case re.Op.PLB:e+=`(?<=${this.subs[0].appendTo()})`;break;case re.Op.NLB:e+=`(?<!${this.subs[0].appendTo()})`;break;case re.Op.CAPTURE:this.name===null||this.name.length===0?e+="(":e+=`(?P<${this.name}>`,this.subs[0].op!==re.Op.EMPTY_MATCH&&(e+=this.subs[0].appendTo()),e+=")";break;case re.Op.BEGIN_TEXT:e+="\\A";break;case re.Op.END_TEXT:(this.flags&M.WAS_DOLLAR)!==0?e+="(?-m:$)":e+="\\z";break;case re.Op.BEGIN_LINE:e+="^";break;case re.Op.END_LINE:e+="$";break;case re.Op.WORD_BOUNDARY:e+="\\b";break;case re.Op.NO_WORD_BOUNDARY:e+="\\B";break;case re.Op.CHAR_CLASS:if(this.runes.length%2!==0){e+="[invalid char class]";break}if(e+="[",this.runes.length===0)e+="^\\x00-\\x{10FFFF}";else if(this.runes[0]===0&&this.runes[this.runes.length-1]===ee.MAX_RUNE){e+="^";for(let t=1;t<this.runes.length-1;t+=2){const n=this.runes[t]+1,s=this.runes[t+1]-1;e+=re.quoteIfHyphen(n),e+=$.escapeRune(n),n!==s&&(e+="-",e+=re.quoteIfHyphen(s),e+=$.escapeRune(s))}}else for(let t=0;t<this.runes.length;t+=2){const n=this.runes[t],s=this.runes[t+1];e+=re.quoteIfHyphen(n),e+=$.escapeRune(n),n!==s&&(e+="-",e+=re.quoteIfHyphen(s),e+=$.escapeRune(s))}e+="]";break;default:e+=this.op}return e}maxCap(){let e=0;if(this.op===re.Op.CAPTURE&&(e=this.cap),this.subs!==null)for(let t of this.subs){const n=t.maxCap();e<n&&(e=n)}return e}equals(e){if(!(e!==null&&e instanceof re)||this.op!==e.op)return!1;switch(this.op){case re.Op.END_TEXT:if((this.flags&M.WAS_DOLLAR)!==(e.flags&M.WAS_DOLLAR))return!1;break;case re.Op.LITERAL:case re.Op.CHAR_CLASS:if((this.flags&M.FOLD_CASE)!==(e.flags&M.FOLD_CASE))return!1;if(this.runes===null&&e.runes===null)break;if(this.runes===null||e.runes===null||this.runes.length!==e.runes.length)return!1;for(let t=0;t<this.runes.length;t++)if(this.runes[t]!==e.runes[t])return!1;break;case re.Op.ALTERNATE:case re.Op.CONCAT:if(this.subs.length!==e.subs.length)return!1;for(let t=0;t<this.subs.length;++t)if(!this.subs[t].equals(e.subs[t]))return!1;break;case re.Op.STAR:case re.Op.PLUS:case re.Op.QUEST:if((this.flags&M.NON_GREEDY)!==(e.flags&M.NON_GREEDY)||!this.subs[0].equals(e.subs[0]))return!1;break;case re.Op.REPEAT:if((this.flags&M.NON_GREEDY)!==(e.flags&M.NON_GREEDY)||this.min!==e.min||this.max!==e.max||!this.subs[0].equals(e.subs[0]))return!1;break;case re.Op.CAPTURE:if(this.cap!==e.cap||(this.name===null?e.name!==null:this.name!==e.name)||!this.subs[0].equals(e.subs[0]))return!1;break;case re.Op.PLB:case re.Op.NLB:if(this.lb!==e.lb||!this.subs[0].equals(e.subs[0]))return!1}return!0}},G(re,"Op",UE(["NO_MATCH","EMPTY_MATCH","LITERAL","CHAR_CLASS","ANY_CHAR_NOT_NL","ANY_CHAR","BEGIN_LINE","END_LINE","BEGIN_TEXT","END_TEXT","WORD_BOUNDARY","NO_WORD_BOUNDARY","CAPTURE","STAR","PLUS","QUEST","REPEAT","CONCAT","ALTERNATE","PLB","NLB","LEFT_PAREN","VERTICAL_BAR"])),re),jh=class{static walk(r,e){const t=[];let n=r,s;for(;;){if(n.subs.length===0)s=e.leaf(n);else{const i=e.enter(n);if(i.result===void 0){t.push({re:n,state:i,i:0}),n=n.subs[0];continue}s=i.result}for(;;){if(t.length===0)return s;const i=t[t.length-1];if(e.child(i.re,i.state,s,i.i),i.i++,i.state.result===void 0&&i.i<i.re.subs.length){n=i.re.subs[i.i];break}t.pop(),s=i.state.result!==void 0?i.state.result:e.leave(i.re,i.state)}}}},_p=class{constructor(r,e){const t=new Map,n=[0],s=[0],i=[0],o=[0];for(const m of r){let R=0;for(let O=0;O<m.length;O++){const j=R*e+m[O];let q=t.get(j);q===void 0&&(q=n.length,t.set(j,q),n.push(R),s.push(m[O]),i.push(i[R]+1),o.push(0)),R=q}o[R]=1}const a=n.length,c=new Int32Array(a-1);for(let m=1;m<a;m++)c[m-1]=m;c.sort((m,R)=>n[m]-n[R]||s[m]-s[R]);const l=new Int32Array(a+1);for(let m=1;m<a;m++)l[n[m]+1]++;for(let m=0;m<a;m++)l[m+1]+=l[m];const B=new Int32Array(a-1);for(let m=0;m<c.length;m++)B[m]=s[c[m]];this.childStart=l,this.childUnit=B,this.childNode=c;const d=new Int32Array(a);for(let m=0;m<a;m++)d[m]=m;d.sort((m,R)=>i[m]-i[R]);const C=new Int32Array(a),g=Uint8Array.from(o);for(let m=1;m<a;m++){const R=d[m],O=n[R];if(O!==0){let j=C[O],q=this.next(j,s[R]);for(;q<0&&j!==0;)j=C[j],q=this.next(j,s[R]);C[R]=q>=0?q:0}g[R]|=g[C[R]]}this.fail=C,this.match=g}next(r,e){let t=this.childStart[r],n=this.childStart[r+1];const s=this.childUnit;for(;t<n;){const i=t+n>>1,o=s[i];if(o===e)return this.childNode[i];o<e?t=i+1:n=i}return-1}advance(r,e){for(;;){const t=this.next(r,e);if(t>=0)return t;if(r===0)return 0;r=this.fail[r]}}searchUTF16(r,e,t){let n=0;for(let s=e;s<t;s++)if(n=this.advance(n,r.charCodeAt(s)),this.match[n]===1)return!0;return!1}searchUTF8(r,e,t){let n=0;for(let s=e;s<t;s++)if(n=this.advance(n,r[s]),this.match[n]===1)return!0;return!1}},Kt,Ce=(Kt=class{constructor(e){this.type=e,this.subs=[],this.str="",this.bytes=null,this.cost=e===Kt.Type.EXACT?1:0,this.allExact=!1,this.ac16=null,this.ac8=null}automaton16(){if(this.ac16===null){const e=this.subs.map(t=>{const n=new Array(t.str.length);for(let s=0;s<t.str.length;s++)n[s]=t.str.charCodeAt(s);return n});this.ac16=new _p(e,65536)}return this.ac16}automaton8(){return this.ac8===null&&(this.ac8=new _p(this.subs.map(e=>e.bytes),256)),this.ac8}eval(e,t){switch(this.type){case Kt.Type.NONE:return!0;case Kt.Type.EXACT:return e.hasString(this,t);case Kt.Type.AND:for(let n=0;n<this.subs.length;n++)if(!this.subs[n].eval(e,t))return!1;return!0;case Kt.Type.OR:if(this.allExact)return e.hasAnyString(this,t);for(let n=0;n<this.subs.length;n++)if(this.subs[n].eval(e,t))return!0;return!1;default:return!0}}},G(Kt,"Type",{NONE:0,EXACT:1,AND:2,OR:3}),G(Kt,"MAX_SCANS",32),G(Kt,"MAX_AC_UNITS",1<<18),Kt),dn,$R=(dn=class{static build(e){return e?jh.walk(e,dn.WALKER):new Ce(Ce.Type.NONE)}static leaf(e){if(e.op!==T.Op.LITERAL)return new Ce(Ce.Type.NONE);if(e.runes.length===0||(e.flags&M.FOLD_CASE)!==0)return new Ce(Ce.Type.NONE);let t="";for(let s=0;s<e.runes.length;s++){if(ee.isUnsearchable(e.runes[s]))return new Ce(Ce.Type.NONE);t+=String.fromCodePoint(e.runes[s])}const n=new Ce(Ce.Type.EXACT);return n.str=t,n.bytes=$.stringToUtf8ByteArray(n.str),n}static enter(e){switch(e.op){case T.Op.CAPTURE:case T.Op.PLUS:return{sub:null};case T.Op.REPEAT:return e.min>=1?{sub:null}:{result:new Ce(Ce.Type.NONE)};case T.Op.CONCAT:return{pf:new Ce(Ce.Type.AND),subs:[]};case T.Op.ALTERNATE:return{pf:new Ce(Ce.Type.OR),subs:[]};default:return{result:new Ce(Ce.Type.NONE)}}}static child(e,t,n){if(t.subs===void 0){t.sub=n;return}if(t.pf.type===Ce.Type.AND){if(n.type===Ce.Type.NONE)return;if(n.type===Ce.Type.AND){for(let s=0;s<n.subs.length;s++)t.subs.push(n.subs[s]);return}t.subs.push(n);return}if(n.type===Ce.Type.NONE){t.result=new Ce(Ce.Type.NONE);return}if(n.type===Ce.Type.OR){for(let s=0;s<n.subs.length;s++)t.subs.push(n.subs[s]);return}t.subs.push(n)}static leave(e,t){if(t.subs===void 0)return t.sub;const n=t.pf,s=new Set,i=[];for(const l of t.subs){if(l.type===Ce.Type.EXACT){if(s.has(l.str))continue;s.add(l.str)}i.push(l)}if(n.type===Ce.Type.AND){const l=[];let B=0;for(const d of i)B+d.cost>Ce.MAX_SCANS||(l.push(d),B+=d.cost);return l.length===0?new Ce(Ce.Type.NONE):l.length===1?l[0]:(n.subs=l,n.cost=B,n)}if(i.length===0)return new Ce(Ce.Type.NONE);if(i.length===1)return i[0];n.subs=i;let o=!0,a=0,c=0;for(const l of i)l.type!==Ce.Type.EXACT?o=!1:c+=l.bytes.length,a+=l.cost;return o?c>Ce.MAX_AC_UNITS?new Ce(Ce.Type.NONE):(n.allExact=!0,n.cost=1,n):a>Ce.MAX_SCANS?new Ce(Ce.Type.NONE):(n.cost=a,n)}},G(dn,"WALKER",{leaf:e=>dn.leaf(e),enter:e=>dn.enter(e),child:(e,t,n)=>dn.child(e,t,n),leave:(e,t)=>dn.leave(e,t)}),dn),Zt=class{constructor(r=0,e=0){this.head=r,this.tail=e}},QR=class{constructor(){this.inst=[],this.start=0,this.numCap=2,this.lbStarts=[],this.numLb=0,this.lbInst=null}getInst(r){return this.inst[r]}numInst(){return this.inst.length}addInst(r){this.inst.push(new x(r))}markLookbehindInsts(){const r=new Uint8Array(this.inst.length),e=this.lbStarts.slice();for(;e.length>0;){const t=e.pop();if(t===0||r[t]===1)continue;r[t]=1;const n=this.inst[t];switch(n.op){case x.ALT:case x.ALT_MATCH:e.push(n.out,n.arg);break;case x.MATCH:case x.FAIL:break;default:e.push(n.out)}}this.lbInst=r}skipNop(r){let e=this.inst[r];for(;e.op===x.NOP||e.op===x.CAPTURE;)e=this.inst[r],r=e.out;return e}prefix(){let r="",e=this.skipNop(this.start);if(!x.isRuneOp(e.op)||e.runes.length!==1)return[e.op===x.MATCH,r];for(;x.isRuneOp(e.op)&&e.runes.length===1&&(e.arg&M.FOLD_CASE)===0&&!ee.isUnsearchable(e.runes[0]);)r+=String.fromCodePoint(e.runes[0]),e=this.skipNop(e.out);return[e.op===x.MATCH,r]}startCond(){let r=0,e=this.start;e:for(;;){const t=this.inst[e];switch(t.op){case x.EMPTY_WIDTH:r|=t.arg;break;case x.FAIL:return-1;case x.CAPTURE:case x.NOP:break;default:break e}e=t.out}return r}patch(r,e){let t=r.head;for(;t!==0;){const n=this.inst[t>>1];(t&1)===0?(t=n.out,n.out=e):(t=n.arg,n.arg=e)}}append(r,e){if(r.head===0)return e;if(e.head===0)return r;const t=this.inst[r.tail>>1];return(r.tail&1)===0?t.out=e.head:t.arg=e.head,new Zt(r.head,e.tail)}toString(){let r="";for(let e=0;e<this.inst.length;e++){const t=r.length;r+=e,e===this.start&&(r+="*"),r+="        ".substring(r.length-t),r+=this.inst[e],r+=`
`}return r}};const YR=new Int32Array([0,V.CODES[`
`]-1,V.CODES[`
`]+1,ee.MAX_RUNE]),Ip=new Int32Array([0,ee.MAX_RUNE]);var Dc=class{constructor(r=0,e=new Zt,t=!1){this.i=r,this.out=e,this.nullable=t}},XR=class jB{static compileRegexp(e){const t=new jB,n=t.compile(e);return t.prog.patch(n.out,t.newInst(x.MATCH).i),t.prog.start=n.i,t.prog.markLookbehindInsts(),t.prog}static compileSet(e){const t=new jB;if(e.length===0)return t.prog.start=t.newInst(x.FAIL).i,t.prog.markLookbehindInsts(),t.prog;let n=[];for(let i=0;i<e.length;i++){t.lbOffset=t.prog.numLb;const o=t.compile(e[i]),a=t.newInst(x.MATCH);t.prog.getInst(a.i).arg=i,t.prog.patch(o.out,a.i),n.push(o.i)}let s=n[0];for(let i=1;i<n.length;i++){const o=t.newInst(x.ALT),a=t.prog.getInst(o.i);a.out=s,a.arg=n[i],s=o.i}return t.prog.start=s,t.prog.markLookbehindInsts(),t.prog}constructor(){this.prog=new QR,this.newInst(x.FAIL),this.lbOffset=0,this.runeCache=new Map,this.walker={leaf:e=>this.leaf(e),enter:e=>this.enter(e),child:(e,t,n)=>this.child(e,t,n),leave:(e,t)=>this.leave(e,t)}}newInst(e){return this.prog.addInst(e),new Dc(this.prog.numInst()-1,new Zt,!0)}nop(){const e=this.newInst(x.NOP);return e.out=new Zt(e.i<<1,e.i<<1),e}fail(){return new Dc}cap(e){const t=this.newInst(x.CAPTURE);return t.out=new Zt(t.i<<1,t.i<<1),this.prog.getInst(t.i).arg=e,this.prog.numCap<e+1&&(this.prog.numCap=e+1),t}cat(e,t){return e.i===0||t.i===0?(this.prog.patch(e.out,0),this.prog.patch(t.out,0),this.fail()):(this.prog.patch(e.out,t.i),new Dc(e.i,t.out,e.nullable&&t.nullable))}alt(e,t){if(e.i===0)return t;if(t.i===0)return e;const n=this.newInst(x.ALT),s=this.prog.getInst(n.i);return s.out=e.i,s.arg=t.i,n.out=this.prog.append(e.out,t.out),n.nullable=e.nullable||t.nullable,n}loop(e,t){const n=this.newInst(x.ALT),s=this.prog.getInst(n.i);return t?(s.arg=e.i,n.out=new Zt(n.i<<1,n.i<<1)):(s.out=e.i,n.out=new Zt(n.i<<1|1,n.i<<1|1)),this.prog.patch(e.out,n.i),n}quest(e,t){if(e.i===0)return this.nop();const n=this.newInst(x.ALT),s=this.prog.getInst(n.i);return t?(s.arg=e.i,n.out=new Zt(n.i<<1,n.i<<1)):(s.out=e.i,n.out=new Zt(n.i<<1|1,n.i<<1|1)),n.out=this.prog.append(n.out,e.out),n}star(e,t){return e.i===0?this.nop():e.nullable?this.quest(this.plus(e,t),t):this.loop(e,t)}plus(e,t){return e.i===0?this.fail():new Dc(e.i,this.loop(e,t).out,e.nullable)}empty(e){const t=this.newInst(x.EMPTY_WIDTH);return this.prog.getInst(t.i).arg=e,t.out=new Zt(t.i<<1,t.i<<1),t}rune(e,t){const n=this.newInst(x.RUNE);n.nullable=!1;const s=this.prog.getInst(n.i);return s.runes=e,t&=M.FOLD_CASE,(e.length!==1||ee.simpleFold(e[0])===e[0])&&(t&=-2),s.arg=t,n.out=new Zt(n.i<<1,n.i<<1),(t&M.FOLD_CASE)===0&&e.length===1||e.length===2&&e[0]===e[1]?s.op=x.RUNE1:e.length===2&&e[0]===0&&e[1]===ee.MAX_RUNE?s.op=x.RUNE_ANY:e.length===4&&e[0]===0&&e[1]===V.CODES[`
`]-1&&e[2]===V.CODES[`
`]+1&&e[3]===ee.MAX_RUNE&&(s.op=x.RUNE_ANY_NOT_NL),n}lookBehind(e,t){const n=Math.sign(t)*(Math.abs(t)+this.lbOffset),s=this.newInst(x.LB_WRITE);this.prog.getInst(s.i).arg=n;const i=this.rune(Ip,0),o=this.star(i,!0),a=this.cat(o,e);this.prog.patch(a.out,s.i);const c=this.newInst(x.LB_CHECK);return this.prog.getInst(c.i).arg=n,this.prog.lbStarts.push(a.i),Math.abs(n)>this.prog.numLb&&(this.prog.numLb=Math.abs(n)),c.out=new Zt(c.i<<1,c.i<<1),c}compile(e){return jh.walk(e,this.walker)}leaf(e){switch(e.op){case T.Op.NO_MATCH:return this.fail();case T.Op.EMPTY_MATCH:return this.nop();case T.Op.LITERAL:{if(e.runes.length===0)return this.nop();let t=null;for(let n of e.runes){let s=this.runeCache.get(n);s===void 0&&(s=new Int32Array([n]),this.runeCache.set(n,s));const i=this.rune(s,e.flags);t=t===null?i:this.cat(t,i)}return t}case T.Op.CHAR_CLASS:return this.rune(e.runes,e.flags);case T.Op.ANY_CHAR_NOT_NL:return this.rune(YR,0);case T.Op.ANY_CHAR:return this.rune(Ip,0);case T.Op.BEGIN_LINE:return this.empty($.EMPTY_BEGIN_LINE);case T.Op.END_LINE:return this.empty($.EMPTY_END_LINE);case T.Op.BEGIN_TEXT:return this.empty($.EMPTY_BEGIN_TEXT);case T.Op.END_TEXT:return this.empty($.EMPTY_END_TEXT);case T.Op.WORD_BOUNDARY:return this.empty($.EMPTY_WORD_BOUNDARY);case T.Op.NO_WORD_BOUNDARY:return this.empty($.EMPTY_NO_WORD_BOUNDARY);case T.Op.CONCAT:case T.Op.ALTERNATE:return this.nop();default:throw new lB("regexp: unhandled case in compile")}}enter(e){switch(e.op){case T.Op.PLB:case T.Op.NLB:case T.Op.STAR:case T.Op.PLUS:case T.Op.QUEST:return{sub:null};case T.Op.CAPTURE:return{bra:this.cap(e.cap<<1),sub:null};case T.Op.CONCAT:case T.Op.ALTERNATE:return{f:null};default:throw new lB("regexp: unhandled case in compile")}}child(e,t,n){e.op===T.Op.CONCAT?t.f=t.f===null?n:this.cat(t.f,n):e.op===T.Op.ALTERNATE?t.f=t.f===null?n:this.alt(t.f,n):t.sub=n}leave(e,t){switch(e.op){case T.Op.PLB:case T.Op.NLB:return this.lookBehind(t.sub,e.lb);case T.Op.CAPTURE:{const n=this.cap(e.cap<<1|1);return this.cat(this.cat(t.bra,t.sub),n)}case T.Op.STAR:return this.star(t.sub,(e.flags&M.NON_GREEDY)!==0);case T.Op.PLUS:return this.plus(t.sub,(e.flags&M.NON_GREEDY)!==0);case T.Op.QUEST:return this.quest(t.sub,(e.flags&M.NON_GREEDY)!==0);case T.Op.CONCAT:case T.Op.ALTERNATE:return t.f;default:throw new lB("regexp: unhandled case in compile")}}},Je,ZR=(Je=class{static simplify(e){return e===null?null:jh.walk(e,Je.WALKER)}static leaf(e){if(e.op===T.Op.CHAR_CLASS){if(e.runes===null)return e;if(e.runes.length===0)return new T(T.Op.NO_MATCH);if(e.runes.length===2&&e.runes[0]===0&&e.runes[1]===ee.MAX_RUNE)return new T(T.Op.ANY_CHAR);if(e.runes.length===4&&e.runes[0]===0&&e.runes[1]===V.CODES[`
`]-1&&e.runes[2]===V.CODES[`
`]+1&&e.runes[3]===ee.MAX_RUNE)return new T(T.Op.ANY_CHAR_NOT_NL)}return e}static enter(e){switch(e.op){case T.Op.PLB:case T.Op.NLB:case T.Op.CAPTURE:case T.Op.STAR:case T.Op.PLUS:case T.Op.QUEST:return{sub:null};case T.Op.CONCAT:case T.Op.ALTERNATE:return{subs:[],changed:!1};case T.Op.REPEAT:return e.min===0&&e.max===0?{result:new T(T.Op.EMPTY_MATCH)}:{sub:null};default:return{result:e}}}static child(e,t,n,s){if(t.subs===void 0){t.sub=n;return}if(n!==e.subs[s]&&(t.changed=!0),e.op===T.Op.CONCAT){if(n.op===T.Op.NO_MATCH){t.result=new T(T.Op.NO_MATCH);return}if(n.op===T.Op.EMPTY_MATCH){t.changed=!0;return}if(n.op===T.Op.CONCAT){t.changed=!0;for(let i=0;i<n.subs.length;i++)t.subs.push(n.subs[i]);return}}else{if(n.op===T.Op.NO_MATCH){t.changed=!0;return}if(n.op===T.Op.ALTERNATE){t.changed=!0;for(let i=0;i<n.subs.length;i++)t.subs.push(n.subs[i]);return}}t.subs.push(n)}static leave(e,t){switch(e.op){case T.Op.PLB:case T.Op.NLB:case T.Op.CAPTURE:{const n=t.sub;if(n!==e.subs[0]){const s=T.fromRegexp(e);return s.runes=new Int32Array(0),s.subs=[n],s}return e}case T.Op.CONCAT:case T.Op.ALTERNATE:if(t.changed){const n=t.subs;if(n.length===0)return new T(e.op===T.Op.CONCAT?T.Op.EMPTY_MATCH:T.Op.NO_MATCH);if(n.length===1)return n[0];const s=T.fromRegexp(e);return s.runes=new Int32Array(0),s.subs=n,s}return e;case T.Op.STAR:case T.Op.PLUS:case T.Op.QUEST:return Je.simplify1(e.op,e.flags,t.sub,e);case T.Op.REPEAT:return Je.simplifyRepeat(e,t.sub);default:return e}}static simplifyRepeat(e,t){if(e.max===-1){if(e.min===0)return Je.simplify1(T.Op.STAR,e.flags,t,null);if(e.min===1)return Je.simplify1(T.Op.PLUS,e.flags,t,null);const s=[];for(let i=0;i<e.min-1;i++)s.push(t);return s.push(Je.simplify1(T.Op.PLUS,e.flags,t,null)),Je.concat(s)}if(e.min===1&&e.max===1)return t;let n=null;if(e.min>0){n=[];for(let s=0;s<e.min;s++)n.push(t)}if(e.max>e.min){let s=Je.simplify1(T.Op.QUEST,e.flags,t,null);for(let i=e.min+1;i<e.max;i++)s=Je.simplify1(T.Op.QUEST,e.flags,Je.concat([t,s]),null);if(n===null)return s;n.push(s)}return n!==null?Je.concat(n):new T(T.Op.NO_MATCH)}static concat(e){const t=[];for(let s=0;s<e.length;s++){const i=e[s];if(i.op===T.Op.NO_MATCH)return new T(T.Op.NO_MATCH);if(i.op!==T.Op.EMPTY_MATCH){if(i.op===T.Op.CONCAT){for(let o=0;o<i.subs.length;o++)t.push(i.subs[o]);continue}t.push(i)}}if(t.length===0)return new T(T.Op.EMPTY_MATCH);if(t.length===1)return t[0];const n=new T(T.Op.CONCAT);return n.subs=t,n}static simplify1(e,t,n,s){if(n.op===T.Op.EMPTY_MATCH)return n;if(n.op===T.Op.NO_MATCH)return e===T.Op.PLUS?n:new T(T.Op.EMPTY_MATCH);if(e===n.op&&(t&M.NON_GREEDY)===(n.flags&M.NON_GREEDY))return n;if(s!==null&&s.op===e&&(s.flags&M.NON_GREEDY)===(t&M.NON_GREEDY)&&n===s.subs[0])return s;const i=new T(e);return i.flags=t,i.subs=[n],i}},G(Je,"WALKER",{leaf:e=>Je.leaf(e),enter:e=>Je.enter(e),child:(e,t,n,s)=>Je.child(e,t,n,s),leave:(e,t)=>Je.leave(e,t)}),Je),we=class{constructor(r,e){this.sign=r,this.cls=e}};const wp=[48,57],yp=[9,10,12,13,32,32],Dp=[48,57,65,90,95,95,97,122],Tp=new Map([["\\d",new we(1,wp)],["\\D",new we(-1,wp)],["\\s",new we(1,yp)],["\\S",new we(-1,yp)],["\\w",new we(1,Dp)],["\\W",new we(-1,Dp)]]),Ap=[48,57,65,90,97,122],Rp=[65,90,97,122],bp=[0,127],vp=[9,9,32,32],Pp=[0,31,127,127],Sp=[48,57],Np=[33,126],Op=[97,122],kp=[32,126],xp=[33,47,58,64,91,96,123,126],Fp=[9,13,32,32],Lp=[65,90],Vp=[48,57,65,90,95,95,97,122],Mp=[48,57,65,70,97,102],Up=new Map([["[:alnum:]",new we(1,Ap)],["[:^alnum:]",new we(-1,Ap)],["[:alpha:]",new we(1,Rp)],["[:^alpha:]",new we(-1,Rp)],["[:ascii:]",new we(1,bp)],["[:^ascii:]",new we(-1,bp)],["[:blank:]",new we(1,vp)],["[:^blank:]",new we(-1,vp)],["[:cntrl:]",new we(1,Pp)],["[:^cntrl:]",new we(-1,Pp)],["[:digit:]",new we(1,Sp)],["[:^digit:]",new we(-1,Sp)],["[:graph:]",new we(1,Np)],["[:^graph:]",new we(-1,Np)],["[:lower:]",new we(1,Op)],["[:^lower:]",new we(-1,Op)],["[:print:]",new we(1,kp)],["[:^print:]",new we(-1,kp)],["[:punct:]",new we(1,xp)],["[:^punct:]",new we(-1,xp)],["[:space:]",new we(1,Fp)],["[:^space:]",new we(-1,Fp)],["[:upper:]",new we(1,Lp)],["[:^upper:]",new we(-1,Lp)],["[:word:]",new we(1,Vp)],["[:^word:]",new we(-1,Vp)],["[:xdigit:]",new we(1,Mp)],["[:^xdigit:]",new we(-1,Mp)]]);var cs=class qc{static charClassToString(e,t){let n="[";for(let s=0;s<t;s+=2){s>0&&(n+=" ");const i=e[s],o=e[s+1];i===o?n+=`0x${i.toString(16)}`:n+=`0x${i.toString(16)}-0x${o.toString(16)}`}return n+="]",n}static sortRanges(e,t){const n=t>>1,s=new Array(n);for(let o=0;o<n;o++)s[o]=o;s.sort((o,a)=>e[2*o]-e[2*a]||e[2*a+1]-e[2*o+1]);const i=e.slice(0,t);for(let o=0;o<n;o++)e[2*o]=i[2*s[o]],e[2*o+1]=i[2*s[o]+1]}constructor(e=$.emptyInts()){this.r=e,this.len=e.length}toArray(){return this.r instanceof Int32Array?this.len===this.r.length?this.r:this.r.subarray(0,this.len):new Int32Array(this.len===this.r.length?this.r:this.r.slice(0,this.len))}toGrowableArray(){return Array.isArray(this.r)?(this.r.length=this.len,this.r):Array.from(this.r.subarray(0,this.len))}cleanClass(){if(this.len<4)return this;qc.sortRanges(this.r,this.len);let e=2;for(let t=2;t<this.len;t+=2){const n=this.r[t],s=this.r[t+1];if(n<=this.r[e-1]+1){s>this.r[e-1]&&(this.r[e-1]=s);continue}this.r[e]=n,this.r[e+1]=s,e+=2}return this.len=e,this}appendLiteral(e,t){return(t&M.FOLD_CASE)!==0?this.appendFoldedRange(e,e):this.appendRange(e,e)}appendRange(e,t){if(this.len>0){for(let n=2;n<=4;n+=2)if(this.len>=n){const s=this.r[this.len-n],i=this.r[this.len-n+1];if(e<=i+1&&s<=t+1)return e<s&&(this.r[this.len-n]=e),t>i&&(this.r[this.len-n+1]=t),this}}return this.r[this.len++]=e,this.r[this.len++]=t,this}appendFoldedRange(e,t){if(e<=ee.MIN_FOLD&&t>=ee.MAX_FOLD)return this.appendRange(e,t);if(t<ee.MIN_FOLD||e>ee.MAX_FOLD)return this.appendRange(e,t);e<ee.MIN_FOLD&&(this.appendRange(e,ee.MIN_FOLD-1),e=ee.MIN_FOLD),t>ee.MAX_FOLD&&(this.appendRange(ee.MAX_FOLD+1,t),t=ee.MAX_FOLD);for(let n=e;n<=t;n++){this.appendRange(n,n);for(let s=ee.simpleFold(n);s!==n;s=ee.simpleFold(s))this.appendRange(s,s)}return this}appendClass(e){for(let t=0;t<e.length;t+=2)this.appendRange(e[t],e[t+1]);return this}appendFoldedClass(e){for(let t=0;t<e.length;t+=2)this.appendFoldedRange(e[t],e[t+1]);return this}appendNegatedClass(e){let t=0;for(let n=0;n<e.length;n+=2){const s=e[n],i=e[n+1];t<=s-1&&this.appendRange(t,s-1),t=i+1}return t<=ee.MAX_RUNE&&this.appendRange(t,ee.MAX_RUNE),this}appendTable(e){for(let t=0;t<e.length;++t){const n=e.getLo(t),s=e.getHi(t),i=e.getStride(t);if(i===1){this.appendRange(n,s);continue}for(let o=n;o<=s;o+=i)this.appendRange(o,o)}return this}appendNegatedTable(e){let t=0;for(let n=0;n<e.length;++n){const s=e.getLo(n),i=e.getHi(n),o=e.getStride(n);if(o===1){t<=s-1&&this.appendRange(t,s-1),t=i+1;continue}for(let a=s;a<=i;a+=o)t<=a-1&&this.appendRange(t,a-1),t=a+1}return t<=ee.MAX_RUNE&&this.appendRange(t,ee.MAX_RUNE),this}appendTableWithSign(e,t){return t<0?this.appendNegatedTable(e):this.appendTable(e)}negateClass(){let e=0,t=0;for(let n=0;n<this.len;n+=2){const s=this.r[n],i=this.r[n+1];e<=s-1&&(this.r[t]=e,this.r[t+1]=s-1,t+=2),e=i+1}return this.len=t,e<=ee.MAX_RUNE&&(this.r[this.len++]=e,this.r[this.len++]=ee.MAX_RUNE),this}appendClassWithSign(e,t){return t<0?this.appendNegatedClass(e):this.appendClass(e)}appendGroup(e,t){let n=e.cls;return t&&(n=new qc().appendFoldedClass(n).cleanClass().toArray()),this.appendClassWithSign(n,e.sign)}toString(){return qc.charClassToString(this.r,this.len)}},eb=class{constructor(r){this.str=r,this.position=0}pos(){return this.position}rewindTo(r){this.position=r}more(){return this.position<this.str.length}peek(){return this.str.codePointAt(this.position)}skip(r){this.position+=r}skipString(r){this.position+=r.length}pop(){const r=this.str.codePointAt(this.position);return this.position+=$.charCount(r),r}lookingAt(r){return this.str.startsWith(r,this.position)}rest(){return this.str.substring(this.position)}from(r){return this.str.substring(r,this.position)}toString(){return this.rest()}},z,tb=(z=class{static unicodeTable(e){return e==="Any"?{tab:z.ANY_TABLE,fold:z.ANY_TABLE,sign:1}:e==="Ascii"?{tab:z.ASCII_TABLE,fold:z.ASCII_FOLD_TABLE,sign:1}:e==="Assigned"?{tab:Ht.CATEGORIES.get("Cn"),fold:Ht.CATEGORIES.get("Cn"),sign:-1}:e==="Lc"?{tab:Ht.CATEGORIES.get("LC"),fold:Ht.FOLD_CATEGORIES.get("LC"),sign:1}:Ht.CATEGORIES.has(e)?{tab:Ht.CATEGORIES.get(e),fold:Ht.FOLD_CATEGORIES.get(e),sign:1}:Ht.SCRIPTS.has(e)?{tab:Ht.SCRIPTS.get(e),fold:Ht.FOLD_SCRIPT.get(e),sign:1}:null}static minFoldRune(e){if(e<ee.MIN_FOLD||e>ee.MAX_FOLD)return e;let t=e;const n=e;for(e=ee.simpleFold(e);e!==n;e=ee.simpleFold(e))t>e&&(t=e);return t}static leadingRegexp(e){if(e.op===T.Op.EMPTY_MATCH)return null;if(e.op===T.Op.CONCAT&&e.subs.length>0){const t=e.subs[0];return t.op===T.Op.EMPTY_MATCH?null:t}return e}static literalRegexp(e,t){const n=new T(T.Op.LITERAL);return n.flags=t,n.runes=$.stringToRunes(e),n}static parse(e,t){return new z(e,t).parseInternal()}static parseRepeat(e){const t=e.pos();if(!e.more()||!e.lookingAt("{"))return-1;e.skip(1);const n=z.parseInt(e);if(n===-1||!e.more())return-1;let s;if(!e.lookingAt(","))s=n;else{if(e.skip(1),!e.more())return-1;if(e.lookingAt("}"))s=-1;else if((s=z.parseInt(e))===-1)return-1}if(!e.more()||!e.lookingAt("}"))return-1;if(e.skip(1),n<0||n>1e3||s===-2||s>1e3||s>=0&&n>s)throw new Oe(z.ERR_INVALID_REPEAT_SIZE,e.from(t));return n<<16|s&ee.MAX_BMP}static isValidCaptureName(e){if(e.length===0)return!1;for(let t=0;t<e.length;t++){const n=e.codePointAt(t);if(n!==V.CODES._&&!$.isalnum(n))return!1}return!0}static parseInt(e){const t=e.pos();for(;e.more()&&e.peek()>=V.CODES[0]&&e.peek()<=V.CODES[9];)e.skip(1);const n=e.from(t);return n.length===0||n.length>1&&n.codePointAt(0)===V.CODES[0]?-1:n.length>8?-2:parseInt(n,10)}static isCharClass(e){return e.op===T.Op.LITERAL&&e.runes.length===1||e.op===T.Op.CHAR_CLASS||e.op===T.Op.ANY_CHAR_NOT_NL||e.op===T.Op.ANY_CHAR}static matchRune(e,t){switch(e.op){case T.Op.LITERAL:return e.runes.length===1&&e.runes[0]===t;case T.Op.CHAR_CLASS:for(let n=0;n<e.runes.length;n+=2)if(e.runes[n]<=t&&t<=e.runes[n+1])return!0;return!1;case T.Op.ANY_CHAR_NOT_NL:return t!==V.CODES[`
`];case T.Op.ANY_CHAR:return!0}return!1}static mergeCharClass(e,t){switch(e.op){case T.Op.ANY_CHAR:break;case T.Op.ANY_CHAR_NOT_NL:z.matchRune(t,V.CODES[`
`])&&(e.op=T.Op.ANY_CHAR);break;case T.Op.CHAR_CLASS:{const n=new cs(Array.isArray(e.runes)?e.runes:Array.from(e.runes));t.op===T.Op.LITERAL?n.appendLiteral(t.runes[0],t.flags):n.appendClass(t.runes),e.runes=n.toGrowableArray();break}case T.Op.LITERAL:if(t.runes[0]===e.runes[0]&&t.flags===e.flags)break;e.op=T.Op.CHAR_CLASS,e.runes=new cs().appendLiteral(e.runes[0],e.flags).appendLiteral(t.runes[0],t.flags).toGrowableArray()}}static parseEscape(e){const t=e.pos();if(e.skip(1),!e.more())throw new Oe(z.ERR_TRAILING_BACKSLASH);let n=e.pop();e:switch(n){case V.CODES[1]:case V.CODES[2]:case V.CODES[3]:case V.CODES[4]:case V.CODES[5]:case V.CODES[6]:case V.CODES[7]:if(!e.more()||e.peek()<V.CODES[0]||e.peek()>V.CODES[7])break;case V.CODES[0]:{let s=n-V.CODES[0];for(let i=1;i<3&&!(!e.more()||e.peek()<V.CODES[0]||e.peek()>V.CODES[7]);i++)s=s*8+e.peek()-V.CODES[0],e.skip(1);return s}case V.CODES.x:{if(!e.more())break;if(n=e.pop(),n===V.CODES["{"]){let o=0,a=0;for(;;){if(!e.more())break e;if(n=e.pop(),n===V.CODES["}"])break;const c=$.unhex(n);if(c<0||(a=a*16+c,a>ee.MAX_RUNE))break e;o++}if(o===0)break e;return a}const s=$.unhex(n);if(!e.more())break;n=e.pop();const i=$.unhex(n);if(s<0||i<0)break;return s*16+i}case V.CODES.a:return V.CODES["\x07"];case V.CODES.f:return V.CODES["\f"];case V.CODES.n:return V.CODES[`
`];case V.CODES.r:return V.CODES["\r"];case V.CODES.t:return V.CODES["	"];case V.CODES.v:return V.CODES["\v"];default:if(n<=ee.MAX_ASCII&&!$.isalnum(n))return n}throw new Oe(z.ERR_INVALID_ESCAPE,e.from(t))}static parseClassChar(e,t){if(!e.more())throw new Oe(z.ERR_MISSING_BRACKET,e.from(t));return e.lookingAt("\\")?z.parseEscape(e):e.pop()}static hasCapture(e){if(e===null)return!1;if(e.op===T.Op.CAPTURE)return!0;if(e.subs){for(let t of e.subs)if(z.hasCapture(t))return!0}return!1}constructor(e,t=0){this.wholeRegexp=e,this.flags=t,this.numCap=0,this.namedGroups=Object.create(null),this.stack=[],this.free=null,this.numRegexp=0,this.numRunes=0,this.repeats=0,this.height=null,this.size=null,this.nlb=0}newRegexp(e){let t=this.free;return t!==null&&t.subs!==null&&t.subs.length>0?(this.free=t.subs[0],t.reinit(),t.op=e):(t=new T(e),this.numRegexp+=1),t}reuse(e){this.height!==null&&this.height.has(e)&&this.height.delete(e),e.subs!==null&&e.subs.length>0&&(e.subs[0]=this.free),this.free=e}checkLimits(e){if(this.numRunes>z.MAX_RUNES)throw new Oe(z.ERR_LARGE);this.checkSize(e),this.checkHeight(e)}checkSize(e){if(this.size===null){if(this.repeats===0&&(this.repeats=1),e.op===T.Op.REPEAT){let t=e.max;t===-1&&(t=e.min),t<=0&&(t=1),t>Math.floor(z.MAX_SIZE/this.repeats)?this.repeats=z.MAX_SIZE:this.repeats*=t}if(this.numRegexp<Math.floor(z.MAX_SIZE/this.repeats))return;this.size=new Map;for(let t of this.stack)this.checkSize(t)}if(this.calcSize(e,!0)>z.MAX_SIZE)throw new Oe(z.ERR_LARGE)}calcSize(e,t=!1){if(!t&&this.size!==null&&this.size.has(e))return this.size.get(e);let n=0;switch(e.op){case T.Op.LITERAL:n=e.runes.length;break;case T.Op.PLB:case T.Op.NLB:case T.Op.CAPTURE:case T.Op.STAR:n=2+this.calcSize(e.subs[0]);break;case T.Op.PLUS:case T.Op.QUEST:n=1+this.calcSize(e.subs[0]);break;case T.Op.CONCAT:for(let s of e.subs)n=n+this.calcSize(s);break;case T.Op.ALTERNATE:for(let s of e.subs)n=n+this.calcSize(s);e.subs.length>1&&(n=n+e.subs.length-1);break;case T.Op.REPEAT:{let s=this.calcSize(e.subs[0]);if(e.max===-1){e.min===0?n=2+s:n=1+e.min*s;break}n=e.max*s+(e.max-e.min);break}}return n=Math.max(1,n),this.size===null&&(this.size=new Map),this.size.set(e,n),n}checkHeight(e){if(!(this.numRegexp<z.MAX_HEIGHT)){if(this.height===null){this.height=new Map;for(let t of this.stack)this.checkHeight(t)}if(this.calcHeight(e,!0)>z.MAX_HEIGHT)throw new Oe(z.ERR_NESTING_DEPTH)}}calcHeight(e,t=!1){if(!t&&this.height!==null&&this.height.has(e))return this.height.get(e);let n=1;for(let s of e.subs){const i=this.calcHeight(s);n<1+i&&(n=1+i)}return this.height===null&&(this.height=new Map),this.height.set(e,n),n}pop(){return this.stack.pop()}popToPseudo(){const e=this.stack.length;let t=e;for(;t>0&&!T.isPseudoOp(this.stack[t-1].op);)t--;return this.stack.splice(t,e-t)}push(e){if(this.numRunes+=e.runes.length,e.op===T.Op.CHAR_CLASS&&e.runes.length===2&&e.runes[0]===e.runes[1]){if(this.maybeConcat(e.runes[0],this.flags&-2))return null;e.op=T.Op.LITERAL,e.runes=[e.runes[0]],e.flags=this.flags&-2}else if(e.op===T.Op.CHAR_CLASS&&e.runes.length===4&&e.runes[0]===e.runes[1]&&e.runes[2]===e.runes[3]&&ee.simpleFold(e.runes[0])===e.runes[2]&&ee.simpleFold(e.runes[2])===e.runes[0]||e.op===T.Op.CHAR_CLASS&&e.runes.length===2&&e.runes[0]+1===e.runes[1]&&ee.simpleFold(e.runes[0])===e.runes[1]&&ee.simpleFold(e.runes[1])===e.runes[0]){if(this.maybeConcat(e.runes[0],this.flags|M.FOLD_CASE))return null;e.op=T.Op.LITERAL,e.runes=[e.runes[0]],e.flags=this.flags|M.FOLD_CASE}else this.maybeConcat(-1,0);return this.stack.push(e),this.checkLimits(e),e}maybeConcat(e,t){const n=this.stack.length;if(n<2)return!1;const s=this.stack[n-1],i=this.stack[n-2];if(s.op!==T.Op.LITERAL||i.op!==T.Op.LITERAL||(s.flags&M.FOLD_CASE)!==(i.flags&M.FOLD_CASE))return!1;Array.isArray(i.runes)||(i.runes=Array.from(i.runes));for(let o=0;o<s.runes.length;o++)i.runes.push(s.runes[o]);return e>=0?(s.runes=[e],s.flags=t,!0):(this.pop(),this.reuse(s),!1)}newLiteral(e,t){const n=this.newRegexp(T.Op.LITERAL);return n.flags=t,(t&M.FOLD_CASE)!==0&&(e=z.minFoldRune(e)),n.runes=[e],n}literal(e){this.push(this.newLiteral(e,this.flags))}op(e){const t=this.newRegexp(e);return t.flags=this.flags,this.push(t)}repeat(e,t,n,s,i,o){let a=this.flags;if((a&M.PERL_X)!==0&&(i.more()&&i.lookingAt("?")&&(i.skip(1),a^=M.NON_GREEDY),o!==-1))throw new Oe(z.ERR_INVALID_REPEAT_OP,i.from(o));const c=this.stack.length;if(c===0)throw new Oe(z.ERR_MISSING_REPEAT_ARGUMENT,i.from(s));const l=this.stack[c-1];if(T.isPseudoOp(l.op))throw new Oe(z.ERR_MISSING_REPEAT_ARGUMENT,i.from(s));const B=this.newRegexp(e);if(B.min=t,B.max=n,B.flags=a,B.subs=[l],this.stack[c-1]=B,this.checkLimits(B),e===T.Op.REPEAT&&(t>=2||n>=2)&&!this.repeatIsValid(B,1e3))throw new Oe(z.ERR_INVALID_REPEAT_SIZE,i.from(s))}repeatIsValid(e,t){if(e.op===T.Op.REPEAT){let n=e.max;if(n===0)return!0;if(n<0&&(n=e.min),n>t)return!1;n>0&&(t=Math.trunc(t/n))}for(let n of e.subs)if(!this.repeatIsValid(n,t))return!1;return!0}concat(){this.maybeConcat(-1,0);const e=this.popToPseudo();return e.length===0?this.push(this.newRegexp(T.Op.EMPTY_MATCH)):this.push(this.collapse(e,T.Op.CONCAT))}alternate(){const e=this.popToPseudo();return e.length>0&&this.cleanAlt(e[e.length-1]),e.length===0?this.push(this.newRegexp(T.Op.NO_MATCH)):this.push(this.collapse(e,T.Op.ALTERNATE))}cleanAlt(e){e.op===T.Op.CHAR_CLASS&&(e.runes=new cs(Array.from(e.runes)).cleanClass().toArray(),e.runes.length===2&&e.runes[0]===0&&e.runes[1]===ee.MAX_RUNE?(e.runes=new Int32Array(0),e.op=T.Op.ANY_CHAR):e.runes.length===4&&e.runes[0]===0&&e.runes[1]===V.CODES[`
`]-1&&e.runes[2]===V.CODES[`
`]+1&&e.runes[3]===ee.MAX_RUNE&&(e.runes=new Int32Array(0),e.op=T.Op.ANY_CHAR_NOT_NL))}collapse(e,t){if(e.length===1)return e[0];let n=0;for(let a of e)n+=a.op===t?a.subs.length:1;let s=new Array(n).fill(null),i=0;for(let a of e)if(a.op===t){for(let c=0;c<a.subs.length;c++)s[i++]=a.subs[c];this.reuse(a)}else s[i++]=a;let o=this.newRegexp(t);if(o.subs=s,t===T.Op.ALTERNATE&&(o.subs=this.factor(o.subs),o.subs.length===1)){const a=o;o=o.subs[0],this.reuse(a)}return o}factor(e){if(e.length<2)return e;let t=0,n=e.length,s=0,i=null,o=0,a=0,c=0;for(let B=0;B<=n;B++){let d=null,C=0,g=0;if(B<n){let m=e[t+B];if(m.op===T.Op.CONCAT&&m.subs.length>0&&(m=m.subs[0]),m.op===T.Op.LITERAL&&(d=m.runes,C=m.runes.length,g=m.flags&M.FOLD_CASE),g===a){let R=0;for(;R<o&&R<C&&i[R]===d[R];)R++;if(R>0){o=R;continue}}}if(B!==c)if(B===c+1)e[s++]=e[t+c];else{const m=this.newRegexp(T.Op.LITERAL);m.flags=a,m.runes=i.slice(0,o);for(let j=c;j<B;j++)e[t+j]=this.removeLeadingString(e[t+j],o),this.checkLimits(e[t+j]);const R=this.collapse(e.slice(t+c,t+B),T.Op.ALTERNATE),O=this.newRegexp(T.Op.CONCAT);O.subs=[m,R],e[s++]=O}c=B,i=d,o=C,a=g}n=s,t=0,c=0,s=0;let l=null;for(let B=0;B<=n;B++){let d=null;if(!(B<n&&(d=z.leadingRegexp(e[t+B]),l!==null&&l.equals(d)&&(z.isCharClass(l)||l.op===T.Op.REPEAT&&l.min===l.max&&z.isCharClass(l.subs[0]))))){if(B!==c)if(B===c+1)e[s++]=e[t+c];else{const C=l;for(let R=c;R<B;R++){const O=R!==c;e[t+R]=this.removeLeadingRegexp(e[t+R],O),this.checkLimits(e[t+R])}const g=this.collapse(e.slice(t+c,t+B),T.Op.ALTERNATE),m=this.newRegexp(T.Op.CONCAT);m.subs=[C,g],e[s++]=m}c=B,l=d}}n=s,t=0,c=0,s=0;for(let B=0;B<=n;B++)if(!(B<n&&z.isCharClass(e[t+B]))){if(B!==c)if(B===c+1)e[s++]=e[t+c];else{let d=c;for(let g=c+1;g<B;g++){const m=e[t+d],R=e[t+g];(m.op<R.op||m.op===R.op&&(m.runes!==null?m.runes.length:0)<(R.runes!==null?R.runes.length:0))&&(d=g)}const C=e[t+c];e[t+c]=e[t+d],e[t+d]=C;for(let g=c+1;g<B;g++)z.mergeCharClass(e[t+c],e[t+g]),this.reuse(e[t+g]);this.cleanAlt(e[t+c]),e[s++]=e[t+c]}B<n&&(e[s++]=e[t+B]),c=B+1}n=s,t=0,c=0,s=0;for(let B=0;B<n;++B)B+1<n&&e[t+B].op===T.Op.EMPTY_MATCH&&e[t+B+1].op===T.Op.EMPTY_MATCH||(e[s++]=e[t+B]);return n=s,t=0,e.slice(t,n)}removeLeadingString(e,t){if(e.op===T.Op.CONCAT&&e.subs.length>0){const n=this.removeLeadingString(e.subs[0],t);if(e.subs[0]=n,n.op===T.Op.EMPTY_MATCH)switch(this.reuse(n),e.subs.length){case 0:case 1:e.op=T.Op.EMPTY_MATCH,e.subs=T.emptySubs();break;case 2:{const s=e;e=e.subs[1],this.reuse(s);break}default:e.subs=e.subs.slice(1,e.subs.length)}return e}return e.op===T.Op.LITERAL&&(e.runes=e.runes.slice(t,e.runes.length),e.runes.length===0&&(e.op=T.Op.EMPTY_MATCH)),e}removeLeadingRegexp(e,t){if(e.op===T.Op.CONCAT&&e.subs.length>0){switch(t&&this.reuse(e.subs[0]),e.subs=e.subs.slice(1,e.subs.length),e.subs.length){case 0:e.op=T.Op.EMPTY_MATCH,e.subs=T.emptySubs();break;case 1:{const n=e;e=e.subs[0],this.reuse(n);break}}return e}return t&&this.reuse(e),this.newRegexp(T.Op.EMPTY_MATCH)}parseInternal(){if((this.flags&M.LITERAL)!==0)return z.literalRegexp(this.wholeRegexp,this.flags);let e=-1,t=-1,n=-1;const s=new eb(this.wholeRegexp);for(;s.more();){let i=-1;e:switch(s.peek()){case V.CODES["("]:if((this.flags&M.LOOKBEHIND)!==0){if(s.lookingAt("(?<=")){this.parsePosLookBehind(),s.skip(4);break}if(s.lookingAt("(?<!")){this.parseNegLookBehind(),s.skip(4);break}}if((this.flags&M.PERL_X)!==0&&s.lookingAt("(?")){this.parsePerlFlags(s);break}this.op(T.Op.LEFT_PAREN).cap=++this.numCap,s.skip(1);break;case V.CODES["|"]:this.parseVerticalBar(),s.skip(1);break;case V.CODES[")"]:this.parseRightParen(),s.skip(1);break;case V.CODES["^"]:(this.flags&M.ONE_LINE)!==0?this.op(T.Op.BEGIN_TEXT):this.op(T.Op.BEGIN_LINE),s.skip(1);break;case V.CODES.$:(this.flags&M.ONE_LINE)!==0?this.op(T.Op.END_TEXT).flags|=M.WAS_DOLLAR:this.op(T.Op.END_LINE),s.skip(1);break;case V.CODES["."]:(this.flags&M.DOT_NL)!==0?this.op(T.Op.ANY_CHAR):this.op(T.Op.ANY_CHAR_NOT_NL),s.skip(1);break;case V.CODES["["]:this.parseClass(s);break;case V.CODES["*"]:case V.CODES["+"]:case V.CODES["?"]:{i=s.pos();let o=null;switch(s.pop()){case V.CODES["*"]:o=T.Op.STAR;break;case V.CODES["+"]:o=T.Op.PLUS;break;case V.CODES["?"]:o=T.Op.QUEST}this.repeat(o,t,n,i,s,e);break}case V.CODES["{"]:{const o=s.pos(),a=z.parseRepeat(s);if(a<0){s.rewindTo(o),this.literal(s.pop());break}i=o,t=a>>16,n=(a&ee.MAX_BMP)<<16>>16,this.repeat(T.Op.REPEAT,t,n,i,s,e);break}case V.CODES["\\"]:{const o=s.pos();if(s.skip(1),(this.flags&M.PERL_X)!==0&&s.more())switch(s.pop()){case V.CODES.A:this.op(T.Op.BEGIN_TEXT);break e;case V.CODES.b:this.op(T.Op.WORD_BOUNDARY);break e;case V.CODES.B:this.op(T.Op.NO_WORD_BOUNDARY);break e;case V.CODES.C:throw new Oe(z.ERR_INVALID_ESCAPE,"\\C");case V.CODES.Q:{let l=s.rest();const B=l.indexOf("\\E");B>=0?(l=l.substring(0,B),s.skipString(l),s.skipString("\\E")):s.skipString(l);let d=0;for(;d<l.length;){const C=l.codePointAt(d);this.literal(C),d+=$.charCount(C)}break e}case V.CODES.z:this.op(T.Op.END_TEXT);break e;default:s.rewindTo(o)}else s.rewindTo(o);const a=this.newRegexp(T.Op.CHAR_CLASS);if(a.flags=this.flags,s.lookingAt("\\p")||s.lookingAt("\\P")){const l=new cs;if(this.parseUnicodeClass(s,l)){a.runes=l.toArray(),this.push(a);break e}}const c=new cs;if(this.parsePerlClassEscape(s,c)){a.runes=c.toArray(),this.push(a);break e}s.rewindTo(o),this.reuse(a),this.literal(z.parseEscape(s));break}default:this.literal(s.pop())}e=i}if(this.concat(),this.swapVerticalBar()&&this.pop(),this.alternate(),this.stack.length!==1)throw new Oe(z.ERR_MISSING_PAREN,this.wholeRegexp);return this.stack[0].namedGroups=this.namedGroups,this.stack[0]}parsePerlFlags(e){const t=e.pos(),n=e.rest();if(n.startsWith("(?P<")||n.startsWith("(?<")){const a=n.charAt(2)==="P"?4:3,c=n.indexOf(">");if(c<0)throw new Oe(z.ERR_INVALID_NAMED_CAPTURE,n);const l=n.substring(a,c);if(e.skipString(l),e.skip(a+1),!z.isValidCaptureName(l))throw new Oe(z.ERR_INVALID_NAMED_CAPTURE,n.substring(0,c+1));const B=this.op(T.Op.LEFT_PAREN);if(B.cap=++this.numCap,this.namedGroups[l])throw new Oe(z.ERR_DUPLICATE_NAMED_CAPTURE,l);this.namedGroups[l]=this.numCap,B.name=l;return}e.skip(2);let s=this.flags,i=1,o=!1;e:for(;e.more();){const a=e.pop();switch(a){case V.CODES.i:s|=M.FOLD_CASE,o=!0;break;case V.CODES.m:s&=-17,o=!0;break;case V.CODES.s:s|=M.DOT_NL,o=!0;break;case V.CODES.U:s|=M.NON_GREEDY,o=!0;break;case V.CODES["-"]:if(i<0)break e;i=-1,s=~s,o=!1;break;case V.CODES[":"]:case V.CODES[")"]:if(i<0){if(!o)break e;s=~s}a===V.CODES[":"]&&this.op(T.Op.LEFT_PAREN),this.flags=s;return;default:break e}}throw new Oe(z.ERR_INVALID_PERL_OP,e.from(t))}parsePosLookBehind(){const e=this.newRegexp(T.Op.LEFT_PAREN);return e.flags=this.flags,e.lb=++this.nlb,this.push(e)}parseNegLookBehind(){const e=this.newRegexp(T.Op.LEFT_PAREN);return e.flags=this.flags,e.lb=-++this.nlb,this.push(e)}parseVerticalBar(){this.concat(),this.swapVerticalBar()||this.op(T.Op.VERTICAL_BAR)}swapVerticalBar(){const e=this.stack.length;if(e>=3&&this.stack[e-2].op===T.Op.VERTICAL_BAR&&z.isCharClass(this.stack[e-1])&&z.isCharClass(this.stack[e-3])){let t=this.stack[e-1],n=this.stack[e-3];if(t.op>n.op){const s=n;n=t,t=s,this.stack[e-3]=n}return z.mergeCharClass(n,t),this.reuse(t),this.pop(),!0}if(e>=2){const t=this.stack[e-1],n=this.stack[e-2];if(n.op===T.Op.VERTICAL_BAR)return e>=3&&this.cleanAlt(this.stack[e-3]),this.stack[e-2]=t,this.stack[e-1]=n,!0}return!1}parseRightParen(){if(this.concat(),this.swapVerticalBar()&&this.pop(),this.alternate(),this.stack.length<2)throw new Oe(z.ERR_UNEXPECTED_PAREN,this.wholeRegexp);const e=this.pop(),t=this.pop();if(t.op!==T.Op.LEFT_PAREN)throw new Oe(z.ERR_UNEXPECTED_PAREN,this.wholeRegexp);if(this.flags=t.flags,t.lb!==0){if(z.hasCapture(e))throw new Oe(z.ERR_INVALID_CAPTURE_IN_LOOKBEHIND,this.wholeRegexp);t.lb>0?t.op=T.Op.PLB:t.op=T.Op.NLB,t.subs=[e],this.push(t);return}t.cap===0?this.push(e):(t.op=T.Op.CAPTURE,t.subs=[e],this.push(t))}parsePerlClassEscape(e,t){const n=e.pos();if((this.flags&M.PERL_X)===0||!e.more()||e.pop()!==V.CODES["\\"]||!e.more())return!1;e.pop();const s=e.from(n),i=Tp.has(s)?Tp.get(s):null;return i===null?!1:(t.appendGroup(i,(this.flags&M.FOLD_CASE)!==0),!0)}parseNamedClass(e,t){const n=e.rest(),s=n.indexOf(":]");if(s<0)return!1;const i=n.substring(0,s+2);e.skipString(i);const o=Up.has(i)?Up.get(i):null;if(o===null)throw new Oe(z.ERR_INVALID_CHAR_RANGE,i);return t.appendGroup(o,(this.flags&M.FOLD_CASE)!==0),!0}parseUnicodeClass(e,t){const n=e.pos();if((this.flags&M.UNICODE_GROUPS)===0||!e.lookingAt("\\p")&&!e.lookingAt("\\P"))return!1;e.skip(1);let s=1,i=e.pop();if(i===V.CODES.P&&(s=-1),!e.more())throw e.rewindTo(n),new Oe(z.ERR_INVALID_CHAR_RANGE,e.rest());i=e.pop();let o;if(i!==V.CODES["{"])o=$.runeToString(i);else{const B=e.rest(),d=B.indexOf("}");if(d<0)throw e.rewindTo(n),new Oe(z.ERR_INVALID_CHAR_RANGE,e.rest());o=B.substring(0,d),e.skipString(o),e.skip(1)}o.length!==0&&o.codePointAt(0)===V.CODES["^"]&&(s=0-s,o=o.substring(1));const a=z.unicodeTable(o);if(a===null)throw new Oe(z.ERR_INVALID_CHAR_RANGE,e.from(n));a.sign<0&&(s=0-s);const c=a.tab,l=a.fold;if((this.flags&M.FOLD_CASE)===0||l===null)t.appendTableWithSign(c,s);else{const B=new cs().appendTable(c).appendTable(l).cleanClass().toArray();t.appendClassWithSign(Array.from(B),s)}return!0}parseClass(e){const t=e.pos();e.skip(1);const n=this.newRegexp(T.Op.CHAR_CLASS);n.flags=this.flags;const s=new cs;let i=1;e.more()&&e.lookingAt("^")&&(i=-1,e.skip(1),(this.flags&M.CLASS_NL)===0&&s.appendRange(V.CODES[`
`],V.CODES[`
`]));let o=!0;for(;!e.more()||e.peek()!==V.CODES["]"]||o;){if(e.more()&&e.lookingAt("-")&&(this.flags&M.PERL_X)===0&&!o){const B=e.rest();if(B==="-"||!B.startsWith("-]"))throw e.rewindTo(t),new Oe(z.ERR_INVALID_CHAR_RANGE,e.rest())}o=!1;const a=e.pos();if(e.lookingAt("[:")){if(this.parseNamedClass(e,s))continue;e.rewindTo(a)}if(this.parseUnicodeClass(e,s)||this.parsePerlClassEscape(e,s))continue;e.rewindTo(a);const c=z.parseClassChar(e,t);let l=c;if(e.more()&&e.lookingAt("-")){if(e.skip(1),e.more()&&e.lookingAt("]"))e.skip(-1);else if(l=z.parseClassChar(e,t),l<c)throw new Oe(z.ERR_INVALID_CHAR_RANGE,e.from(a))}(this.flags&M.FOLD_CASE)===0?s.appendRange(c,l):s.appendFoldedRange(c,l)}e.skip(1),s.cleanClass(),i<0&&s.negateClass(),n.runes=s.toArray(),this.push(n)}},G(z,"ERR_INTERNAL_ERROR","regexp/syntax: internal error"),G(z,"ERR_INVALID_CHAR_RANGE","invalid character class range"),G(z,"ERR_INVALID_ESCAPE","invalid escape sequence"),G(z,"ERR_INVALID_NAMED_CAPTURE","invalid named capture"),G(z,"ERR_INVALID_PERL_OP","invalid or unsupported Perl syntax"),G(z,"ERR_INVALID_REPEAT_OP","invalid nested repetition operator"),G(z,"ERR_INVALID_REPEAT_SIZE","invalid repeat count"),G(z,"ERR_MISSING_BRACKET","missing closing ]"),G(z,"ERR_MISSING_PAREN","missing closing )"),G(z,"ERR_MISSING_REPEAT_ARGUMENT","missing argument to repetition operator"),G(z,"ERR_TRAILING_BACKSLASH","trailing backslash at end of expression"),G(z,"ERR_DUPLICATE_NAMED_CAPTURE","duplicate capture group name"),G(z,"ERR_UNEXPECTED_PAREN","unexpected )"),G(z,"ERR_NESTING_DEPTH","expression nests too deeply"),G(z,"ERR_LARGE","expression too large"),G(z,"ERR_INVALID_CAPTURE_IN_LOOKBEHIND","invalid capture in lookbehind"),G(z,"MAX_HEIGHT",1e3),G(z,"MAX_SIZE",1398101),G(z,"MAX_RUNES",33554432),G(z,"ANY_TABLE",new _(new Uint32Array([0,ee.MAX_RUNE,1]))),G(z,"ASCII_TABLE",new _(new Uint32Array([0,127,1]))),G(z,"ASCII_FOLD_TABLE",new _(new Uint32Array([0,127,1,383,383,1,8490,8490,1]))),z),nb=class ls{static initTest(e){const t=ls.compile(e),n=new ls(t.expr,t.prog,t.numSubexp,t.longest);return n.cond=t.cond,n.prefix=t.prefix,n.prefixUTF8=t.prefixUTF8,n.prefixComplete=t.prefixComplete,n.prefixRune=t.prefixRune,n.prefilter=t.prefilter,n.namedGroups=t.namedGroups,n}static compile(e){return ls.compileImpl(e,M.PERL,!1)}static compilePOSIX(e){return ls.compileImpl(e,M.POSIX,!0)}static compileImpl(e,t,n){let s=tb.parse(e,t);const i=s.maxCap(),o=s.namedGroups;s=ZR.simplify(s);const a=$R.build(s),c=XR.compileRegexp(s),l=new ls(e,c,i,n);l.prefilter=a.type===Ce.Type.NONE?null:a;const[B,d]=c.prefix();return l.prefixComplete=B,l.prefix=d,l.prefixUTF8=$.stringToUtf8ByteArray(l.prefix),l.prefix.length>0&&(l.prefixRune=l.prefix.codePointAt(0)),l.namedGroups=o,l}static match(e,t){return ls.compile(e).match(t)}constructor(e,t,n=0,s=0){this.expr=e,this.prog=t,this.numSubexp=n,this.longest=s,this.cond=t.startCond(),this.prefix=null,this.prefixUTF8=null,this.prefixComplete=!1,this.prefixRune=0,this.namedGroups=Object.create(null),this.machinePool=[],this.lazyDFA=null,this.onepass=Ep.compile(this.prog),this.prefilter=null}get dfa(){return this.lazyDFA===null&&(this.lazyDFA=new HE(this.prog)),this.lazyDFA}matchPrefixComplete(e,t,n,s){if((n===M.ANCHOR_START||n===M.ANCHOR_BOTH)&&t!==0)return null;let i=-1,o=-1;const a=e.prefixLength(this);if(n===M.UNANCHORED){const c=e.index(this,t);if(c<0)return null;i=t+c,o=i+a}else if(n===M.ANCHOR_BOTH){if(e.endPos()!==a||e.index(this,0)!==0)return null;i=0,o=a}else if(n===M.ANCHOR_START){if(e.index(this,0)!==0)return null;i=0,o=a}if(i<0)return null;if(s>0){const c=new Int32Array(s).fill(-1);return c[0]=i,c[1]=o,Array.from(c)}return[]}createLookbehindState(){return this.prog.numLb>0?new LR(this.prog):null}executeEngine(e,t,n,s,i=null){if(this.prefixComplete&&(s===0||this.numSubexp===0))return this.matchPrefixComplete(e,t,n,s);if(this.prefilter!==null&&n===M.UNANCHORED&&!this.prefilter.eval(e,t))return null;if(this.onepass!==null)return Ep.execute(this,e,t,n,s);if(s>0)return this.prog.numLb===0&&e.endPos()<=yc.maxBitStateLen(this.prog)?yc.execute(this,e,t,n,s):this.doExecuteNFA(e,t,n,s,i);if(this.prog.numLb===0){const o=this.dfa.match(e,t,n);if(o!==null)return o?[]:null;if(e.endPos()<=yc.maxBitStateLen(this.prog))return yc.execute(this,e,t,n,s)}return this.doExecuteNFA(e,t,n,s,i)}numberOfCapturingGroups(){return this.numSubexp}numberOfInstructions(){return this.prog.numInst()}get(){return this.machinePool.length>0?this.machinePool.pop():null}reset(){this.machinePool.length=0}put(e){this.machinePool.push(e)}toString(){return this.expr}doExecuteNFA(e,t,n,s,i=null){let o=this.get();o||(o=VR.fromRE2(this)),o.init(s);const a=o.match(e,t,n,i)?o.submatches():null;return this.put(o),a}match(e){return this.executeEngine(Fe.fromUTF16(e),0,M.UNANCHORED,0)!==null}matchWithGroup(e,t,n,s,i,o=null){return e instanceof Fs||($.isByteArray(e)?e=ms.utf8(e):e=ms.utf16(e)),this.matchMachineInput(e,t,n,s,i,o)}matchMachineInput(e,t,n,s,i,o=null){if(t>n)return[!1,null];const a=e.isUTF16Encoding()?Fe.fromUTF16(e.asCharSequence(),0,n):Fe.fromUTF8(e.asBytes(),0,n),c=this.executeEngine(a,t,s,2*i,o);return c===null?[!1,null]:[!0,c]}matchUTF8(e){return this.executeEngine(Fe.fromUTF8(e),0,M.UNANCHORED,0)!==null}replaceAll(e,t){return this.replaceAllFunc(e,()=>t,2*e.length+1)}replaceFirst(e,t){return this.replaceAllFunc(e,()=>t,1)}replaceAllFunc(e,t,n){let s=0,i=0,o="";const a=Fe.fromUTF16(e),c=this.createLookbehindState();let l=0;for(;i<=e.length;){const B=this.executeEngine(a,i,M.UNANCHORED,2,c);if(B===null||B.length===0)break;o+=e.substring(s,B[0]),(B[1]>s||B[0]===0)&&(o+=t(e.substring(B[0],B[1])),l++),s=B[1];const d=a.step(i)&7;if(i+d>B[1]?i+=d:i+1>B[1]?i++:i=B[1],l>=n)break}return o+=e.substring(s),o}pad(e){if(e===null)return null;let t=(1+this.numSubexp)*2;if(e.length<t){let n=new Array(t).fill(-1);for(let s=0;s<e.length;s++)n[s]=e[s];e=n}return e}allMatches(e,t,n=s=>s){let s=[];const i=e.endPos();t<0&&(t=i+1);let o=0,a=0,c=-1;const l=this.createLookbehindState();for(;a<t&&o<=i;){const B=this.executeEngine(e,o,M.UNANCHORED,this.prog.numCap,l);if(B===null||B.length===0)break;let d=!0;if(B[1]===o){B[0]===c&&(d=!1);const C=e.step(o);C<0?o=i+1:o+=C&7}else o=B[1];c=B[1],d&&(s.push(n(this.pad(B))),a++)}return s}findUTF8(e){const t=this.executeEngine(Fe.fromUTF8(e),0,M.UNANCHORED,2);return t===null?null:e.slice(t[0],t[1])}findUTF8Index(e){const t=this.executeEngine(Fe.fromUTF8(e),0,M.UNANCHORED,2);return t===null?null:t.slice(0,2)}find(e){const t=this.executeEngine(Fe.fromUTF16(e),0,M.UNANCHORED,2);return t===null?"":e.substring(t[0],t[1])}findIndex(e){return this.executeEngine(Fe.fromUTF16(e),0,M.UNANCHORED,2)}findUTF8Submatch(e){const t=this.executeEngine(Fe.fromUTF8(e),0,M.UNANCHORED,this.prog.numCap);if(t===null)return null;const n=new Array(1+this.numSubexp).fill(null);for(let s=0;s<n.length;s++)2*s<t.length&&t[2*s]>=0&&(n[s]=e.slice(t[2*s],t[2*s+1]));return n}findUTF8SubmatchIndex(e){return this.pad(this.executeEngine(Fe.fromUTF8(e),0,M.UNANCHORED,this.prog.numCap))}findSubmatch(e){const t=this.executeEngine(Fe.fromUTF16(e),0,M.UNANCHORED,this.prog.numCap);if(t===null)return null;const n=new Array(1+this.numSubexp).fill(null);for(let s=0;s<n.length;s++)2*s<t.length&&t[2*s]>=0&&(n[s]=e.substring(t[2*s],t[2*s+1]));return n}findSubmatchIndex(e){return this.pad(this.executeEngine(Fe.fromUTF16(e),0,M.UNANCHORED,this.prog.numCap))}findAllUTF8(e,t){const n=this.allMatches(Fe.fromUTF8(e),t,s=>e.slice(s[0],s[1]));return n.length===0?null:n}findAllUTF8Index(e,t){const n=this.allMatches(Fe.fromUTF8(e),t,s=>s.slice(0,2));return n.length===0?null:n}findAll(e,t){const n=this.allMatches(Fe.fromUTF16(e),t,s=>e.substring(s[0],s[1]));return n.length===0?null:n}findAllIndex(e,t){const n=this.allMatches(Fe.fromUTF16(e),t,s=>s.slice(0,2));return n.length===0?null:n}findAllUTF8Submatch(e,t){const n=this.allMatches(Fe.fromUTF8(e),t,s=>{let i=new Array(s.length/2|0).fill(null);for(let o=0;o<i.length;o++)s[2*o]>=0&&(i[o]=e.slice(s[2*o],s[2*o+1]));return i});return n.length===0?null:n}findAllUTF8SubmatchIndex(e,t){const n=this.allMatches(Fe.fromUTF8(e),t);return n.length===0?null:n}findAllSubmatch(e,t){const n=this.allMatches(Fe.fromUTF16(e),t,s=>{let i=new Array(s.length/2|0).fill(null);for(let o=0;o<i.length;o++)s[2*o]>=0&&(i[o]=e.substring(s[2*o],s[2*o+1]));return i});return n.length===0?null:n}findAllSubmatchIndex(e,t){const n=this.allMatches(Fe.fromUTF16(e),t);return n.length===0?null:n}},rb=class ii{static isHexadecimal(e){return"0"<=e&&e<="9"||"A"<=e&&e<="F"||"a"<=e&&e<="f"}static translate(e){let t="";if(Object.prototype.toString.call(e)==="[object RegExp]"&&(e.ignoreCase&&(t+="i"),e.multiline&&(t+="m"),e.dotAll&&(t+="s"),e=e.source),typeof e!="string")return e;let n="",s=!1,i=e.length;i===0&&(n="(?:)",s=!0);let o=!1,a=0;for(;a<i;){let l=e[a];if(l==="\\"){if(a+1<i)switch(l=e[a+1],l){case"\\":n+="\\\\",a+=2;continue;case"c":if(a+2<i){let C=e[a+2].charCodeAt(0);if(C>=65&&C<=90||C>=97&&C<=122){let g=C%32;n+="\\x",n+=(g>>4).toString(16).toUpperCase(),n+=(g&15).toString(16).toUpperCase(),a+=3,s=!0;continue}}n+="c",a+=2,s=!0;continue;case"u":if(a+2<i){if(e[a+2]==="{"){let C=a+3,g=!1,m=!1;for(;C<i;){const R=e[C];if(R==="}"){m=!0;break}if(!ii.isHexadecimal(R))break;g=!0,C++}if(m&&g){n+="\\x",a+=2,s=!0;continue}}else if(a+5<i){let C=!0;for(let g=0;g<4;g++)if(!ii.isHexadecimal(e[a+2+g])){C=!1;break}if(C){n+="\\x{"+e.substring(a+2,a+6)+"}",a+=6,s=!0;continue}}}n+="u",a+=2,s=!0;continue;case"x":{let C=!1;if(a+2<i&&e[a+2]==="{"){let g=a+3,m=!1,R=!1;for(;g<i;){const O=e[g];if(O==="}"){R=!0;break}if(!ii.isHexadecimal(O))break;m=!0,g++}R&&m&&(C=!0)}else a+3<i&&ii.isHexadecimal(e[a+2])&&ii.isHexadecimal(e[a+3])&&(C=!0);C?(n+="\\x",a+=2):(n+="x",a+=2,s=!0);continue}case"n":case"r":case"t":case"a":case"f":case"v":case"d":case"D":case"s":case"S":case"w":case"W":case"b":case"B":case"p":case"P":case"A":case"z":case"Q":case"E":case"0":case"1":case"2":case"3":case"4":case"5":case"6":case"7":n+="\\"+l,a+=2;continue;default:{let C=e.codePointAt(a+1);if(C>=48&&C<=57||C>=65&&C<=90||C>=97&&C<=122){let g=$.charCount(C);n+=e.substring(a+1,a+1+g),a+=g+1,s=!0}else{n+="\\";let g=$.charCount(C);n+=e.substring(a+1,a+1+g),a+=g+1}continue}}}else if(l==="/"){n+="\\/",a+=1,s=!0;continue}else if(l==="["){if(!o&&e[a+1]==="]"){n+="[^\\x00-\\x{10FFFF}]",a+=2,s=!0;continue}if(!o&&e[a+1]==="^"&&e[a+2]==="]"){n+="[\\x00-\\x{10FFFF}]",a+=3,s=!0;continue}o=!0}else if(l==="]")o=!1;else if(!o&&l==="("&&a+2<i&&e[a+1]==="?"&&e[a+2]==="<"&&a+3<i&&!"=!>)".includes(e[a+3])){n+="(?P<",a+=3,s=!0;continue}let B=e.codePointAt(a),d=$.charCount(B);n+=e.substring(a,a+d),a+=d}const c=s?n:e;return t.length>0?`(?${t})${c}`:c}};const Gp=(r,e)=>{const t=r.matchArray();return t.index=r.start(0),t.input=e,t.groups=r.namedGroupsObject(),t};var Ye,qh=(Ye=class{static quote(e){return $.quoteMeta(e)}static quoteReplacement(e,t=!1){return fp.quoteReplacement(e,t)}static translateRegExp(e){return rb.translate(e)}static compile(e,t=0){$.checkPattern(e),$.checkFlags(t);let n=e;(t&Ye.CASE_INSENSITIVE)!==0&&(n=`(?i)${n}`),(t&Ye.DOTALL)!==0&&(n=`(?s)${n}`),(t&Ye.MULTILINE)!==0&&(n=`(?m)${n}`);let s=M.PERL;(t&Ye.DISABLE_UNICODE_GROUPS)!==0&&(s&=-129),(t&Ye.LOOKBEHINDS)!==0&&(s|=M.LOOKBEHIND);const i=new Ye(e,t);return i.re2Input=nb.compileImpl(n,s,(t&Ye.LONGEST_MATCH)!==0),i}static matches(e,t){return Ye.compile(e).testExact(t)}static initTest(e,t,n){if(e==null)throw new Error("pattern is null");if(n==null)throw new Error("re2 is null");const s=new Ye(e,t);return s.re2Input=n,s}constructor(e,t){this.patternInput=e,this.flagsInput=t,this.re2Input=null}reset(){this.re2Input.reset()}flags(){return this.flagsInput}pattern(){return this.patternInput}re2(){return this.re2Input}matches(e){return this.testExact(e)}matcher(e){return $.isByteArray(e)&&(e=ms.utf8(e)),new fp(this,e)}test(e){return $.isByteArray(e)?this.re2Input.matchUTF8(e):this.re2Input.match(e)}testExact(e){const t=$.isByteArray(e)?Fe.fromUTF8(e):Fe.fromUTF16(e);return this.re2Input.executeEngine(t,0,M.ANCHOR_BOTH,0)!==null}exec(e){const t=this.matcher(e);return t.find()?Gp(t,e):null}split(e,t=0){const n=this.matcher(e),s=[];let i=0,o=0;for(;n.find();){if(o===0&&n.end()===0){o=n.end();continue}if(t>0&&s.length===t-1)break;if(o===n.start()){if(t===0){i+=1,o=n.end();continue}}else for(;i>0;)s.push(""),i-=1;s.push(n.substring(o,n.start())),o=n.end()}if(t===0&&o!==n.inputLength()){for(;i>0;)s.push(""),i-=1;s.push(n.substring(o,n.inputLength()))}return(t!==0||s.length===0&&!(o===n.inputLength()&&o>0))&&s.push(n.substring(o,n.inputLength())),s}*matchAll(e){const t=this.matcher(e);for(;t.find();)yield Gp(t,e)}toString(){return this.patternInput}programSize(){return this.re2Input.numberOfInstructions()}groupCount(){return this.re2Input.numberOfCapturingGroups()}namedGroups(){return this.re2Input.namedGroups}equals(e){return this===e?!0:e===null||this.constructor!==e.constructor?!1:this.flagsInput===e.flagsInput&&this.patternInput===e.patternInput}},G(Ye,"CASE_INSENSITIVE",Ys.CASE_INSENSITIVE),G(Ye,"DOTALL",Ys.DOTALL),G(Ye,"MULTILINE",Ys.MULTILINE),G(Ye,"DISABLE_UNICODE_GROUPS",Ys.DISABLE_UNICODE_GROUPS),G(Ye,"LONGEST_MATCH",Ys.LONGEST_MATCH),G(Ye,"LOOKBEHINDS",Ys.LOOKBEHINDS),Ye);/**
 * @license
 * Copyright 2017 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */let $i="13.3.0";function sb(r){$i=r}/**
 * @license
 * Copyright 2020 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 *//**
 * @license
 * Copyright 2017 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */const Ls=new Vu("@firebase/firestore");function oi(){return Ls.logLevel}function U(r,...e){if(Ls.logLevel<=me.DEBUG){const t=e.map(Kh);Ls.debug(`Firestore (${$i}): ${r}`,...t)}}function ze(r,...e){if(Ls.logLevel<=me.ERROR){const t=e.map(Kh);Ls.error(`Firestore (${$i}): ${r}`,...t)}}function an(r,...e){if(Ls.logLevel<=me.WARN){const t=e.map(Kh);Ls.warn(`Firestore (${$i}): ${r}`,...t)}}function Kh(r){if(typeof r=="string")return r;try{return(function(t){return JSON.stringify(t)})(r)}catch{return r}}/**
 * @license
 * Copyright 2017 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */function Z(r,e,t){let n="Unexpected state";typeof e=="string"?n=e:t=e,KE(r,n,t)}function KE(r,e,t){let n=`FIRESTORE (${$i}) INTERNAL ASSERTION FAILED: ${e} (ID: ${r.toString(16)})`;if(t!==void 0)try{n+=" CONTEXT: "+JSON.stringify(t)}catch{n+=" CONTEXT: "+t}throw ze(n),new Error(n)}function K(r,e,t,n){let s="Unexpected state";typeof t=="string"?s=t:n=t,r||KE(e,s,n)}function te(r,e){return r}/**
 * @license
 * Copyright 2020 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */function ib(r){const e=typeof self<"u"&&(self.crypto||self.msCrypto),t=new Uint8Array(r);if(e&&typeof e.getRandomValues=="function")e.getRandomValues(t);else for(let n=0;n<r;n++)t[n]=Math.floor(256*Math.random());return t}/**
 * @license
 * Copyright 2017 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */class Jh{static newId(){const e="ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789",t=62*Math.floor(4.129032258064516);let n="";for(;n.length<20;){const s=ib(40);for(let i=0;i<s.length;++i)n.length<20&&s[i]<t&&(n+=e.charAt(s[i]%62))}return n}}function le(r,e){return r<e?-1:r>e?1:0}function ca(r,e){const t=Math.min(r.length,e.length);for(let n=0;n<t;n++){const s=r.charAt(n),i=e.charAt(n);if(s!==i)return CB(s)===CB(i)?le(s,i):CB(s)?1:-1}return le(r.length,e.length)}const ob=55296,ab=57343;function CB(r){const e=r.charCodeAt(0);return e>=ob&&e<=ab}function Ei(r,e,t){return r.length===e.length&&r.every(((n,s)=>t(n,e[s])))}function JE(r){return r+"\0"}/**
 * @license
 * Copyright 2017 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */class Ne{constructor(e,t){this.comparator=e,this.root=t||Et.EMPTY}insert(e,t){return new Ne(this.comparator,this.root.insert(e,t,this.comparator).copy(null,null,Et.BLACK,null,null))}remove(e){return new Ne(this.comparator,this.root.remove(e,this.comparator).copy(null,null,Et.BLACK,null,null))}get(e){let t=this.root;for(;!t.isEmpty();){const n=this.comparator(e,t.key);if(n===0)return t.value;n<0?t=t.left:n>0&&(t=t.right)}return null}indexOf(e){let t=0,n=this.root;for(;!n.isEmpty();){const s=this.comparator(e,n.key);if(s===0)return t+n.left.size;s<0?n=n.left:(t+=n.left.size+1,n=n.right)}return-1}isEmpty(){return this.root.isEmpty()}get size(){return this.root.size}minKey(){return this.root.minKey()}maxKey(){return this.root.maxKey()}inorderTraversal(e){return this.root.inorderTraversal(e)}forEach(e){this.inorderTraversal(((t,n)=>(e(t,n),!1)))}toString(){const e=[];return this.inorderTraversal(((t,n)=>(e.push(`${t}:${n}`),!1))),`{${e.join(", ")}}`}reverseTraversal(e){return this.root.reverseTraversal(e)}getIterator(){return new Tc(this.root,null,this.comparator,!1)}getIteratorFrom(e){return new Tc(this.root,e,this.comparator,!1)}getReverseIterator(){return new Tc(this.root,null,this.comparator,!0)}getReverseIteratorFrom(e){return new Tc(this.root,e,this.comparator,!0)}}class Tc{constructor(e,t,n,s){this.isReverse=s,this.nodeStack=[];let i=1;for(;!e.isEmpty();)if(i=t?n(e.key,t):1,t&&s&&(i*=-1),i<0)e=this.isReverse?e.left:e.right;else{if(i===0){this.nodeStack.push(e);break}this.nodeStack.push(e),e=this.isReverse?e.right:e.left}}getNext(){let e=this.nodeStack.pop();const t={key:e.key,value:e.value};if(this.isReverse)for(e=e.left;!e.isEmpty();)this.nodeStack.push(e),e=e.right;else for(e=e.right;!e.isEmpty();)this.nodeStack.push(e),e=e.left;return t}hasNext(){return this.nodeStack.length>0}peek(){if(this.nodeStack.length===0)return null;const e=this.nodeStack[this.nodeStack.length-1];return{key:e.key,value:e.value}}}class Et{constructor(e,t,n,s,i){this.key=e,this.value=t,this.color=n??Et.RED,this.left=s??Et.EMPTY,this.right=i??Et.EMPTY,this.size=this.left.size+1+this.right.size}copy(e,t,n,s,i){return new Et(e??this.key,t??this.value,n??this.color,s??this.left,i??this.right)}isEmpty(){return!1}inorderTraversal(e){return this.left.inorderTraversal(e)||e(this.key,this.value)||this.right.inorderTraversal(e)}reverseTraversal(e){return this.right.reverseTraversal(e)||e(this.key,this.value)||this.left.reverseTraversal(e)}min(){return this.left.isEmpty()?this:this.left.min()}minKey(){return this.min().key}maxKey(){return this.right.isEmpty()?this.key:this.right.maxKey()}insert(e,t,n){let s=this;const i=n(e,s.key);return s=i<0?s.copy(null,null,null,s.left.insert(e,t,n),null):i===0?s.copy(null,t,null,null,null):s.copy(null,null,null,null,s.right.insert(e,t,n)),s.fixUp()}removeMin(){if(this.left.isEmpty())return Et.EMPTY;let e=this;return e.left.isRed()||e.left.left.isRed()||(e=e.moveRedLeft()),e=e.copy(null,null,null,e.left.removeMin(),null),e.fixUp()}remove(e,t){let n,s=this;if(t(e,s.key)<0)s.left.isEmpty()||s.left.isRed()||s.left.left.isRed()||(s=s.moveRedLeft()),s=s.copy(null,null,null,s.left.remove(e,t),null);else{if(s.left.isRed()&&(s=s.rotateRight()),s.right.isEmpty()||s.right.isRed()||s.right.left.isRed()||(s=s.moveRedRight()),t(e,s.key)===0){if(s.right.isEmpty())return Et.EMPTY;n=s.right.min(),s=s.copy(n.key,n.value,null,null,s.right.removeMin())}s=s.copy(null,null,null,null,s.right.remove(e,t))}return s.fixUp()}isRed(){return this.color}fixUp(){let e=this;return e.right.isRed()&&!e.left.isRed()&&(e=e.rotateLeft()),e.left.isRed()&&e.left.left.isRed()&&(e=e.rotateRight()),e.left.isRed()&&e.right.isRed()&&(e=e.colorFlip()),e}moveRedLeft(){let e=this.colorFlip();return e.right.left.isRed()&&(e=e.copy(null,null,null,null,e.right.rotateRight()),e=e.rotateLeft(),e=e.colorFlip()),e}moveRedRight(){let e=this.colorFlip();return e.left.left.isRed()&&(e=e.rotateRight(),e=e.colorFlip()),e}rotateLeft(){const e=this.copy(null,null,Et.RED,null,this.right.left);return this.right.copy(null,null,this.color,e,null)}rotateRight(){const e=this.copy(null,null,Et.RED,this.left.right,null);return this.left.copy(null,null,this.color,null,e)}colorFlip(){const e=this.left.copy(null,null,!this.left.color,null,null),t=this.right.copy(null,null,!this.right.color,null,null);return this.copy(null,null,!this.color,e,t)}checkMaxDepth(){const e=this.check();return Math.pow(2,e)<=this.size+1}check(){if(this.isRed()&&this.left.isRed())throw Z(43730,{key:this.key,value:this.value});if(this.right.isRed())throw Z(14113,{key:this.key,value:this.value});const e=this.left.check();if(e!==this.right.check())throw Z(27949);return e+(this.isRed()?0:1)}}Et.EMPTY=null,Et.RED=!0,Et.BLACK=!1;Et.EMPTY=new class{constructor(){this.size=0}get key(){throw Z(57766)}get value(){throw Z(16141)}get color(){throw Z(16727)}get left(){throw Z(29726)}get right(){throw Z(36894)}copy(e,t,n,s,i){return this}insert(e,t,n){return new Et(e,t)}remove(e,t){return this}isEmpty(){return!0}inorderTraversal(e){return!1}reverseTraversal(e){return!1}minKey(){return null}maxKey(){return null}isRed(){return!1}checkMaxDepth(){return!0}check(){return 0}};/**
 * @license
 * Copyright 2017 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */class Re{constructor(e){this.comparator=e,this.data=new Ne(this.comparator)}has(e){return this.data.get(e)!==null}first(){return this.data.minKey()}last(){return this.data.maxKey()}get size(){return this.data.size}indexOf(e){return this.data.indexOf(e)}forEach(e){this.data.inorderTraversal(((t,n)=>(e(t),!1)))}forEachInRange(e,t){const n=this.data.getIteratorFrom(e[0]);for(;n.hasNext();){const s=n.getNext();if(this.comparator(s.key,e[1])>=0)return;t(s.key)}}forEachWhile(e,t){let n;for(n=t!==void 0?this.data.getIteratorFrom(t):this.data.getIterator();n.hasNext();)if(!e(n.getNext().key))return}firstAfterOrEqual(e){const t=this.data.getIteratorFrom(e);return t.hasNext()?t.getNext().key:null}getIterator(){return new Hp(this.data.getIterator())}getIteratorFrom(e){return new Hp(this.data.getIteratorFrom(e))}add(e){return this.copy(this.data.remove(e).insert(e,!0))}delete(e){return this.has(e)?this.copy(this.data.remove(e)):this}isEmpty(){return this.data.isEmpty()}unionWith(e){let t=this;return t.size<e.size&&(t=e,e=this),e.forEach((n=>{t=t.add(n)})),t}isEqual(e){if(!(e instanceof Re)||this.size!==e.size)return!1;const t=this.data.getIterator(),n=e.data.getIterator();for(;t.hasNext();){const s=t.getNext().key,i=n.getNext().key;if(this.comparator(s,i)!==0)return!1}return!0}toArray(){const e=[];return this.forEach((t=>{e.push(t)})),e}toString(){const e=[];return this.forEach((t=>e.push(t))),"SortedSet("+e.toString()+")"}copy(e){const t=new Re(this.comparator);return t.data=e,t}}class Hp{constructor(e){this.iter=e}getNext(){return this.iter.getNext().key}hasNext(){return this.iter.hasNext()}}function Xs(r){return r.hasNext()?r.getNext():void 0}/**
 * @license
 * Copyright 2017 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */const F={OK:"ok",CANCELLED:"cancelled",UNKNOWN:"unknown",INVALID_ARGUMENT:"invalid-argument",DEADLINE_EXCEEDED:"deadline-exceeded",NOT_FOUND:"not-found",ALREADY_EXISTS:"already-exists",PERMISSION_DENIED:"permission-denied",UNAUTHENTICATED:"unauthenticated",RESOURCE_EXHAUSTED:"resource-exhausted",FAILED_PRECONDITION:"failed-precondition",ABORTED:"aborted",OUT_OF_RANGE:"out-of-range",UNIMPLEMENTED:"unimplemented",INTERNAL:"internal",UNAVAILABLE:"unavailable",DATA_LOSS:"data-loss"};class H extends Vn{constructor(e,t){super(e,t),this.code=e,this.message=t,this.toString=()=>`${this.name}: [code=${this.code}]: ${this.message}`}}/**
 * @license
 * Copyright 2017 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */const Dn="__name__";class wn{constructor(e,t,n){t===void 0?t=0:t>e.length&&Z(637,{offset:t,range:e.length}),n===void 0?n=e.length-t:n>e.length-t&&Z(1746,{length:n,range:e.length-t}),this.segments=e,this.offset=t,this.len=n}get length(){return this.len}isEqual(e){return wn.comparator(this,e)===0}child(e){const t=this.segments.slice(this.offset,this.limit());return e instanceof wn?e.forEach((n=>{t.push(n)})):t.push(e),this.construct(t)}limit(){return this.offset+this.length}popFirst(e){return e=e===void 0?1:e,this.construct(this.segments,this.offset+e,this.length-e)}popLast(){return this.construct(this.segments,this.offset,this.length-1)}firstSegment(){return this.segments[this.offset]}lastSegment(){return this.get(this.length-1)}get(e){return this.segments[this.offset+e]}isEmpty(){return this.length===0}isPrefixOf(e){if(e.length<this.length)return!1;for(let t=0;t<this.length;t++)if(this.get(t)!==e.get(t))return!1;return!0}isImmediateParentOf(e){if(this.length+1!==e.length)return!1;for(let t=0;t<this.length;t++)if(this.get(t)!==e.get(t))return!1;return!0}forEach(e){for(let t=this.offset,n=this.limit();t<n;t++)e(this.segments[t])}toArray(){return this.segments.slice(this.offset,this.limit())}static comparator(e,t){const n=Math.min(e.length,t.length);for(let s=0;s<n;s++){const i=wn.compareSegments(e.get(s),t.get(s));if(i!==0)return i}return le(e.length,t.length)}static compareSegments(e,t){const n=wn.isNumericId(e),s=wn.isNumericId(t);return n&&!s?-1:!n&&s?1:n&&s?wn.extractNumericId(e).compare(wn.extractNumericId(t)):ca(e,t)}static isNumericId(e){return e.startsWith("__id")&&e.endsWith("__")}static extractNumericId(e){return Pr.fromString(e.substring(4,e.length-2))}}class pe extends wn{construct(e,t,n){return new pe(e,t,n)}canonicalString(){return this.toArray().join("/")}toString(){return this.canonicalString()}toStringWithLeadingSlash(){return`/${this.canonicalString()}`}toUriEncodedString(){return this.toArray().map(encodeURIComponent).join("/")}static fromString(...e){const t=[];for(const n of e){if(n.indexOf("//")>=0)throw new H(F.INVALID_ARGUMENT,`Invalid segment (${n}). Paths must not contain // in them.`);t.push(...n.split("/").filter((s=>s.length>0)))}return new pe(t)}static emptyPath(){return new pe([])}}const cb=/^[_a-zA-Z][_a-zA-Z0-9]*$/;let rt=class ai extends wn{construct(e,t,n){return new ai(e,t,n)}static isValidIdentifier(e){return cb.test(e)}canonicalString(){return this.toArray().map((e=>(e=e.replace(/\\/g,"\\\\").replace(/`/g,"\\`"),ai.isValidIdentifier(e)||(e="`"+e+"`"),e))).join(".")}toString(){return this.canonicalString()}isKeyField(){return this.length===1&&this.get(0)===Dn}static keyField(){return new ai([Dn])}static fromServerFormat(e){const t=[];let n="",s=0;const i=()=>{if(n.length===0)throw new H(F.INVALID_ARGUMENT,`Invalid field path (${e}). Paths must not be empty, begin with '.', end with '.', or contain '..'`);t.push(n),n=""};let o=!1;for(;s<e.length;){const a=e[s];if(a==="\\"){if(s+1===e.length)throw new H(F.INVALID_ARGUMENT,"Path has trailing escape character: "+e);const c=e[s+1];if(c!=="\\"&&c!=="."&&c!=="`")throw new H(F.INVALID_ARGUMENT,"Path has invalid escape sequence: "+e);n+=c,s+=2}else a==="`"?(o=!o,s++):a!=="."||o?(n+=a,s++):(i(),s++)}if(i(),o)throw new H(F.INVALID_ARGUMENT,"Unterminated ` in path: "+e);return new ai(t)}static emptyPath(){return new ai([])}};/**
 * @license
 * Copyright 2020 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */class Ft{constructor(e){this.fields=e,e.sort(rt.comparator)}static empty(){return new Ft([])}unionWith(e){let t=new Re(rt.comparator);for(const n of this.fields)t=t.add(n);for(const n of e)t=t.add(n);return new Ft(t.toArray())}covers(e){for(const t of this.fields)if(t.isPrefixOf(e))return!0;return!1}isEqual(e){return Ei(this.fields,e.fields,((t,n)=>t.isEqual(n)))}}/**
 * @license
 * Copyright 2017 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */function Vs(r){let e=0;for(const t in r)Object.prototype.hasOwnProperty.call(r,t)&&e++;return e}function $r(r,e){for(const t in r)Object.prototype.hasOwnProperty.call(r,t)&&e(t,r[t])}function ub(r,e){const t=[];for(const n in r)Object.prototype.hasOwnProperty.call(r,n)&&t.push(e(r[n],n,r));return t}function zE(r){for(const e in r)if(Object.prototype.hasOwnProperty.call(r,e))return!1;return!0}/**
 * @license
 * Copyright 2017 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */class W{constructor(e){this.path=e}static fromPath(e){return new W(pe.fromString(e))}static fromName(e){return new W(pe.fromString(e).popFirst(5))}static empty(){return new W(pe.emptyPath())}get collectionGroup(){return this.path.popLast().lastSegment()}hasCollectionId(e){return this.path.length>=2&&this.path.get(this.path.length-2)===e}getCollectionGroup(){return this.path.get(this.path.length-2)}getCollectionPath(){return this.path.popLast()}isEqual(e){return e!==null&&pe.comparator(this.path,e.path)===0}toString(){return this.path.toString()}static comparator(e,t){return pe.comparator(e.path,t.path)}static isDocumentKey(e){return e.length%2==0}static fromSegments(e){return new W(new pe(e.slice()))}}/**
 * @license
 * Copyright 2017 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */function WE(r,e,t){if(!t)throw new H(F.INVALID_ARGUMENT,`Function ${r}() cannot be called with an empty ${e}.`)}function lb(r,e,t,n){if(e===!0&&n===!0)throw new H(F.INVALID_ARGUMENT,`${r} and ${t} cannot be used together.`)}function jp(r){if(!W.isDocumentKey(r))throw new H(F.INVALID_ARGUMENT,`Invalid document reference. Document references must have an even number of segments, but ${r} has ${r.length}.`)}function qp(r){if(W.isDocumentKey(r))throw new H(F.INVALID_ARGUMENT,`Invalid collection reference. Collection references must have an odd number of segments, but ${r} has ${r.length}.`)}function ka(r){return typeof r=="object"&&r!==null&&(Object.getPrototypeOf(r)===Object.prototype||Object.getPrototypeOf(r)===null)}function Xu(r){if(r===void 0)return"undefined";if(r===null)return"null";if(typeof r=="string")return r.length>20&&(r=`${r.substring(0,20)}...`),JSON.stringify(r);if(typeof r=="number"||typeof r=="boolean")return""+r;if(typeof r=="object"){if(r instanceof Array)return"an array";{const e=(function(n){return n.constructor?n.constructor.name:null})(r);return e?`a custom ${e} object`:"an object"}}return typeof r=="function"?"a function":Z(12329,{type:typeof r})}function st(r,e){if("_delegate"in r&&(r=r._delegate),!(r instanceof e)){if(e.name===r.constructor.name)throw new H(F.INVALID_ARGUMENT,"Type does not match the expected instance. Did you pass a reference from a different Firestore SDK?");{const t=Xu(r);throw new H(F.INVALID_ARGUMENT,`Expected type '${e.name}', but it was: ${t}`)}}return r}/**
 * @license
 * Copyright 2025 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */function We(r,e){const t={typeString:r};return e&&(t.value=e),t}function xa(r,e){if(!ka(r))throw new H(F.INVALID_ARGUMENT,"JSON must be an object");let t;for(const n in e)if(e[n]){const s=e[n].typeString,i="value"in e[n]?{value:e[n].value}:void 0,o=e[n].optional;if(!(n in r)){if(o)continue;t=`JSON missing required field: '${n}'`;break}const a=r[n];if(s&&typeof a!==s){t=`JSON field '${n}' must be a ${s}.`;break}if(i!==void 0&&a!==i.value){t=`Expected '${n}' field to equal '${i.value}'`;break}}if(t)throw new H(F.INVALID_ARGUMENT,t);return!0}/**
 * @license
 * Copyright 2017 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */const Kp=-62135596800,Jp=1e6;class ye{static now(){return ye.fromMillis(Date.now())}static fromDate(e){return ye.fromMillis(e.getTime())}static fromMillis(e){const t=Math.floor(e/1e3),n=Math.floor((e-1e3*t)*Jp);return new ye(t,n)}static fromInstant(e){if(!e||typeof e.t!="bigint")throw new H(F.INVALID_ARGUMENT,"Invalid Temporal.Instant object provided.");return ye._fromEpochNanoseconds(e.t)}static _fromEpochNanoseconds(e){let t,n;if(e>=0n)t=Number(e/1000000000n),n=Number(e%1000000000n);else{const s=e%1000000000n;s===0n?(t=Number(e/1000000000n),n=0):(t=Number(e/1000000000n-1n),n=Number(s+1000000000n))}return new ye(t,n)}constructor(e,t){if(this.seconds=e,this.nanoseconds=t,t<0)throw new H(F.INVALID_ARGUMENT,"Timestamp nanoseconds out of range: "+t);if(t>=1e9)throw new H(F.INVALID_ARGUMENT,"Timestamp nanoseconds out of range: "+t);if(e<Kp)throw new H(F.INVALID_ARGUMENT,"Timestamp seconds out of range: "+e);if(e>=253402300800)throw new H(F.INVALID_ARGUMENT,"Timestamp seconds out of range: "+e)}toDate(){return new Date(this.toMillis())}toMillis(){return 1e3*this.seconds+this.nanoseconds/Jp}toInstant(){if(typeof Temporal>"u"||!Temporal.Instant)throw new H(F.FAILED_PRECONDITION,"The Temporal object is not available in the current environment.");const e=1000000000n*BigInt(this.seconds)+BigInt(this.nanoseconds);return Temporal.Instant.__PRIVATE_fromEpochNanoseconds(e)}_compareTo(e){return this.seconds===e.seconds?le(this.nanoseconds,e.nanoseconds):le(this.seconds,e.seconds)}isEqual(e){return e.seconds===this.seconds&&e.nanoseconds===this.nanoseconds}toString(){return"Timestamp(seconds="+this.seconds+", nanoseconds="+this.nanoseconds+")"}toJSON(){return{type:ye._jsonSchemaVersion,seconds:this.seconds,nanoseconds:this.nanoseconds}}static fromJSON(e){if(xa(e,ye._jsonSchema))return new ye(e.seconds,e.nanoseconds)}valueOf(){const e=this.seconds-Kp;return String(e).padStart(12,"0")+"."+String(this.nanoseconds).padStart(9,"0")}}ye._jsonSchemaVersion="firestore/timestamp/1.0",ye._jsonSchema={type:We("string",ye._jsonSchemaVersion),seconds:We("number"),nanoseconds:We("number")};/**
 * @license
 * Copyright 2023 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */class $E extends Error{constructor(){super(...arguments),this.name="Base64DecodeError"}}/**
 * @license
 * Copyright 2020 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */class ve{constructor(e){this.binaryString=e}static fromBase64String(e){const t=(function(s){try{return atob(s)}catch(i){throw typeof DOMException<"u"&&i instanceof DOMException?new $E("Invalid base64 string: "+i):i}})(e);return new ve(t)}static fromUint8Array(e){const t=(function(s){let i="";for(let o=0;o<s.length;++o)i+=String.fromCharCode(s[o]);return i})(e);return new ve(t)}[Symbol.iterator](){let e=0;return{next:()=>e<this.binaryString.length?{value:this.binaryString.charCodeAt(e++),done:!1}:{value:void 0,done:!0}}}toBase64(){return(function(t){return btoa(t)})(this.binaryString)}toUint8Array(){return(function(t){const n=new Uint8Array(t.length);for(let s=0;s<t.length;s++)n[s]=t.charCodeAt(s);return n})(this.binaryString)}approximateByteSize(){return 2*this.binaryString.length}compareTo(e){return le(this.binaryString,e.binaryString)}isEqual(e){return this.binaryString===e.binaryString}}ve.EMPTY_BYTE_STRING=new ve("");const Bb=new RegExp(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.(\d+))?Z$/);function tr(r){if(K(!!r,39018),typeof r=="string"){let e=0;const t=Bb.exec(r);if(K(!!t,46558,{timestamp:r}),t[1]){let s=t[1];s=(s+"000000000").substr(0,9),e=Number(s)}const n=new Date(r);return{seconds:Math.floor(n.getTime()/1e3),nanos:e}}return{seconds:ke(r.seconds),nanos:ke(r.nanos)}}function ke(r){return typeof r=="number"?r:typeof r=="string"?Number(r):0}function Cn(r){return typeof r=="string"?ve.fromBase64String(r):ve.fromUint8Array(r)}/**
 * @license
 * Copyright 2020 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */const QE="server_timestamp",YE="__type__",XE="__previous_value__",ZE="__local_write_time__";function zh(r){var t,n;return((n=(((t=r==null?void 0:r.mapValue)==null?void 0:t.fields)||{})[YE])==null?void 0:n.stringValue)===QE}function Fa(r){const e=r.mapValue.fields[XE];return zh(e)?Fa(e):e}function _i(r){const e=tr(r.mapValue.fields[ZE].timestampValue);return new ye(e.seconds,e.nanos)}/**
 * @license
 * Copyright 2017 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */class hb{constructor(e,t,n,s,i,o,a,c,l,B,d,C,g){this.databaseId=e,this.appId=t,this.persistenceKey=n,this.host=s,this.ssl=i,this.forceLongPolling=o,this.autoDetectLongPolling=a,this.longPollingOptions=c,this.useFetchStreams=l,this.isUsingEmulator=B,this.apiKey=d,this._customHeaders=C,this.grpcFlowControlWindow=g}}const qB="(default)";class Lr{constructor(e,t){this.projectId=e,this.database=t||qB}static empty(){return new Lr("","")}get isDefaultDatabase(){return this.database===qB}isEqual(e){return e instanceof Lr&&e.projectId===this.projectId&&e.database===this.database}}function db(r,e){if(!Object.prototype.hasOwnProperty.apply(r.options,["projectId"]))throw new H(F.INVALID_ARGUMENT,'"projectId" not provided in firebase.initializeApp.');return new Lr(r.options.projectId,e)}/**
 * Copyright 2021 M.Vokhmentsev
 *
 * @license
 * Copyright 2025 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */class ae{constructor(){this.exponent=0,this.i=0n,this.o=0n,this.u=new Array(4).fill(0n),this.l=new Array(6).fill(0n),this.h=new Array(6).fill(0n),this.T=new Array(6).fill(0n),this.P=new Array(12).fill(0n)}static I(e,t){let n=new ae;return n.parse(e,t),n}parse(e,t){t+=e.length-1,this.exponent=0,this.i=0n,this.o=0n;let n=this.T,s=this.R(e,n);if(s==0&&this.isEmpty(n)||(t+=s)<ae.A)return;if(t>ae.V)return void(this.exponent=Number(ae.m));let i=this.p(t,n);this.S(t,i,n)}R(e,t){for(let i=0;i<6;i++)t[i]=0n;let n=0;for(;n<e.length&&e[n]==0;)n+=1;if(n==e.length)return 0;let s=-n;if(e.length-n>ae.v){let i=e[ae.v]>=5,o=new Array(ae.v).fill(0);for(let a=0;a<ae.v;a++)o[a]=e[a+n];i&&(s+=this.D(o)),e=o,n=0}for(let i=e.length-1;i>=n;i--)t[0]|=BigInt(e[i])<<32n,this.C(t);return s}C(e){let t=e.length;for(let n=0;n<t;n++){let s=e[n]%10n;e[n]=e[n]/10n,n+1<t&&(e[n+1]+=s<<32n)}}isEmpty(e){for(let t=0;t<e.length;t++)if(e[t]!=0n)return!1;return!0}D(e){for(let t=e.length-1;t>=0;t--){if(e[t]!=9)return e[t]=e[t]+1,0;e[t]=0}return e[0]=1,1}p(e,t){let n=t[0]<<31n|t[1]>>1n,s=Number(n)/ae.F;return Math.floor(Number(e)*ae.O+this.log2(s))}log2(e){return ae.M*Math.log(e)}S(e,t,n){let s=this.u;this.N(-t,s);let i=this.P;this.B(n,s,i),this.L(i),BigInt(s[0])!=BigInt(-e)&&this.L(i),t+=this.$(i),(t+=ae.U)<=0||(t+=this.k(i),BigInt(t)>=ae.m?this.exponent=Number(ae.m):(this.exponent=Number(t),this.i=(i[0]<<32n)+i[1]&0xffffffffffffffffn,this.o=(i[2]<<32n)+i[3]&0xffffffffffffffffn))}N(e,t){if(e==0)return void this.q(ae.K[0],t);let n=ae.K;e<0&&(e=-e,n=ae.W);let s=ae.G,i=32,o=!0;for(;e>0;)e>=s&&(o?(this.q(n[i],t),o=!1):this.j(t,n[i],t),e-=s),i-=1,s*=.5}q(e,t){for(let n=0;n<t.length;n++)t[n]=e[n]}j(e,t,n){this.H(e,t,this.P);let s=this.J(this.P);this.Y(this.P,n),n[0]=e[0]+t[0]+BigInt(s)}H(e,t,n){for(let s=0;s<n.length;s++)n[s]=0n;this.Z(e,this.l),this.Z(t,this.h);for(let s=5;s>=0;s--)for(let i=5;i>=0;i--){let o=this.l[s]*this.h[i];n[i+s+1]=n[i+s+1]+(o&ae.X)&0xffffffffffffffffn,n[i+s]=n[i+s]+(o>>32n)&0xffffffffffffffffn}for(let s=11;s>=1;s--)n[s-1]=n[s-1]+(n[s]>>32n)&0xffffffffffffffffn,n[s]&=ae.X}J(e){let t=0;for(;this.ee(e);)this.L(e),t-=1;return t}ee(e){if(e[0]<0x19999999n)return!0;if(e[0]>0x19999999n)return!1;for(let t=1;t<e.length;t++){if(e[t]<0x99999999n)return!0;if(e[t]>0x99999999n)return!1}return!1}B(e,t,n){for(let o=0;o<n.length;o++)n[o]=0n;let s=this.h;this.Z(t,s);let i=e.length;for(let o=i-1;o>=0;o--)for(let a=i-1;a>=0;a--){let c=e[o]*s[a];n[a+o+1]=n[a+o+1]+(c&ae.X)&0xffffffffffffffffn,n[a+o]=n[a+o]+(c>>32n)&0xffffffffffffffffn}for(let o=11;o>=1;o--)n[o-1]=n[o-1]+(n[o]>>32n)&0xffffffffffffffffn,n[o]&=ae.X}L(e){let t=e.length-1;e[0]&=ae.X,e[t]*=10n;for(let n=t-1;n>=0;n--)e[n]=10n*e[n]+(e[n+1]>>32n)&0xffffffffffffffffn,e[n+1]&=ae.X}$(e){let t=31-ae.te(e[0]);return t!=0&&this.ne(e,t),t}k(e){return this.re(e,5,100n),this.re(e,4,0x80000000n),(e[0]&ae.ie<<1n)!=0n?(this.ne(e,1),1):0}Y(e,t){t[1]=(e[0]<<32n)+e[1],t[2]=(e[2]<<32n)+e[3],t[3]=(e[4]<<32n)+e[5]}Z(e,t){t[0]=e[1]>>32n,t[1]=e[1]&ae.X,t[2]=e[2]>>32n,t[3]=e[2]&ae.X,t[4]=e[3]>>32n,t[5]=e[3]&ae.X}ne(e,t){let n=e.length-1,s=BigInt(32-Math.abs(t));if(t>0){let i=BigInt(t);for(let o=n+1-1;o>=1;o--)e[o]=e[o]>>i|e[o-1]<<s&ae.X;e[0]=e[0]>>i}else if(t<0){let i=BigInt(-t);e[0]=0xffffffffffffffffn&(e[0]<<i|e[1]>>s);for(let o=1;o<n;o++)e[o]=0xffffffffffffffffn&(e[o]<<i&ae.X|e[o+1]>>s);e[n]=e[n]<<i&ae.X}}re(e,t,n){let s=t;e[s]=e[s]+n&0xffffffffffffffffn;for(let i=s+1-1;i>=1&&(e[i]&ae.ie)!=0n;i--)e[i]&=ae.X,e[i-1]+=1n}static te(e){let t=Number(e>>32n);return t==0?32+Math.clz32(Number(BigInt.asUintN(32,e))):Math.clz32(t)}}/**
 * @license
 * Copyright 2025 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */var Bt,Bi,KB,Kc,Jc,xo;ae.v=59,ae.V=646456993,ae.A=-646457032,ae.F=0xccccccccccccd00,ae.se=0x8000000000000000n,ae.G=2147483648,ae.X=0x00000000ffffffffn,ae.ie=0xffffffff00000000n,ae.O=Math.log(10)/Math.log(2),ae.M=1/Math.log(2),ae.U=2147483647,ae.m=0xffffffffn,ae.K=[[1n,0x1999999999999999n,0x9999999999999999n,0x999999999999999an],[1n,0x3333333333333333n,0x3333333333333333n,0x3333333333333334n],[1n,0x6666666666666666n,0x6666666666666666n,0x6666666666666667n],[2n,0x28f5c28f5c28f5c2n,0x8f5c28f5c28f5c28n,0xf5c28f5c28f5c290n],[3n,0x4189374bc6a7ef9dn,0xb22d0e5604189374n,0xbc6a7ef9db22d0e6n],[5n,0xa7c5ac471b478423n,0x0fcf80dc33721d53n,0xcddd6e04c0592104n],[10n,0x6df37f675ef6eadfn,0x5ab9a2072d44268dn,0x97df837e6748956en],[20n,0x2f394219248446ban,0xa23d2ec729af3d61n,0x0607aa0167dd94cbn],[39n,0x571cbec554b60dbbn,0xd5f64baf0506840dn,0x451db70d5904029bn],[78n,0x1da48ce468e7c702n,0x6520247d3556476dn,0x1469caf6db224cfan],[155n,0x2252f0e5b39769dcn,0x9ae2eea30ca3ade0n,0xeeaa3c08dfe84e30n],[309n,0x2e055c9a3f6ba793n,0x16583a816eb60a59n,0x22c4b0826cf1ebf7n],[617n,0x52bb45e9cf23f17fn,0x7688c07606e50364n,0xb34479aa9d449a57n],[1234n,0x1abc81c8ff5f846cn,0x8f5e3c9853e38c97n,0x45060097f3bf9296n],[2467n,0x1bec53b510daa7b4n,0x48369ed77dbb0eb1n,0x3b05587b2187b41en],[4933n,0x1e75063a5ba91326n,0x8abfb8e460016ae3n,0x28008702d29e8a3cn],[9865n,0x243c5d8bb5c5fa55n,0x40c6d248c5881915n,0x4c0fd99fd5befc22n],[19729n,0x334a5570c3f4ef3cn,0xa13c36c43f979c90n,0xda7ac473555fb7a8n],[39457n,0x66c304445dd98f3bn,0xa8c293a20e47a41bn,0x4c5b03dc12604964n],[78914n,0x293ffbf5fb028cc4n,0x89d3e5ff44238406n,0x369a339e1bfe8c9bn],[157827n,0x427792fbb68e5d20n,0x7b297cd9fc154b62n,0xf09142114aa9a20cn],[315653n,0xac92bc65ad5c08fcn,0x00beeb115a566c19n,0x4ba882d8a4622437n],[631306n,0x745581440f92e80en,0x4da822cf7f896f41n,0x509d598678164ecdn],[1262612n,0x34dd99b4c69523a5n,0x64bc2e8f0d8b1044n,0xb03b1c96da5dd349n],[2525223n,0x6d2bbea9d6d25a08n,0xa0a4606a88e96b70n,0x182063bbc2fe8520n],[5050446n,0x2e8e47d63bfdd6e3n,0x2b55fa8976eaa3e9n,0x1a6b9d3086412a73n],[10100891n,0x54aa68efa1d719dfn,0xd8505806612c5c8fn,0xad068837fee8b43an],[20201782n,0x1c00464ccb7bae77n,0x9e3877784c77982cn,0xd94af3b61717404fn],[40403563n,0x1ea099c8be2b6cd0n,0x8bfb6d539fa50466n,0x6d3bc37e69a84218n],[80807125n,0x24a457f466ce8d18n,0xf2c8f3b81bc6bb59n,0xa78c757692e02d49n],[161614249n,0x347256677aba6b53n,0x3fbf90d30611a67cn,0x1e039d87e0bdb32bn],[323228497n,0x6b727daf0fd3432an,0x71f71121f9e4200fn,0x8fcd9942d486c10cn],[646456994n,0x2d18e84484d91f78n,0x4079bfe7829dec6fn,0x21551643e365abc6n]],ae.W=[[1n,0x1999999999999999n,0x9999999999999999n,0x999999999999999an],[0n,0x8000000000000000n,0x0000000000000000n,0x0000000000000000n],[0n,0x4000000000000000n,0x0000000000000000n,0x0000000000000001n],[-1n,0xa000000000000000n,0x0000000000000000n,0x0000000000000000n],[-2n,0x6400000000000000n,0x0000000000000000n,0x0000000000000000n],[-4n,0x2710000000000000n,0x0000000000000000n,0x0000000000000001n],[-9n,0x3b9aca0000000000n,0x0000000000000000n,0x0000000000000001n],[-19n,0x8ac7230489e80000n,0x0000000000000000n,0x0000000000000000n],[-38n,0x4b3b4ca85a86c47an,0x098a224000000000n,0x0000000000000001n],[-77n,0xdd15fe86affad912n,0x49ef0eb713f39eben,0xaa987b6e6fd2a002n],[-154n,0xbeeefb584aff8603n,0xaafb550ffacfd8fan,0x5ca47e4f88d45371n],[-308n,0x8e679c2f5e44ff8fn,0x570f09eaa7ea7648n,0x5961db50c6d2b888n],[-616n,0x4f371b3399fc2ab0n,0x8170041c9feb05aan,0xc7c343447c75bcf6n],[-1233n,0xf51e928179013fd3n,0xde4bd12cde4d985cn,0x4a573ca6f94bff14n],[-2466n,0xeab388127bccaff7n,0x1667639142b9fbaen,0x775ec9995e1039fbn],[-4932n,0xd72cb2a95c7ef6ccn,0xe81bf1e825ba7515n,0xc2feb521d6cb5dcdn],[-9864n,0xb4dc1be6604502dcn,0xd491079b8eef6535n,0x578d3965d24de84dn],[-19728n,0x7fc6447bee60ea43n,0x2548da5c8b125b27n,0x5f42d1142f41d349n],[-39456n,0x3fc65180f88af8fbn,0x6a6915f383349413n,0x063c3708b6ceb291n],[-78913n,0x9ee0197c8dcd55bfn,0x2b2b9b942c38f4a2n,0x0f8ba634e9c706aen],[-157826n,0x629963a25b8b2d79n,0xd00b9d2286f70876n,0xe97004700c3644fcn],[-315652n,0x25f9cc308ceef4f3n,0x40f19543911a4546n,0xa2cd389452cfc366n],[-631305n,0x385597b0d47e76b8n,0x1b9f67e103bf2329n,0xc3119848595985f7n],[-1262611n,0x7bf795d276c12f66n,0x66a61d62a446659an,0xa1a4d73bebf093d5n],[-2525222n,0x3c07d96ab1ed7799n,0xcb7355c22cc05ac0n,0x4ffc0ab73b1f6a49n],[-5050445n,0x8cc4cd8c3edefb9an,0x6c8ff86a90a97e0cn,0x166cfddbf98b71bfn],[-10100890n,0x4d67d81cc88e1228n,0x1d7cfb06666b79b3n,0x7b916728aaa4e70dn],[-20201781n,0xea0c55494e7a552dn,0xb88cb9484bb86c61n,0x8d44893c610bb7dfn],[-40403562n,0xd5fa8c821ec0c24an,0xa80e46e764e0f8b0n,0xa7276bfa432fac7en],[-80807124n,0xb2dae307426f6791n,0xc970b82f58b12918n,0x0472592f7f39190en],[-161614248n,0x7cf51edd8a15f1c9n,0x656dab3498f8e697n,0x12daa2a80e53c807n],[-323228496n,0x3cfe609ab5883c50n,0xbec8b5d22b198871n,0xe18477703b4622b4n],[-646456993n,0x9152447b9d7cda9an,0x3b4d3f6110d77aadn,0xfa81bad1c394adb4n]];class se{constructor(e,t,n,s){this.negative=e,this._e=t,this.i=n,this.o=s}exponent(){return this._e-ae.U}oe(){return this._e===0&&this.i===0n&&this.o===0n}ae(){return this._e===mt(se,Bt,"f",Bi)&&this.i===0n&&this.o===0n}isNaN(){return this._e===mt(se,Bt,"f",Bi)&&!(this.i===0n&&this.o===0n)}compareTo(e){if(this.isNaN())return e.isNaN()?0:1;if(e.isNaN())return-1;let t,n;if(this.negative){if(!e.negative)return-1;t=1,n=-1}else{if(e.negative)return 1;t=-1,n=1}return this._e<e._e?t:this._e>e._e?n:this.i<e.i?t:this.i>e.i?n:this.o<e.o?t:this.o>e.o?n:0}debug(){return(this.negative?"+":"-")+mt(se,Bt,"m",KB).call(se,this.i)+mt(se,Bt,"m",KB).call(se,this.o)+"*2^"+this.exponent()}static fromNumber(e){if(isNaN(e))return se.NaN;if(!isFinite(e))return e<0?se.ue:se.ce;if(e===0)return Math.sign(1/e)>0?se.le:se.Ee;const t=new DataView(new ArrayBuffer(8));t.setFloat64(0,e);const n=t.getBigUint64(0);let s=BigInt.asUintN(64,n<<12n),i=2047&Number(n>>52n);if(i===0){const o=ae.te(s);s=o<63?s<<BigInt(o+1):0n,i=-o}return new se(e<0,mt(se,Bt,"m",xo).call(se,i-1023),s,0n)}static fromString(e){if(e==="NaN")return se.NaN;if(e==="-Infinity")return se.ue;if(e==="Infinity"||e==="+Infinity")return se.ce;const t=new Array(e.length).fill(0);let n=0,s=0,i=0,o=!1;for(e[n]==="-"?(o=!0,n++):e[n]==="+"&&n++;mt(se,Bt,"m",Kc).call(se,e,n);)t[s++]=mt(se,Bt,"m",Jc).call(se,e,n++);if(e[n]==="."){const c=++n;for(;mt(se,Bt,"m",Kc).call(se,e,n);)t[s++]=mt(se,Bt,"m",Jc).call(se,e,n++);i=c-n}if(e[n]==="e"||e[n]==="E"){let c=0;n++;let l=1;e[n]==="-"?(l=-1,n++):e[n]==="+"&&n++;const B=n;for(;mt(se,Bt,"m",Kc).call(se,e,n);)if(c=10*c+mt(se,Bt,"m",Jc).call(se,e,n++),n-B>9)throw new Error("Exponent too large "+e);if(n===B)throw new Error("Invalid number "+e);i+=c*l}if(s===0||n!==e.length)throw new Error("Invalid number "+e);const a=ae.I(t.slice(0,s),i);return new se(o,a.exponent,a.i,a.o)}}Bt=se,KB=function(e){return e.toString(16).padStart(16,"0")},Kc=function(e,t){const n=e.codePointAt(t);return n!==void 0&&n>=48&&n<=57},Jc=function(e,t){return e.codePointAt(t)-48},xo=function(e){return e+ae.U},Bi={value:Number(ae.m)},se.le=new se(!1,0,0n,0n),se.Ee=new se(!0,0,0n,0n),se.NaN=new se(!1,mt(se,Bt,"f",Bi),1n<<63n,0n),se.ue=new se(!0,mt(se,Bt,"f",Bi),0n,0n),se.ce=new se(!1,mt(se,Bt,"f",Bi),0n,0n),new se(!0,mt(se,Bt,"m",xo).call(se,63),0n,0n),new se(!1,mt(se,Bt,"m",xo).call(se,0),0n,0n),new se(!0,mt(se,Bt,"m",xo).call(se,0),0n,0n);/**
 * @license
 * Copyright 2017 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */const Rs=-1;function La(r){return r==null}function Ii(r){return r===0&&1/r==-1/0}function e_(r){return typeof r=="number"&&Number.isInteger(r)&&!Ii(r)&&r<=Number.MAX_SAFE_INTEGER&&r>=Number.MIN_SAFE_INTEGER}function JB(r){return typeof r=="string"}/**
 * @license
 * Copyright 2020 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */const Zu="__type__",el="__vector__",Ms="value",fb="server_timestamp",Wh="__min__",Va="__max__",Tn="__regex__",wi="pattern",yi="options",Us="__oid__",Qr="__int__",nr="__decimal128__",Kn="__request_timestamp__",ua="seconds",la="increment",Di="__binary__",rr={nullValue:"NULL_VALUE"},Es={mapValue:{fields:{__type__:{stringValue:Va}}}},t_={mapValue:{fields:{[Zu]:{stringValue:el},[Ms]:{arrayValue:{}}}}},$h={mapValue:{fields:{[Wh]:{nullValue:"NULL_VALUE"}}}},Qh={mapValue:{fields:{[Va]:{nullValue:"NULL_VALUE"}}}},n_={mapValue:{fields:{[Us]:{stringValue:""}}}},r_={mapValue:{fields:{[Kn]:{mapValue:{fields:{[ua]:{integerValue:0},[la]:{integerValue:0}}}}}}},s_={mapValue:{fields:{[Tn]:{mapValue:{fields:{[wi]:{stringValue:""},[yi]:{stringValue:""}}}}}}};var ie,Xt;(Xt=ie||(ie={})).he="regexValue",Xt.Te="bsonObjectIdValue",Xt.Pe="int32Value",Xt.Ie="decimal128Value",Xt.Re="bsonTimestampValue",Xt.Ae="bsonBinaryValue",Xt.Ve="minKeyValue",Xt.de="maxKeyValue",Xt.fe="maxValue",Xt.me="vectorValue",Xt.pe="serverTimestampValue",Xt.ge="regularMapValue";const zp={[el]:ie.me,[Va]:ie.fe,[fb]:ie.pe},i_={[Tn]:ie.he,[Us]:ie.Te,[Qr]:ie.Pe,[nr]:ie.Ie,[Kn]:ie.Re,[Di]:ie.Ae,[Wh]:ie.Ve,[Va]:ie.de},Cb=new Set(Object.values(i_)),Ut={booleanValue:!0},Ct={booleanValue:!1};function Ze(r){if("nullValue"in r)return 0;if("booleanValue"in r)return 2;if("integerValue"in r||"doubleValue"in r)return 3;if("timestampValue"in r)return 4;if("stringValue"in r)return 7;if("bytesValue"in r)return 8;if("referenceValue"in r)return 9;if("geoPointValue"in r)return 11;if("arrayValue"in r)return 13;if(!("mapValue"in r))return Z(28295,{value:r});switch(Ma(r)){case ie.pe:return 6;case ie.fe:return 9007199254740991;case ie.me:return 14;case ie.he:return 12;case ie.Te:return 10;case ie.Pe:case ie.Ie:return 3;case ie.Re:return 5;case ie.Ae:return 8;case ie.Ve:return 1;case ie.de:return 16;default:return 15}}function cn(r,e,t){if(r===e)return!0;const n=Ze(r);if(n!==Ze(e))return!1;switch(n){case 0:case 9007199254740991:case 16:case 1:return!0;case 2:return r.booleanValue===e.booleanValue;case 6:return _i(r).isEqual(_i(e));case 4:return(function(i,o){if(typeof i.timestampValue=="string"&&typeof o.timestampValue=="string"&&i.timestampValue.length===o.timestampValue.length)return i.timestampValue===o.timestampValue;const a=tr(i.timestampValue),c=tr(o.timestampValue);return a.seconds===c.seconds&&a.nanos===c.nanos})(r,e);case 7:return r.stringValue===e.stringValue;case 8:return(function(i,o){return u_(i,o)===0})(r,e);case 9:return r.referenceValue===e.referenceValue;case 11:return(function(i,o){return ke(i.geoPointValue.latitude)===ke(o.geoPointValue.latitude)&&ke(i.geoPointValue.longitude)===ke(o.geoPointValue.longitude)})(r,e);case 3:return(function(i,o,a){if(un(i)&&un(o))return a_(i,o)===0;if("integerValue"in i&&"integerValue"in o||Vr(i)&&Vr(o))return ha(i)===ha(o);let c,l;if("doubleValue"in i&&"doubleValue"in o)c=ke(i.doubleValue),l=ke(o.doubleValue);else{if(!(a!=null&&a.ye))return!1;c=ke(i.integerValue??i.doubleValue),l=ke(o.integerValue??o.doubleValue)}return c===l?!!(a!=null&&a.we)||Ii(c)===Ii(l):!!(a===void 0||a.be)&&isNaN(c)&&isNaN(l)})(r,e,t);case 13:return Ei(r.arrayValue.values||[],e.arrayValue.values||[],((s,i)=>cn(s,i,t)));case 14:case 15:return(function(i,o,a){const c=i.mapValue.fields||{},l=o.mapValue.fields||{};if(Vs(c)!==Vs(l))return!1;for(const B in c)if(c.hasOwnProperty(B)&&(l[B]===void 0||!cn(c[B],l[B],a)))return!1;return!0})(r,e,t);case 5:return c_(r,e)===0;case 12:return l_(r,e)===0;case 10:return B_(r,e)===0;default:return Z(52216,{left:r})}}function Ba(r,e){return(r.values||[]).find((t=>cn(t,e)))!==void 0}function Rt(r,e){if(r===e)return 0;const t=Ze(r),n=Ze(e);if(t!==n)return le(t,n);switch(t){case 0:case 1:case 16:case 9007199254740991:return 0;case 2:return le(r.booleanValue,e.booleanValue);case 3:return da(r,e);case 4:return $p(r.timestampValue,e.timestampValue);case 6:return $p(_i(r),_i(e));case 7:return ca(r.stringValue,e.stringValue);case 8:return u_(r,e);case 9:return(function(i,o){const a=i.split("/"),c=o.split("/");for(let l=0;l<a.length&&l<c.length;l++){const B=le(a[l],c[l]);if(B!==0)return B}return le(a.length,c.length)})(r.referenceValue,e.referenceValue);case 11:return(function(i,o){const a=le(ke(i.latitude),ke(o.latitude));return a!==0?a:le(ke(i.longitude),ke(o.longitude))})(r.geoPointValue,e.geoPointValue);case 13:return Qp(r.arrayValue,e.arrayValue);case 14:return(function(i,o){var C,g,m,R;const a=i.fields||{},c=o.fields||{},l=(C=a[Ms])==null?void 0:C.arrayValue,B=(g=c[Ms])==null?void 0:g.arrayValue,d=le(((m=l==null?void 0:l.values)==null?void 0:m.length)||0,((R=B==null?void 0:B.values)==null?void 0:R.length)||0);return d!==0?d:Qp(l,B)})(r.mapValue,e.mapValue);case 15:return(function(i,o){if(i===Es.mapValue&&o===Es.mapValue)return 0;if(i===Es.mapValue)return 1;if(o===Es.mapValue)return-1;const a=i.fields||{},c=Object.keys(a),l=o.fields||{},B=Object.keys(l);c.sort(),B.sort();for(let d=0;d<c.length&&d<B.length;++d){const C=ca(c[d],B[d]);if(C!==0)return C;const g=Rt(a[c[d]],l[B[d]]);if(g!==0)return g}return le(c.length,B.length)})(r.mapValue,e.mapValue);case 5:return c_(r,e);case 12:return l_(r,e);case 10:return B_(r,e);default:throw Z(23264,{Se:t})}}function ha(r){let e;return e=Vr(r)?r.mapValue.fields[Qr].integerValue:r.integerValue||r.doubleValue,ke(e)}function o_(r){return r.mapValue.fields[nr].stringValue}function da(r,e){if(un(r)||un(e))return a_(r,e);const t=ha(r),n=ha(e);return isNaN(t)?isNaN(n)?0:-1:isNaN(n)?1:le(t,n)}function a_(r,e){const t=Wp(r),n=Wp(e);return t.oe()&&n.oe()?0:t.isNaN()?n.isNaN()?0:-1:n.isNaN()?1:t.compareTo(n)}function Wp(r){return un(r)?se.fromString(o_(r)):se.fromNumber(ha(r))}function $p(r,e){if(typeof r=="string"&&typeof e=="string"&&r.length===e.length)return le(r,e);const t=tr(r),n=tr(e),s=le(t.seconds,n.seconds);return s!==0?s:le(t.nanos,n.nanos)}function Qp(r,e){const t=r.values||[],n=e.values||[];for(let s=0;s<t.length&&s<n.length;++s){const i=Rt(t[s],n[s]);if(i!==void 0&&i!==0)return i}return le(t.length,n.length)}function c_(r,e){var a,c,l,B,d,C,g,m,R,O,j,q;const t=(l=(c=(a=r.mapValue.fields)==null?void 0:a[Kn].mapValue)==null?void 0:c.fields)==null?void 0:l[ua],n=(C=(d=(B=e.mapValue.fields)==null?void 0:B[Kn].mapValue)==null?void 0:d.fields)==null?void 0:C[ua],s=(R=(m=(g=r.mapValue.fields)==null?void 0:g[Kn].mapValue)==null?void 0:m.fields)==null?void 0:R[la],i=(q=(j=(O=e.mapValue.fields)==null?void 0:O[Kn].mapValue)==null?void 0:j.fields)==null?void 0:q[la],o=da(t,n);return o!==0?o:da(s,i)}function Yp(r){var a;if("bytesValue"in r)return{subtype:0,bytes:Cn(r.bytesValue)};const e=(a=r.mapValue)==null?void 0:a.fields,t=e==null?void 0:e[Di],n=t==null?void 0:t.bytesValue;if(!n)throw new Error("Received incorrect value for BsonBinaryData");const s=Cn(n).toUint8Array();if(s.length===0)throw new Error("Received empty bytesValue for BsonBinaryData");const i=s[0],o=s.slice(1);return{subtype:i,bytes:ve.fromUint8Array(o)}}function u_(r,e){const t=Yp(r),n=Yp(e);return t.subtype!==n.subtype?t.subtype<n.subtype?-1:1:t.bytes.compareTo(n.bytes)}function l_(r,e){var l,B,d,C,g,m,R,O,j,q,X,oe,ue,Be,D,E;const t=r.mapValue.fields,n=((C=(d=(B=(l=t==null?void 0:t[Tn])==null?void 0:l.mapValue)==null?void 0:B.fields)==null?void 0:d[wi])==null?void 0:C.stringValue)??"",s=((O=(R=(m=(g=t==null?void 0:t[Tn])==null?void 0:g.mapValue)==null?void 0:m.fields)==null?void 0:R[yi])==null?void 0:O.stringValue)??"",i=e.mapValue.fields,o=((oe=(X=(q=(j=i==null?void 0:i[Tn])==null?void 0:j.mapValue)==null?void 0:q.fields)==null?void 0:X[wi])==null?void 0:oe.stringValue)??"",a=((E=(D=(Be=(ue=i==null?void 0:i[Tn])==null?void 0:ue.mapValue)==null?void 0:Be.fields)==null?void 0:D[yi])==null?void 0:E.stringValue)??"",c=ca(n,o);return c!==0?c:le(s,a)}function B_(r,e){var t,n,s,i;return ca(((n=(t=r.mapValue.fields)==null?void 0:t[Us])==null?void 0:n.stringValue)??"",((i=(s=e.mapValue.fields)==null?void 0:s[Us])==null?void 0:i.stringValue)??"")}function Ti(r){return zB(r)}function zB(r){return"nullValue"in r?"null":"booleanValue"in r?""+r.booleanValue:"integerValue"in r?""+r.integerValue:"doubleValue"in r?""+r.doubleValue:"timestampValue"in r?(function(t){const n=tr(t);return`time(${n.seconds},${n.nanos})`})(r.timestampValue):"stringValue"in r?r.stringValue:"bytesValue"in r?(function(t){return Cn(t).toBase64()})(r.bytesValue):"referenceValue"in r?(function(t){return W.fromName(t).toString()})(r.referenceValue):"geoPointValue"in r?(function(t){return`geo(${t.latitude},${t.longitude})`})(r.geoPointValue):"arrayValue"in r?(function(t){let n="[",s=!0;for(const i of t.values||[])s?s=!1:n+=",",n+=zB(i);return n+"]"})(r.arrayValue):"mapValue"in r?(function(t){const n=Object.keys(t.fields||{}).sort();let s="{",i=!0;for(const o of n)i?i=!1:s+=",",s+=`${o}:${zB(t.fields[o])}`;return s+"}"})(r.mapValue):Z(61005,{value:r})}function lu(r){switch(Ze(r)){case 0:case 2:return 4;case 3:return un(r)?16:8;case 4:case 11:return 16;case 6:const e=Fa(r);return e?16+lu(e):16;case 7:return 2*r.stringValue.length;case 8:return"bytesValue"in r?Cn(r.bytesValue).approximateByteSize():Xp(r.mapValue);case 9:return r.referenceValue.length;case 13:return(function(n){return(n.values||[]).reduce(((s,i)=>s+lu(i)),0)})(r.arrayValue);case 14:case 15:case 12:case 10:case 5:case 1:case 16:return Xp(r.mapValue);default:throw Z(13486,{value:r})}}function Xp(r){let e=0;return $r(r.fields,((t,n)=>{e+=t.length+lu(n)})),e}function Ai(r,e){return{referenceValue:`projects/${r.projectId}/databases/${r.database}/documents/${e.path.canonicalString()}`}}function An(r){return!!r&&"integerValue"in r}function Rn(r){return!!r&&"doubleValue"in r}function un(r){var t;if(!((t=r.mapValue)!=null&&t.fields))return!1;const e=r.mapValue.fields;return Vs(e)===1&&e[nr]&&!!e[nr].stringValue}function Vr(r){var t,n;if(!((t=r.mapValue)!=null&&t.fields))return!1;const e=r.mapValue.fields;return Vs(e)===1&&((n=e[Qr])==null?void 0:n.integerValue)!==void 0}function sr(r){return An(r)||Rn(r)||!!r&&Vr(r)||!!r&&un(r)}function Mr(r){return!!r&&"arrayValue"in r}function Jt(r){return!!r&&"nullValue"in r}function pt(r){return!(!Rn(r)||!isNaN(Number(r.doubleValue)))||!(!un(r)||o_(r)!=="NaN")}function bs(r){return!!r&&"mapValue"in r}function Ma(r){var n,s;if(!((n=r.mapValue)!=null&&n.fields))return ie.ge;const e=r.mapValue.fields,t=(s=e[Zu])==null?void 0:s.stringValue;if(t&&zp[t])return zp[t];if(Vs(e)===1){const i=Object.keys(e);return i_[i[0]]??ie.ge}return ie.ge}function WB(r){var t,n;return((n=(((t=r==null?void 0:r.mapValue)==null?void 0:t.fields)||{})[Zu])==null?void 0:n.stringValue)===el}function $B(r){var e,t;return(t=(((e=r==null?void 0:r.mapValue)==null?void 0:e.fields)||{})[Ms])==null?void 0:t.arrayValue}function jo(r){if(r.geoPointValue)return{geoPointValue:{...r.geoPointValue}};if(r.timestampValue&&typeof r.timestampValue=="object")return{timestampValue:{...r.timestampValue}};if(r.mapValue){const e={mapValue:{fields:{}}};return $r(r.mapValue.fields,((t,n)=>e.mapValue.fields[t]=jo(n))),e}if(r.arrayValue){const e={arrayValue:{values:[]}};for(let t=0;t<(r.arrayValue.values||[]).length;++t)e.arrayValue.values[t]=jo(r.arrayValue.values[t]);return e}return{...r}}function pb(r){if("nullValue"in r)return rr;if("booleanValue"in r)return{booleanValue:!1};if("integerValue"in r||"doubleValue"in r)return{doubleValue:NaN};if("timestampValue"in r)return{timestampValue:{seconds:Number.MIN_SAFE_INTEGER}};if("stringValue"in r)return{stringValue:""};if("bytesValue"in r)return{bytesValue:""};if("referenceValue"in r)return Ai(Lr.empty(),W.empty());if("geoPointValue"in r)return{geoPointValue:{latitude:-90,longitude:-180}};if("arrayValue"in r)return{arrayValue:{}};if(!("mapValue"in r))return Z(35942,{value:r});switch(Ma(r)){case ie.me:return t_;case ie.Te:return n_;case ie.Re:return r_;case ie.Ae:return{bytesValue:""};case ie.he:return s_;case ie.Pe:case ie.Ie:return{doubleValue:NaN};case ie.Ve:return $h;case ie.de:return Qh;default:return{mapValue:{}}}}function gb(r){if("nullValue"in r)return $h;if("booleanValue"in r)return{doubleValue:NaN};if("integerValue"in r||"doubleValue"in r)return{timestampValue:{seconds:Number.MIN_SAFE_INTEGER}};if("timestampValue"in r)return r_;if("stringValue"in r)return{bytesValue:""};if("bytesValue"in r)return Ai(Lr.empty(),W.empty());if("referenceValue"in r)return n_;if("geoPointValue"in r)return s_;if("arrayValue"in r)return t_;if(!("mapValue"in r))return Z(61959,{value:r});switch(Ma(r)){case ie.me:return{mapValue:{}};case ie.Te:return{geoPointValue:{latitude:-90,longitude:-180}};case ie.Re:return{stringValue:""};case ie.Ae:return Ai(Lr.empty(),W.empty());case ie.he:return{arrayValue:{}};case ie.Pe:case ie.Ie:return{timestampValue:{seconds:Number.MIN_SAFE_INTEGER}};case ie.Ve:return{booleanValue:!1};case ie.de:return Es;default:return Qh}}function Zp(r,e){const t=Rt(r.value,e.value);return t!==0?t:r.inclusive&&!e.inclusive?-1:!r.inclusive&&e.inclusive?1:0}function eg(r,e){const t=Rt(r.value,e.value);return t!==0?t:r.inclusive&&!e.inclusive?1:!r.inclusive&&e.inclusive?-1:0}/**
 * @license
 * Copyright 2017 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */class ft{constructor(e){this.value=e}static empty(){return new ft({mapValue:{}})}field(e){if(e.isEmpty())return this.value;{let t=this.value;for(let n=0;n<e.length-1;++n)if(t=(t.mapValue.fields||{})[e.get(n)],!bs(t))return null;return t=(t.mapValue.fields||{})[e.lastSegment()],t||null}}set(e,t){this.getFieldsMap(e.popLast())[e.lastSegment()]=jo(t)}setAll(e){let t=rt.emptyPath(),n={},s=[];e.forEach(((o,a)=>{if(!t.isImmediateParentOf(a)){const c=this.getFieldsMap(t);this.applyChanges(c,n,s),n={},s=[],t=a.popLast()}o?n[a.lastSegment()]=jo(o):s.push(a.lastSegment())}));const i=this.getFieldsMap(t);this.applyChanges(i,n,s)}delete(e){const t=this.field(e.popLast());bs(t)&&t.mapValue.fields&&delete t.mapValue.fields[e.lastSegment()]}isEqual(e){return cn(this.value,e.value)}getFieldsMap(e){let t=this.value;t.mapValue.fields||(t.mapValue={fields:{}});for(let n=0;n<e.length;++n){let s=t.mapValue.fields[e.get(n)];bs(s)&&s.mapValue.fields||(s={mapValue:{fields:{}}},t.mapValue.fields[e.get(n)]=s),t=s}return t.mapValue.fields}applyChanges(e,t,n){$r(t,((s,i)=>e[s]=i));for(const s of n)delete e[s]}clone(){return new ft(jo(this.value))}}function h_(r){const e=[];return $r(r.fields,((t,n)=>{const s=new rt([t]);if(bs(n)&&!(function(o){return Cb.has(Ma(o))})(n)){const i=h_(n.mapValue).fields;if(i.length===0)e.push(s);else for(const o of i)e.push(s.child(o))}else e.push(s)})),new Ft(e)}/**
 * @license
 * Copyright 2020 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */function Yh(r,e){if(r.useProto3Json){if(isNaN(e))return{doubleValue:"NaN"};if(e===1/0)return{doubleValue:"Infinity"};if(e===-1/0)return{doubleValue:"-Infinity"}}return{doubleValue:Ii(e)?"-0":e}}function gi(r){return{integerValue:""+r}}function tl(r,e,t){return e_(e)?gi(e):Yh(r,e)}/**
 * @license
 * Copyright 2018 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */class nl{constructor(){this._=void 0}}function mb(r,e,t){return r instanceof Ri?(function(s,i){const o={fields:{[YE]:{stringValue:QE},[ZE]:{timestampValue:{seconds:s.seconds,nanos:s.nanoseconds}}}};return i&&zh(i)&&(i=Fa(i)),i&&(o.fields[XE]=i),{mapValue:o}})(t,e):r instanceof bi?f_(r,e):r instanceof vi?C_(r,e):r instanceof Pi?(function(s,i){const o=d_(s,i),a=tg(o)+tg(s.xe);return un(o)||un(s.xe)?{mapValue:{fields:{[nr]:{stringValue:a.toString()}}}}:Vr(o)?Rn(s.xe)?{doubleValue:a}:An(s.xe)?{integerValue:a.toString()}:{mapValue:{fields:{[Qr]:gi(a)}}}:An(o)&&(An(s.xe)||Vr(s.xe))?gi(a):Yh(s.serializer,a)})(r,e):r instanceof fa?(function(s,i){return!sr(i)||pt(s.xe)?s.xe:pt(i)?i:da(s.xe,i)<0?s.xe:i})(r,e):r instanceof Ca?(function(s,i){return!sr(i)||pt(s.xe)?s.xe:pt(i)?i:da(s.xe,i)>0?s.xe:i})(r,e):void 0}function Eb(r,e,t){return r instanceof bi?f_(r,e):r instanceof vi?C_(r,e):t}function d_(r,e){return r instanceof Pi?sr(e)?e:{integerValue:0}:null}class Ri extends nl{}class bi extends nl{constructor(e){super(),this.elements=e}}function f_(r,e){const t=p_(e);for(const n of r.elements)t.some((s=>cn(s,n)))||t.push(n);return{arrayValue:{values:t}}}class vi extends nl{constructor(e){super(),this.elements=e}}function C_(r,e){let t=p_(e);for(const n of r.elements)t=t.filter((s=>!cn(s,n)));return{arrayValue:{values:t}}}class Xh extends nl{constructor(e,t){super(),this.serializer=e,this.xe=t}}class Pi extends Xh{}class fa extends Xh{}class Ca extends Xh{}function tg(r){return An(r)?ke(r.integerValue):Rn(r)?ke(r.doubleValue):Vr(r)?ke(r.mapValue.fields[Qr].integerValue):un(r)?parseFloat(r.mapValue.fields[nr].stringValue):0}function p_(r){return Mr(r)&&r.arrayValue.values?r.arrayValue.values.slice():[]}/**
 * @license
 * Copyright 2017 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */class g_{constructor(e,t){this.field=e,this.transform=t}}function _b(r,e){return r.field.isEqual(e.field)&&(function(n,s){return n instanceof bi&&s instanceof bi||n instanceof vi&&s instanceof vi?Ei(n.elements,s.elements,cn):n instanceof Pi&&s instanceof Pi||n instanceof fa&&s instanceof fa||n instanceof Ca&&s instanceof Ca?cn(n.xe,s.xe):n instanceof Ri&&s instanceof Ri})(r.transform,e.transform)}class Ib{constructor(e,t){this.version=e,this.transformResults=t}}class Me{constructor(e,t){this.updateTime=e,this.exists=t}static none(){return new Me}static exists(e){return new Me(void 0,e)}static updateTime(e){return new Me(e)}get isNone(){return this.updateTime===void 0&&this.exists===void 0}isEqual(e){return this.exists===e.exists&&(this.updateTime?!!e.updateTime&&this.updateTime.isEqual(e.updateTime):!e.updateTime)}}function zc(r,e){return r.updateTime!==void 0?e.isFoundDocument()&&e.version.isEqual(r.updateTime):r.exists===void 0||r.exists===e.isFoundDocument()}class rl{}function m_(r,e){if(!r.hasLocalMutations||e&&e.fields.length===0)return null;if(e===null)return r.isNoDocument()?new Yi(r.key,Me.none()):new Qi(r.key,r.data,Me.none());{const t=r.data,n=ft.empty();let s=new Re(rt.comparator);for(let i of e.fields)if(!s.has(i)){let o=t.field(i);o===null&&i.length>1&&(i=i.popLast(),o=t.field(i)),o===null?n.delete(i):n.set(i,o),s=s.add(i)}return new cr(r.key,n,new Ft(s.toArray()),Me.none())}}function wb(r,e,t){r instanceof Qi?(function(s,i,o){const a=s.value.clone(),c=rg(s.fieldTransforms,i,o.transformResults);a.setAll(c),i.convertToFoundDocument(o.version,a).setHasCommittedMutations()})(r,e,t):r instanceof cr?(function(s,i,o){if(!zc(s.precondition,i))return void i.convertToUnknownDocument(o.version);const a=rg(s.fieldTransforms,i,o.transformResults),c=i.data;c.setAll(E_(s)),c.setAll(a),i.convertToFoundDocument(o.version,c).setHasCommittedMutations()})(r,e,t):(function(s,i,o){i.convertToNoDocument(o.version).setHasCommittedMutations()})(0,e,t)}function qo(r,e,t,n){return r instanceof Qi?(function(i,o,a,c){if(!zc(i.precondition,o))return a;const l=i.value.clone(),B=sg(i.fieldTransforms,c,o);return l.setAll(B),o.convertToFoundDocument(o.version,l).setHasLocalMutations(),null})(r,e,t,n):r instanceof cr?(function(i,o,a,c){if(!zc(i.precondition,o))return a;const l=sg(i.fieldTransforms,c,o),B=o.data;return B.setAll(E_(i)),B.setAll(l),o.convertToFoundDocument(o.version,B).setHasLocalMutations(),a===null?null:a.unionWith(i.fieldMask.fields).unionWith(i.fieldTransforms.map((d=>d.field)))})(r,e,t,n):(function(i,o,a){return zc(i.precondition,o)?(o.convertToNoDocument(o.version).setHasLocalMutations(),null):a})(r,e,t)}function yb(r,e){let t=null;for(const n of r.fieldTransforms){const s=e.data.field(n.field),i=d_(n.transform,s||null);i!=null&&(t===null&&(t=ft.empty()),t.set(n.field,i))}return t||null}function ng(r,e){return r.type===e.type&&!!r.key.isEqual(e.key)&&!!r.precondition.isEqual(e.precondition)&&!!(function(n,s){return n===void 0&&s===void 0||!(!n||!s)&&Ei(n,s,((i,o)=>_b(i,o)))})(r.fieldTransforms,e.fieldTransforms)&&(r.type===0?r.value.isEqual(e.value):r.type!==1||r.data.isEqual(e.data)&&r.fieldMask.isEqual(e.fieldMask))}class Qi extends rl{constructor(e,t,n,s=[]){super(),this.key=e,this.value=t,this.precondition=n,this.fieldTransforms=s,this.type=0}getFieldMask(){return null}}class cr extends rl{constructor(e,t,n,s,i=[]){super(),this.key=e,this.data=t,this.fieldMask=n,this.precondition=s,this.fieldTransforms=i,this.type=1}getFieldMask(){return this.fieldMask}}function E_(r){const e=new Map;return r.fieldMask.fields.forEach((t=>{if(!t.isEmpty()){const n=r.data.field(t);e.set(t,n)}})),e}function rg(r,e,t){const n=new Map;K(r.length===t.length,32656,{ve:t.length,De:r.length});for(let s=0;s<t.length;s++){const i=r[s],o=i.transform,a=e.data.field(i.field);n.set(i.field,Eb(o,a,t[s]))}return n}function sg(r,e,t){const n=new Map;for(const s of r){const i=s.transform,o=t.data.field(s.field);n.set(s.field,mb(i,o,e))}return n}class Yi extends rl{constructor(e,t){super(),this.key=e,this.precondition=t,this.type=2,this.fieldTransforms=[]}getFieldMask(){return null}}class Zh extends rl{constructor(e,t){super(),this.key=e,this.precondition=t,this.type=3,this.fieldTransforms=[]}getFieldMask(){return null}}/**
 * @license
 * Copyright 2022 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */class Si{constructor(e,t){this.position=e,this.inclusive=t}}function ig(r,e,t){let n=0;for(let s=0;s<r.position.length;s++){const i=e[s],o=r.position[s];if(i.field.isKeyField()?n=W.comparator(W.fromName(o.referenceValue),t.key):n=Rt(o,t.data.field(i.field)),i.dir==="desc"&&(n*=-1),n!==0)break}return n}function og(r,e){if(r===null)return e===null;if(e===null||r.inclusive!==e.inclusive||r.position.length!==e.position.length)return!1;for(let t=0;t<r.position.length;t++)if(!cn(r.position[t],e.position[t]))return!1;return!0}/**
 * @license
 * Copyright 2022 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */class __{}class Ee extends __{constructor(e,t,n){super(),this.field=e,this.op=t,this.value=n}static create(e,t,n){return e.isKeyField()?t==="in"||t==="not-in"?this.createKeyFieldInFilter(e,t,n):new Db(e,t,n):t==="array-contains"?new Rb(e,n):t==="in"?new A_(e,n):t==="not-in"?new bb(e,n):t==="array-contains-any"?new vb(e,n):new Ee(e,t,n)}static createKeyFieldInFilter(e,t,n){return t==="in"?new Tb(e,n):new Ab(e,n)}matches(e){const t=e.data.field(this.field);return this.op==="!="?t!==null&&t.nullValue===void 0&&this.matchesComparison(Rt(t,this.value)):t!==null&&Ze(this.value)===Ze(t)&&this.matchesComparison(Rt(t,this.value))}matchesComparison(e){switch(this.op){case"<":return e<0;case"<=":return e<=0;case"==":return e===0;case"!=":return e!==0;case">":return e>0;case">=":return e>=0;default:return Z(47266,{operator:this.op})}}isInequality(){return["<","<=",">",">=","!=","not-in"].indexOf(this.op)>=0}getFlattenedFilters(){return[this]}getFilters(){return[this]}}class be extends __{constructor(e,t){super(),this.filters=e,this.op=t,this.Ce=null}static create(e,t){return new be(e,t)}matches(e){return Ni(this)?this.filters.find((t=>!t.matches(e)))===void 0:this.filters.find((t=>t.matches(e)))!==void 0}getFlattenedFilters(){return this.Ce!==null||(this.Ce=this.filters.reduce(((e,t)=>e.concat(t.getFlattenedFilters())),[])),this.Ce}getFilters(){return Object.assign([],this.filters)}}function Ni(r){return r.op==="and"}function QB(r){return r.op==="or"}function ed(r){return I_(r)&&Ni(r)}function I_(r){for(const e of r.filters)if(e instanceof be)return!1;return!0}function YB(r){if(r instanceof Ee)return r.field.canonicalString()+r.op.toString()+Ti(r.value);if(ed(r))return r.filters.map((e=>YB(e))).join(",");{const e=r.filters.map((t=>YB(t))).join(",");return`${r.op}(${e})`}}function w_(r,e){return r instanceof Ee?(function(n,s){return s instanceof Ee&&n.op===s.op&&n.field.isEqual(s.field)&&cn(n.value,s.value)})(r,e):r instanceof be?(function(n,s){return s instanceof be&&n.op===s.op&&n.filters.length===s.filters.length?n.filters.reduce(((i,o,a)=>i&&w_(o,s.filters[a])),!0):!1})(r,e):void Z(19439)}function y_(r,e){const t=r.filters.concat(e);return be.create(t,r.op)}function D_(r){return r instanceof Ee?(function(t){return`${t.field.canonicalString()} ${t.op} ${Ti(t.value)}`})(r):r instanceof be?(function(t){return t.op.toString()+" {"+t.getFilters().map(D_).join(" ,")+"}"})(r):"Filter"}class Db extends Ee{constructor(e,t,n){super(e,t,n),this.key=W.fromName(n.referenceValue)}matches(e){const t=W.comparator(e.key,this.key);return this.matchesComparison(t)}}class Tb extends Ee{constructor(e,t){super(e,"in",t),this.keys=T_("in",t)}matches(e){return this.keys.some((t=>t.isEqual(e.key)))}}class Ab extends Ee{constructor(e,t){super(e,"not-in",t),this.keys=T_("not-in",t)}matches(e){return!this.keys.some((t=>t.isEqual(e.key)))}}function T_(r,e){var t;return(((t=e.arrayValue)==null?void 0:t.values)||[]).map((n=>W.fromName(n.referenceValue)))}class Rb extends Ee{constructor(e,t){super(e,"array-contains",t)}matches(e){const t=e.data.field(this.field);return Mr(t)&&Ba(t.arrayValue,this.value)}}class A_ extends Ee{constructor(e,t){super(e,"in",t)}matches(e){const t=e.data.field(this.field);return t!==null&&Ba(this.value.arrayValue,t)}}class bb extends Ee{constructor(e,t){super(e,"not-in",t)}matches(e){if(Ba(this.value.arrayValue,{nullValue:"NULL_VALUE"}))return!1;const t=e.data.field(this.field);return t!==null&&t.nullValue===void 0&&!Ba(this.value.arrayValue,t)}}class vb extends Ee{constructor(e,t){super(e,"array-contains-any",t)}matches(e){const t=e.data.field(this.field);return!(!Mr(t)||!t.arrayValue.values)&&t.arrayValue.values.some((n=>Ba(this.value.arrayValue,n)))}}/**
 * @license
 * Copyright 2022 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */class Bu{constructor(e,t="asc"){this.field=e,this.dir=t}}function Pb(r,e){return r.dir===e.dir&&r.field.isEqual(e.field)}/**
 * @license
 * Copyright 2017 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */class ne{static fromTimestamp(e){return new ne(e)}static min(){return new ne(new ye(0,0))}static max(){return new ne(new ye(253402300799,999999999))}constructor(e){this.timestamp=e}compareTo(e){return this.timestamp._compareTo(e.timestamp)}isEqual(e){return this.timestamp.isEqual(e.timestamp)}toMicroseconds(){return 1e6*this.timestamp.seconds+this.timestamp.nanoseconds/1e3}toString(){return"SnapshotVersion("+this.timestamp.toString()+")"}toTimestamp(){return this.timestamp}}/**
 * @license
 * Copyright 2017 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */class Ve{constructor(e,t,n,s,i,o,a){this.key=e,this.documentType=t,this.version=n,this.readTime=s,this.createTime=i,this.data=o,this.documentState=a}static newInvalidDocument(e){return new Ve(e,0,ne.min(),ne.min(),ne.min(),ft.empty(),0)}static newFoundDocument(e,t,n,s){return new Ve(e,1,t,ne.min(),n,s,0)}static newNoDocument(e,t){return new Ve(e,2,t,ne.min(),ne.min(),ft.empty(),0)}static newUnknownDocument(e,t){return new Ve(e,3,t,ne.min(),ne.min(),ft.empty(),2)}convertToFoundDocument(e,t){return!this.createTime.isEqual(ne.min())||this.documentType!==2&&this.documentType!==0||(this.createTime=e),this.version=e,this.documentType=1,this.data=t,this.documentState=0,this}convertToNoDocument(e){return this.version=e,this.documentType=2,this.data=ft.empty(),this.documentState=0,this}convertToUnknownDocument(e){return this.version=e,this.documentType=3,this.data=ft.empty(),this.documentState=2,this}setHasCommittedMutations(){return this.documentState=2,this}setHasLocalMutations(){return this.documentState=1,this.version=ne.min(),this}setReadTime(e){return this.readTime=e,this}get hasLocalMutations(){return this.documentState===1}get hasCommittedMutations(){return this.documentState===2}get hasPendingWrites(){return this.hasLocalMutations||this.hasCommittedMutations}isValidDocument(){return this.documentType!==0}isFoundDocument(){return this.documentType===1}isNoDocument(){return this.documentType===2}isUnknownDocument(){return this.documentType===3}isEqual(e){return e instanceof Ve&&this.key.isEqual(e.key)&&this.version.isEqual(e.version)&&this.documentType===e.documentType&&this.documentState===e.documentState&&this.data.isEqual(e.data)}mutableCopy(){return new Ve(this.key,this.documentType,this.version,this.readTime,this.createTime,this.data.clone(),this.documentState)}toString(){return`Document(${this.key}, ${this.version}, ${JSON.stringify(this.data.value)}, {createTime: ${this.createTime}}), {documentType: ${this.documentType}}), {documentState: ${this.documentState}})`}}/**
 * @license
 * Copyright 2021 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */const Oi=-1;class hu{constructor(e,t,n,s){this.indexId=e,this.collectionGroup=t,this.fields=n,this.indexState=s}}function XB(r){return r.fields.find((e=>e.kind===2))}function Bs(r){return r.fields.filter((e=>e.kind!==2))}hu.UNKNOWN_ID=-1;class Wc{constructor(e,t){this.fieldPath=e,this.kind=t}}class pa{constructor(e,t){this.sequenceNumber=e,this.offset=t}static empty(){return new pa(0,$t.min())}}function R_(r,e){const t=r.toTimestamp().seconds,n=r.toTimestamp().nanoseconds+1,s=ne.fromTimestamp(n===1e9?new ye(t+1,0):new ye(t,n));return new $t(s,W.empty(),e)}function b_(r){return new $t(r.readTime,r.key,Oi)}class $t{constructor(e,t,n){this.readTime=e,this.documentKey=t,this.largestBatchId=n}static min(){return new $t(ne.min(),W.empty(),Oi)}static max(){return new $t(ne.max(),W.empty(),Oi)}}function td(r,e){let t=r.readTime.compareTo(e.readTime);return t!==0?t:(t=W.comparator(r.documentKey,e.documentKey),t!==0?t:le(r.largestBatchId,e.largestBatchId))}/**
 * @license
 * Copyright 2019 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */class Sb{constructor(e,t=null,n=[],s=[],i=null,o=null,a=null){this.path=e,this.collectionGroup=t,this.orderBy=n,this.filters=s,this.limit=i,this.startAt=o,this.endAt=a,this.Fe=null}}function ZB(r,e=null,t=[],n=[],s=null,i=null,o=null){return new Sb(r,e,t,n,s,i,o)}function du(r){const e=te(r);if(e.Fe===null){let t=e.path.canonicalString();e.collectionGroup!==null&&(t+="|cg:"+e.collectionGroup),t+="|f:",t+=e.filters.map((n=>YB(n))).join(","),t+="|ob:",t+=e.orderBy.map((n=>(function(i){return i.field.canonicalString()+i.dir})(n))).join(","),La(e.limit)||(t+="|l:",t+=e.limit),e.startAt&&(t+="|lb:",t+=e.startAt.inclusive?"b:":"a:",t+=e.startAt.position.map((n=>Ti(n))).join(",")),e.endAt&&(t+="|ub:",t+=e.endAt.inclusive?"a:":"b:",t+=e.endAt.position.map((n=>Ti(n))).join(",")),e.Fe=t}return e.Fe}function nd(r,e){if(r.limit!==e.limit||r.orderBy.length!==e.orderBy.length)return!1;for(let t=0;t<r.orderBy.length;t++)if(!Pb(r.orderBy[t],e.orderBy[t]))return!1;if(r.filters.length!==e.filters.length)return!1;for(let t=0;t<r.filters.length;t++)if(!w_(r.filters[t],e.filters[t]))return!1;return r.collectionGroup===e.collectionGroup&&!!r.path.isEqual(e.path)&&!!og(r.startAt,e.startAt)&&og(r.endAt,e.endAt)}function Gn(r){return!!r.isCorePipeline}function rd(r){return!!r.path&&W.isDocumentKey(r.path)&&r.collectionGroup===null&&r.filters.length===0}function fu(r,e){return r.filters.filter((t=>t instanceof Ee&&t.field.isEqual(e)))}function ag(r,e,t){let n=rr,s=!0;for(const i of fu(r,e)){let o=rr,a=!0;switch(i.op){case"<":case"<=":o=pb(i.value);break;case"==":case"in":case">=":o=i.value;break;case">":o=i.value,a=!1;break;case"!=":case"not-in":o=$h}Zp({value:n,inclusive:s},{value:o,inclusive:a})<0&&(n=o,s=a)}if(t!==null){for(let i=0;i<r.orderBy.length;++i)if(r.orderBy[i].field.isEqual(e)){const o=t.position[i];Zp({value:n,inclusive:s},{value:o,inclusive:t.inclusive})<0&&(n=o,s=t.inclusive);break}}return{value:n,inclusive:s}}function cg(r,e,t){let n=Es,s=!0;for(const i of fu(r,e)){let o=Es,a=!0;switch(i.op){case">=":case">":o=gb(i.value),a=!1;break;case"==":case"in":case"<=":o=i.value;break;case"<":o=i.value,a=!1;break;case"!=":case"not-in":o=Qh}eg({value:n,inclusive:s},{value:o,inclusive:a})>0&&(n=o,s=a)}if(t!==null){for(let i=0;i<r.orderBy.length;++i)if(r.orderBy[i].field.isEqual(e)){const o=t.position[i];eg({value:n,inclusive:s},{value:o,inclusive:t.inclusive})>0&&(n=o,s=t.inclusive);break}}return{value:n,inclusive:s}}/**
 * @license
 * Copyright 2017 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */class Ua{constructor(e,t=null,n=[],s=[],i=null,o="F",a=null,c=null){this.path=e,this.collectionGroup=t,this.explicitOrderBy=n,this.filters=s,this.limit=i,this.limitType=o,this.startAt=a,this.endAt=c,this.Oe=null,this.Me=null,this.Ne=null,this.startAt,this.endAt}}function v_(r,e,t,n,s,i,o,a){return new Ua(r,e,t,n,s,i,o,a)}function Ga(r){return new Ua(r)}function ug(r){return r.filters.length===0&&r.limit===null&&r.startAt==null&&r.endAt==null&&(r.explicitOrderBy.length===0||r.explicitOrderBy.length===1&&r.explicitOrderBy[0].field.isKeyField())}function Nb(r){return W.isDocumentKey(r.path)&&r.collectionGroup===null&&r.filters.length===0}function P_(r){return r.collectionGroup!==null}function Ko(r){const e=te(r);if(e.Oe===null){e.Oe=[];const t=new Set;for(const i of e.explicitOrderBy)e.Oe.push(i),t.add(i.field.canonicalString());const n=e.explicitOrderBy.length>0?e.explicitOrderBy[e.explicitOrderBy.length-1].dir:"asc";(function(o){let a=new Re(rt.comparator);return o.filters.forEach((c=>{c.getFlattenedFilters().forEach((l=>{l.isInequality()&&(a=a.add(l.field))}))})),a})(e).forEach((i=>{t.has(i.canonicalString())||i.isKeyField()||e.Oe.push(new Bu(i,n))})),t.has(rt.keyField().canonicalString())||e.Oe.push(new Bu(rt.keyField(),n))}return e.Oe}function Wt(r){const e=te(r);return e.Me||(e.Me=Ob(e,Ko(r))),e.Me}function Ob(r,e){if(r.limitType==="F")return ZB(r.path,r.collectionGroup,e,r.filters,r.limit,r.startAt,r.endAt);{e=e.map((s=>{const i=s.dir==="desc"?"asc":"desc";return new Bu(s.field,i)}));const t=r.endAt?new Si(r.endAt.position,r.endAt.inclusive):null,n=r.startAt?new Si(r.startAt.position,r.startAt.inclusive):null;return ZB(r.path,r.collectionGroup,e,r.filters,r.limit,t,n)}}function eh(r,e){const t=r.filters.concat([e]);return new Ua(r.path,r.collectionGroup,r.explicitOrderBy.slice(),t,r.limit,r.limitType,r.startAt,r.endAt)}function th(r,e,t){return new Ua(r.path,r.collectionGroup,r.explicitOrderBy.slice(),r.filters.slice(),e,t,r.startAt,r.endAt)}function kb(r,e){return nd(Wt(r),Wt(e))&&r.limitType===e.limitType}function Jo(r){return`Query(target=${(function(t){let n=t.path.canonicalString();return t.collectionGroup!==null&&(n+=" collectionGroup="+t.collectionGroup),t.filters.length>0&&(n+=`, filters: [${t.filters.map((s=>D_(s))).join(", ")}]`),La(t.limit)||(n+=", limit: "+t.limit),t.orderBy.length>0&&(n+=`, orderBy: [${t.orderBy.map((s=>(function(o){return`${o.field.canonicalString()} (${o.dir})`})(s))).join(", ")}]`),t.startAt&&(n+=", startAt: ",n+=t.startAt.inclusive?"b:":"a:",n+=t.startAt.position.map((s=>Ti(s))).join(",")),t.endAt&&(n+=", endAt: ",n+=t.endAt.inclusive?"a:":"b:",n+=t.endAt.position.map((s=>Ti(s))).join(",")),`Target(${n})`})(Wt(r))}; limitType=${r.limitType})`}function sl(r,e){return e.isFoundDocument()&&(function(n,s){const i=s.key.path;return n.collectionGroup!==null?s.key.hasCollectionId(n.collectionGroup)&&n.path.isPrefixOf(i):W.isDocumentKey(n.path)?n.path.isEqual(i):n.path.isImmediateParentOf(i)})(r,e)&&(function(n,s){for(const i of Ko(n))if(!i.field.isKeyField()&&s.data.field(i.field)===null)return!1;return!0})(r,e)&&(function(n,s){for(const i of n.filters)if(!i.matches(s))return!1;return!0})(r,e)&&(function(n,s){return!(n.startAt&&!(function(o,a,c){const l=ig(o,a,c);return o.inclusive?l<=0:l<0})(n.startAt,Ko(n),s)||n.endAt&&!(function(o,a,c){const l=ig(o,a,c);return o.inclusive?l>=0:l>0})(n.endAt,Ko(n),s))})(r,e)}function sd(r){return(e,t)=>{let n=!1;for(const s of Ko(r)){const i=xb(s,e,t);if(i!==0)return i;n=n||s.field.isKeyField()}return 0}}function xb(r,e,t){const n=r.field.isKeyField()?W.comparator(e.key,t.key):(function(i,o,a){const c=o.data.field(i),l=a.data.field(i);return c!==null&&l!==null?Rt(c,l):Z(42886)})(r.field,e,t);switch(r.dir){case"asc":return n;case"desc":return-1*n;default:return Z(19790,{direction:r.dir})}}/**
 * @license
 * Copyright 2017 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */class Fb{constructor(e,t){this.count=e,this.unchangedNames=t}}/**
 * @license
 * Copyright 2017 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */var $e,Ie;function S_(r){switch(r){case F.OK:return Z(64938);case F.CANCELLED:case F.UNKNOWN:case F.DEADLINE_EXCEEDED:case F.RESOURCE_EXHAUSTED:case F.INTERNAL:case F.UNAVAILABLE:case F.UNAUTHENTICATED:return!1;case F.INVALID_ARGUMENT:case F.NOT_FOUND:case F.ALREADY_EXISTS:case F.PERMISSION_DENIED:case F.FAILED_PRECONDITION:case F.ABORTED:case F.OUT_OF_RANGE:case F.UNIMPLEMENTED:case F.DATA_LOSS:return!0;default:return Z(15467,{code:r})}}function N_(r){if(r===void 0)return ze("GRPC error has no .code"),F.UNKNOWN;switch(r){case $e.OK:return F.OK;case $e.CANCELLED:return F.CANCELLED;case $e.UNKNOWN:return F.UNKNOWN;case $e.DEADLINE_EXCEEDED:return F.DEADLINE_EXCEEDED;case $e.RESOURCE_EXHAUSTED:return F.RESOURCE_EXHAUSTED;case $e.INTERNAL:return F.INTERNAL;case $e.UNAVAILABLE:return F.UNAVAILABLE;case $e.UNAUTHENTICATED:return F.UNAUTHENTICATED;case $e.INVALID_ARGUMENT:return F.INVALID_ARGUMENT;case $e.NOT_FOUND:return F.NOT_FOUND;case $e.ALREADY_EXISTS:return F.ALREADY_EXISTS;case $e.PERMISSION_DENIED:return F.PERMISSION_DENIED;case $e.FAILED_PRECONDITION:return F.FAILED_PRECONDITION;case $e.ABORTED:return F.ABORTED;case $e.OUT_OF_RANGE:return F.OUT_OF_RANGE;case $e.UNIMPLEMENTED:return F.UNIMPLEMENTED;case $e.DATA_LOSS:return F.DATA_LOSS;default:return Z(39323,{code:r})}}(Ie=$e||($e={}))[Ie.OK=0]="OK",Ie[Ie.CANCELLED=1]="CANCELLED",Ie[Ie.UNKNOWN=2]="UNKNOWN",Ie[Ie.INVALID_ARGUMENT=3]="INVALID_ARGUMENT",Ie[Ie.DEADLINE_EXCEEDED=4]="DEADLINE_EXCEEDED",Ie[Ie.NOT_FOUND=5]="NOT_FOUND",Ie[Ie.ALREADY_EXISTS=6]="ALREADY_EXISTS",Ie[Ie.PERMISSION_DENIED=7]="PERMISSION_DENIED",Ie[Ie.UNAUTHENTICATED=16]="UNAUTHENTICATED",Ie[Ie.RESOURCE_EXHAUSTED=8]="RESOURCE_EXHAUSTED",Ie[Ie.FAILED_PRECONDITION=9]="FAILED_PRECONDITION",Ie[Ie.ABORTED=10]="ABORTED",Ie[Ie.OUT_OF_RANGE=11]="OUT_OF_RANGE",Ie[Ie.UNIMPLEMENTED=12]="UNIMPLEMENTED",Ie[Ie.INTERNAL=13]="INTERNAL",Ie[Ie.UNAVAILABLE=14]="UNAVAILABLE",Ie[Ie.DATA_LOSS=15]="DATA_LOSS";/**
 * @license
 * Copyright 2017 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */class ur{constructor(e,t){this.mapKeyFn=e,this.equalsFn=t,this.inner={},this.innerSize=0}get(e){const t=this.mapKeyFn(e),n=this.inner[t];if(n!==void 0){for(const[s,i]of n)if(this.equalsFn(s,e))return i}}has(e){return this.get(e)!==void 0}set(e,t){const n=this.mapKeyFn(e),s=this.inner[n];if(s===void 0)return this.inner[n]=[[e,t]],void this.innerSize++;for(let i=0;i<s.length;i++)if(this.equalsFn(s[i][0],e))return void(s[i]=[e,t]);s.push([e,t]),this.innerSize++}delete(e){const t=this.mapKeyFn(e),n=this.inner[t];if(n===void 0)return!1;for(let s=0;s<n.length;s++)if(this.equalsFn(n[s][0],e))return n.length===1?delete this.inner[t]:n.splice(s,1),this.innerSize--,!0;return!1}forEach(e){$r(this.inner,((t,n)=>{for(const[s,i]of n)e(s,i)}))}isEmpty(){return zE(this.inner)}size(){return this.innerSize}}/**
 * @license
 * Copyright 2017 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */const Lb=new Ne(W.comparator);function nt(){return Lb}const O_=new Ne(W.comparator);function ds(...r){let e=O_;for(const t of r)e=e.insert(t.key,t);return e}function k_(r){let e=O_;return r.forEach(((t,n)=>e=e.insert(t,n.overlayedDocument))),e}function sn(){return zo()}function x_(){return zo()}function zo(){return new ur((r=>r.toString()),((r,e)=>r.isEqual(e)))}const Vb=new Ne(W.comparator),Mb=new Re(W.comparator);function de(...r){let e=Mb;for(const t of r)e=e.add(t);return e}const Ub=new Re(le);function id(){return Ub}/**
 * @license
 * Copyright 2023 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */function Gb(){return new TextEncoder}/**
 * @license
 * Copyright 2022 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */const Hb=new Pr([4294967295,4294967295],0);function lg(r){const e=Gb().encode(r),t=new SE;return t.update(e),new Uint8Array(t.digest())}function Bg(r){const e=new DataView(r.buffer),t=e.getUint32(0,!0),n=e.getUint32(4,!0),s=e.getUint32(8,!0),i=e.getUint32(12,!0);return[new Pr([t,n],0),new Pr([s,i],0)]}class od{constructor(e,t,n){if(this.bitmap=e,this.padding=t,this.hashCount=n,t<0||t>=8)throw new Fo(`Invalid padding: ${t}`);if(n<0)throw new Fo(`Invalid hash count: ${n}`);if(e.length>0&&this.hashCount===0)throw new Fo(`Invalid hash count: ${n}`);if(e.length===0&&t!==0)throw new Fo(`Invalid padding when bitmap length is 0: ${t}`);this.Be=8*e.length-t,this.Le=Pr.fromNumber(this.Be)}$e(e,t,n){let s=e.add(t.multiply(Pr.fromNumber(n)));return s.compare(Hb)===1&&(s=new Pr([s.getBits(0),s.getBits(1)],0)),s.modulo(this.Le).toNumber()}Ue(e){return!!(this.bitmap[Math.floor(e/8)]&1<<e%8)}mightContain(e){if(this.Be===0)return!1;const t=lg(e),[n,s]=Bg(t);for(let i=0;i<this.hashCount;i++){const o=this.$e(n,s,i);if(!this.Ue(o))return!1}return!0}static create(e,t,n){const s=e%8==0?0:8-e%8,i=new Uint8Array(Math.ceil(e/8)),o=new od(i,s,t);return n.forEach((a=>o.insert(a))),o}insert(e){if(this.Be===0)return;const t=lg(e),[n,s]=Bg(t);for(let i=0;i<this.hashCount;i++){const o=this.$e(n,s,i);this.ke(o)}}ke(e){const t=Math.floor(e/8),n=e%8;this.bitmap[t]|=1<<n}}class Fo extends Error{constructor(){super(...arguments),this.name="BloomFilterError"}}/**
 * @license
 * Copyright 2017 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */class Xi{constructor(e,t,n,s,i,o){this.snapshotVersion=e,this.targetChanges=t,this.targetMismatches=n,this.documentUpdates=s,this.augmentedDocumentUpdates=i,this.resolvedLimboDocuments=o}static createSynthesizedRemoteEventForCurrentChange(e,t,n){const s=new Map;return s.set(e,Ha.createSynthesizedTargetChangeForCurrentChange(e,t,n)),new Xi(ne.min(),s,new Ne(le),nt(),nt(),de())}}class Ha{constructor(e,t,n,s,i){this.resumeToken=e,this.current=t,this.addedDocuments=n,this.modifiedDocuments=s,this.removedDocuments=i}static createSynthesizedTargetChangeForCurrentChange(e,t,n){return new Ha(n,t,de(),de(),de())}}/**
 * @license
 * Copyright 2017 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */class $c{constructor(e,t,n,s){this.Qe=e,this.removedTargetIds=t,this.key=n,this.qe=s}}class F_{constructor(e,t){this.targetId=e,this.Ke=t}}class L_{constructor(e,t,n=ve.EMPTY_BYTE_STRING,s=null){this.state=e,this.targetIds=t,this.resumeToken=n,this.cause=s}}class hg{constructor(e){this.targetId=e,this.We=0,this.Ge=dg(),this.je=ve.EMPTY_BYTE_STRING,this.ze=!1,this.He=!0}get current(){return this.ze}get resumeToken(){return this.je}get Je(){return this.We!==0}get Ye(){return this.He}Ze(e){e.approximateByteSize()>0&&(this.He=!0,this.je=e)}Xe(){let e=de(),t=de(),n=de();return this.Ge.forEach(((s,i)=>{switch(i){case 0:e=e.add(s);break;case 2:t=t.add(s);break;case 1:n=n.add(s);break;default:Z(38017,{changeType:i})}})),new Ha(this.je,this.ze,e,t,n)}et(){this.He=!1,this.Ge=dg()}tt(e,t){this.He=!0,this.Ge=this.Ge.insert(e,t)}nt(e){this.He=!0,this.Ge=this.Ge.remove(e)}rt(){this.We+=1}it(){this.We-=1,K(this.We>=0,3241,{We:this.We,targetId:this.targetId})}st(){this.He=!0,this.ze=!0}}const Do="WatchChangeAggregator";class jb{constructor(e){this._t=e,this.ot=new Map,this.ut=nt(),this.ct=Ac(),this.lt=nt(),this.Et=Ac(),this.ht=new Ne(le)}Tt(e){for(const t of e.Qe)e.qe&&e.qe.isFoundDocument()?this.Pt(t,e.qe):this.It(t,e.key,e.qe);for(const t of e.removedTargetIds)this.It(t,e.key,e.qe)}Rt(e){this.forEachTarget(e,(t=>{const n=this.ot.get(t);if(n)switch(e.state){case 0:this.At(t)&&n.Ze(e.resumeToken);break;case 1:n.it(),n.Je||n.et(),n.Ze(e.resumeToken);break;case 2:n.it(),n.Je||this.removeTarget(t);break;case 3:this.At(t)&&(n.st(),n.Ze(e.resumeToken));break;case 4:this.At(t)&&(this.Vt(t),n.Ze(e.resumeToken));break;default:Z(56790,{state:e.state})}else U(Do,`handleTargetChange received targetChange for untracked target ID (${t}) with state (${e.state})`)}))}forEachTarget(e,t){e.targetIds.length>0?e.targetIds.forEach(t):this.ot.forEach(((n,s)=>{this.At(s)&&t(s)}))}dt(e){var t;return Gn(e)?e.getPipelineSourceType()==="documents"&&((t=e.getPipelineDocuments())==null?void 0:t.length)===1:rd(e)}ft(e){const t=e.targetId,n=e.Ke.count,s=this.gt(t);if(s){const i=s.target;if(this.dt(i))if(n===0){const o=new W(Gn(i)?pe.fromString(i.getPipelineDocuments()[0]):i.path);this.It(t,o,Ve.newNoDocument(o,ne.min()))}else K(n===1,20013,"Single document existence filter with count: "+n);else{const o=this.yt(t);if(o!==n){const a=this.wt(e),c=a?this.bt(a,e,o):1;if(c!==0){this.Vt(t);const l=c===2?"TargetPurposeExistenceFilterMismatchBloom":"TargetPurposeExistenceFilterMismatch";this.ht=this.ht.insert(t,l)}}}}}wt(e){const t=e.Ke.unchangedNames;if(!t||!t.bits)return null;const{bits:{bitmap:n="",padding:s=0},hashCount:i=0}=t;let o,a;try{o=Cn(n).toUint8Array()}catch(c){if(c instanceof $E)return an("Decoding the base64 bloom filter in existence filter failed ("+c.message+"); ignoring the bloom filter and falling back to full re-query."),null;throw c}try{a=new od(o,s,i)}catch(c){return an(c instanceof Fo?"BloomFilter error: ":"Applying bloom filter failed: ",c),null}return a.Be===0?null:a}bt(e,t,n){return t.Ke.count===n-this.vt(e,t.targetId)?0:2}vt(e,t){const n=this._t.getRemoteKeysForTarget(t);let s=0;return n.forEach((i=>{const o=this._t.xt(),a=`projects/${o.projectId}/databases/${o.database}/documents/${i.path.canonicalString()}`;e.mightContain(a)||(this.It(t,i,null),s++)})),s}Dt(e){const t=new Map;this.ot.forEach(((i,o)=>{const a=this.gt(o);if(a){if(i.current&&this.dt(a.target)){const c=Gn(a.target)?pe.fromString(a.target.getPipelineDocuments()[0]):a.target.path,l=new W(c);this.Ct(l).has(o)||this.Ft(o,l)||this.It(o,l,Ve.newNoDocument(l,e))}i.Ye&&(t.set(o,i.Xe()),i.et())}}));let n=de();this.Et.forEach(((i,o)=>{let a=!0;o.forEachWhile((c=>{const l=this.gt(c);return!l||l.purpose==="TargetPurposeLimboResolution"||(a=!1,!1)})),a&&(n=n.add(i))})),this.ut.forEach(((i,o)=>o.setReadTime(e))),this.lt.forEach(((i,o)=>o.setReadTime(e)));const s=new Xi(e,t,this.ht,this.ut,this.lt,n);return this.ut=nt(),this.ct=Ac(),this.lt=nt(),this.Et=Ac(),this.ht=new Ne(le),s}Pt(e,t){const n=this.ot.get(e);if(!n||!this.At(e))return void U(Do,`addDocumentToTarget received document for unknown inactive target (${e})`);const s=this.Ft(e,t.key)?2:0;n.tt(t.key,s),Gn(this.gt(e).target)&&this.gt(e).target.getPipelineFlavor()!=="exact"?this.lt=this.lt.insert(t.key,t):this.ut=this.ut.insert(t.key,t),this.ct=this.ct.insert(t.key,this.Ct(t.key).add(e)),this.Et=this.Et.insert(t.key,this.Ot(t.key).add(e))}It(e,t,n){const s=this.ot.get(e);s&&this.At(e)?(this.Ft(e,t)?s.tt(t,1):s.nt(t),this.Et=this.Et.insert(t,this.Ot(t).delete(e)),this.Et=this.Et.insert(t,this.Ot(t).add(e)),n&&(Gn(this.gt(e).target)&&this.gt(e).target.getPipelineFlavor()!=="exact"?this.lt=this.lt.insert(t,n):this.ut=this.ut.insert(t,n))):U(Do,`removeDocumentFromTarget received document for unknown or inactive target (${e})`)}removeTarget(e){this.ot.delete(e)}yt(e){const t=this.ot.get(e);if(!t)return 0;const n=t.Xe();return this._t.getRemoteKeysForTarget(e).size+n.addedDocuments.size-n.removedDocuments.size}rt(e){let t=this.ot.get(e);t||(U(Do,`recordPendingTargetRequest set up tracking for target ID ${e}`),t=new hg(e),this.ot.set(e,t)),t.rt()}Ot(e){let t=this.Et.get(e);return t||(t=new Re(le),this.Et=this.Et.insert(e,t)),t}Ct(e){let t=this.ct.get(e);return t||(t=new Re(le),this.ct=this.ct.insert(e,t)),t}At(e){const t=this.gt(e)!==null;return t||U(Do,"Detected inactive target",e),t}gt(e){const t=this.ot.get(e);return t===void 0||t.Je?null:this._t.Mt(e)}Vt(e){this.ot.set(e,new hg(e)),this._t.getRemoteKeysForTarget(e).forEach((t=>{this.It(e,t,null)}))}Ft(e,t){return this._t.getRemoteKeysForTarget(e).has(t)}}function Ac(){return new Ne(W.comparator)}function dg(){return new Ne(W.comparator)}const qb={asc:"ASCENDING",desc:"DESCENDING"},Kb={"<":"LESS_THAN","<=":"LESS_THAN_OR_EQUAL",">":"GREATER_THAN",">=":"GREATER_THAN_OR_EQUAL","==":"EQUAL","!=":"NOT_EQUAL","array-contains":"ARRAY_CONTAINS",in:"IN","not-in":"NOT_IN","array-contains-any":"ARRAY_CONTAINS_ANY"},Jb={and:"AND",or:"OR"};class zb{constructor(e,t){this.databaseId=e,this.useProto3Json=t}}function nh(r,e){return r.useProto3Json||La(e)?e:{value:e}}function vs(r,e){return r.useProto3Json?`${new Date(1e3*e.seconds).toISOString().replace(/\.\d*/,"").replace("Z","")}.${("000000000"+e.nanoseconds).slice(-9)}Z`:{seconds:""+e.seconds,nanos:e.nanoseconds}}function ad(r){const e=tr(r);return new ye(e.seconds,e.nanos)}function rh(r,e){return r.useProto3Json?e.toBase64():e.toUint8Array()}function Qc(r,e){return vs(r,e.toTimestamp())}function gt(r){return K(!!r,49232),ne.fromTimestamp(ad(r))}function cd(r,e){return sh(r,e).canonicalString()}function sh(r,e){const t=(function(s){return new pe(["projects",s.projectId,"databases",s.database])})(r).child("documents");return e===void 0?t:t.child(e)}function V_(r){const e=pe.fromString(r);return K(W_(e),10190,{key:e.toString()}),e}function ki(r,e){return cd(r.databaseId,e.path)}function $n(r,e){const t=V_(e);if(t.get(1)!==r.databaseId.projectId)throw new H(F.INVALID_ARGUMENT,"Tried to deserialize key from different project: "+t.get(1)+" vs "+r.databaseId.projectId);if(t.get(3)!==r.databaseId.database)throw new H(F.INVALID_ARGUMENT,"Tried to deserialize key from different database: "+t.get(3)+" vs "+r.databaseId.database);return new W(G_(t))}function M_(r,e){return cd(r.databaseId,e)}function U_(r){const e=V_(r);return e.length===4?pe.emptyPath():G_(e)}function ih(r){return new pe(["projects",r.databaseId.projectId,"databases",r.databaseId.database]).canonicalString()}function G_(r){return K(r.length>4&&r.get(4)==="documents",29091,{key:r.toString()}),r.popFirst(5)}function fg(r,e,t){return{name:ki(r,e),fields:t.value.mapValue.fields}}function Wb(r,e,t){const n=$n(r,e.name),s=gt(e.updateTime),i=e.createTime?gt(e.createTime):ne.min(),o=new ft({mapValue:{fields:e.fields}}),a=Ve.newFoundDocument(n,s,i,o);return t&&a.setHasCommittedMutations(),t?a.setHasCommittedMutations():a}function $b(r,e){return"found"in e?(function(n,s){K(!!s.found,43571),s.found.name,s.found.updateTime;const i=$n(n,s.found.name),o=gt(s.found.updateTime),a=s.found.createTime?gt(s.found.createTime):ne.min(),c=new ft({mapValue:{fields:s.found.fields}});return Ve.newFoundDocument(i,o,a,c)})(r,e):"missing"in e?(function(n,s){K(!!s.missing,3894),K(!!s.readTime,22933);const i=$n(n,s.missing),o=gt(s.readTime);return Ve.newNoDocument(i,o)})(r,e):Z(7234,{result:e})}function Qb(r,e){let t;if("targetChange"in e){e.targetChange;const n=(function(l){return l==="NO_CHANGE"?0:l==="ADD"?1:l==="REMOVE"?2:l==="CURRENT"?3:l==="RESET"?4:Z(39313,{state:l})})(e.targetChange.targetChangeType||"NO_CHANGE"),s=e.targetChange.targetIds||[],i=(function(l,B){return l.useProto3Json?(K(B===void 0||typeof B=="string",58123),ve.fromBase64String(B||"")):(K(B===void 0||B instanceof Buffer||B instanceof Uint8Array,16193),ve.fromUint8Array(B||new Uint8Array))})(r,e.targetChange.resumeToken),o=e.targetChange.cause,a=o&&(function(l){const B=l.code===void 0?F.UNKNOWN:N_(l.code);return new H(B,l.message||"")})(o);t=new L_(n,s,i,a||null)}else if("documentChange"in e){e.documentChange;const n=e.documentChange;n.document,n.document.name,n.document.updateTime;const s=$n(r,n.document.name),i=gt(n.document.updateTime),o=n.document.createTime?gt(n.document.createTime):ne.min(),a=new ft({mapValue:{fields:n.document.fields}}),c=Ve.newFoundDocument(s,i,o,a),l=n.targetIds||[],B=n.removedTargetIds||[];t=new $c(l,B,c.key,c)}else if("documentDelete"in e){e.documentDelete;const n=e.documentDelete;n.document;const s=$n(r,n.document),i=n.readTime?gt(n.readTime):ne.min(),o=Ve.newNoDocument(s,i),a=n.removedTargetIds||[];t=new $c([],a,o.key,o)}else if("documentRemove"in e){e.documentRemove;const n=e.documentRemove;n.document;const s=$n(r,n.document),i=n.removedTargetIds||[];t=new $c([],i,s,null)}else{if(!("filter"in e))return Z(11601,{Nt:e});{e.filter;const n=e.filter;n.targetId;const{count:s=0,unchangedNames:i}=n,o=new Fb(s,i),a=n.targetId;t=new F_(a,o)}}return t}function ga(r,e){let t;if(e instanceof Qi)t={update:fg(r,e.key,e.value)};else if(e instanceof Yi)t={delete:ki(r,e.key)};else if(e instanceof cr)t={update:fg(r,e.key,e.data),updateMask:nv(e.fieldMask)};else{if(!(e instanceof Zh))return Z(16599,{Bt:e.type});t={verify:ki(r,e.key)}}return e.fieldTransforms.length>0&&(t.updateTransforms=e.fieldTransforms.map((n=>(function(i,o){const a=o.transform;if(a instanceof Ri)return{fieldPath:o.field.canonicalString(),setToServerValue:"REQUEST_TIME"};if(a instanceof bi)return{fieldPath:o.field.canonicalString(),appendMissingElements:{values:a.elements}};if(a instanceof vi)return{fieldPath:o.field.canonicalString(),removeAllFromArray:{values:a.elements}};if(a instanceof Pi)return{fieldPath:o.field.canonicalString(),increment:a.xe};if(a instanceof fa)return{fieldPath:o.field.canonicalString(),minimum:a.xe};if(a instanceof Ca)return{fieldPath:o.field.canonicalString(),maximum:a.xe};throw Z(20930,{transform:o.transform})})(0,n)))),e.precondition.isNone||(t.currentDocument=(function(s,i){return i.updateTime!==void 0?{updateTime:Qc(s,i.updateTime)}:i.exists!==void 0?{exists:i.exists}:Z(27497)})(r,e.precondition)),t}function oh(r,e){const t=e.currentDocument?(function(i){return i.updateTime!==void 0?Me.updateTime(gt(i.updateTime)):i.exists!==void 0?Me.exists(i.exists):Me.none()})(e.currentDocument):Me.none(),n=e.updateTransforms?e.updateTransforms.map((s=>(function(o,a){let c=null;if("setToServerValue"in a)K(a.setToServerValue==="REQUEST_TIME",16630,{proto:a}),c=new Ri;else if("appendMissingElements"in a){const B=a.appendMissingElements.values||[];c=new bi(B)}else if("removeAllFromArray"in a){const B=a.removeAllFromArray.values||[];c=new vi(B)}else"increment"in a?c=new Pi(o,a.increment):"minimum"in a?c=new fa(o,a.minimum):"maximum"in a?c=new Ca(o,a.maximum):Z(16584,{proto:a});const l=rt.fromServerFormat(a.fieldPath);return new g_(l,c)})(r,s))):[];if(e.update){e.update.name;const s=$n(r,e.update.name),i=new ft({mapValue:{fields:e.update.fields}});if(e.updateMask){const o=(function(c){const l=c.fieldPaths||[];return new Ft(l.map((B=>rt.fromServerFormat(B))))})(e.updateMask);return new cr(s,i,o,t,n)}return new Qi(s,i,t,n)}if(e.delete){const s=$n(r,e.delete);return new Yi(s,t)}if(e.verify){const s=$n(r,e.verify);return new Zh(s,t)}return Z(1463,{proto:e})}function Yb(r,e){return r&&r.length>0?(K(e!==void 0,14353),r.map((t=>(function(s,i){let o=s.updateTime?gt(s.updateTime):gt(i);return o.isEqual(ne.min())&&(o=gt(i)),new Ib(o,s.transformResults||[])})(t,e)))):[]}function H_(r,e){return{documents:[M_(r,e.path)]}}function j_(r,e){const t={structuredQuery:{}},n=e.path;let s;e.collectionGroup!==null?(s=n,t.structuredQuery.from=[{collectionId:e.collectionGroup,allDescendants:!0}]):(s=n.popLast(),t.structuredQuery.from=[{collectionId:n.lastSegment()}]),t.parent=M_(r,s);const i=(function(l){if(l.length!==0)return z_(be.create(l,"and"))})(e.filters);i&&(t.structuredQuery.where=i);const o=(function(l){if(l.length!==0)return l.map((B=>(function(C){return{field:ci(C.field),direction:Zb(C.dir)}})(B)))})(e.orderBy);o&&(t.structuredQuery.orderBy=o);const a=nh(r,e.limit);return a!==null&&(t.structuredQuery.limit=a),e.startAt&&(t.structuredQuery.startAt=(function(l){return{before:l.inclusive,values:l.position}})(e.startAt)),e.endAt&&(t.structuredQuery.endAt=(function(l){return{before:!l.inclusive,values:l.position}})(e.endAt)),{Lt:t,parent:s}}function q_(r){let e=U_(r.parent);const t=r.structuredQuery,n=t.from?t.from.length:0;let s=null;if(n>0){K(n===1,65062);const B=t.from[0];B.allDescendants?s=B.collectionId:e=e.child(B.collectionId)}let i=[];t.where&&(i=(function(d){const C=J_(d);return C instanceof be&&ed(C)?C.getFilters():[C]})(t.where));let o=[];t.orderBy&&(o=(function(d){return d.map((C=>(function(m){return new Bu(ui(m.field),(function(O){switch(O){case"ASCENDING":return"asc";case"DESCENDING":return"desc";default:return}})(m.direction))})(C)))})(t.orderBy));let a=null;t.limit&&(a=(function(d){let C;return C=typeof d=="object"?d.value:d,La(C)?null:C})(t.limit));let c=null;t.startAt&&(c=(function(d){const C=!!d.before,g=d.values||[];return new Si(g,C)})(t.startAt));let l=null;return t.endAt&&(l=(function(d){const C=!d.before,g=d.values||[];return new Si(g,C)})(t.endAt)),v_(e,s,o,i,a,"F",c,l)}function Xb(r,e){const t=(function(s){switch(s){case"TargetPurposeListen":return null;case"TargetPurposeExistenceFilterMismatch":return"existence-filter-mismatch";case"TargetPurposeExistenceFilterMismatchBloom":return"existence-filter-mismatch-bloom";case"TargetPurposeLimboResolution":return"limbo-document";default:return Z(28987,{purpose:s})}})(e.purpose);return t==null?null:{"goog-listen-tags":t}}function K_(r,e){return{structuredPipeline:{pipeline:{stages:e.stages.map((t=>t._toProto(r)))}}}}function J_(r){return r.unaryFilter!==void 0?(function(t){switch(t.unaryFilter.op){case"IS_NAN":const n=ui(t.unaryFilter.field);return Ee.create(n,"==",{doubleValue:NaN});case"IS_NULL":const s=ui(t.unaryFilter.field);return Ee.create(s,"==",{nullValue:"NULL_VALUE"});case"IS_NOT_NAN":const i=ui(t.unaryFilter.field);return Ee.create(i,"!=",{doubleValue:NaN});case"IS_NOT_NULL":const o=ui(t.unaryFilter.field);return Ee.create(o,"!=",{nullValue:"NULL_VALUE"});case"OPERATOR_UNSPECIFIED":return Z(61313);default:return Z(60726)}})(r):r.fieldFilter!==void 0?(function(t){return Ee.create(ui(t.fieldFilter.field),(function(s){switch(s){case"EQUAL":return"==";case"NOT_EQUAL":return"!=";case"GREATER_THAN":return">";case"GREATER_THAN_OR_EQUAL":return">=";case"LESS_THAN":return"<";case"LESS_THAN_OR_EQUAL":return"<=";case"ARRAY_CONTAINS":return"array-contains";case"IN":return"in";case"NOT_IN":return"not-in";case"ARRAY_CONTAINS_ANY":return"array-contains-any";case"OPERATOR_UNSPECIFIED":return Z(58110);default:return Z(50506)}})(t.fieldFilter.op),t.fieldFilter.value)})(r):r.compositeFilter!==void 0?(function(t){return be.create(t.compositeFilter.filters.map((n=>J_(n))),(function(s){switch(s){case"AND":return"and";case"OR":return"or";default:return Z(1026)}})(t.compositeFilter.op))})(r):Z(30097,{filter:r})}function Zb(r){return qb[r]}function ev(r){return Kb[r]}function tv(r){return Jb[r]}function ci(r){return{fieldPath:r.canonicalString()}}function ui(r){return rt.fromServerFormat(r.fieldPath)}function z_(r){return r instanceof Ee?(function(t){if(t.op==="=="){if(pt(t.value))return{unaryFilter:{field:ci(t.field),op:"IS_NAN"}};if(Jt(t.value))return{unaryFilter:{field:ci(t.field),op:"IS_NULL"}}}else if(t.op==="!="){if(pt(t.value))return{unaryFilter:{field:ci(t.field),op:"IS_NOT_NAN"}};if(Jt(t.value))return{unaryFilter:{field:ci(t.field),op:"IS_NOT_NULL"}}}return{fieldFilter:{field:ci(t.field),op:ev(t.op),value:t.value}}})(r):r instanceof be?(function(t){const n=t.getFilters().map((s=>z_(s)));return n.length===1?n[0]:{compositeFilter:{op:tv(t.op),filters:n}}})(r):Z(54877,{filter:r})}function nv(r){const e=[];return r.fields.forEach((t=>e.push(t.canonicalString()))),{fieldPaths:e}}function W_(r){return r.length>=4&&r.get(0)==="projects"&&r.get(2)==="databases"}function $_(r){return!!r&&typeof r._toProto=="function"&&r._protoValueType==="ProtoValue"}function ma(r,e){const t={fields:{}};return e.forEach(((n,s)=>{if(typeof s!="string")throw new Error(`Cannot encode map with non-string key: ${s}`);t.fields[s]=n._toProto(r)})),{mapValue:t}}function Cu(r){return{stringValue:r}}/**
 * @license
 * Copyright 2020 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */function il(r){return new zb(r,!0)}/**
 * @license
 * Copyright 2025 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */class ud{constructor(e){this.value=e}isEqual(e){return this.value===e.value}}/**
 * @license
 * Copyright 2025 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */class ld{constructor(e,t){if(this.seconds=e,this.increment=t,!Number.isInteger(e)||e<0||e>4294967295)throw new Error("BsonTimestamp 'seconds' must be in the range of a 32-bit unsigned integer (0-4294967295).");if(!Number.isInteger(t)||t<0||t>4294967295)throw new Error("BsonTimestamp 'increment' must be in the range of a 32-bit unsigned integer (0-4294967295).")}isEqual(e){return this.seconds===e.seconds&&this.increment===e.increment}}/**
 * @license
 * Copyright 2020 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */class xt{constructor(e,t=0){if(this.subtype=t,!Number.isInteger(t)||t<0||t>255)throw new H(F.INVALID_ARGUMENT,"The subtype for Bytes must be a value in the inclusive [0, 255] range.");this._byteString=e}static fromBase64String(e,t=0){try{return new xt(ve.fromBase64String(e),t)}catch(n){throw new H(F.INVALID_ARGUMENT,"Failed to construct data from Base64 string: "+n)}}static fromUint8Array(e,t=0){return new xt(ve.fromUint8Array(e),t)}toBase64(){return this._byteString.toBase64()}toUint8Array(){return this._byteString.toUint8Array()}get data(){return this.toUint8Array()}toString(){return"Bytes(base64: "+this.toBase64()+", subtype: "+this.subtype+")"}isEqual(e){return this.subtype===e.subtype&&this._byteString.isEqual(e._byteString)}toJSON(){const e={type:xt._jsonSchemaVersion,bytes:this.toBase64()};return this.subtype!==0&&(e.subtype=this.subtype),e}static fromJSON(e){if(xa(e,xt._jsonSchema)){const t=e.subtype??0;return xt.fromBase64String(e.bytes,t)}}}xt._jsonSchemaVersion="firestore/bytes/1.0",xt._jsonSchema={type:We("string",xt._jsonSchemaVersion),bytes:We("string"),subtype:{...We("number"),optional:!0}};/**
 * @license
 * Copyright 2025 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */class Bd{constructor(e){this.stringValue=e,this.value=se.fromString(e)}isEqual(e){return!(!this.value.oe()||!e.value.oe())||this.value.compareTo(e.value)===0}toJSON(){return{Ut:{stringValue:this.stringValue}}}}/**
 * @license
 * Copyright 2020 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */class Zi{constructor(...e){for(let t=0;t<e.length;++t)if(e[t].length===0)throw new H(F.INVALID_ARGUMENT,"Invalid field name at argument $(i + 1). Field names must not be empty.");this._internalPath=new rt(e)}isEqual(e){return this._internalPath.isEqual(e._internalPath)}}function rv(){return new Zi(Dn)}/**
 * @license
 * Copyright 2020 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */class ol{constructor(e){this._methodName=e}}/**
 * @license
 * Copyright 2017 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */class Sn{constructor(e,t){if(!isFinite(e)||e<-90||e>90)throw new H(F.INVALID_ARGUMENT,"Latitude must be a number between -90 and 90, but was: "+e);if(!isFinite(t)||t<-180||t>180)throw new H(F.INVALID_ARGUMENT,"Longitude must be a number between -180 and 180, but was: "+t);this._lat=e,this._long=t}get latitude(){return this._lat}get longitude(){return this._long}isEqual(e){return this._lat===e._lat&&this._long===e._long}_compareTo(e){return le(this._lat,e._lat)||le(this._long,e._long)}toJSON(){return{latitude:this._lat,longitude:this._long,type:Sn._jsonSchemaVersion}}static fromJSON(e){if(xa(e,Sn._jsonSchema))return new Sn(e.latitude,e.longitude)}}Sn._jsonSchemaVersion="firestore/geoPoint/1.0",Sn._jsonSchema={type:We("string",Sn._jsonSchemaVersion),latitude:We("number"),longitude:We("number")};/**
 * @license
 * Copyright 2020 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */class hd{constructor(e){this.value=e}isEqual(e){return this.value===e.value}}/**
 * @license
 * Copyright 2025 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */class Jn{constructor(){this.type="MaxKey"}static instance(){return Jn.MAX_KEY_VALUE_INSTANCE||(Jn.MAX_KEY_VALUE_INSTANCE=new Jn),Jn.MAX_KEY_VALUE_INSTANCE}}Jn.MAX_KEY_VALUE_INSTANCE=null;/**
 * @license
 * Copyright 2025 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */class zn{constructor(){this.type="MinKey"}static instance(){return zn.MIN_KEY_VALUE_INSTANCE||(zn.MIN_KEY_VALUE_INSTANCE=new zn),zn.MIN_KEY_VALUE_INSTANCE}}zn.MIN_KEY_VALUE_INSTANCE=null;/**
 * @license
 * Copyright 2017 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */class dt{constructor(e){this.uid=e}isAuthenticated(){return this.uid!=null}toKey(){return this.isAuthenticated()?"uid:"+this.uid:"anonymous-user"}isEqual(e){return e.uid===this.uid}}dt.UNAUTHENTICATED=new dt(null),dt.GOOGLE_CREDENTIALS=new dt("google-credentials-uid"),dt.FIRST_PARTY=new dt("first-party-uid"),dt.MOCK_USER=new dt("mock-user");/**
 * @license
 * Copyright 2017 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */class mn{constructor(){this.promise=new Promise(((e,t)=>{this.resolve=e,this.reject=t}))}}/**
 * @license
 * Copyright 2017 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */class Q_{constructor(e,t){this.user=t,this.type="OAuth",this.headers=new Map,this.headers.set("Authorization",`Bearer ${e}`)}}class sv{getToken(){return Promise.resolve(null)}invalidateToken(){}start(e,t){e.enqueueRetryable((()=>t(dt.UNAUTHENTICATED)))}shutdown(){}}class iv{constructor(e){this.token=e,this.changeListener=null}getToken(){return Promise.resolve(this.token)}invalidateToken(){}start(e,t){this.changeListener=t,e.enqueueRetryable((()=>t(this.token.user)))}shutdown(){this.changeListener=null}}class ov{constructor(e){this.kt=e,this.currentUser=dt.UNAUTHENTICATED,this.Qt=0,this.forceRefresh=!1,this.auth=null}start(e,t){K(this.qt===void 0,42304);let n=this.Qt;const s=c=>this.Qt!==n?(n=this.Qt,t(c)):Promise.resolve();let i=new mn;this.qt=()=>{this.Qt++,this.currentUser=this.Kt(),i.resolve(),i=new mn,e.enqueueRetryable((()=>s(this.currentUser)))};const o=()=>{const c=i;e.enqueueRetryable((async()=>{await c.promise,await s(this.currentUser)}))},a=c=>{U("FirebaseAuthCredentialsProvider","Auth detected"),this.auth=c,this.qt&&(this.auth.addAuthTokenListener(this.qt),o())};this.kt.onInit((c=>a(c))),setTimeout((()=>{if(!this.auth){const c=this.kt.getImmediate({optional:!0});c?a(c):(U("FirebaseAuthCredentialsProvider","Auth not yet detected"),i.resolve(),i=new mn)}}),0),o()}getToken(){const e=this.Qt,t=this.forceRefresh;return this.forceRefresh=!1,this.auth?this.auth.getToken(t).then((n=>this.Qt!==e?(U("FirebaseAuthCredentialsProvider","getToken aborted due to token change."),this.getToken()):n?(K(typeof n.accessToken=="string",31837,{Wt:n}),new Q_(n.accessToken,this.currentUser)):null)):Promise.resolve(null)}invalidateToken(){this.forceRefresh=!0}shutdown(){this.auth&&this.qt&&this.auth.removeAuthTokenListener(this.qt),this.qt=void 0}Kt(){const e=this.auth&&this.auth.getUid();return K(e===null||typeof e=="string",2055,{Gt:e}),new dt(e)}}class av{constructor(e,t,n){this.jt=e,this.zt=t,this.Ht=n,this.type="FirstParty",this.user=dt.FIRST_PARTY,this.Jt=new Map}Yt(){return this.Ht?this.Ht():null}get headers(){this.Jt.set("X-Goog-AuthUser",this.jt);const e=this.Yt();return e&&this.Jt.set("Authorization",e),this.zt&&this.Jt.set("X-Goog-Iam-Authorization-Token",this.zt),this.Jt}}class cv{constructor(e,t,n){this.jt=e,this.zt=t,this.Ht=n}getToken(){return Promise.resolve(new av(this.jt,this.zt,this.Ht))}start(e,t){e.enqueueRetryable((()=>t(dt.FIRST_PARTY)))}shutdown(){}invalidateToken(){}}class Cg{constructor(e){this.value=e,this.type="AppCheck",this.headers=new Map,e&&e.length>0&&this.headers.set("x-firebase-appcheck",this.value)}}class uv{constructor(e,t){this.Zt=t,this.forceRefresh=!1,this.appCheck=null,this.Xt=null,this.en=null,Xe(e)&&e.settings.appCheckToken&&(this.en=e.settings.appCheckToken)}start(e,t){K(this.qt===void 0,3512);const n=i=>{i.error!=null&&U("FirebaseAppCheckTokenProvider",`Error getting App Check token; using placeholder token instead. Error: ${i.error.message}`);const o=i.token!==this.Xt;return this.Xt=i.token,U("FirebaseAppCheckTokenProvider",`Received ${o?"new":"existing"} token.`),o?t(i.token):Promise.resolve()};this.qt=i=>{e.enqueueRetryable((()=>n(i)))};const s=i=>{U("FirebaseAppCheckTokenProvider","AppCheck detected"),this.appCheck=i,this.qt&&this.appCheck.addTokenListener(this.qt)};this.Zt.onInit((i=>s(i))),setTimeout((()=>{if(!this.appCheck){const i=this.Zt.getImmediate({optional:!0});i?s(i):U("FirebaseAppCheckTokenProvider","AppCheck not yet detected")}}),0)}getToken(){if(this.en)return Promise.resolve(new Cg(this.en));const e=this.forceRefresh;return this.forceRefresh=!1,this.appCheck?this.appCheck.getToken(e).then((t=>t?(K(typeof t.token=="string",44558,{tokenResult:t}),this.Xt=t.token,new Cg(t.token)):null)):Promise.resolve(null)}invalidateToken(){this.forceRefresh=!0}shutdown(){this.appCheck&&this.qt&&this.appCheck.removeTokenListener(this.qt),this.qt=void 0}}function Y_(r){const e={};return r.timeoutSeconds!==void 0&&(e.timeoutSeconds=r.timeoutSeconds),e}/**
 * @license
 * Copyright 2019 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */class lv{tn(e){}shutdown(){}}/**
 * @license
 * Copyright 2019 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */const pg="ConnectivityMonitor";class gg{constructor(){this.nn=()=>this.rn(),this.sn=()=>this._n(),this.an=[],this.un()}tn(e){this.an.push(e)}shutdown(){window.removeEventListener("online",this.nn),window.removeEventListener("offline",this.sn)}un(){window.addEventListener("online",this.nn),window.addEventListener("offline",this.sn)}rn(){U(pg,"Network connectivity changed: AVAILABLE");for(const e of this.an)e(0)}_n(){U(pg,"Network connectivity changed: UNAVAILABLE");for(const e of this.an)e(1)}static cn(){return typeof window<"u"&&window.addEventListener!==void 0&&window.removeEventListener!==void 0}}/**
 * @license
 * Copyright 2023 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */let Rc=null;function ah(){return Rc===null?Rc=(function(){return 268435456+Math.round(2147483648*Math.random())})():Rc++,"0x"+Rc.toString(16)}/**
 * @license
 * Copyright 2020 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */const pB="RestConnection",Bv={BatchGetDocuments:"batchGet",Commit:"commit",RunQuery:"runQuery",RunAggregationQuery:"runAggregationQuery",ExecutePipeline:"executePipeline"};class hv{get En(){return!1}constructor(e){this.databaseInfo=e,this.databaseId=e.databaseId;const t=e.ssl?"https":"http",n=encodeURIComponent(this.databaseId.projectId),s=encodeURIComponent(this.databaseId.database);this.hn=t+"://"+e.host,this.Tn=`projects/${n}/databases/${s}`,this.Pn=this.databaseId.database===qB?`project_id=${n}`:`project_id=${n}&database_id=${s}`}In(e,t,n,s,i){const o=ah(),a=this.Rn(e,t.toUriEncodedString());U(pB,`Sending RPC '${e}' ${o}:`,a,n);const c={"google-cloud-resource-prefix":this.Tn,"x-goog-request-params":this.Pn};this.An(c,s,i);const{host:l}=new URL(a),B=zr(l);return this.Vn(e,a,c,n,B).then((d=>(U(pB,`Received RPC '${e}' ${o}: `,d),d)),(d=>{throw an(pB,`RPC '${e}' ${o} failed with error: `,d,"url: ",a,"request:",n),d}))}dn(e,t,n,s,i,o){return this.In(e,t,n,s,i)}An(e,t,n){if(e["X-Goog-Api-Client"]=(function(){return"gl-js/ fire/"+$i})(),e["Content-Type"]="text/plain",this.databaseInfo.appId&&(e["X-Firebase-GMPID"]=this.databaseInfo.appId),t&&t.headers.forEach(((s,i)=>e[i]=s)),n&&n.headers.forEach(((s,i)=>e[i]=s)),this.databaseInfo._customHeaders)for(const s of Object.keys(this.databaseInfo._customHeaders))e[s]=this.databaseInfo._customHeaders[s]}Rn(e,t){const n=Bv[e];let s=`${this.hn}/v1/${t}:${n}`;return this.databaseInfo.apiKey&&(s=`${s}?key=${encodeURIComponent(this.databaseInfo.apiKey)}`),s}terminate(){}}/**
 * @license
 * Copyright 2017 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */class dv{constructor(e){this.fn=e.fn,this.mn=e.mn}pn(e){this.gn=e}yn(e){this.wn=e}bn(e){this.Sn=e}onMessage(e){this.xn=e}close(){this.mn()}send(e){this.fn(e)}vn(){this.gn()}Dn(){this.wn()}Cn(e){this.Sn(e)}Fn(e){this.xn(e)}}/**
 * @license
 * Copyright 2017 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */const yt="WebChannelConnection",To=(r,e,t)=>{r.listen(e,(n=>{try{t(n)}catch(s){setTimeout((()=>{throw s}),0)}}))};class mi extends hv{constructor(e){super(e),this.On=[],this.forceLongPolling=e.forceLongPolling,this.autoDetectLongPolling=e.autoDetectLongPolling,this.useFetchStreams=e.useFetchStreams,this.longPollingOptions=e.longPollingOptions}static Mn(){if(!mi.Nn){const e=xE();To(e,kE.STAT_EVENT,(t=>{t.stat===UB.PROXY?U(yt,"STAT_EVENT: detected buffering proxy"):t.stat===UB.NOPROXY&&U(yt,"STAT_EVENT: detected no buffering proxy")})),mi.Nn=!0}}Vn(e,t,n,s,i){const o=ah();return new Promise(((a,c)=>{const l=new NE;l.setWithCredentials(!0),l.listenOnce(OE.COMPLETE,(()=>{try{switch(l.getLastErrorCode()){case jc.NO_ERROR:const d=l.getResponseJson();U(yt,`XHR for RPC '${e}' ${o} received:`,JSON.stringify(d)),a(d);break;case jc.TIMEOUT:U(yt,`RPC '${e}' ${o} timed out`),c(new H(F.DEADLINE_EXCEEDED,"Request time out"));break;case jc.HTTP_ERROR:const C=l.getStatus();if(U(yt,`RPC '${e}' ${o} failed with status:`,C,"response text:",l.getResponseText()),C>0){let g=l.getResponseJson();Array.isArray(g)&&(g=g[0]);const m=g==null?void 0:g.error;if(m&&m.status&&m.message){const R=(function(j){const q=j.toLowerCase().replace(/_/g,"-");return Object.values(F).indexOf(q)>=0?q:F.UNKNOWN})(m.status);c(new H(R,m.message))}else c(new H(F.UNKNOWN,"Server responded with status "+l.getStatus()))}else c(new H(F.UNAVAILABLE,"Connection failed."));break;default:Z(9055,{Bn:e,streamId:o,Ln:l.getLastErrorCode(),$n:l.getLastError()})}}finally{U(yt,`RPC '${e}' ${o} completed.`)}}));const B=JSON.stringify(s);U(yt,`RPC '${e}' ${o} sending request:`,s),l.send(t,"POST",B,n,15)}))}Un(e,t,n){const s=ah(),i=[this.hn,"/","google.firestore.v1.Firestore","/",e,"/channel"],o=this.createWebChannelTransport(),a={httpSessionIdParam:"gsessionid",initMessageHeaders:{},messageUrlParams:{database:`projects/${this.databaseId.projectId}/databases/${this.databaseId.database}`},sendRawJson:!0,supportsCrossDomainXhr:!0,internalChannelParams:{forwardChannelRequestTimeoutMs:6e5},forceLongPolling:this.forceLongPolling,detectBufferingProxy:this.autoDetectLongPolling},c=this.longPollingOptions.timeoutSeconds;c!==void 0&&(a.longPollingTimeout=Math.round(1e3*c)),this.useFetchStreams&&(a.useFetchStreams=!0),this.An(a.initMessageHeaders,t,n),a.encodeInitMessageHeaders=!0;const l=i.join("");U(yt,`Creating RPC '${e}' stream ${s}: ${l}`,a);const B=o.createWebChannel(l,a);this.kn(B);let d=!1,C=!1;const g=new dv({fn:m=>{C?U(yt,`Not sending because RPC '${e}' stream ${s} is closed:`,m):(d||(U(yt,`Opening RPC '${e}' stream ${s} transport.`),B.open(),d=!0),U(yt,`RPC '${e}' stream ${s} sending:`,m),B.send(m))},mn:()=>B.close()});return To(B,ko.EventType.OPEN,(()=>{C||(U(yt,`RPC '${e}' stream ${s} transport opened.`),g.vn())})),To(B,ko.EventType.CLOSE,(()=>{C||(C=!0,U(yt,`RPC '${e}' stream ${s} transport closed`),g.Cn(),this.Qn(B))})),To(B,ko.EventType.ERROR,(m=>{C||(C=!0,an(yt,`RPC '${e}' stream ${s} transport errored. Name:`,m.name,"Message:",m.message),g.Cn(new H(F.UNAVAILABLE,"The operation could not be completed")))})),To(B,ko.EventType.MESSAGE,(m=>{var R;if(!C){const O=m.data[0];K(!!O,16349);const j=O,q=(j==null?void 0:j.error)||((R=j[0])==null?void 0:R.error);if(q){U(yt,`RPC '${e}' stream ${s} received error:`,q);const X=q.status;let oe=(function(D){const E=$e[D];if(E!==void 0)return N_(E)})(X),ue=q.message;X==="NOT_FOUND"&&ue.includes("database")&&ue.includes("does not exist")&&ue.includes(this.databaseId.database)&&an(`Database '${this.databaseId.database}' not found. Please check your project configuration.`),oe===void 0&&(oe=F.INTERNAL,ue="Unknown error status: "+X+" with message "+q.message),C=!0,g.Cn(new H(oe,ue)),B.close()}else U(yt,`RPC '${e}' stream ${s} received:`,O),g.Fn(O)}})),mi.Mn(),setTimeout((()=>{g.Dn()}),0),g}terminate(){this.On.forEach((e=>e.close())),this.On=[]}kn(e){this.On.push(e)}Qn(e){this.On=this.On.filter((t=>t===e))}An(e,t,n){super.An(e,t,n),this.databaseInfo.apiKey&&(e["x-goog-api-key"]=this.databaseInfo.apiKey)}createWebChannelTransport(){return FE()}}/**
 * @license
 * Copyright 2020 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */function fv(r){return new mi(r)}mi.Nn=!1;class dd{constructor(e,t,n=1e3,s=1.5,i=6e4){this.qn=e,this.timerId=t,this.Kn=n,this.Wn=s,this.Gn=i,this.jn=0,this.zn=null,this.Hn=Date.now(),this.reset()}reset(){this.jn=0}Jn(){this.jn=this.Gn}Yn(e){this.cancel();const t=Math.floor(this.jn+this.Zn()),n=Math.max(0,Date.now()-this.Hn),s=Math.max(0,t-n);s>0&&U("ExponentialBackoff",`Backing off for ${s} ms (base delay: ${this.jn} ms, delay with jitter: ${t} ms, last attempt: ${n} ms ago)`),this.zn=this.qn.enqueueAfterDelay(this.timerId,s,(()=>(this.Hn=Date.now(),e()))),this.jn*=this.Wn,this.jn<this.Kn&&(this.jn=this.Kn),this.jn>this.Gn&&(this.jn=this.Gn)}Xn(){this.zn!==null&&(this.zn.skipDelay(),this.zn=null)}cancel(){this.zn!==null&&(this.zn.cancel(),this.zn=null)}Zn(){return(Math.random()-.5)*this.jn}}/**
 * @license
 * Copyright 2017 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */const mg="PersistentStream";class X_{constructor(e,t,n,s,i,o,a,c){this.qn=e,this.er=n,this.tr=s,this.connection=i,this.authCredentialsProvider=o,this.appCheckCredentialsProvider=a,this.listener=c,this.state=0,this.nr=0,this.rr=null,this.ir=null,this.stream=null,this.sr=0,this._r=new dd(e,t)}ar(){return this.state===1||this.state===5||this.ur()}ur(){return this.state===2||this.state===3}start(){this.sr=0,this.state!==4?this.auth():this.cr()}async stop(){this.ar()&&await this.close(0)}lr(){this.state=0,this._r.reset()}Er(){this.ur()&&this.rr===null&&(this.rr=this.qn.enqueueAfterDelay(this.er,6e4,(()=>this.hr())))}Tr(e){this.Pr(),this.stream.send(e)}async hr(){if(this.ur())return this.close(0)}Pr(){this.rr&&(this.rr.cancel(),this.rr=null)}Ir(){this.ir&&(this.ir.cancel(),this.ir=null)}async close(e,t){this.Pr(),this.Ir(),this._r.cancel(),this.nr++,e!==4?this._r.reset():t&&t.code===F.RESOURCE_EXHAUSTED?(ze(t.toString()),ze("Using maximum backoff delay to prevent overloading the backend."),this._r.Jn()):t&&t.code===F.UNAUTHENTICATED&&this.state!==3&&(this.authCredentialsProvider.invalidateToken(),this.appCheckCredentialsProvider.invalidateToken()),this.stream!==null&&(this.Rr(),this.stream.close(),this.stream=null),this.state=e,await this.listener.bn(t)}Rr(){}auth(){this.state=1;const e=this.Ar(this.nr),t=this.nr;Promise.all([this.authCredentialsProvider.getToken(),this.appCheckCredentialsProvider.getToken()]).then((([n,s])=>{this.nr===t&&this.Vr(n,s)}),(n=>{e((()=>{const s=new H(F.UNKNOWN,"Fetching auth token failed: "+n.message);return this.dr(s)}))}))}Vr(e,t){const n=this.Ar(this.nr);this.stream=this.mr(e,t),this.stream.pn((()=>{n((()=>this.listener.pn()))})),this.stream.yn((()=>{n((()=>(this.state=2,this.ir=this.qn.enqueueAfterDelay(this.tr,1e4,(()=>(this.ur()&&(this.state=3),Promise.resolve()))),this.listener.yn())))})),this.stream.bn((s=>{n((()=>this.dr(s)))})),this.stream.onMessage((s=>{n((()=>++this.sr==1?this.pr(s):this.onNext(s)))}))}cr(){this.state=5,this._r.Yn((async()=>{this.state=0,this.start()}))}dr(e){return U(mg,`close with error: ${e}`),this.stream=null,this.close(4,e)}Ar(e){return t=>{this.qn.enqueueAndForget((()=>this.nr===e?t():(U(mg,"stream callback skipped by getCloseGuardedDispatcher."),Promise.resolve())))}}}class Cv extends X_{constructor(e,t,n,s,i,o){super(e,"listen_stream_connection_backoff","listen_stream_idle","health_check_timeout",t,n,s,o),this.serializer=i}mr(e,t){return this.connection.Un("Listen",e,t)}pr(e){return this.onNext(e)}onNext(e){this._r.reset();const t=Qb(this.serializer,e),n=(function(i){if(!("targetChange"in i))return ne.min();const o=i.targetChange;return o.targetIds&&o.targetIds.length?ne.min():o.readTime?gt(o.readTime):ne.min()})(e);return this.listener.gr(t,n)}yr(e){const t={};t.database=ih(this.serializer),t.addTarget=(function(i,o){let a;const c=o.target;if(a=Gn(c)?{pipelineQuery:K_(i,c)}:rd(c)?{documents:H_(i,c)}:{query:j_(i,c).Lt},a.targetId=o.targetId,o.resumeToken.approximateByteSize()>0){a.resumeToken=rh(i,o.resumeToken);const l=nh(i,o.expectedCount);l!==null&&(a.expectedCount=l)}else if(o.snapshotVersion.compareTo(ne.min())>0){a.readTime=vs(i,o.snapshotVersion.toTimestamp());const l=nh(i,o.expectedCount);l!==null&&(a.expectedCount=l)}return a})(this.serializer,e);const n=Xb(this.serializer,e);n&&(t.labels=n),this.Tr(t)}wr(e){const t={};t.database=ih(this.serializer),t.removeTarget=e,this.Tr(t)}}class pv extends X_{constructor(e,t,n,s,i,o){super(e,"write_stream_connection_backoff","write_stream_idle","health_check_timeout",t,n,s,o),this.serializer=i}get br(){return this.sr>0}start(){this.lastStreamToken=void 0,super.start()}Rr(){this.br&&this.Sr([])}mr(e,t){return this.connection.Un("Write",e,t)}pr(e){return K(!!e.streamToken,31322),this.lastStreamToken=e.streamToken,K(!e.writeResults||e.writeResults.length===0,55816),this.listener.vr()}onNext(e){K(!!e.streamToken,12678),this.lastStreamToken=e.streamToken,this._r.reset();const t=Yb(e.writeResults,e.commitTime),n=gt(e.commitTime);return this.listener.Dr(n,t)}Cr(){const e={};e.database=ih(this.serializer),this.Tr(e)}Sr(e){const t={streamToken:this.lastStreamToken,writes:e.map((n=>ga(this.serializer,n)))};this.Tr(t)}}/**
 * @license
 * Copyright 2017 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */class gv{}class mv extends gv{constructor(e,t,n,s){super(),this.authCredentials=e,this.appCheckCredentials=t,this.connection=n,this.serializer=s,this.Fr=!1}Or(){if(this.Fr)throw new H(F.FAILED_PRECONDITION,"The client has already been terminated.")}In(e,t,n,s){return this.Or(),Promise.all([this.authCredentials.getToken(),this.appCheckCredentials.getToken()]).then((([i,o])=>this.connection.In(e,sh(t,n),s,i,o))).catch((i=>{throw i.name==="FirebaseError"?(i.code===F.UNAUTHENTICATED&&(this.authCredentials.invalidateToken(),this.appCheckCredentials.invalidateToken()),i):new H(F.UNKNOWN,i.toString())}))}dn(e,t,n,s,i){return this.Or(),Promise.all([this.authCredentials.getToken(),this.appCheckCredentials.getToken()]).then((([o,a])=>this.connection.dn(e,sh(t,n),s,o,a,i))).catch((o=>{throw o.name==="FirebaseError"?(o.code===F.UNAUTHENTICATED&&(this.authCredentials.invalidateToken(),this.appCheckCredentials.invalidateToken()),o):new H(F.UNKNOWN,o.toString())}))}terminate(){this.Fr=!0,this.connection.terminate()}}function Ev(r,e,t,n){return new mv(r,e,t,n)}/**
 * @license
 * Copyright 2020 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */const _v="ComponentProvider",Eg=new Map;function Iv(r,e,t,n,s){return new hb(r,e,t,s.host,s.ssl,s.experimentalForceLongPolling,s.experimentalAutoDetectLongPolling,Y_(s.experimentalLongPollingOptions),s.useFetchStreams,s.isUsingEmulator,n,s._customHeaders,s.grpcFlowControlWindow)}/**
 * @license
 * Copyright 2018 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */const _g={didRun:!1,sequenceNumbersCollected:0,targetsRemoved:0,documentsRemoved:0},Z_=41943040;class Dt{static withCacheSize(e){return new Dt(e,Dt.DEFAULT_COLLECTION_PERCENTILE,Dt.DEFAULT_MAX_SEQUENCE_NUMBERS_TO_COLLECT)}constructor(e,t,n){this.cacheSizeCollectionThreshold=e,this.percentileToCollect=t,this.maximumSequenceNumbersToCollect=n}}Dt.DEFAULT_COLLECTION_PERCENTILE=10,Dt.DEFAULT_MAX_SEQUENCE_NUMBERS_TO_COLLECT=1e3,Dt.DEFAULT=new Dt(Z_,Dt.DEFAULT_COLLECTION_PERCENTILE,Dt.DEFAULT_MAX_SEQUENCE_NUMBERS_TO_COLLECT),Dt.DISABLED=new Dt(-1,0,0);/**
 * @license
 * Copyright 2018 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */class Lt{constructor(e,t){this.previousValue=e,t&&(t.sequenceNumberHandler=n=>this.Mr(n),this.Nr=n=>t.writeSequenceNumber(n))}Mr(e){return this.previousValue=Math.max(e,this.previousValue),this.previousValue}next(){const e=++this.previousValue;return this.Nr&&this.Nr(e),e}}Lt.Br=-1;/**
 * @license
 * Copyright 2020 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */const eI="The current tab is not in the required state to perform this operation. It might be necessary to refresh the browser tab.";class tI{constructor(){this.onCommittedListeners=[]}addOnCommittedListener(e){this.onCommittedListeners.push(e)}raiseOnCommittedEvent(){this.onCommittedListeners.forEach((e=>e()))}}/**
 * @license
 * Copyright 2017 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */async function Yr(r){if(r.code!==F.FAILED_PRECONDITION||r.message!==eI)throw r;U("LocalStore","Unexpectedly lost primary lease")}/**
 * @license
 * Copyright 2017 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */class P{constructor(e){this.nextCallback=null,this.catchCallback=null,this.result=void 0,this.error=void 0,this.isDone=!1,this.callbackAttached=!1,e((t=>{this.isDone=!0,this.result=t,this.nextCallback&&this.nextCallback(t)}),(t=>{this.isDone=!0,this.error=t,this.catchCallback&&this.catchCallback(t)}))}catch(e){return this.next(void 0,e)}next(e,t){return this.callbackAttached&&Z(59440),this.callbackAttached=!0,this.isDone?this.error?this.wrapFailure(t,this.error):this.wrapSuccess(e,this.result):new P(((n,s)=>{this.nextCallback=i=>{this.wrapSuccess(e,i).next(n,s)},this.catchCallback=i=>{this.wrapFailure(t,i).next(n,s)}}))}toPromise(){return new Promise(((e,t)=>{this.next(e,t)}))}wrapUserFunction(e){try{const t=e();return t instanceof P?t:P.resolve(t)}catch(t){return P.reject(t)}}wrapSuccess(e,t){return e?this.wrapUserFunction((()=>e(t))):P.resolve(t)}wrapFailure(e,t){return e?this.wrapUserFunction((()=>e(t))):P.reject(t)}static resolve(e){return new P(((t,n)=>{t(e)}))}static reject(e){return new P(((t,n)=>{n(e)}))}static waitFor(e){return new P(((t,n)=>{let s=0,i=0,o=!1;e.forEach((a=>{++s,a.next((()=>{++i,o&&i===s&&t()}),(c=>n(c)))})),o=!0,i===s&&t()}))}static or(e){let t=P.resolve(!1);for(const n of e)t=t.next((s=>s?P.resolve(s):n()));return t}static forEach(e,t){const n=[];return e.forEach(((s,i)=>{n.push(t.call(this,s,i))})),this.waitFor(n)}static mapArray(e,t){return new P(((n,s)=>{const i=e.length,o=new Array(i);let a=0;for(let c=0;c<i;c++){const l=c;t(e[l]).next((B=>{o[l]=B,++a,a===i&&n(o)}),(B=>s(B)))}}))}static doWhile(e,t){return new P(((n,s)=>{const i=()=>{e()===!0?t().next((()=>{i()}),s):n()};i()}))}}/**
 * @license
 * Copyright 2017 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */const qt="SimpleDb";class al{static open(e,t,n,s){try{return new al(t,e.transaction(s,n))}catch(i){throw new Wo(t,i)}}constructor(e,t){this.action=e,this.transaction=t,this.aborted=!1,this.Lr=new mn,this.transaction.oncomplete=()=>{this.Lr.resolve()},this.transaction.onabort=()=>{t.error?this.Lr.reject(new Wo(e,t.error)):this.Lr.resolve()},this.transaction.onerror=n=>{const s=fd(n.target.error);this.Lr.reject(new Wo(e,s))}}get $r(){return this.Lr.promise}abort(e){e&&this.Lr.reject(e),this.aborted||(U(qt,"Aborting transaction:",e?e.message:"Client-initiated abort"),this.aborted=!0,this.transaction.abort())}Ur(){const e=this.transaction;this.aborted||typeof e.commit!="function"||e.commit()}store(e){const t=this.transaction.objectStore(e);return new yv(t)}}class Sr{static delete(e){return U(qt,"Removing database:",e),fs(bh().indexedDB.deleteDatabase(e)).toPromise()}static cn(){if(!Fu())return!1;if(Sr.kr())return!0;const e=it(),t=Sr.Qr(e),n=0<t&&t<10,s=nI(e),i=0<s&&s<4.5;return!(e.indexOf("MSIE ")>0||e.indexOf("Trident/")>0||e.indexOf("Edge/")>0||n||i)}static kr(){var e;return typeof process<"u"&&((e=process.__PRIVATE_env)==null?void 0:e.__PRIVATE_USE_MOCK_PERSISTENCE)==="YES"}static qr(e,t){return e.store(t)}static Qr(e){const t=e.match(/i(?:phone|pad|pod) os ([\d_]+)/i),n=t?t[1].split("_").slice(0,2).join("."):"-1";return Number(n)}constructor(e,t,n){this.name=e,this.version=t,this.Kr=n,this.Wr=null,Sr.Qr(it())===12.2&&ze("Firestore persistence suffers from a bug in iOS 12.2 Safari that may cause your app to stop working. See https://stackoverflow.com/q/56496296/110915 for details and a potential workaround.")}async Gr(e){return this.db||(U(qt,"Opening database:",this.name),this.db=await new Promise(((t,n)=>{const s=indexedDB.open(this.name,this.version);s.onsuccess=i=>{const o=i.target.result;t(o)},s.onblocked=()=>{n(new Wo(e,"Cannot upgrade IndexedDB schema while another tab is open. Close all tabs that access Firestore and reload this page to proceed."))},s.onerror=i=>{const o=i.target.error;o.name==="VersionError"?n(new H(F.FAILED_PRECONDITION,"A newer version of the Firestore SDK was previously used and so the persisted data is not compatible with the version of the SDK you are now using. The SDK will operate with persistence disabled. If you need persistence, please re-upgrade to a newer version of the SDK or else clear the persisted IndexedDB data for your app to start fresh.")):o.name==="InvalidStateError"?n(new H(F.FAILED_PRECONDITION,"Unable to open an IndexedDB connection. This could be due to running in a private browsing session on a browser whose private browsing sessions do not support IndexedDB: "+o)):n(new Wo(e,o))},s.onupgradeneeded=i=>{U(qt,'Database "'+this.name+'" requires upgrade from version:',i.oldVersion);const o=i.target.result;this.Kr.jr(o,s.transaction,i.oldVersion,this.version).next((()=>{U(qt,"Database upgrade to version "+this.version+" complete")}))}}))),this.zr&&(this.db.onversionchange=t=>this.zr(t)),this.db}Hr(e){this.zr=e,this.db&&(this.db.onversionchange=t=>e(t))}async runTransaction(e,t,n,s){const i=t==="readonly";let o=0;for(;;){++o;try{this.db=await this.Gr(e);const a=al.open(this.db,e,i?"readonly":"readwrite",n),c=s(a).next((l=>(a.Ur(),l))).catch((l=>(a.abort(l),P.reject(l)))).toPromise();return c.catch((()=>{})),await a.$r,c}catch(a){const c=a,l=c.name!=="FirebaseError"&&o<3;if(U(qt,"Transaction failed with error:",c.message,"Retrying:",l),this.close(),!l)return Promise.reject(c)}}}close(){this.db&&this.db.close(),this.db=void 0}}function nI(r){const e=r.match(/Android ([\d.]+)/i),t=e?e[1].split(".").slice(0,2).join("."):"-1";return Number(t)}class wv{constructor(e){this.Jr=e,this.Yr=!1,this.Zr=null}get isDone(){return this.Yr}get Xr(){return this.Zr}set cursor(e){this.Jr=e}done(){this.Yr=!0}ei(e){this.Zr=e}delete(){return fs(this.Jr.delete())}}class Wo extends H{constructor(e,t){super(F.UNAVAILABLE,`IndexedDB transaction '${e}' failed: ${t}`),this.name="IndexedDbTransactionError"}}function Xr(r){return r.name==="IndexedDbTransactionError"}class yv{constructor(e){this.store=e}put(e,t){let n;return t!==void 0?(U(qt,"PUT",this.store.name,e,t),n=this.store.put(t,e)):(U(qt,"PUT",this.store.name,"<auto-key>",e),n=this.store.put(e)),fs(n)}add(e){return U(qt,"ADD",this.store.name,e,e),fs(this.store.add(e))}get(e){return fs(this.store.get(e)).next((t=>(t===void 0&&(t=null),U(qt,"GET",this.store.name,e,t),t)))}delete(e){return U(qt,"DELETE",this.store.name,e),fs(this.store.delete(e))}count(){return U(qt,"COUNT",this.store.name),fs(this.store.count())}ti(e,t){const n=this.options(e,t),s=n.index?this.store.index(n.index):this.store;if(typeof s.getAll=="function"){const i=s.getAll(n.range);return new P(((o,a)=>{i.onerror=c=>{a(c.target.error)},i.onsuccess=c=>{o(c.target.result)}}))}{const i=this.cursor(n),o=[];return this.ni(i,((a,c)=>{o.push(c)})).next((()=>o))}}ri(e,t){const n=this.store.getAll(e,t===null?void 0:t);return new P(((s,i)=>{n.onerror=o=>{i(o.target.error)},n.onsuccess=o=>{s(o.target.result)}}))}ii(e,t){U(qt,"DELETE ALL",this.store.name);const n=this.options(e,t);n.si=!1;const s=this.cursor(n);return this.ni(s,((i,o,a)=>a.delete()))}_i(e,t){let n;t?n=e:(n={},t=e);const s=this.cursor(n);return this.ni(s,t)}oi(e){const t=this.cursor({});return new P(((n,s)=>{t.onerror=i=>{const o=fd(i.target.error);s(o)},t.onsuccess=i=>{const o=i.target.result;o?e(o.primaryKey,o.value).next((a=>{a?o.continue():n()})):n()}}))}ni(e,t){const n=[];return new P(((s,i)=>{e.onerror=o=>{i(o.target.error)},e.onsuccess=o=>{const a=o.target.result;if(!a)return void s();const c=new wv(a),l=t(a.primaryKey,a.value,c);if(l instanceof P){const B=l.catch((d=>(c.done(),P.reject(d))));n.push(B)}c.isDone?s():c.Xr===null?a.continue():a.continue(c.Xr)}})).next((()=>P.waitFor(n)))}options(e,t){let n;return e!==void 0&&(typeof e=="string"?n=e:t=e),{index:n,range:t}}cursor(e){let t="next";if(e.reverse&&(t="prev"),e.index){const n=this.store.index(e.index);return e.si?n.openKeyCursor(e.range,t):n.openCursor(e.range,t)}return this.store.openCursor(e.range,t)}}function fs(r){return new P(((e,t)=>{r.onsuccess=n=>{const s=n.target.result;e(s)},r.onerror=n=>{const s=fd(n.target.error);t(s)}}))}let Ig=!1;function fd(r){const e=Sr.Qr(it());if(e>=12.2&&e<13){const t="An internal error was encountered in the Indexed Database server";if(r.message.indexOf(t)>=0){const n=new H("internal",`IOS_INDEXEDDB_BUG1: IndexedDb has thrown '${t}'. This is likely due to an unavoidable bug in iOS. See https://stackoverflow.com/q/56496296/110915 for details and a potential workaround.`);return Ig||(Ig=!0,setTimeout((()=>{throw n}),0)),n}}return r}/**
 * @license
 * Copyright 2020 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */const wg="LruGarbageCollector",rI=1048576;function yg([r,e],[t,n]){const s=le(r,t);return s===0?le(e,n):s}class Dv{constructor(e){this.ai=e,this.buffer=new Re(yg),this.ui=0}ci(){return++this.ui}li(e){const t=[e,this.ci()];if(this.buffer.size<this.ai)this.buffer=this.buffer.add(t);else{const n=this.buffer.last();yg(t,n)<0&&(this.buffer=this.buffer.delete(n).add(t))}}get maxValue(){return this.buffer.last()[0]}}class sI{constructor(e,t,n){this.garbageCollector=e,this.asyncQueue=t,this.localStore=n,this.Ei=null}start(){this.garbageCollector.params.cacheSizeCollectionThreshold!==-1&&this.hi(6e4)}stop(){this.Ei&&(this.Ei.cancel(),this.Ei=null)}get started(){return this.Ei!==null}hi(e){U(wg,`Garbage collection scheduled in ${e}ms`),this.Ei=this.asyncQueue.enqueueAfterDelay("lru_garbage_collection",e,(async()=>{this.Ei=null;try{await this.localStore.collectGarbage(this.garbageCollector)}catch(t){Xr(t)?U(wg,"Ignoring IndexedDB error during garbage collection: ",t):await Yr(t)}await this.hi(3e5)}))}}class Tv{constructor(e,t){this.Ti=e,this.params=t}calculateTargetCount(e,t){return this.Ti.Pi(e).next((n=>Math.floor(t/100*n)))}nthSequenceNumber(e,t){if(t===0)return P.resolve(Lt.Br);const n=new Dv(t);return this.Ti.forEachTarget(e,(s=>n.li(s.sequenceNumber))).next((()=>this.Ti.Ii(e,(s=>n.li(s))))).next((()=>n.maxValue))}removeTargets(e,t,n){return this.Ti.removeTargets(e,t,n)}removeOrphanedDocuments(e,t){return this.Ti.removeOrphanedDocuments(e,t)}collect(e,t){return this.params.cacheSizeCollectionThreshold===-1?(U("LruGarbageCollector","Garbage collection skipped; disabled"),P.resolve(_g)):this.getCacheSize(e).next((n=>n<this.params.cacheSizeCollectionThreshold?(U("LruGarbageCollector",`Garbage collection skipped; Cache size ${n} is lower than threshold ${this.params.cacheSizeCollectionThreshold}`),_g):this.Ri(e,t)))}getCacheSize(e){return this.Ti.getCacheSize(e)}Ri(e,t){let n,s,i,o,a,c,l;const B=Date.now();return this.calculateTargetCount(e,this.params.percentileToCollect).next((d=>(d>this.params.maximumSequenceNumbersToCollect?(U("LruGarbageCollector",`Capping sequence numbers to collect down to the maximum of ${this.params.maximumSequenceNumbersToCollect} from ${d}`),s=this.params.maximumSequenceNumbersToCollect):s=d,o=Date.now(),this.nthSequenceNumber(e,s)))).next((d=>(n=d,a=Date.now(),this.removeTargets(e,n,t)))).next((d=>(i=d,c=Date.now(),this.removeOrphanedDocuments(e,n)))).next((d=>(l=Date.now(),oi()<=me.DEBUG&&U("LruGarbageCollector",`LRU Garbage Collection
	Counted targets in ${o-B}ms
	Determined least recently used ${s} in `+(a-o)+`ms
	Removed ${i} targets in `+(c-a)+`ms
	Removed ${d} documents in `+(l-c)+`ms
Total Duration: ${l-B}ms`),P.resolve({didRun:!0,sequenceNumbersCollected:s,targetsRemoved:i,documentsRemoved:d}))))}}function iI(r,e){return new Tv(r,e)}/**
 * @license
 * Copyright 2020 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */const oI="firestore.googleapis.com",Dg=!0;class Tg{constructor(e){if(e.host===void 0){if(e.ssl!==void 0)throw new H(F.INVALID_ARGUMENT,"Can't provide ssl option if host option is not set");this.host=oI,this.ssl=Dg}else this.host=e.host,this.ssl=e.ssl??Dg;if(this.isUsingEmulator=e.emulatorOptions!==void 0,this.credentials=e.credentials,this.ignoreUndefinedProperties=!!e.ignoreUndefinedProperties,this.localCache=e.localCache,e._customHeaders&&(this._customHeaders={...e._customHeaders}),e.cacheSizeBytes===void 0)this.cacheSizeBytes=Z_;else{if(e.cacheSizeBytes!==-1&&e.cacheSizeBytes<rI)throw new H(F.INVALID_ARGUMENT,"cacheSizeBytes must be at least 1048576");this.cacheSizeBytes=e.cacheSizeBytes}if(lb("experimentalForceLongPolling",e.experimentalForceLongPolling,"experimentalAutoDetectLongPolling",e.experimentalAutoDetectLongPolling),this.experimentalForceLongPolling=!!e.experimentalForceLongPolling,this.experimentalForceLongPolling?this.experimentalAutoDetectLongPolling=!1:e.experimentalAutoDetectLongPolling===void 0?this.experimentalAutoDetectLongPolling=!0:this.experimentalAutoDetectLongPolling=!!e.experimentalAutoDetectLongPolling,this.experimentalLongPollingOptions=Y_(e.experimentalLongPollingOptions??{}),(function(n){if(n.timeoutSeconds!==void 0){if(isNaN(n.timeoutSeconds))throw new H(F.INVALID_ARGUMENT,`invalid long polling timeout: ${n.timeoutSeconds} (must not be NaN)`);if(n.timeoutSeconds<5)throw new H(F.INVALID_ARGUMENT,`invalid long polling timeout: ${n.timeoutSeconds} (minimum allowed value is 5)`);if(n.timeoutSeconds>30)throw new H(F.INVALID_ARGUMENT,`invalid long polling timeout: ${n.timeoutSeconds} (maximum allowed value is 30)`)}})(this.experimentalLongPollingOptions),this.useFetchStreams=!!e.useFetchStreams,e.grpcFlowControlWindow!==void 0){if(typeof e.grpcFlowControlWindow!="number"||e.grpcFlowControlWindow<=0||e.grpcFlowControlWindow>2147483647||!Number.isInteger(e.grpcFlowControlWindow))throw new H(F.INVALID_ARGUMENT,"grpcFlowControlWindow must be a positive integer and cannot exceed 2147483647");this.grpcFlowControlWindow=e.grpcFlowControlWindow}}isEqual(e){return this.host===e.host&&this.ssl===e.ssl&&this.credentials===e.credentials&&this.cacheSizeBytes===e.cacheSizeBytes&&this.experimentalForceLongPolling===e.experimentalForceLongPolling&&this.experimentalAutoDetectLongPolling===e.experimentalAutoDetectLongPolling&&(function(n,s){return n.timeoutSeconds===s.timeoutSeconds})(this.experimentalLongPollingOptions,e.experimentalLongPollingOptions)&&this.ignoreUndefinedProperties===e.ignoreUndefinedProperties&&this.useFetchStreams===e.useFetchStreams&&this.grpcFlowControlWindow===e.grpcFlowControlWindow&&(function(n,s){if(n===s)return!0;if(!n||!s)return!1;const i=Object.keys(n),o=Object.keys(s);if(i.length!==o.length)return!1;for(const a of i)if(n[a]!==s[a])return!1;return!0})(this._customHeaders,e._customHeaders)}}let cl=class{constructor(e,t,n,s){this._authCredentials=e,this._appCheckCredentials=t,this._databaseId=n,this._app=s,this.type="firestore-lite",this._persistenceKey="(lite)",this._settings=new Tg({}),this._settingsFrozen=!1,this._emulatorOptions={},this._terminateTask="notTerminated"}get app(){if(!this._app)throw new H(F.FAILED_PRECONDITION,"Firestore was not initialized using the Firebase SDK. 'app' is not available");return this._app}get _initialized(){return this._settingsFrozen}get _terminated(){return this._terminateTask!=="notTerminated"}_setSettings(e){if(this._settingsFrozen)throw new H(F.FAILED_PRECONDITION,"Firestore has already been started and its settings can no longer be changed. You can only modify settings before calling any other methods on a Firestore object.");this._settings=new Tg(e),this._emulatorOptions=e.emulatorOptions||{},e.credentials!==void 0&&(this._authCredentials=(function(n){if(!n)return new sv;switch(n.type){case"firstParty":return new cv(n.sessionIndex||"0",n.iamToken||null,n.authTokenFactory||null);case"provider":return n.client;default:throw new H(F.INVALID_ARGUMENT,"makeAuthCredentialsProvider failed due to invalid credential type")}})(e.credentials))}_getSettings(){return this._settings}_getEmulatorOptions(){return this._emulatorOptions}_freezeSettings(){return this._settingsFrozen=!0,this._settings}_delete(){return this._terminateTask==="notTerminated"&&(this._terminateTask=this._terminate()),this._terminateTask}async _restart(){this._terminateTask==="notTerminated"?await this._terminate():this._terminateTask="notTerminated"}toJSON(){return{app:this._app,databaseId:this._databaseId,settings:this._settings}}_terminate(){return(function(t){const n=Eg.get(t);n&&(U(_v,"Removing Datastore"),Eg.delete(t),n.terminate())})(this),Promise.resolve()}};function Av(r,e,t,n={}){var l;r=st(r,cl);const s=zr(e),i=r._getSettings(),o={...i,emulatorOptions:r._getEmulatorOptions()},a=`${e}:${t}`;s&&Lu(`https://${a}`),i.host!==oI&&i.host!==a&&an("Host has been set in both settings() and connectFirestoreEmulator(), emulator host will be used.");const c={...i,host:a,ssl:s,emulatorOptions:n};if(!Fr(c,o)&&(r._setSettings(c),n.mockUserToken)){let B,d;if(typeof n.mockUserToken=="string")B=n.mockUserToken,d=dt.MOCK_USER;else{B=vm(n.mockUserToken,(l=r._app)==null?void 0:l.options.projectId);const C=n.mockUserToken.sub||n.mockUserToken.user_id;if(!C)throw new H(F.INVALID_ARGUMENT,"mockUserToken must contain 'sub' or 'user_id' field!");d=new dt(C)}r._authCredentials=new iv(new Q_(B,d))}}/**
 * @license
 * Copyright 2020 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */class Zr{constructor(e,t,n){this.converter=t,this._query=n,this.type="query",this.firestore=e}withConverter(e){return new Zr(this.firestore,e,this._query)}}class Le{constructor(e,t,n){this.converter=t,this._key=n,this.type="document",this.firestore=e}get _path(){return this._key.path}get id(){return this._key.path.lastSegment()}get path(){return this._key.path.canonicalString()}get parent(){return new Nr(this.firestore,this.converter,this._key.path.popLast())}withConverter(e){return new Le(this.firestore,e,this._key)}toJSON(){return{type:Le._jsonSchemaVersion,referencePath:this._key.toString()}}static fromJSON(e,t,n){if(xa(t,Le._jsonSchema))return new Le(e,n||null,new W(pe.fromString(t.referencePath)))}}Le._jsonSchemaVersion="firestore/documentReference/1.0",Le._jsonSchema={type:We("string",Le._jsonSchemaVersion),referencePath:We("string")};class Nr extends Zr{constructor(e,t,n){super(e,t,Ga(n)),this._path=n,this.type="collection"}get id(){return this._query.path.lastSegment()}get path(){return this._query.path.canonicalString()}get parent(){const e=this._path.popLast();return e.isEmpty()?null:new Le(this.firestore,null,new W(e))}withConverter(e){return new Nr(this.firestore,e,this._path)}}function Ux(r,e,...t){if(r=he(r),WE("collection","path",e),r instanceof cl){const n=pe.fromString(e,...t);return qp(n),new Nr(r,null,n)}{if(!(r instanceof Le||r instanceof Nr))throw new H(F.INVALID_ARGUMENT,"Expected first argument to collection() to be a CollectionReference, a DocumentReference or FirebaseFirestore");const n=r._path.child(pe.fromString(e,...t));return qp(n),new Nr(r.firestore,null,n)}}function Gx(r,e,...t){if(r=he(r),arguments.length===1&&(e=Jh.newId()),WE("doc","path",e),r instanceof cl){const n=pe.fromString(e,...t);return jp(n),new Le(r,null,new W(n))}{if(!(r instanceof Le||r instanceof Nr))throw new H(F.INVALID_ARGUMENT,"Expected first argument to doc() to be a CollectionReference, a DocumentReference or FirebaseFirestore");const n=r._path.child(pe.fromString(e,...t));return jp(n),new Le(r.firestore,r instanceof Nr?r.converter:null,new W(n))}}/**
 * @license
 * Copyright 2025 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */class Cd{constructor(e,t){this.pattern=e,this.options=t}isEqual(e){return this.pattern===e.pattern&&this.options===e.options}}/**
 * @license
 * Copyright 2017 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 *//**
 * @license
 * Copyright 2024 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */class Mt{constructor(e){this._values=(e||[]).map((t=>t))}toArray(){return this._values.map((e=>e))}isEqual(e){return(function(n,s){if(n.length!==s.length)return!1;for(let i=0;i<n.length;++i)if(n[i]!==s[i])return!1;return!0})(this._values,e._values)}toJSON(){return{type:Mt._jsonSchemaVersion,vectorValues:this._values}}static fromJSON(e){if(xa(e,Mt._jsonSchema)){if(Array.isArray(e.vectorValues)&&e.vectorValues.every((t=>typeof t=="number")))return new Mt(e.vectorValues);throw new H(F.INVALID_ARGUMENT,"Expected 'vectorValues' field to be a number array")}}}Mt._jsonSchemaVersion="firestore/vectorValue/1.0",Mt._jsonSchema={type:We("string",Mt._jsonSchemaVersion),vectorValues:We("object")};/**
 * @license
 * Copyright 2017 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */const Rv=/^__.*__$/;class bv{constructor(e,t,n){this.data=e,this.fieldMask=t,this.fieldTransforms=n}toMutation(e,t){return this.fieldMask!==null?new cr(e,this.data,this.fieldMask,t,this.fieldTransforms):new Qi(e,this.data,t,this.fieldTransforms)}}class aI{constructor(e,t,n){this.data=e,this.fieldMask=t,this.fieldTransforms=n}toMutation(e,t){return new cr(e,this.data,this.fieldMask,t,this.fieldTransforms)}}function cI(r){switch(r){case 0:case 2:case 1:return!0;case 3:case 4:return!1;default:throw Z(40011,{dataSource:r})}}class pd{constructor(e,t,n,s,i,o){this.settings=e,this.databaseId=t,this.serializer=n,this.ignoreUndefinedProperties=s,i===void 0&&this.validatePath(),this.fieldTransforms=i||[],this.fieldMask=o||[]}get path(){return this.settings.path}get dataSource(){return this.settings.dataSource}contextWith(e){return new pd({...this.settings,...e},this.databaseId,this.serializer,this.ignoreUndefinedProperties,this.fieldTransforms,this.fieldMask)}childContextForField(e){var s;const t=(s=this.path)==null?void 0:s.child(e),n=this.contextWith({path:t,arrayElement:!1});return n.validatePathSegment(e),n}childContextForFieldPath(e){var s;const t=(s=this.path)==null?void 0:s.child(e),n=this.contextWith({path:t,arrayElement:!1});return n.validatePath(),n}childContextForArray(e){return this.contextWith({path:void 0,arrayElement:!0})}createError(e){return pu(e,this.settings.methodName,this.settings.hasConverter||!1,this.path,this.settings.targetDoc)}contains(e){return this.fieldMask.find((t=>e.isPrefixOf(t)))!==void 0||this.fieldTransforms.find((t=>e.isPrefixOf(t.field)))!==void 0}validatePath(){if(this.path)for(let e=0;e<this.path.length;e++)this.validatePathSegment(this.path.get(e))}validatePathSegment(e){if(e.length===0)throw this.createError("Document fields must not be empty");if(cI(this.dataSource)&&Rv.test(e))throw this.createError('Document fields cannot begin and end with "__"')}}class vv{constructor(e,t,n){this.databaseId=e,this.ignoreUndefinedProperties=t,this.serializer=n||il(e)}createContext(e,t,n,s=!1){return new pd({dataSource:e,methodName:t,targetDoc:n,path:rt.emptyPath(),arrayElement:!1,hasConverter:s},this.databaseId,this.serializer,this.ignoreUndefinedProperties)}}function ja(r){const e=r._freezeSettings(),t=il(r._databaseId);return new vv(r._databaseId,!!e.ignoreUndefinedProperties,t)}function gd(r,e,t,n,s,i={}){const o=r.createContext(i.merge||i.mergeFields?2:0,e,t,s);Id("Data must be an object, but it was:",o,n);const a=uI(n,o);let c,l;if(i.merge)c=new Ft(o.fieldMask),l=o.fieldTransforms;else if(i.mergeFields){const B=[];for(const d of i.mergeFields){const C=Gr(e,d,t);if(!o.contains(C))throw new H(F.INVALID_ARGUMENT,`Field '${C}' is specified in your field mask but missing from your input data.`);dI(B,C)||B.push(C)}c=new Ft(B),l=o.fieldTransforms.filter((d=>c.covers(d.field)))}else c=null,l=o.fieldTransforms;return new bv(new ft(a),c,l)}class ul extends ol{_toFieldTransform(e){if(e.dataSource!==2)throw e.dataSource===1?e.createError(`${this._methodName}() can only appear at the top level of your update data`):e.createError(`${this._methodName}() cannot be used with set() unless you pass {merge:true}`);return e.fieldMask.push(e.path),null}isEqual(e){return e instanceof ul}}class md extends ol{_toFieldTransform(e){return new g_(e.path,new Ri)}isEqual(e){return e instanceof md}}function Ed(r,e,t,n){const s=r.createContext(1,e,t);Id("Data must be an object, but it was:",s,n);const i=[],o=ft.empty();$r(n,((c,l)=>{const B=hI(e,c,t);l=he(l);const d=s.childContextForFieldPath(B);if(l instanceof ul)i.push(B);else{const C=Ur(l,d);C!=null&&(i.push(B),o.set(B,C))}}));const a=new Ft(i);return new aI(o,a,s.fieldTransforms)}function _d(r,e,t,n,s,i){const o=r.createContext(1,e,t),a=[Gr(e,n,t)],c=[s];if(i.length%2!=0)throw new H(F.INVALID_ARGUMENT,`Function ${e}() needs to be called with an even number of arguments that alternate between field names and values.`);for(let C=0;C<i.length;C+=2)a.push(Gr(e,i[C])),c.push(i[C+1]);const l=[],B=ft.empty();for(let C=a.length-1;C>=0;--C)if(!dI(l,a[C])){const g=a[C];let m=c[C];m=he(m);const R=o.childContextForFieldPath(g);if(m instanceof ul)l.push(g);else{const O=Ur(m,R);O!=null&&(l.push(g),B.set(g,O))}}const d=new Ft(l);return new aI(B,d,o.fieldTransforms)}function Pv(r,e,t,n=!1){return Ur(t,r.createContext(n?4:3,e))}function Ur(r,e,t){if(BI(r=he(r)))return Id("Unsupported field value:",e,r),uI(r,e);if(r instanceof ol)return(function(s,i){if(!cI(i.dataSource))throw i.createError(`${s._methodName}() can only be used with update() and set()`);if(!i.path)throw i.createError(`${s._methodName}() is not currently supported inside arrays`);const o=s._toFieldTransform(i);o&&i.fieldTransforms.push(o)})(r,e),null;if(r===void 0&&e.ignoreUndefinedProperties)return null;if(e.path&&e.fieldMask.push(e.path),r instanceof Array){if(e.settings.arrayElement&&e.dataSource!==4)throw e.createError("Nested arrays are not supported");return(function(s,i){const o=[];let a=0;for(const c of s){let l=Ur(c,i.childContextForArray(a));l==null&&(l={nullValue:"NULL_VALUE"}),o.push(l),a++}return{arrayValue:{values:o}}})(r,e)}return(function(s,i,o){if((s=he(s))===null)return{nullValue:"NULL_VALUE"};if(typeof s=="number")return tl(i.serializer,s);if(typeof s=="boolean")return{booleanValue:s};if(typeof s=="string")return{stringValue:s};if(s instanceof Date){const a=ye.fromDate(s);return{timestampValue:vs(i.serializer,a)}}if(s instanceof ye){const a=new ye(s.seconds,1e3*Math.floor(s.nanoseconds/1e3));return{timestampValue:vs(i.serializer,a)}}if(lI(s)){const a=ye.fromInstant(s),c=new ye(a.seconds,1e3*Math.floor(a.nanoseconds/1e3));return{timestampValue:vs(i.serializer,c)}}if(s instanceof Sn)return{geoPointValue:{latitude:s.latitude,longitude:s.longitude}};if(s instanceof xt)return s.subtype===0?{bytesValue:rh(i.serializer,s._byteString)}:(function(c,l){const B=l.toUint8Array(),d=new Uint8Array(B.length+1);return d[0]=l.subtype,d.set(B,1),{mapValue:{fields:{[Di]:{bytesValue:rh(c,ve.fromUint8Array(d))}}}}})(i.serializer,s);if(s instanceof Le){const a=i.databaseId,c=s.firestore._databaseId;if(!c.isEqual(a))throw i.createError(`Document reference is for database ${c.projectId}/${c.database} but should be for database ${a.projectId}/${a.database}`);return{referenceValue:cd(s.firestore._databaseId||i.databaseId,s._key.path)}}if(s instanceof Mt)return(function(c,l){const B=c instanceof Mt?c.toArray():c;return{mapValue:{fields:{[Zu]:{stringValue:el},[Ms]:{arrayValue:{values:B.map((C=>{if(typeof C!="number")throw l.createError("VectorValues must only contain numeric values.");return Yh(l.serializer,C)}))}}}}}})(s,i);if(s instanceof Cd)return(function(c){return{mapValue:{fields:{[Tn]:{mapValue:{fields:{[wi]:{stringValue:c.pattern},[yi]:{stringValue:c.options}}}}}}}})(s);if(s instanceof ud)return(function(c){return{mapValue:{fields:{[Us]:{stringValue:c.value}}}}})(s);if(s instanceof hd)return(function(c){return{mapValue:{fields:{[Qr]:gi(c.value)}}}})(s);if(s instanceof Bd)return(function(c){return{mapValue:{fields:{[nr]:{stringValue:c.stringValue}}}}})(s);if(s instanceof ld)return(function(c){return{mapValue:{fields:{[Kn]:{mapValue:{fields:{[ua]:gi(c.seconds),[la]:gi(c.increment)}}}}}}})(s);if(s instanceof zn)return(function(){return{mapValue:{fields:{[Wh]:{nullValue:"NULL_VALUE"}}}}})();if(s instanceof Jn)return(function(){return{mapValue:{fields:{[Va]:{nullValue:"NULL_VALUE"}}}}})();if($_(s))return s._toProto(i.serializer);throw i.createError(`Unsupported field value: ${Xu(s)}`)})(r,e)}function uI(r,e){const t={};return zE(r)?e.path&&e.path.length>0&&e.fieldMask.push(e.path):$r(r,((n,s)=>{const i=Ur(s,e.childContextForField(n));i!=null&&(t[n]=i)})),{mapValue:{fields:t}}}function lI(r){if(typeof r!="object"||r===null)return!1;if(typeof Temporal<"u"&&typeof Temporal.Instant=="function"&&r instanceof Temporal.Instant)return!0;const e=r;return e[Symbol.toStringTag]==="Temporal.Instant"&&typeof e.t=="bigint"}function BI(r){return!(typeof r!="object"||r===null||r instanceof Array||r instanceof Date||r instanceof ye||r instanceof Sn||r instanceof xt||r instanceof Le||r instanceof ol||r instanceof Mt||r instanceof zn||r instanceof Jn||r instanceof hd||r instanceof Bd||r instanceof Cd||r instanceof ud||r instanceof ld||lI(r)||$_(r))}function Id(r,e,t){if(!BI(t)||!ka(t)){const n=Xu(t);throw n==="an object"?e.createError(r+" a custom object"):e.createError(r+" "+n)}}function Gr(r,e,t){if((e=he(e))instanceof Zi)return e._internalPath;if(typeof e=="string")return hI(r,e);throw pu("Field path arguments must be of type string or ",r,!1,void 0,t)}const Sv=new RegExp("[~\\*/\\[\\]]");function hI(r,e,t){if(e.search(Sv)>=0)throw pu(`Invalid field path (${e}). Paths must not contain '~', '*', '/', '[', or ']'`,r,!1,void 0,t);try{return new Zi(...e.split("."))._internalPath}catch{throw pu(`Invalid field path (${e}). Paths must not be empty, begin with '.', end with '.', or contain '..'`,r,!1,void 0,t)}}function pu(r,e,t,n,s){const i=n&&!n.isEmpty(),o=s!==void 0;let a=`Function ${e}() called with invalid data`;t&&(a+=" (via `toFirestore()`)"),a+=". ";let c="";return(i||o)&&(c+=" (found",i&&(c+=` in field ${n}`),o&&(c+=` in document ${s}`),c+=")"),new H(F.INVALID_ARGUMENT,a+r+c)}function dI(r,e){return r.some((t=>t.isEqual(e)))}function fI(r){return typeof r._readUserData=="function"}/**
 * @license
 * Copyright 2025 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */class bt{constructor(e){this.optionDefinitions=e}_getKnownOptions(e,t){const n=ft.empty();for(const s in this.optionDefinitions)if(this.optionDefinitions.hasOwnProperty(s)){const i=this.optionDefinitions[s];if(s in e){const o=e[s];let a;i.nestedOptions&&ka(o)?a={mapValue:{fields:new bt(i.nestedOptions).getOptionsProto(t,o)}}:o&&(a=Ur(o,t)??void 0),a&&n.set(rt.fromServerFormat(i.serverName),a)}}return n}getOptionsProto(e,t,n){const s=this._getKnownOptions(t,e);if(n){const i=new Map(ub(n,((o,a)=>[rt.fromServerFormat(a),o!==void 0?Ur(o,e):null])));s.setAll(i)}return s.value.mapValue.fields??{}}}/**
 * @license
 * Copyright 2024 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */function Nv(r){return typeof r=="object"&&r!==null&&!!("nullValue"in r&&(r.nullValue===null||r.nullValue==="NULL_VALUE")||"booleanValue"in r&&(r.booleanValue===null||typeof r.booleanValue=="boolean")||"integerValue"in r&&(r.integerValue===null||typeof r.integerValue=="number"||typeof r.integerValue=="string")||"doubleValue"in r&&(r.doubleValue===null||typeof r.doubleValue=="number")||"timestampValue"in r&&(r.timestampValue===null||(function(t){return typeof t=="object"&&t!==null&&"seconds"in t&&(t.seconds===null||typeof t.seconds=="number"||typeof t.seconds=="string")&&"nanos"in t&&(t.nanos===null||typeof t.nanos=="number")})(r.timestampValue))||"stringValue"in r&&(r.stringValue===null||typeof r.stringValue=="string")||"bytesValue"in r&&(r.bytesValue===null||r.bytesValue instanceof Uint8Array)||"referenceValue"in r&&(r.referenceValue===null||typeof r.referenceValue=="string")||"geoPointValue"in r&&(r.geoPointValue===null||(function(t){return typeof t=="object"&&t!==null&&"latitude"in t&&(t.latitude===null||typeof t.latitude=="number")&&"longitude"in t&&(t.longitude===null||typeof t.longitude=="number")})(r.geoPointValue))||"arrayValue"in r&&(r.arrayValue===null||(function(t){return typeof t=="object"&&t!==null&&!(!("values"in t)||t.values!==null&&!Array.isArray(t.values))})(r.arrayValue))||"mapValue"in r&&(r.mapValue===null||(function(t){return typeof t=="object"&&t!==null&&!(!("fields"in t)||t.fields!==null&&!ka(t.fields))})(r.mapValue))||"fieldReferenceValue"in r&&(r.fieldReferenceValue===null||typeof r.fieldReferenceValue=="string")||"functionValue"in r&&(r.functionValue===null||(function(t){return typeof t=="object"&&t!==null&&!(!("name"in t)||t.name!==null&&typeof t.name!="string"||!("args"in t)||t.args!==null&&!Array.isArray(t.args))})(r.functionValue))||"pipelineValue"in r&&(r.pipelineValue===null||(function(t){return typeof t=="object"&&t!==null&&!(!("stages"in t)||t.stages!==null&&!Array.isArray(t.stages))})(r.pipelineValue)))}function Hx(){return new md("serverTimestamp")}function Ov(r){return new Mt(r)}/**
 * @license
 * Copyright 2024 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */function J(r){let e;return r instanceof es?r:(e=ka(r)?Vv(r):r instanceof Array?Mv(r):CI(r,void 0),e)}function gB(r){if(r instanceof es)return r;if(r instanceof Mt)return Ea(r);if(Array.isArray(r))return Ea(Ov(r));throw new Error("Unsupported value: "+typeof r)}function ll(r){return JB(r)?Yc(r):J(r)}class es{constructor(){this._protoValueType="ProtoValue"}add(e){return new L("add",[this,J(e)],"add")}asBoolean(){if(this instanceof Hr)return this;if(this instanceof Js)return new gI(this);if(this instanceof Ks)return new Lv(this);if(this instanceof L)return new pI(this);throw new H("invalid-argument",`Conversion of type ${typeof this} to BooleanExpression not supported.`)}subtract(e){return new L("subtract",[this,J(e)],"subtract")}multiply(e){return new L("multiply",[this,J(e)],"multiply")}divide(e){return new L("divide",[this,J(e)],"divide")}mod(e){return new L("mod",[this,J(e)],"mod")}equal(e){return new L("equal",[this,J(e)],"equal").asBoolean()}notEqual(e){return new L("not_equal",[this,J(e)],"notEqual").asBoolean()}lessThan(e){return new L("less_than",[this,J(e)],"lessThan").asBoolean()}lessThanOrEqual(e){return new L("less_than_or_equal",[this,J(e)],"lessThanOrEqual").asBoolean()}greaterThan(e){return new L("greater_than",[this,J(e)],"greaterThan").asBoolean()}greaterThanOrEqual(e){return new L("greater_than_or_equal",[this,J(e)],"greaterThanOrEqual").asBoolean()}arrayConcat(e,...t){const n=[e,...t].map((s=>J(s)));return new L("array_concat",[this,...n],"arrayConcat")}arrayContains(e){return new L("array_contains",[this,J(e)],"arrayContains").asBoolean()}arrayContainsAll(e){const t=Array.isArray(e)?new Lo(e.map(J),"arrayContainsAll"):e;return new L("array_contains_all",[this,t],"arrayContainsAll").asBoolean()}arrayContainsAny(e){const t=Array.isArray(e)?new Lo(e.map(J),"arrayContainsAny"):e;return new L("array_contains_any",[this,t],"arrayContainsAny").asBoolean()}arrayReverse(){return new L("array_reverse",[this])}arrayLength(){return new L("array_length",[this],"arrayLength")}equalAny(e){const t=Array.isArray(e)?new Lo(e.map(J),"equalAny"):e;return new L("equal_any",[this,t],"equalAny").asBoolean()}notEqualAny(e){const t=Array.isArray(e)?new Lo(e.map(J),"notEqualAny"):e;return new L("not_equal_any",[this,t],"notEqualAny").asBoolean()}exists(){return new L("exists",[this],"exists").asBoolean()}charLength(){return new L("char_length",[this],"charLength")}like(e){return new L("like",[this,J(e)],"like").asBoolean()}regexContains(e){return new L("regex_contains",[this,J(e)],"regexContains").asBoolean()}regexFind(e){return new L("regex_find",[this,J(e)],"regexFind")}regexFindAll(e){return new L("regex_find_all",[this,J(e)],"regexFindAll")}regexMatch(e){return new L("regex_match",[this,J(e)],"regexMatch").asBoolean()}stringContains(e){return new L("string_contains",[this,J(e)],"stringContains").asBoolean()}startsWith(e){return new L("starts_with",[this,J(e)],"startsWith").asBoolean()}endsWith(e){return new L("ends_with",[this,J(e)],"endsWith").asBoolean()}toLower(){return new L("to_lower",[this],"toLower")}toUpper(){return new L("to_upper",[this],"toUpper")}trim(e){const t=[this];return e&&t.push(J(e)),new L("trim",t,"trim")}ltrim(e){const t=[this];return e&&t.push(J(e)),new L("ltrim",t,"ltrim")}rtrim(e){const t=[this];return e&&t.push(J(e)),new L("rtrim",t,"rtrim")}type(){return new L("type",[this])}isType(e){return new L("is_type",[this,Ea(e)],"isType").asBoolean()}stringConcat(e,...t){const n=[e,...t].map(J);return new L("string_concat",[this,...n],"stringConcat")}stringIndexOf(e){return new L("string_index_of",[this,J(e)],"stringIndexOf")}stringRepeat(e){return new L("string_repeat",[this,J(e)],"stringRepeat")}stringReplaceAll(e,t){return new L("string_replace_all",[this,J(e),J(t)],"stringReplaceAll")}stringReplaceOne(e,t){return new L("string_replace_one",[this,J(e),J(t)],"stringReplaceOne")}concat(e,...t){const n=[e,...t].map(J);return new L("concat",[this,...n],"concat")}reverse(){return new L("reverse",[this],"reverse")}arrayFilter(e,t){return new L("array_filter",[this,J(e),t],"arrayFilter")}arrayTransform(e,t){return new L("array_transform",[this,J(e),t],"arrayTransform")}arrayTransformWithIndex(e,t,n){return new L("array_transform",[this,J(e),J(t),n],"arrayTransformWithIndex")}arraySlice(e,t){const n=[this,J(e)];return t!==void 0&&n.push(J(t)),new L("array_slice",n,"arraySlice")}arrayFirst(){return new L("array_first",[this],"arrayFirst")}arrayFirstN(e){return new L("array_first_n",[this,J(e)],"arrayFirstN")}arrayLast(){return new L("array_last",[this],"arrayLast")}arrayLastN(e){return new L("array_last_n",[this,J(e)],"arrayLastN")}arrayMaximum(){return new L("maximum",[this],"arrayMaximum")}arrayMaximumN(e){return new L("maximum_n",[this,J(e)],"arrayMaximumN")}arrayMinimum(){return new L("minimum",[this],"arrayMinimum")}arrayMinimumN(e){return new L("minimum_n",[this,J(e)],"arrayMinimumN")}arrayIndexOf(e){return new L("array_index_of",[this,J(e),J("first")],"arrayIndexOf")}arrayLastIndexOf(e){return new L("array_index_of",[this,J(e),J("last")],"arrayLastIndexOf")}arrayIndexOfAll(e){return new L("array_index_of_all",[this,J(e)],"arrayIndexOfAll")}byteLength(){return new L("byte_length",[this],"byteLength")}ceil(){return new L("ceil",[this])}floor(){return new L("floor",[this])}abs(){return new L("abs",[this])}exp(){return new L("exp",[this])}mapGet(e){return new L("map_get",[this,Ea(e)],"mapGet")}mapSet(e,t,...n){const s=[this,J(e),J(t),...n.map(J)];return new L("map_set",s,"mapSet")}mapKeys(){return new L("map_keys",[this],"mapKeys")}mapValues(){return new L("map_values",[this],"mapValues")}mapEntries(){return new L("map_entries",[this],"mapEntries")}getField(e){return new L("get_field",[this,J(e)],"get_field")}count(){return jt._create("count",[this],"count")}sum(){return jt._create("sum",[this],"sum")}average(){return jt._create("average",[this],"average")}minimum(){return jt._create("minimum",[this],"minimum")}maximum(){return jt._create("maximum",[this],"maximum")}first(){return jt._create("first",[this],"first")}last(){return jt._create("last",[this],"last")}arrayAgg(){return jt._create("array_agg",[this],"arrayAgg")}arrayAggDistinct(){return jt._create("array_agg_distinct",[this],"arrayAggDistinct")}countDistinct(){return jt._create("count_distinct",[this],"countDistinct")}logicalMaximum(e,...t){const n=[e,...t];return new L("maximum",[this,...n.map(J)],"logicalMaximum")}logicalMinimum(e,...t){const n=[e,...t];return new L("minimum",[this,...n.map(J)],"minimum")}vectorLength(){return new L("vector_length",[this],"vectorLength")}cosineDistance(e){return new L("cosine_distance",[this,gB(e)],"cosineDistance")}dotProduct(e){return new L("dot_product",[this,gB(e)],"dotProduct")}euclideanDistance(e){return new L("euclidean_distance",[this,gB(e)],"euclideanDistance")}unixMicrosToTimestamp(){return new L("unix_micros_to_timestamp",[this],"unixMicrosToTimestamp")}timestampToUnixMicros(){return new L("timestamp_to_unix_micros",[this],"timestampToUnixMicros")}unixMillisToTimestamp(){return new L("unix_millis_to_timestamp",[this],"unixMillisToTimestamp")}timestampToUnixMillis(){return new L("timestamp_to_unix_millis",[this],"timestampToUnixMillis")}unixSecondsToTimestamp(){return new L("unix_seconds_to_timestamp",[this],"unixSecondsToTimestamp")}timestampToUnixSeconds(){return new L("timestamp_to_unix_seconds",[this],"timestampToUnixSeconds")}timestampAdd(e,t){return new L("timestamp_add",[this,J(e),J(t)],"timestampAdd")}timestampSubtract(e,t){return new L("timestamp_subtract",[this,J(e),J(t)],"timestampSubtract")}timestampDiff(e,t){return new L("timestamp_diff",[this,ll(e),J(t)],"timestampDiff")}timestampExtract(e,t){const n=[this,J(e)];return t&&n.push(J(t)),new L("timestamp_extract",n,"timestampExtract")}documentId(){return new L("document_id",[this],"documentId")}parent(){return new L("parent",[this],"parent")}substring(e,t){const n=J(e);return new L("substring",t===void 0?[this,n]:[this,n,J(t)],"substring")}arrayGet(e){return new L("array_get",[this,J(e)],"arrayGet")}isError(){return new L("is_error",[this],"isError").asBoolean()}ifError(e){const t=new L("if_error",[this,J(e)],"ifError");return e instanceof Hr?t.asBoolean():t}isAbsent(){return new L("is_absent",[this],"isAbsent").asBoolean()}mapRemove(e){return new L("map_remove",[this,J(e)],"mapRemove")}mapMerge(e,...t){const n=J(e),s=t.map(J);return new L("map_merge",[this,n,...s],"mapMerge")}pow(e){return new L("pow",[this,J(e)])}trunc(e){return e===void 0?new L("trunc",[this]):new L("trunc",[this,J(e)],"trunc")}round(e){return e===void 0?new L("round",[this]):new L("round",[this,J(e)],"round")}collectionId(){return new L("collection_id",[this])}length(){return new L("length",[this])}ln(){return new L("ln",[this])}sqrt(){return new L("sqrt",[this])}stringReverse(){return new L("string_reverse",[this])}ifAbsent(e){return new L("if_absent",[this,J(e)],"ifAbsent")}ifNull(e){return new L("if_null",[this,J(e)],"ifNull")}coalesce(e,...t){return new L("coalesce",[this,J(e),...t.map(J)],"coalesce")}join(e){return new L("join",[this,J(e)],"join")}log10(){return new L("log10",[this])}arraySum(){return new L("sum",[this])}split(e){return new L("split",[this,J(e)])}timestampTruncate(e,t){const n=[this,J(e)];return t&&n.push(J(t)),new L("timestamp_trunc",n)}ascending(){return Uv(this)}descending(){return Gv(this)}as(e){return new xv(this,e,"as")}}class jt{constructor(e,t){this.name=e,this.params=t,this.exprType="AggregateFunction",this._protoValueType="ProtoValue"}static _create(e,t,n){const s=new jt(e,t);return s._methodName=n,s}as(e){return new kv(this,e,"as")}over(e){return new yd(this.name,this.params,new mI(e),"over")}_toProto(e){return{functionValue:{name:this.name,args:this.params.map((t=>t._toProto(e)))}}}_readUserData(e){e=this._methodName?e.contextWith({methodName:this._methodName}):e,this.params.forEach((t=>t._readUserData(e)))}}class kv{constructor(e,t,n){this.aggregate=e,this.alias=t,this._methodName=n}_readUserData(e){this.aggregate._readUserData(e)}}class xv{constructor(e,t,n){this.expr=e,this.alias=t,this._methodName=n,this.exprType="AliasedExpression",this.selectable=!0}_readUserData(e){this.expr._readUserData(e)}}class Lo extends es{constructor(e,t){super(),this.di=e,this._methodName=t,this.expressionType="ListOfExpressions"}_toProto(e){return{arrayValue:{values:this.di.map((t=>t._toProto(e)))}}}_readUserData(e){this.di.forEach((t=>t._readUserData(e)))}}class Ks extends es{constructor(e,t){super(),this.fieldPath=e,this._methodName=t,this.expressionType="Field",this.selectable=!0}get _fieldPath(){return this.fieldPath}get fieldName(){return this.fieldPath.canonicalString()}get alias(){return this.fieldName}get expr(){return this}geoDistance(e){return new L("geo_distance",[this,J(e)],"geoDistance")}_toProto(e){return{fieldReferenceValue:this.fieldPath.canonicalString()}}_readUserData(e){}}function Yc(r){return Fv(r,"field")}function Fv(r,e){return new Ks(typeof r=="string"?Dn===r?rv()._internalPath:Gr("field",r):r._internalPath,e)}class Js extends es{constructor(e,t){super(),this.value=e,this._methodName=t,this.expressionType="Constant"}static _fromProto(e){const t=new Js(e,void 0);return t._protoValue=e,t}_toProto(e){return K(this._protoValue!==void 0,237),this._protoValue}_getValue(){return this._protoValue}_readUserData(e){e=this._methodName?e.contextWith({methodName:this._methodName}):e,Nv(this._protoValue)||(this._protoValue=Ur(this.value,e))}}function Ea(r,e){return CI(r,"constant")}function CI(r,e){const t=new Js(r,e);return typeof r=="boolean"?new gI(t):t}class L extends es{constructor(e,t,n,s){super(),this.name=e,this.params=t,this.expressionType="Function",this._optionsProto=void 0,n!==void 0&&(this._methodName=n),s!==void 0&&(this._options=s)}get _optionsUtil(){return new bt({})}_toProto(e){const t={functionValue:{name:this.name,args:this.params.map((n=>n._toProto(e)))}};return this._optionsProto&&(t.functionValue.options=this._optionsProto),t}_readUserData(e){e=this._methodName?e.contextWith({methodName:this._methodName}):e,this.params.forEach((t=>t._readUserData(e))),this._options&&(this._optionsProto=this._optionsUtil.getOptionsProto(e,this._options))}}class Hr extends es{get _methodName(){return this._expr._methodName}countIf(){return jt._create("count_if",[this],"countIf")}not(){return new L("not",[this],"not").asBoolean()}conditional(e,t){return new L("conditional",[this,e,t],"conditional")}ifError(e){const t=J(e),n=new L("if_error",[this,t],"ifError");return t instanceof Hr?n.asBoolean():n}_toProto(e){return this._expr._toProto(e)}_readUserData(e){this._expr._readUserData(e)}}class pI extends Hr{constructor(e){super(),this._expr=e,this.expressionType="Function"}}class gI extends Hr{constructor(e){super(),this._expr=e,this.expressionType="Constant"}_getValue(){return this._expr._getValue()}}class Lv extends Hr{constructor(e){super(),this._expr=e,this.expressionType="Field"}}function Vv(r,e){const t=[];for(const n in r)if(Object.prototype.hasOwnProperty.call(r,n)){const s=r[n];t.push(Ea(n)),t.push(J(s))}return new L("map",t,"map")}function Mv(r){return(function(t,n){return new L("array",t.map((s=>J(s))),n)})(r,"array")}function Uv(r){return new wd(ll(r),"ascending","ascending")}function Gv(r){return new wd(ll(r),"descending","descending")}class wd{constructor(e,t,n){this.expr=e,this.direction=t,this._methodName=n,this._protoValueType="ProtoValue"}_toProto(e){return{mapValue:{fields:{direction:Cu(this.direction),expression:this.expr._toProto(e)}}}}_readUserData(e){this.expr._readUserData(e)}}function bc(r){return r instanceof es}class mI{constructor(e){this._protoValueType="ProtoValue";const t=e.sort;this.partition=(e.partition??[]).map(ll),this.sort=t===void 0?[]:Array.isArray(t)?t:[t],this.documents=e.documents,this.range=e.range}_toProto(e){const t={};return this.partition.length>0&&(t.partition={arrayValue:{values:this.partition.map((n=>n._toProto(e)))}}),this.sort.length>0&&(t.sort={arrayValue:{values:this.sort.map((n=>n._toProto(e)))}}),this.documents!==void 0&&(t.documents=this.frameToProto(e,this.documents)),this.range!==void 0&&(t.range=this.frameToProto(e,this.range)),{mapValue:{fields:t}}}_readUserData(e){this.partition.forEach((t=>t._readUserData(e))),this.sort.forEach((t=>t._readUserData(e)));for(const t of[this.documents,this.range]){if(t===void 0)continue;bc(t.preceding)&&t.preceding._readUserData(e),bc(t.following)&&t.following._readUserData(e);const n=t.unit;n!==void 0&&bc(n)&&n._readUserData(e)}}frameToProto(e,t){const n={};t.preceding!==void 0&&(n.preceding=this.frameBoundToProto(e,t.preceding,"preceding")),t.following!==void 0&&(n.following=this.frameBoundToProto(e,t.following,"following"));const s=t.unit;return s!==void 0&&(n.unit=JB(s)?Cu(s):s._toProto(e)),{mapValue:{fields:n}}}frameBoundToProto(e,t,n){if(typeof t=="number")return tl(e,t);if(JB(t))return Cu(t);if(bc(t))return t._toProto(e);throw new H("invalid-argument",`Invalid window frame bound: '${n}'. Expected a number, 'current', 'unbounded', or an Expression.`)}}class yd{constructor(e,t=[],n,s){this.name=e,this.params=t,this.window=n,this._methodName=s,this.exprType="WindowFunction",this._protoValueType="ProtoValue"}over(e){return new yd(this.name,this.params,new mI(e),this._methodName??"over")}as(e){return new Hv(this,e,"as")}_toProto(e){const t={functionValue:{name:this.name,args:this.params.map((n=>n._toProto(e)))}};return this.window===void 0?t:{functionValue:{name:"over",args:[t,this.window._toProto(e)]}}}_readUserData(e){var t;e=this._methodName?e.contextWith({methodName:this._methodName}):e,this.params.forEach((n=>n._readUserData(e))),(t=this.window)==null||t._readUserData(e)}}class Hv{constructor(e,t,n){this.windowFunction=e,this.alias=t,this._methodName=n}_readUserData(e){this.windowFunction._readUserData(e)}}class Qt{constructor(e){this.optionsProto=void 0,{rawOptions:this.rawOptions,...this.knownOptions}=e}_readUserData(e){this.optionsProto=this._optionsUtil.getOptionsProto(e,this.knownOptions,this.rawOptions)}_toProto(e){return{name:this._name,options:this.optionsProto}}}class EI extends Qt{get _name(){return"add_fields"}get _optionsUtil(){return new bt({})}constructor(e,t){super(t),this.fields=e}_toProto(e){return{...super._toProto(e),args:[ma(e,this.fields)]}}_readUserData(e){super._readUserData(e),qr(this.fields,e)}}class _I extends Qt{get _name(){return"aggregate"}get _optionsUtil(){return new bt({})}constructor(e,t,n){super(n),this.groups=e,this.accumulators=t}_toProto(e){return{...super._toProto(e),args:[ma(e,this.accumulators),ma(e,this.groups)]}}_readUserData(e){super._readUserData(e),qr(this.groups,e),qr(this.accumulators,e)}}class II extends Qt{get _name(){return"distinct"}get _optionsUtil(){return new bt({})}constructor(e,t){super(t),this.groups=e}_toProto(e){return{...super._toProto(e),args:[ma(e,this.groups)]}}_readUserData(e){super._readUserData(e),qr(this.groups,e)}}class qa extends Qt{get _name(){return"collection"}get _optionsUtil(){return new bt({forceIndex:{serverName:"force_index"}})}constructor(e,t){super(t),this.pi=qv(e)}_toProto(e){return{...super._toProto(e),args:[{referenceValue:this.pi}]}}_readUserData(e){super._readUserData(e)}}class Ka extends Qt{get _name(){return"collection_group"}get _optionsUtil(){return new bt({forceIndex:{serverName:"force_index"}})}constructor(e,t){super(t),this.collectionId=e}_toProto(e){return{...super._toProto(e),args:[{referenceValue:""},{stringValue:this.collectionId}]}}_readUserData(e){super._readUserData(e)}}class Bl extends Qt{get _name(){return"database"}get _optionsUtil(){return new bt({})}_toProto(e){return{...super._toProto(e)}}_readUserData(e){super._readUserData(e)}}class hl extends Qt{get _name(){return"documents"}get _optionsUtil(){return new bt({})}constructor(e,t){if(super(t),!e||e.length===0)throw new H(F.INVALID_ARGUMENT,"Empty document paths are not allowed in DocumentsSource");const n=e.map((i=>i.startsWith("/")?i:"/"+i)),s=new Set(n);if(s.size!==n.length)throw new H(F.INVALID_ARGUMENT,"Duplicate document paths are not allowed in DocumentsSource");this.gi=n,this.yi=s}_toProto(e){return{...super._toProto(e),args:this.gi.map((t=>({referenceValue:t})))}}_readUserData(e){super._readUserData(e)}}class Ja extends Qt{get _name(){return"where"}get _optionsUtil(){return new bt({})}constructor(e,t){super(t),this.condition=e}_toProto(e){return{...super._toProto(e),args:[this.condition._toProto(e)]}}_readUserData(e){super._readUserData(e),qr(this.condition,e)}}class jr extends Qt{get _name(){return"limit"}get _optionsUtil(){return new bt({})}constructor(e,t){K(!isNaN(e)&&e!==1/0&&e!==-1/0,34860),super(t),this.limit=e}_toProto(e){return{...super._toProto(e),args:[tl(e,this.limit)]}}}class Ag extends Qt{get _name(){return"offset"}get _optionsUtil(){return new bt({})}constructor(e,t){super(t),this.offset=e}_toProto(e){return{...super._toProto(e),args:[tl(e,this.offset)]}}}class jv extends Qt{get _name(){return"select"}get _optionsUtil(){return new bt({})}constructor(e,t){super(t),this.selections=e}_toProto(e){return{...super._toProto(e),args:[ma(e,this.selections)]}}_readUserData(e){super._readUserData(e),qr(this.selections,e)}}class bn extends Qt{get _name(){return"sort"}get _optionsUtil(){return new bt({})}constructor(e,t){super(t),this.orderings=e}_toProto(e){return{...super._toProto(e),args:this.orderings.map((t=>t._toProto(e)))}}_readUserData(e){super._readUserData(e),qr(this.orderings,e)}}class Dd extends Qt{get _name(){return"replace_with"}get _optionsUtil(){return new bt({})}constructor(e,t){super(t),this.map=e}_toProto(e){return{...super._toProto(e),args:[this.map._toProto(e),Cu(Dd.bi)]}}_readUserData(e){super._readUserData(e),qr(this.map,e)}}Dd.bi="full_replace";function qv(r){const e=typeof r=="string"?r:r.path;return e.startsWith("/")?e:"/"+e}function qr(r,e){return fI(r)?r._readUserData(e):Array.isArray(r)?r.forEach((t=>t._readUserData(e))):r instanceof Map?r.forEach((t=>t._readUserData(e))):Object.values(r).forEach((t=>t._readUserData(e))),r}/**
 * @license
 * Copyright 2026 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */class $o{constructor(e,t,n,s){this._db=e,this.userDataReader=t,this._userDataWriter=n,this.stages=s}Ci(e,t){const n=this.userDataReader.createContext(3,e);return fI(t)?t._readUserData(n):Array.isArray(t)?t.forEach((s=>s._readUserData(n))):t.forEach((s=>s._readUserData(n))),t}where(e){const t=this.stages.map((n=>n));return this.Ci("where",e),t.push(new Ja(e,{})),new $o(this._db,this.userDataReader,this._userDataWriter,t)}limit(e){const t=this.stages.map((n=>n));return t.push(new jr(e,{})),new $o(this._db,this.userDataReader,this._userDataWriter,t)}sort(e,...t){const n=this.stages.map((s=>s));return"orderings"in e?n.push(new bn(this.Ci("sort",e.orderings),{})):n.push(new bn(this.Ci("sort",[e,...t]),{})),new $o(this._db,this.userDataReader,this._userDataWriter,n)}Fi(e){return{pipeline:{stages:this.stages.map((t=>t._toProto(e)))}}}}// Copyright 2024 Google LLC* @license
class Tt{constructor(e,t,n){this.serializer=e,this.stages=t,this.listenOptions=n,this.isCorePipeline=!0}getPipelineCollection(){return za(this)}getPipelineCollectionGroup(){return Td(this)}getPipelineCollectionId(){return wI(this)}getPipelineDocuments(){return gu(this)}getPipelineFlavor(){return(function(t){let n="exact";return t.stages.forEach(((s,i)=>{s._name!==II.name&&s._name!==_I.name||(n="keyless"),s._name===jv.name&&n==="exact"&&(n="augmented"),s._name===EI.name&&i<t.stages.length-1&&n==="exact"&&(n="augmented")})),n})(this)}getPipelineSourceType(){return Qn(this)}}function Qn(r){const e=r.stages[0];return e instanceof qa||e instanceof Ka||e instanceof Bl||e instanceof hl?e._name:"unknown"}function za(r){if(Qn(r)==="collection")return r.stages[0].pi}function Td(r){if(Qn(r)==="collection_group")return r.stages[0].collectionId}function wI(r){switch(Qn(r)){case"collection":return pe.fromString(za(r)).lastSegment();case"collection_group":return Td(r);default:return}}function gu(r){if(Qn(r)==="documents")return r.stages[0].gi}class b{constructor(e,t){this.type=e,this.value=t}static Oi(){return new b("ERROR",void 0)}static Mi(){return new b("UNSET",void 0)}static Ni(){return new b("NULL",rr)}static newValue(e){return Jt(e)?new b("NULL",rr):(function(n){return!!n&&"booleanValue"in n})(e)?new b("BOOLEAN",e):An(e)?new b("INT",e):Rn(e)?new b("DOUBLE",e):(function(n){return!!n&&"timestampValue"in n&&!!n.timestampValue})(e)?new b("TIMESTAMP",e):(function(n){return!!n&&"stringValue"in n})(e)?new b("STRING",e):(function(n){return!!n&&"bytesValue"in n})(e)?new b("BYTES",e):e.referenceValue?new b("REFERENCE",e):e.geoPointValue?new b("GEO_POINT",e):Mr(e)?new b("ARRAY",e):WB(e)?new b("VECTOR",e):bs(e)?new b("MAP",e):new b("ERROR",void 0)}Bi(){return this.type==="ERROR"||this.type==="UNSET"}Li(){return this.type==="NULL"}}function Qo(r){if(!r.Bi())return r.value}function yI(r){return r instanceof Hr?r._expr:r}function ce(r){if((r=yI(r))instanceof Ks)return new Kv(r);if(r instanceof Js)return new Jv(r);if(r instanceof Lo)return new zv(r);if(r instanceof L){if(r.name==="add")return new Qv(r);if(r.name==="subtract")return new Yv(r);if(r.name==="multiply")return new Xv(r);if(r.name==="divide")return new Zv(r);if(r.name==="mod")return new eP(r);if(r.name==="and")return new tP(r);if(r.name==="equal")return new dP(r);if(r.name==="not_equal")return new fP(r);if(r.name==="less_than")return new CP(r);if(r.name==="less_than_or_equal")return new pP(r);if(r.name==="greater_than")return new gP(r);if(r.name==="greater_than_or_equal")return new mP(r);if(r.name==="array_concat")return new EP(r);if(r.name==="array_reverse")return new _P(r);if(r.name==="array_contains")return new IP(r);if(r.name==="array_contains_all")return new wP(r);if(r.name==="array_contains_any")return new yP(r);if(r.name==="array_length")return new DP(r);if(r.name==="array_element")return new TP(r);if(r.name==="equal_any")return new DI(r);if(r.name==="not_equal_any")return new rP(r);if(r.name==="is_nan")return new sP(r);if(r.name==="is_not_nan")return new iP(r);if(r.name==="is_null")return new oP(r);if(r.name==="is_not_null")return new aP(r);if(r.name==="is_error")return new cP(r);if(r.name==="exists")return new uP(r);if(r.name==="not")return new dl(r);if(r.name==="or")return new nP(r);if(r.name==="xor")return new Ad(r);if(r.name==="conditional")return new lP(r);if(r.name==="maximum")return new BP(r);if(r.name==="minimum")return new hP(r);if(r.name==="reverse")return new AP(r);if(r.name==="replace_first")return new RP(r);if(r.name==="replace_all")return new bP(r);if(r.name==="char_length")return new vP(r);if(r.name==="byte_length")return new PP(r);if(r.name==="like")return new SP(r);if(r.name==="regex_contains")return new NP(r);if(r.name==="regex_match")return new OP(r);if(r.name==="string_contains")return new kP(r);if(r.name==="starts_with")return new xP(r);if(r.name==="ends_with")return new FP(r);if(r.name==="to_lower")return new LP(r);if(r.name==="to_upper")return new VP(r);if(r.name==="trim")return new MP(r);if(r.name==="string_concat")return new UP(r);if(r.name==="map_get")return new GP(r);if(r.name==="cosine_distance")return new HP(r);if(r.name==="dot_product")return new jP(r);if(r.name==="euclidean_distance")return new qP(r);if(r.name==="vector_length")return new KP(r);if(r.name==="unix_micros_to_timestamp")return new QP(r);if(r.name==="timestamp_to_unix_micros")return new ZP(r);if(r.name==="unix_millis_to_timestamp")return new YP(r);if(r.name==="timestamp_to_unix_millis")return new eS(r);if(r.name==="unix_seconds_to_timestamp")return new XP(r);if(r.name==="timestamp_to_unix_seconds")return new tS(r);if(r.name==="timestamp_add")return new nS(r);if(r.name==="timestamp_subtract")return new rS(r)}throw new Error(`Unknown Expr : ${r}`)}class Kv{constructor(e){this.expr=e}evaluate(e,t){if(this.expr.fieldName===Dn)return b.newValue({referenceValue:ki(e.serializer,t.key)});if(this.expr.fieldName==="__update_time__")return b.newValue({timestampValue:Qc(e.serializer,t.version)});if(this.expr.fieldName==="__create_time__")return b.newValue({timestampValue:Qc(e.serializer,t.createTime)});const n=t.data.field(this.expr._fieldPath);return n?zh(n)?b.newValue((function(i,o){if(i.serverTimestampBehavior==="estimate")return{timestampValue:Qc(i.serializer,ne.fromTimestamp(_i(o)))};if(i.serverTimestampBehavior==="previous"){const a=Fa(o);if(a)return a}return{nullValue:"NULL_VALUE"}})(e,n)):b.newValue(n):b.Mi()}}class Jv{constructor(e){this.expr=e}evaluate(e,t){return b.newValue(this.expr._getValue())}}class zv{constructor(e){this.expr=e}evaluate(e,t){const n=this.expr.di.map((s=>ce(s).evaluate(e,t)));return n.some((s=>s.Bi()))?b.Oi():b.newValue({arrayValue:{values:n.map((s=>s.value))}})}}function It(r){return Rn(r)?Number(r.doubleValue):Number(r.integerValue)}function Fn(r){return BigInt(r.integerValue)}const Wv=BigInt("0x7fffffffffffffff"),$v=-BigInt("0x8000000000000000");class Wa{constructor(e){this.expr=e}evaluate(e,t){K(this.expr.params.length>=2,24778);const n=ce(this.expr.params[0]).evaluate(e,t),s=ce(this.expr.params[1]).evaluate(e,t);let i=this.$i(n,s);for(const o of this.expr.params.slice(2)){const a=ce(o).evaluate(e,t);i=this.$i(i,a)}return i}$i(e,t){if(e.Bi()||t.Bi())return b.Oi();if(e.Li()||t.Li())return b.Ni();const n=e.value,s=t.value;if(!Rn(n)&&!An(n)||!Rn(s)&&!An(s))return b.Oi();if(Rn(n)||Rn(s)){const i=this.Ui(n,s);return i?b.newValue(i):b.Oi()}if(An(n)&&An(s)){const i=this.ki(n,s);return i===void 0?b.Oi():typeof i=="number"?b.newValue({doubleValue:i}):i<$v||i>Wv?b.Oi():b.newValue({integerValue:`${i}`})}return b.Oi()}}function ir(r,e){return Ze(r)!==Ze(e)?"TYPE_MISMATCH":pt(r)||pt(e)?"NOT_EQ":Jt(r)&&Jt(e)?"EQ":Jt(r)||Jt(e)?"NULL":Mr(r)&&Mr(e)?(function(n,s){var o,a,c;if(((o=n.values)==null?void 0:o.length)!==((a=s.values)==null?void 0:a.length))return"NOT_EQ";let i=!1;for(let l=0;l<(((c=n.values)==null?void 0:c.length)??0);l++){const B=n.values[l],d=s.values[l];switch(ir(B,d)){case"EQ":break;case"NOT_EQ":case"TYPE_MISMATCH":return"NOT_EQ";case"NULL":i=!0;break;default:Z(44609,{Qi:B,qi:d})}}return i?"NULL":"EQ"})(r.arrayValue,e.arrayValue):WB(r)&&WB(e)||bs(r)&&bs(e)?(function(n,s){const i=n.fields||{},o=s.fields||{};if(Vs(i)!==Vs(o))return"NOT_EQ";let a=!1;for(const c in i)if(i.hasOwnProperty(c)){if(o[c]===void 0)return"NOT_EQ";switch(ir(i[c],o[c])){case"NOT_EQ":case"TYPE_MISMATCH":return"NOT_EQ";case"NULL":a=!0}}return a?"NULL":"EQ"})(r.mapValue,e.mapValue):(function(n,s){return cn(n,s,{be:!1,ye:!0,we:!0})})(r,e)?"EQ":"NOT_EQ"}class Qv extends Wa{ki(e,t){return Fn(e)+Fn(t)}Ui(e,t){return{doubleValue:It(e)+It(t)}}}class Yv extends Wa{constructor(e){super(e),this.expr=e}ki(e,t){return Fn(e)-Fn(t)}Ui(e,t){return{doubleValue:It(e)-It(t)}}}class Xv extends Wa{constructor(e){super(e),this.expr=e}ki(e,t){return Fn(e)*Fn(t)}Ui(e,t){return{doubleValue:It(e)*It(t)}}}class Zv extends Wa{constructor(e){super(e),this.expr=e}ki(e,t){const n=Fn(t);if(n!==BigInt(0))return Fn(e)/n}Ui(e,t){const n=It(t);return n===0?{doubleValue:Ii(n)?Number.NEGATIVE_INFINITY:Number.POSITIVE_INFINITY}:{doubleValue:It(e)/n}}}class eP extends Wa{constructor(e){super(e),this.expr=e}ki(e,t){const n=Fn(t);if(n!==BigInt(0))return Fn(e)%n}Ui(e,t){const n=It(t);if(n!==0)return{doubleValue:It(e)%n}}}class tP{constructor(e){this.expr=e}evaluate(e,t){var i;let n=!1,s=!1;for(const o of this.expr.params){const a=ce(o).evaluate(e,t);switch(a.type){case"BOOLEAN":if(!((i=a.value)!=null&&i.booleanValue))return b.newValue(Ct);break;case"NULL":s=!0;break;default:n=!0}}return n?b.Oi():s?b.Ni():b.newValue(Ut)}}class dl{constructor(e){this.expr=e}evaluate(e,t){var s;K(this.expr.params.length===1,9634);const n=ce(this.expr.params[0]).evaluate(e,t);switch(n.type){case"BOOLEAN":return b.newValue({booleanValue:!((s=n.value)!=null&&s.booleanValue)});case"NULL":return b.Ni();default:return b.Oi()}}}class nP{constructor(e){this.expr=e}evaluate(e,t){var i;let n=!1,s=!1;for(const o of this.expr.params){const a=ce(o).evaluate(e,t);switch(a.type){case"BOOLEAN":if((i=a.value)!=null&&i.booleanValue)return b.newValue(Ut);break;case"NULL":s=!0;break;default:n=!0}}return n?b.Oi():s?b.Ni():b.newValue(Ct)}}class Ad{constructor(e){this.expr=e}evaluate(e,t){var i;let n=!1,s=!1;for(const o of this.expr.params){const a=ce(o).evaluate(e,t);switch(a.type){case"BOOLEAN":n=Ad.xor(n,!!((i=a.value)!=null&&i.booleanValue));break;case"NULL":s=!0;break;default:return b.Oi()}}return s?b.Ni():b.newValue({booleanValue:n})}static xor(e,t){return(e||t)&&!(e&&t)}}class DI{constructor(e){this.expr=e}evaluate(e,t){var o,a;K(this.expr.params.length===2,55094);let n=!1;const s=ce(this.expr.params[0]).evaluate(e,t);switch(s.type){case"NULL":n=!0;break;case"ERROR":case"UNSET":return b.Oi()}const i=ce(this.expr.params[1]).evaluate(e,t);switch(i.type){case"ARRAY":break;case"NULL":n=!0;break;default:return b.Oi()}if(n)return b.Ni();for(const c of((a=(o=i.value)==null?void 0:o.arrayValue)==null?void 0:a.values)??[])switch(Jt(s.value)&&Jt(c)?"EQ":ir(s.value,c)){case"EQ":return b.newValue(Ut);case"NOT_EQ":case"TYPE_MISMATCH":break;case"NULL":n=!0;break;default:Z(44608,{value:s.value,candidate:c})}return n?b.Ni():b.newValue(Ct)}}class rP{constructor(e){this.expr=e}evaluate(e,t){return new dl(new L("not",[new L("equal_any",this.expr.params)])).evaluate(e,t)}}class sP{constructor(e){this.expr=e}evaluate(e,t){K(this.expr.params.length===1,23322);const n=ce(this.expr.params[0]).evaluate(e,t);switch(n.type){case"INT":return b.newValue(Ct);case"DOUBLE":return b.newValue({booleanValue:isNaN(It(n.value))});case"NULL":return b.Ni();default:return b.Oi()}}}class iP{constructor(e){this.expr=e}evaluate(e,t){return K(this.expr.params.length===1,50406),new dl(new L("not",[new L("is_nan",this.expr.params)])).evaluate(e,t)}}class oP{constructor(e){this.expr=e}evaluate(e,t){switch(K(this.expr.params.length===1,23123),ce(this.expr.params[0]).evaluate(e,t).type){case"NULL":return b.newValue(Ut);case"UNSET":case"ERROR":return b.Oi();default:return b.newValue(Ct)}}}class aP{constructor(e){this.expr=e}evaluate(e,t){return K(this.expr.params.length===1,23167),new dl(new L("not",[new L("is_null",this.expr.params)])).evaluate(e,t)}}class cP{constructor(e){this.expr=e}evaluate(e,t){return K(this.expr.params.length===1,5228),ce(this.expr.params[0]).evaluate(e,t).type==="ERROR"?b.newValue(Ut):b.newValue(Ct)}}class uP{constructor(e){this.expr=e}evaluate(e,t){switch(K(this.expr.params.length===1,6877),ce(this.expr.params[0]).evaluate(e,t).type){case"ERROR":return b.Oi();case"UNSET":return b.newValue(Ct);default:return b.newValue(Ut)}}}class lP{constructor(e){this.expr=e}evaluate(e,t){var s;K(this.expr.params.length===3,11706);const n=ce(this.expr.params[0]).evaluate(e,t);switch(n.type){case"BOOLEAN":return(s=n.value)!=null&&s.booleanValue?ce(this.expr.params[1]).evaluate(e,t):ce(this.expr.params[2]).evaluate(e,t);case"NULL":return ce(this.expr.params[2]).evaluate(e,t);default:return b.Oi()}}}class BP{constructor(e){this.expr=e}evaluate(e,t){const n=this.expr.params.map((i=>ce(i).evaluate(e,t)));let s;for(const i of n)switch(i.type){case"ERROR":case"UNSET":case"NULL":continue;default:s=s===void 0||Rt(i.value,s.value)>0?i:s}return s===void 0?b.Ni():s}}class hP{constructor(e){this.expr=e}evaluate(e,t){const n=this.expr.params.map((i=>ce(i).evaluate(e,t)));let s;for(const i of n)switch(i.type){case"ERROR":case"UNSET":case"NULL":continue;default:s=s===void 0||Rt(i.value,s.value)<0?i:s}return s===void 0?b.Ni():s}}class eo{constructor(e){this.expr=e}evaluate(e,t){K(this.expr.params.length===2,31033,`${this.expr.name}() function should have exactly 2 params`);const n=ce(this.expr.params[0]).evaluate(e,t);switch(n.type){case"ERROR":case"UNSET":return b.Oi()}const s=ce(this.expr.params[1]).evaluate(e,t);switch(s.type){case"ERROR":case"UNSET":return b.Oi()}return this.Ki(n,s)}}class dP extends eo{constructor(e){super(e),this.expr=e}Ki(e,t){if(e.Li()&&t.Li())return b.newValue(Ut);if(e.Li()||t.Li()||pt(e.value)||pt(t.value)||Ze(e.value)!==Ze(t.value))return b.newValue(Ct);switch(ir(e.value,t.value)){case"EQ":return b.newValue(Ut);case"NOT_EQ":return b.newValue(Ct);case"NULL":return b.Ni();default:Z(44615,{left:e,right:t})}}}class fP extends eo{constructor(e){super(e),this.expr=e}Ki(e,t){switch(ir(e.value,t.value)){case"EQ":return b.newValue(Ct);case"NOT_EQ":case"TYPE_MISMATCH":return b.newValue(Ut);case"NULL":return b.Ni();default:Z(44614,{left:e,right:t})}}}class CP extends eo{constructor(e){super(e),this.expr=e}Ki(e,t){return Ze(e.value)!==Ze(t.value)||pt(e.value)||pt(t.value)?b.newValue(Ct):b.newValue({booleanValue:Rt(e.value,t.value)<0})}}class pP extends eo{constructor(e){super(e),this.expr=e}Ki(e,t){return Ze(e.value)!==Ze(t.value)||pt(e.value)||pt(t.value)?b.newValue(Ct):ir(e.value,t.value)==="EQ"?b.newValue(Ut):b.newValue({booleanValue:Rt(e.value,t.value)<0})}}class gP extends eo{constructor(e){super(e),this.expr=e}Ki(e,t){return Ze(e.value)!==Ze(t.value)||pt(e.value)||pt(t.value)?b.newValue(Ct):b.newValue({booleanValue:Rt(e.value,t.value)>0})}}class mP extends eo{constructor(e){super(e),this.expr=e}Ki(e,t){return Ze(e.value)!==Ze(t.value)||pt(e.value)||pt(t.value)?b.newValue(Ct):ir(e.value,t.value)==="EQ"?b.newValue(Ut):b.newValue({booleanValue:Rt(e.value,t.value)>0})}}class EP{constructor(e){this.expr=e}evaluate(e,t){throw new Error("Unimplemented")}}class _P{constructor(e){this.expr=e}evaluate(e,t){var s;K(this.expr.params.length===1,216);const n=ce(this.expr.params[0]).evaluate(e,t);switch(n.type){case"NULL":return b.Ni();case"ARRAY":{const i=((s=n.value.arrayValue)==null?void 0:s.values)??[];return b.newValue({arrayValue:{values:[...i].reverse()}})}default:return b.Oi()}}}class IP{constructor(e){this.expr=e}evaluate(e,t){return K(this.expr.params.length===2,52884),new DI(new L("eq_any",[this.expr.params[1],this.expr.params[0]])).evaluate(e,t)}}class wP{constructor(e){this.expr=e}evaluate(e,t){var c,l,B,d;K(this.expr.params.length===2,1392);let n=!1;const s=ce(this.expr.params[0]).evaluate(e,t);switch(s.type){case"ARRAY":break;case"NULL":n=!0;break;default:return b.Oi()}const i=ce(this.expr.params[1]).evaluate(e,t);switch(i.type){case"ARRAY":break;case"NULL":n=!0;break;default:return b.Oi()}if(n)return b.Ni();const o=((l=(c=i.value)==null?void 0:c.arrayValue)==null?void 0:l.values)??[],a=((d=(B=s.value)==null?void 0:B.arrayValue)==null?void 0:d.values)??[];for(const C of o){let g=!1;n=!1;for(const m of a){switch(Jt(C)&&Jt(m)?"EQ":ir(C,m)){case"EQ":g=!0;break;case"NOT_EQ":case"TYPE_MISMATCH":break;case"NULL":n=!0;break;default:Z(44613,{value:m,search:C})}if(g)break}if(!g)return b.newValue(Ct)}return b.newValue(Ut)}}class yP{constructor(e){this.expr=e}evaluate(e,t){var c,l,B,d;K(this.expr.params.length===2,2680);let n=!1;const s=ce(this.expr.params[0]).evaluate(e,t);switch(s.type){case"ARRAY":break;case"NULL":n=!0;break;default:return b.Oi()}const i=ce(this.expr.params[1]).evaluate(e,t);switch(i.type){case"ARRAY":break;case"NULL":n=!0;break;default:return b.Oi()}if(n)return b.Ni();const o=((l=(c=i.value)==null?void 0:c.arrayValue)==null?void 0:l.values)??[],a=((d=(B=s.value)==null?void 0:B.arrayValue)==null?void 0:d.values)??[];for(const C of a)for(const g of o)switch(Jt(C)&&Jt(g)?"EQ":ir(C,g)){case"EQ":return b.newValue(Ut);case"NOT_EQ":case"TYPE_MISMATCH":break;case"NULL":n=!0;break;default:Z(60403,{value:C,search:g})}return n?b.Ni():b.newValue(Ct)}}class DP{constructor(e){this.expr=e}evaluate(e,t){var s,i,o;K(this.expr.params.length===1,38605);const n=ce(this.expr.params[0]).evaluate(e,t);switch(n.type){case"NULL":return b.Ni();case"ARRAY":return b.newValue({integerValue:`${((o=(i=(s=n.value)==null?void 0:s.arrayValue)==null?void 0:i.values)==null?void 0:o.length)??0}`});default:return b.Oi()}}}class TP{constructor(e){this.expr=e}evaluate(e,t){throw new Error("Unimplemented")}}class AP{constructor(e){this.expr=e}evaluate(e,t){var s,i;K(this.expr.params.length===1,1508);const n=ce(this.expr.params[0]).evaluate(e,t);switch(n.type){case"NULL":return b.Ni();case"BYTES":{const o=(s=n.value)==null?void 0:s.bytesValue;if(typeof o=="string"){const a=ve.fromBase64String(o).toUint8Array();return a.reverse(),b.newValue({bytesValue:ve.fromUint8Array(a).toBase64()})}return b.newValue({bytesValue:new Uint8Array(o).reverse()})}case"STRING":{const o=(i=n.value)==null?void 0:i.stringValue,a=new Intl.__PRIVATE_Segmenter(void 0,{granularity:"grapheme"}).segment(o),c=Array.from(a,(l=>l.segment)).reverse();return b.newValue({stringValue:c.join("")})}default:return b.Oi()}}}class RP{constructor(e){this.expr=e}evaluate(e,t){throw new Error("Unimplemented")}}class bP{constructor(e){this.expr=e}evaluate(e,t){throw new Error("Unimplemented")}}class vP{constructor(e){this.expr=e}evaluate(e,t){K(this.expr.params.length===1,19400);const n=ce(this.expr.params[0]).evaluate(e,t);switch(n.type){case"NULL":return b.Ni();case"STRING":{const s=(function(o){let a=0;for(let c=0;c<o.length;c++){const l=o.codePointAt(c);if(l===void 0)return;if(l<=65535)if(l>=55296&&l<=57343)if(l<=56319){const B=o.codePointAt(c+1);B!==void 0&&B>=56320&&B<=57343?(a+=1,c++):a+=1}else a+=1;else a+=1;else{if(!(l<=1114111))return;a+=1,c++}}return a})(n.value.stringValue);return s===void 0?b.Oi():b.newValue({integerValue:s})}default:return b.Oi()}}}class PP{constructor(e){this.expr=e}evaluate(e,t){var s,i;K(this.expr.params.length===1,8486);const n=ce(this.expr.params[0]).evaluate(e,t);switch(n.type){case"BYTES":{const o=(s=n.value)==null?void 0:s.bytesValue;return typeof o=="string"?b.newValue({integerValue:ve.fromBase64String(o).toUint8Array().length}):b.newValue({integerValue:new Uint8Array(o).length})}case"STRING":{const o=(function(c){let l=0;for(let B=0;B<c.length;B++){const d=c.codePointAt(B);if(d===void 0)return;if(d>=55296&&d<=57343){if(!(d<=56319))return;{const C=c.codePointAt(B+1);if(C===void 0||!(C>=56320&&C<=57343))return;l+=4,B++}}else if(d<=127)l+=1;else if(d<=2047)l+=2;else if(d<=65535)l+=3;else{if(!(d<=1114111))return;l+=4,B++}}return l})((i=n.value)==null?void 0:i.stringValue);return o===void 0?b.Oi():b.newValue({integerValue:o})}case"NULL":return b.Ni();default:return b.Oi()}}}class to{constructor(e){this.expr=e}evaluate(e,t){var o,a;K(this.expr.params.length===2,39773,`${this.expr.name}() function should have exactly two parameters`);let n=!1;const s=ce(this.expr.params[0]).evaluate(e,t);switch(s.type){case"STRING":break;case"NULL":n=!0;break;default:return b.Oi()}const i=ce(this.expr.params[1]).evaluate(e,t);switch(i.type){case"STRING":break;case"NULL":n=!0;break;default:return b.Oi()}return n?b.Ni():this.Wi((o=s.value)==null?void 0:o.stringValue,(a=i.value)==null?void 0:a.stringValue)}}class SP extends to{Wi(e,t){try{const n=(function(o){let a="";for(let c=0;c<o.length;c++){const l=o.charAt(c);switch(l){case"_":a+=".";break;case"%":a+=".*";break;case"\\":case".":case"*":case"?":case"+":case"^":case"$":case"|":case"(":case")":case"[":case"]":case"{":case"}":a+="\\"+l;break;default:a+=l}}return"^"+a+"$"})(t),s=qh.compile(n);return b.newValue({booleanValue:s.matches(e)})}catch(n){return an(`Invalid LIKE pattern converted to regex: ${t}, returning error. Error: ${n}`),b.Oi()}}}class NP extends to{Wi(e,t){try{const n=qh.compile(t);return b.newValue({booleanValue:n.test(e)})}catch{return an(`Invalid regex pattern found in regex_contains: ${t}, returning error`),b.Oi()}}}class OP extends to{Wi(e,t){try{return b.newValue({booleanValue:qh.compile(t).matches(e)})}catch{return an(`Invalid regex pattern found in regex_match: ${t}, returning error`),b.Oi()}}}class kP extends to{Wi(e,t){return b.newValue({booleanValue:e.includes(t)})}}class xP extends to{Wi(e,t){return b.newValue({booleanValue:e.startsWith(t)})}}class FP extends to{Wi(e,t){return b.newValue({booleanValue:e.endsWith(t)})}}class LP{constructor(e){this.expr=e}evaluate(e,t){var s,i;K(this.expr.params.length===1,29079);const n=ce(this.expr.params[0]).evaluate(e,t);switch(n.type){case"STRING":return b.newValue({stringValue:(i=(s=n.value)==null?void 0:s.stringValue)==null?void 0:i.toLowerCase()});case"NULL":return b.Ni();default:return b.Oi()}}}class VP{constructor(e){this.expr=e}evaluate(e,t){var s,i;K(this.expr.params.length===1,60487);const n=ce(this.expr.params[0]).evaluate(e,t);switch(n.type){case"STRING":return b.newValue({stringValue:(i=(s=n.value)==null?void 0:s.stringValue)==null?void 0:i.toUpperCase()});case"NULL":return b.Ni();default:return b.Oi()}}}class MP{constructor(e){this.expr=e}evaluate(e,t){var s,i;K(this.expr.params.length===1,28544);const n=ce(this.expr.params[0]).evaluate(e,t);switch(n.type){case"STRING":return b.newValue({stringValue:(i=(s=n.value)==null?void 0:s.stringValue)==null?void 0:i.trim()});case"NULL":return b.Ni();default:return b.Oi()}}}class UP{constructor(e){this.expr=e}evaluate(e,t){const n=this.expr.params.map((o=>ce(o).evaluate(e,t)));let s="",i=!1;for(const o of n)switch(o.type){case"STRING":s+=o.value.stringValue;break;case"NULL":i=!0;break;default:return b.Oi()}return i?b.Ni():b.newValue({stringValue:s})}}class GP{constructor(e){this.expr=e}evaluate(e,t){var o,a,c,l;K(this.expr.params.length===2,4483);const n=ce(this.expr.params[0]).evaluate(e,t);switch(n.type){case"UNSET":return b.Mi();case"MAP":break;default:return b.Oi()}const s=ce(this.expr.params[1]).evaluate(e,t);if(s.type!=="STRING")return b.Oi();const i=(l=(a=(o=n.value)==null?void 0:o.mapValue)==null?void 0:a.fields)==null?void 0:l[(c=s.value)==null?void 0:c.stringValue];return i===void 0?b.Mi():b.newValue(i)}}class Rd{constructor(e){this.expr=e}evaluate(e,t){var l,B;K(this.expr.params.length===2,25231,`${this.expr.name}() function should have exactly 2 params`);let n=!1;const s=ce(this.expr.params[0]).evaluate(e,t);switch(s.type){case"VECTOR":break;case"NULL":n=!0;break;default:return b.Oi()}const i=ce(this.expr.params[1]).evaluate(e,t);switch(i.type){case"VECTOR":break;case"NULL":n=!0;break;default:return b.Oi()}if(n)return b.Ni();const o=$B(s.value),a=$B(i.value);if(o===void 0||a===void 0||((l=o.values)==null?void 0:l.length)!==((B=a.values)==null?void 0:B.length))return b.Oi();const c=this.Gi(o,a);return c===void 0||isNaN(c)?b.Oi():b.newValue({doubleValue:c})}}class HP extends Rd{Gi(e,t){const n=(e==null?void 0:e.values)??[],s=(t==null?void 0:t.values)??[];if(n.length===0)return;let i=0,o=0,a=0;for(let l=0;l<n.length;l++){if(!sr(n[l])||!sr(s[l]))return;const B=It(n[l]),d=It(s[l]);i+=B*d,o+=B*B,a+=d*d}const c=Math.sqrt(o)*Math.sqrt(a);if(c!==0)return 1-Math.max(-1,Math.min(1,i/c))}}class jP extends Rd{Gi(e,t){const n=(e==null?void 0:e.values)??[],s=(t==null?void 0:t.values)??[];if(n.length===0)return 0;let i=0;for(let o=0;o<n.length;o++){if(!sr(n[o])||!sr(s[o]))return;i+=It(n[o])*It(s[o])}return i}}class qP extends Rd{Gi(e,t){const n=(e==null?void 0:e.values)??[],s=(t==null?void 0:t.values)??[];if(n.length===0)return 0;let i=0;for(let o=0;o<n.length;o++){if(!sr(n[o])||!sr(s[o]))return;const a=It(n[o]),c=It(s[o]);i+=Math.pow(a-c,2)}return Math.sqrt(i)}}class KP{constructor(e){this.expr=e}evaluate(e,t){var s;K(this.expr.params.length===1,39044);const n=ce(this.expr.params[0]).evaluate(e,t);switch(n.type){case"VECTOR":{const i=$B(n.value);return b.newValue({integerValue:((s=i==null?void 0:i.values)==null?void 0:s.length)??0})}case"NULL":return b.Ni();default:return b.Oi()}}}const _a=BigInt(-62135596800),Ia=BigInt(253402300799),mu=BigInt(1e3),Or=BigInt(1e6),JP=_a*mu,zP=Ia*mu+BigInt(999),WP=_a*Or,$P=Ia*Or+BigInt(999999);function bd(r){return r>=WP&&r<=$P}function TI(r){return r>=_a&&r<=Ia}function wa(r,e){const t=BigInt(r);return!(t<_a||t>Ia)&&!(e<0||e>=1e9)&&(t!==_a||e===0)&&!(t===Ia&&e>999999999)}function AI(r,e){return e<0?{seconds:r-1,nanos:e+1e9}:{seconds:r,nanos:e}}function vd(r){return BigInt(r.seconds)*Or+BigInt(Math.trunc(r.nanoseconds/1e3))}class Pd{constructor(e){this.expr=e}evaluate(e,t){K(this.expr.params.length===1,49262,`${this.expr.name}() function should have exactly one parameter`);const n=ce(this.expr.params[0]).evaluate(e,t);switch(n.type){case"INT":return this.toTimestamp(BigInt(n.value.integerValue));case"NULL":return b.Ni();default:return b.Oi()}}}class QP extends Pd{toTimestamp(e){if(!bd(e))return b.Oi();let t=Number(e/Or),n=Number(e%Or*BigInt(1e3));const s=AI(t,n);return t=s.seconds,n=s.nanos,wa(t,n)?b.newValue({timestampValue:{seconds:t,nanos:n}}):b.Oi()}}class YP extends Pd{toTimestamp(e){if(!(function(o){return o>=JP&&o<=zP})(e))return b.Oi();let t=Number(e/mu),n=Number(e%mu*BigInt(1e6));const s=AI(t,n);return t=s.seconds,n=s.nanos,wa(t,n)?b.newValue({timestampValue:{seconds:t,nanos:n}}):b.Oi()}}class XP extends Pd{toTimestamp(e){if(!TI(e))return b.Oi();const t=Number(e);return b.newValue({timestampValue:{seconds:t,nanos:0}})}}class Sd{constructor(e){this.expr=e}evaluate(e,t){K(this.expr.params.length===1,1265,`${this.expr.name}() function should have exactly one parameter`);const n=ce(this.expr.params[0]).evaluate(e,t);switch(n.type){case"TIMESTAMP":break;case"NULL":return b.Ni();default:return b.Oi()}const s=ad(n.value.timestampValue);return wa(s.seconds,s.nanoseconds)?this.ji(s):b.Oi()}}class ZP extends Sd{ji(e){const t=vd(e);return bd(t)?b.newValue({integerValue:`${t.toString()}`}):b.Oi()}}class eS extends Sd{ji(e){const t=vd(e),n=t/BigInt(1e3),s=t%BigInt(1e3);return n>BigInt(0)||s===BigInt(0)?b.newValue({integerValue:n.toString()}):b.newValue({integerValue:(n-BigInt(1)).toString()})}}class tS extends Sd{ji(e){const t=BigInt(e.seconds);return TI(t)?b.newValue({integerValue:t.toString()}):b.Oi()}}class RI{constructor(e){this.expr=e}evaluate(e,t){K(this.expr.params.length===3,2775,`${this.expr.name}() function should have exactly 3 parameters`);let n=!1;const s=ce(this.expr.params[0]).evaluate(e,t);switch(s.type){case"TIMESTAMP":break;case"NULL":n=!0;break;default:return b.Oi()}const i=ce(this.expr.params[1]).evaluate(e,t);let o;switch(i.type){case"STRING":if(o=(function(q){switch(q){case"microsecond":return"microsecond";case"millisecond":return"millisecond";case"second":return"second";case"minute":return"minute";case"hour":return"hour";case"day":return"day";default:return}})(i.value.stringValue),o===void 0)return b.Oi();break;case"NULL":n=!0;break;default:return b.Oi()}const a=ce(this.expr.params[2]).evaluate(e,t);switch(a.type){case"INT":break;case"NULL":n=!0;break;default:return b.Oi()}if(n)return b.Ni();const c=BigInt(a.value.integerValue);let l;try{switch(o){case"microsecond":l=c;break;case"millisecond":l=c*BigInt(1e3);break;case"second":l=c*BigInt(1e6);break;case"minute":l=c*BigInt(6e7);break;case"hour":l=c*BigInt(36e8);break;case"day":l=c*BigInt(864e8);break;default:return b.Oi()}if(o!=="microsecond"&&c!==BigInt(0)&&l/c!==BigInt(this.zi(o)))return b.Oi()}catch(j){return an(`Error during timestamp arithmetic: ${j}`),b.Oi()}const B=ad(s.value.timestampValue);if(!wa(B.seconds,B.nanoseconds))return b.Oi();const d=vd(B),C=this.Hi(d,l);if(!bd(C))return b.Oi();const g=Number(C/Or),m=C%Or,R=Number((m<0?m+Or:m)*BigInt(1e3)),O=m<0?g-1:g;return wa(O,R)?b.newValue({timestampValue:{seconds:O,nanos:R}}):b.Oi()}zi(e){switch(e){case"millisecond":return 1e3;case"second":return 1e6;case"minute":return 6e7;case"hour":return 36e8;case"day":return 864e8;default:return 1}}}class nS extends RI{Hi(e,t){return e+t}}class rS extends RI{Hi(e,t){return e-t}}function ya(r){if((r=yI(r))instanceof Ks)return`fld(${r.fieldName})`;if(r instanceof Js)return`cst(${(function(t){return t===null?"null":typeof t=="number"?t.toString():typeof t=="string"?`"${t}"`:t instanceof Le?`ref(${t.path})`:t instanceof Mt?`vec(${JSON.stringify(t)})`:JSON.stringify(t)})(r.value)})`;if(r instanceof L)return`fn(${r.name},[${r.params.map(ya).join(",")}])`;if(r.expressionType==="ListOfExpressions")return`list([${r.di.map(ya).join(",")}])`;throw new Error(`Unrecognized expr ${JSON.stringify(r,null,2)}`)}function sS(r){if(r instanceof EI)return`${r._name}(${vc(r.fields)})`;if(r instanceof _I){let e=`${r._name}(${vc(r.accumulators)})`;return r.groups.size>0&&(e+=`grouping(${vc(r.groups)})`),e}if(r instanceof II)return`${r._name}(${vc(r.groups)})`;if(r instanceof qa)return`${r._name}(${r.pi})`;if(r instanceof Ka)return`${r._name}(${r.collectionId})`;if(r instanceof Bl)return`${r._name}()`;if(r instanceof hl)return`${r._name}(${r.gi.sort()})`;if(r instanceof Ja)return`${r._name}(${ya(r.condition)})`;if(r instanceof jr)return`${r._name}(${r.limit})`;if(r instanceof bn)return`${r._name}(${(function(t){return t.map((n=>`${ya(n.expr)}${n.direction}`)).join(",")})(r.orderings)})`;throw new Error(`Unrecognized stage ${r._name}`)}function vc(r){return`${Array.from(r.entries()).sort().map((([e,t])=>`${e}=${ya(t)}`)).join(",")}`}function Yn(r){return r.stages.map((e=>sS(e))).join("|")}function bI(r,e){return Yn(r)===Yn(e)}function Ge(r){return r instanceof Tt}function Rg(r){return Ge(r)?Yn(r):Jo(r)}function vI(r){return Ge(r)?Yn(r):(function(t){return`${du(Wt(t))}|lt:${t.limitType}`})(r)}function fl(r,e){return r instanceof Tt&&e instanceof Tt?bI(r,e):!(r instanceof Tt&&!(e instanceof Tt)||!(r instanceof Tt)&&e instanceof Tt)&&kb(r,e)}function Cl(r){return Gn(r)?Yn(r):du(r)}function Nd(r,e){return r instanceof Tt&&e instanceof Tt?bI(r,e):!(r instanceof Tt&&!(e instanceof Tt)||!(r instanceof Tt)&&e instanceof Tt)&&nd(r,e)}function iS(r,e){const t=(function(s){let i=!1;const o=[];for(const a of s)if(a instanceof bn)if(i=!0,a.orderings.some((c=>c.expr instanceof Ks&&c.expr.fieldName===Dn)))o.push(a);else{const c=a.orderings.map((l=>l));c.push(Yc(Dn).ascending()),o.push(new bn(c,{}))}else a instanceof jr&&(i||(o.push(new bn([Yc(Dn).ascending()],{})),i=!0)),o.push(a);return i||o.push(new bn([Yc(Dn).ascending()],{})),o})(r.stages);if(r.userDataReader){const n=r.userDataReader.createContext(3,"toCorePipeline");t.forEach((s=>s._readUserData(n)))}return new Tt(r.userDataReader.serializer,t,e)}/**
 * @license
 * Copyright 2017 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */class Od{constructor(e,t,n,s){this.batchId=e,this.localWriteTime=t,this.baseMutations=n,this.mutations=s}applyToRemoteDocument(e,t){const n=t.mutationResults;for(let s=0;s<this.mutations.length;s++){const i=this.mutations[s];i.key.isEqual(e.key)&&wb(i,e,n[s])}}applyToLocalView(e,t){for(const n of this.baseMutations)n.key.isEqual(e.key)&&(t=qo(n,e,t,this.localWriteTime));for(const n of this.mutations)n.key.isEqual(e.key)&&(t=qo(n,e,t,this.localWriteTime));return t}applyToLocalDocumentSet(e,t){const n=x_();return this.mutations.forEach((s=>{const i=e.get(s.key),o=i.overlayedDocument;let a=this.applyToLocalView(o,i.mutatedFields);a=t.has(s.key)?null:a;const c=m_(o,a);c!==null&&n.set(s.key,c),o.isValidDocument()||o.convertToNoDocument(ne.min())})),n}keys(){return this.mutations.reduce(((e,t)=>e.add(t.key)),de())}isEqual(e){return this.batchId===e.batchId&&Ei(this.mutations,e.mutations,((t,n)=>ng(t,n)))&&Ei(this.baseMutations,e.baseMutations,((t,n)=>ng(t,n)))}}class kd{constructor(e,t,n,s){this.batch=e,this.commitVersion=t,this.mutationResults=n,this.docVersions=s}static from(e,t,n){K(e.mutations.length===n.length,58842,{Ji:e.mutations.length,Yi:n.length});let s=(function(){return Vb})();const i=e.mutations;for(let o=0;o<i.length;o++)s=s.insert(i[o].key,n[o].version);return new kd(e,t,n,s)}}/**
 * @license
 * Copyright 2017 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */const Eu="";function At(r){let e="";for(let t=0;t<r.length;t++)e.length>0&&(e=bg(e)),e=oS(r.get(t),e);return bg(e)}function oS(r,e){let t=e;const n=r.length;for(let s=0;s<n;s++){const i=r.charAt(s);switch(i){case"\0":t+="";break;case Eu:t+="";break;default:t+=i}}return t}function bg(r){return r+Eu+""}function vn(r){const e=r.length;if(K(e>=2,64408,{path:r}),e===2)return K(r.charAt(0)===Eu&&r.charAt(1)==="",56145,{path:r}),pe.emptyPath();const t=e-2,n=[];let s="";for(let i=0;i<e;){const o=r.indexOf(Eu,i);switch((o<0||o>t)&&Z(50515,{path:r}),r.charAt(o+1)){case"":const a=r.substring(i,o);let c;s.length===0?c=a:(s+=a,c=s,s=""),n.push(c);break;case"":s+=r.substring(i,o),s+="\0";break;case"":s+=r.substring(i,o+1);break;default:Z(61167,{path:r})}i=o+2}return new pe(n)}/**
 * @license
 * Copyright 2022 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */const hs="remoteDocuments",$a="owner",Zs="owner",Da="mutationQueues",aS="userId",Bn="mutations",vg="batchId",_s="userMutationsIndex",Pg=["userId","batchId"];/**
 * @license
 * Copyright 2022 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */function Xc(r,e){return[r,At(e)]}function PI(r,e,t){return[r,At(e),t]}const cS={},xi="documentMutations",_u="remoteDocumentsV14",uS=["prefixPath","collectionGroup","readTime","documentId"],Zc="documentKeyIndex",lS=["prefixPath","collectionGroup","documentId"],SI="collectionGroupIndex",BS=["collectionGroup","readTime","prefixPath","documentId"],Ta="remoteDocumentGlobal",ch="remoteDocumentGlobalKey",Fi="targets",NI="queryTargetsIndex",hS=["canonicalId","targetId"],Li="targetDocuments",dS=["targetId","path"],xd="documentTargetsIndex",fS=["path","targetId"],Iu="targetGlobalKey",Ps="targetGlobal",Aa="collectionParents",CS=["collectionId","parent"],Vi="clientMetadata",pS="clientId",pl="bundles",gS="bundleId",gl="namedQueries",mS="name",Fd="indexConfiguration",ES="indexId",uh="collectionGroupIndex",_S="collectionGroup",Yo="indexState",IS=["indexId","uid"],OI="sequenceNumberIndex",wS=["uid","sequenceNumber"],Xo="indexEntries",yS=["indexId","uid","arrayValue","directionalValue","orderedDocumentKey","documentKey"],kI="documentKeyIndex",DS=["indexId","uid","orderedDocumentKey"],ml="documentOverlays",TS=["userId","collectionPath","documentId"],lh="collectionPathOverlayIndex",AS=["userId","collectionPath","largestBatchId"],xI="collectionGroupOverlayIndex",RS=["userId","collectionGroup","largestBatchId"],Ld="globals",bS="name",FI=[Da,Bn,xi,hs,Fi,$a,Ps,Li,Vi,Ta,Aa,pl,gl],vS=[...FI,ml],LI=[Da,Bn,xi,_u,Fi,$a,Ps,Li,Vi,Ta,Aa,pl,gl,ml],VI=LI,Vd=[...VI,Fd,Yo,Xo],PS=Vd,MI=[...Vd,Ld],SS=MI;/**
 * @license
 * Copyright 2020 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */function UI(r,e,t){const n=r.store(Bn),s=r.store(xi),i=[],o=IDBKeyRange.only(t.batchId);let a=0;const c=n._i({range:o},((B,d,C)=>(a++,C.delete())));i.push(c.next((()=>{K(a===1,47070,{batchId:t.batchId})})));const l=[];for(const B of t.mutations){const d=PI(e,B.key.path,t.batchId);i.push(s.delete(d)),l.push(B.key)}return P.waitFor(i).next((()=>l))}function wu(r){if(!r)return 0;let e;if(r.document)e=r.document;else if(r.unknownDocument)e=r.unknownDocument;else{if(!r.noDocument)throw Z(14731);e=r.noDocument}return JSON.stringify(e).length}/**
 * @license
 * Copyright 2020 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */class Bh extends tI{constructor(e,t){super(),this.Zi=e,this.currentSequenceNumber=t}}function ut(r,e){const t=te(r);return Sr.qr(t.Zi,e)}/**
 * @license
 * Copyright 2022 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */class Md{constructor(e,t){this.largestBatchId=e,this.mutation=t}getKey(){return this.mutation.key}isEqual(e){return e!==null&&this.mutation===e.mutation}toString(){return`Overlay{
      largestBatchId: ${this.largestBatchId},
      mutation: ${this.mutation.toString()}
    }`}}/**
 * @license
 * Copyright 2017 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */class Pn{constructor(e,t,n,s,i=ne.min(),o=ne.min(),a=ve.EMPTY_BYTE_STRING,c=null){this.target=e,this.targetId=t,this.purpose=n,this.sequenceNumber=s,this.snapshotVersion=i,this.lastLimboFreeSnapshotVersion=o,this.resumeToken=a,this.expectedCount=c}withSequenceNumber(e){return new Pn(this.target,this.targetId,this.purpose,e,this.snapshotVersion,this.lastLimboFreeSnapshotVersion,this.resumeToken,this.expectedCount)}withResumeToken(e,t){return new Pn(this.target,this.targetId,this.purpose,this.sequenceNumber,t,this.lastLimboFreeSnapshotVersion,e,null)}withExpectedCount(e){return new Pn(this.target,this.targetId,this.purpose,this.sequenceNumber,this.snapshotVersion,this.lastLimboFreeSnapshotVersion,this.resumeToken,e)}withLastLimboFreeSnapshotVersion(e){return new Pn(this.target,this.targetId,this.purpose,this.sequenceNumber,this.snapshotVersion,e,this.resumeToken,this.expectedCount)}}/**
 * @license
 * Copyright 2017 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */class GI{constructor(e){this.Xi=e}}function NS(r,e){let t;if(e.document)t=Wb(r.Xi,e.document,!!e.hasCommittedMutations);else if(e.noDocument){const n=W.fromSegments(e.noDocument.path),s=Hs(e.noDocument.readTime);t=Ve.newNoDocument(n,s),e.hasCommittedMutations&&t.setHasCommittedMutations()}else{if(!e.unknownDocument)return Z(56709);{const n=W.fromSegments(e.unknownDocument.path),s=Hs(e.unknownDocument.version);t=Ve.newUnknownDocument(n,s)}}return e.readTime&&t.setReadTime((function(s){const i=new ye(s[0],s[1]);return ne.fromTimestamp(i)})(e.readTime)),t}function Sg(r,e){const t=e.key,n={prefixPath:t.getCollectionPath().popLast().toArray(),collectionGroup:t.collectionGroup,documentId:t.path.lastSegment(),readTime:yu(e.readTime),hasCommittedMutations:e.hasCommittedMutations};if(e.isFoundDocument())n.document=(function(i,o){return{name:ki(i,o.key),fields:o.data.value.mapValue.fields,updateTime:vs(i,o.version.toTimestamp()),createTime:vs(i,o.createTime.toTimestamp())}})(r.Xi,e);else if(e.isNoDocument())n.noDocument={path:t.path.toArray(),readTime:Gs(e.version)};else{if(!e.isUnknownDocument())return Z(57904,{document:e});n.unknownDocument={path:t.path.toArray(),version:Gs(e.version)}}return n}function yu(r){const e=r.toTimestamp();return[e.seconds,e.nanoseconds]}function Gs(r){const e=r.toTimestamp();return{seconds:e.seconds,nanoseconds:e.nanoseconds}}function Hs(r){const e=new ye(r.seconds,r.nanoseconds);return ne.fromTimestamp(e)}function Cs(r,e){const t=(e.baseMutations||[]).map((i=>oh(r.Xi,i)));for(let i=0;i<e.mutations.length-1;++i){const o=e.mutations[i];if(i+1<e.mutations.length&&e.mutations[i+1].transform!==void 0){const a=e.mutations[i+1];o.updateTransforms=a.transform.fieldTransforms,e.mutations.splice(i+1,1),++i}}const n=e.mutations.map((i=>oh(r.Xi,i))),s=ye.fromMillis(e.localWriteTimeMs);return new Od(e.batchId,s,t,n)}function Vo(r,e){const t=Hs(e.readTime),n=e.lastLimboFreeSnapshotVersion!==void 0?Hs(e.lastLimboFreeSnapshotVersion):ne.min();let s;return s=(function(o){return o.structuredPipeline!==void 0})(e.query)?(function(o,a){var B,d;const c=o.structuredPipeline;K((((B=c==null?void 0:c.pipeline)==null?void 0:B.stages)??[]).length>0,1845);const l=(d=c==null?void 0:c.pipeline)==null?void 0:d.stages.map(OS);return new Tt(a,l)})(e.query,r.Xi):(function(o){return o.documents!==void 0})(e.query)?(function(o){const a=o.documents.length;return K(a===1,1966,{count:a}),Wt(Ga(U_(o.documents[0])))})(e.query):(function(o){return Wt(q_(o))})(e.query),new Pn(s,e.targetId,"TargetPurposeListen",e.lastListenSequenceNumber,t,n,ve.fromBase64String(e.resumeToken))}function HI(r,e){const t=Gs(e.snapshotVersion),n=Gs(e.lastLimboFreeSnapshotVersion);let s;s=Gn(e.target)?K_(r.Xi,e.target):rd(e.target)?H_(r.Xi,e.target):j_(r.Xi,e.target).Lt;const i=e.resumeToken.toBase64();return{targetId:e.targetId,canonicalId:Cl(e.target),readTime:t,resumeToken:i,lastListenSequenceNumber:e.sequenceNumber,lastLimboFreeSnapshotVersion:n,query:s}}function jI(r){const e=q_({parent:r.parent,structuredQuery:r.structuredQuery});return r.limitType==="LAST"?th(e,e.limit,"L"):e}function Pc(r,e){return new Md(e.largestBatchId,oh(r.Xi,e.overlayMutation))}function Ng(r,e){const t=e.path.lastSegment();return[r,At(e.path.popLast()),t]}function Og(r,e,t,n){return{indexId:r,uid:e,sequenceNumber:t,readTime:Gs(n.readTime),documentKey:At(n.documentKey.path),largestBatchId:n.largestBatchId}}function OS(r){switch(r.name){case"collection":return new qa(r.args[0].referenceValue,{});case"collection_group":return new Ka(r.args[1].stringValue,{});case"database":return new Bl({});case"documents":return new hl(r.args.map((e=>e.referenceValue)),{});case"where":return new Ja(hh(r.args[0]),{});case"limit":{const e=r.args[0].integerValue??r.args[0].doubleValue;return new jr(typeof e=="number"?e:Number(e),{})}case"sort":return new bn(r.args.map((e=>(function(n){var i,o;const s=(i=n.mapValue)==null?void 0:i.fields;return new wd(hh(s.expression),(o=s.direction)==null?void 0:o.stringValue,"orderingFromProto")})(e))),{});default:throw new Error(`Stage type: ${r.name} not supported.`)}}function hh(r){return r.fieldReferenceValue?new Ks(Gr("_exprFromProto",r.fieldReferenceValue),"_exprFromProto"):r.functionValue?(function(t){var n;return new L(t.functionValue.name,((n=t.functionValue.args)==null?void 0:n.map(hh))||[])})(r):Js._fromProto(r)}class El{constructor(e,t,n,s){this.userId=e,this.serializer=t,this.indexManager=n,this.referenceDelegate=s,this.es={}}static ts(e,t,n,s){K(e.uid!=="",64387);const i=e.isAuthenticated()?e.uid:"";return new El(i,t,n,s)}checkEmpty(e){let t=!0;const n=IDBKeyRange.bound([this.userId,Number.NEGATIVE_INFINITY],[this.userId,Number.POSITIVE_INFINITY]);return gr(e)._i({index:_s,range:n},((s,i,o)=>{t=!1,o.done()})).next((()=>t))}addMutationBatch(e,t,n,s){const i=li(e),o=gr(e);return o.add({}).next((a=>{K(typeof a=="number",49019);const c=new Od(a,t,n,s),l=(function(g,m,R){const O=R.baseMutations.map((q=>ga(g.Xi,q))),j=R.mutations.map((q=>ga(g.Xi,q)));return{userId:m,batchId:R.batchId,localWriteTimeMs:R.localWriteTime.toMillis(),baseMutations:O,mutations:j}})(this.serializer,this.userId,c),B=[];let d=new Re(((C,g)=>le(C.canonicalString(),g.canonicalString())));for(const C of s){const g=PI(this.userId,C.key.path,a);d=d.add(C.key.path.popLast()),B.push(o.put(l)),B.push(i.put(g,cS))}return d.forEach((C=>{B.push(this.indexManager.addToCollectionParentIndex(e,C))})),e.addOnCommittedListener((()=>{this.es[a]=c.keys()})),P.waitFor(B).next((()=>c))}))}lookupMutationBatch(e,t){return gr(e).get(t).next((n=>n?(K(n.userId===this.userId,48,"Unexpected user for mutation batch",{userId:n.userId,batchId:t}),Cs(this.serializer,n)):null))}ns(e,t){return this.es[t]?P.resolve(this.es[t]):this.lookupMutationBatch(e,t).next((n=>{if(n){const s=n.keys();return this.es[t]=s,s}return null}))}getNextMutationBatchAfterBatchId(e,t){const n=t+1,s=IDBKeyRange.lowerBound([this.userId,n]);let i=null;return gr(e)._i({index:_s,range:s},((o,a,c)=>{a.userId===this.userId&&(K(a.batchId>=n,47524,{rs:n}),i=Cs(this.serializer,a)),c.done()})).next((()=>i))}getHighestUnacknowledgedBatchId(e){const t=IDBKeyRange.upperBound([this.userId,Number.POSITIVE_INFINITY]);let n=Rs;return gr(e)._i({index:_s,range:t,reverse:!0},((s,i,o)=>{n=i.batchId,o.done()})).next((()=>n))}getAllMutationBatches(e){const t=IDBKeyRange.bound([this.userId,Rs],[this.userId,Number.POSITIVE_INFINITY]);return gr(e).ti(_s,t).next((n=>n.map((s=>Cs(this.serializer,s)))))}getAllMutationBatchesAffectingDocumentKey(e,t){const n=Xc(this.userId,t.path),s=IDBKeyRange.lowerBound(n),i=[];return li(e)._i({range:s},((o,a,c)=>{const[l,B,d]=o,C=vn(B);if(l===this.userId&&t.path.isEqual(C))return gr(e).get(d).next((g=>{if(!g)throw Z(61480,{ss:o,batchId:d});K(g.userId===this.userId,10503,"Unexpected user for mutation batch",{userId:g.userId,batchId:d}),i.push(Cs(this.serializer,g))}));c.done()})).next((()=>i))}getAllMutationBatchesAffectingDocumentKeys(e,t){let n=new Re(le);const s=[];return t.forEach((i=>{const o=Xc(this.userId,i.path),a=IDBKeyRange.lowerBound(o),c=li(e)._i({range:a},((l,B,d)=>{const[C,g,m]=l,R=vn(g);C===this.userId&&i.path.isEqual(R)?n=n.add(m):d.done()}));s.push(c)})),P.waitFor(s).next((()=>this._s(e,n)))}getAllMutationBatchesAffectingQuery(e,t){const n=t.path,s=n.length+1,i=Xc(this.userId,n),o=IDBKeyRange.lowerBound(i);let a=new Re(le);return li(e)._i({range:o},((c,l,B)=>{const[d,C,g]=c,m=vn(C);d===this.userId&&n.isPrefixOf(m)?m.length===s&&(a=a.add(g)):B.done()})).next((()=>this._s(e,a)))}_s(e,t){const n=[],s=[];return t.forEach((i=>{s.push(gr(e).get(i).next((o=>{if(o===null)throw Z(35274,{batchId:i});K(o.userId===this.userId,9748,"Unexpected user for mutation batch",{userId:o.userId,batchId:i}),n.push(Cs(this.serializer,o))})))})),P.waitFor(s).next((()=>n))}removeMutationBatch(e,t){return UI(e.Zi,this.userId,t).next((n=>(e.addOnCommittedListener((()=>{this.us(t.batchId)})),P.forEach(n,(s=>this.referenceDelegate.markPotentiallyOrphaned(e,s))))))}us(e){delete this.es[e]}performConsistencyCheck(e){return this.checkEmpty(e).next((t=>{if(!t)return P.resolve();const n=IDBKeyRange.lowerBound((function(o){return[o]})(this.userId)),s=[];return li(e)._i({range:n},((i,o,a)=>{if(i[0]===this.userId){const c=vn(i[1]);s.push(c)}else a.done()})).next((()=>{K(s.length===0,56720,{cs:s.map((i=>i.canonicalString()))})}))}))}containsKey(e,t){return qI(e,this.userId,t)}ls(e){return KI(e).get(this.userId).next((t=>t||{userId:this.userId,lastAcknowledgedBatchId:Rs,lastStreamToken:""}))}}function qI(r,e,t){const n=Xc(e,t.path),s=n[1],i=IDBKeyRange.lowerBound(n);let o=!1;return li(r)._i({range:i,si:!0},((a,c,l)=>{const[B,d,C]=a;B===e&&d===s&&(o=!0),l.done()})).next((()=>o))}function gr(r){return ut(r,Bn)}function li(r){return ut(r,xi)}function KI(r){return ut(r,Da)}/**
 * @license
 * Copyright 2020 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */class kS{getBundleMetadata(e,t){return kg(e).get(t).next((n=>{if(n)return(function(i){return{id:i.bundleId,createTime:Hs(i.createTime),version:i.version}})(n)}))}saveBundleMetadata(e,t){return kg(e).put((function(s){return{bundleId:s.id,createTime:Gs(gt(s.createTime)),version:s.version}})(t))}getNamedQuery(e,t){return xg(e).get(t).next((n=>{if(n)return(function(i){return{name:i.name,query:jI(i.bundledQuery),readTime:Hs(i.readTime)}})(n)}))}saveNamedQuery(e,t){return xg(e).put((function(s){return{name:s.name,readTime:Gs(gt(s.readTime)),bundledQuery:s.bundledQuery}})(t))}}function kg(r){return ut(r,pl)}function xg(r){return ut(r,gl)}/**
 * @license
 * Copyright 2022 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */class _l{constructor(e,t){this.serializer=e,this.userId=t}static ts(e,t){const n=t.uid||"";return new _l(e,n)}getOverlay(e,t){return ei(e).get(Ng(this.userId,t)).next((n=>n?Pc(this.serializer,n):null))}getOverlays(e,t){const n=sn();return P.forEach(t,(s=>this.getOverlay(e,s).next((i=>{i!==null&&n.set(s,i)})))).next((()=>n))}getAllOverlays(e,t){const n=sn();return ei(e)._i(((s,i)=>{const o=Pc(this.serializer,i);o.largestBatchId>t&&n.set(o.getKey(),o)})).next((()=>n))}saveOverlays(e,t,n){const s=[];return n.forEach(((i,o)=>{const a=new Md(t,o);s.push(this.Es(e,a))})),P.waitFor(s)}removeOverlaysForBatchId(e,t,n){const s=new Set;t.forEach((o=>s.add(At(o.getCollectionPath()))));const i=[];return s.forEach((o=>{const a=IDBKeyRange.bound([this.userId,o,n],[this.userId,o,n+1],!1,!0);i.push(ei(e).ii(lh,a))})),P.waitFor(i)}getOverlaysForCollection(e,t,n){const s=sn(),i=At(t),o=IDBKeyRange.bound([this.userId,i,n],[this.userId,i,Number.POSITIVE_INFINITY],!0);return ei(e).ti(lh,o).next((a=>{for(const c of a){const l=Pc(this.serializer,c);s.set(l.getKey(),l)}return s}))}getOverlaysForCollectionGroup(e,t,n,s){const i=sn();let o;const a=IDBKeyRange.bound([this.userId,t,n],[this.userId,t,Number.POSITIVE_INFINITY],!0);return ei(e)._i({index:xI,range:a},((c,l,B)=>{const d=Pc(this.serializer,l);i.size()<s||d.largestBatchId===o?(i.set(d.getKey(),d),o=d.largestBatchId):B.done()})).next((()=>i))}Es(e,t){return ei(e).put((function(s,i,o){const[a,c,l]=Ng(i,o.mutation.key);return{userId:i,collectionPath:c,documentId:l,collectionGroup:o.mutation.key.getCollectionGroup(),largestBatchId:o.largestBatchId,overlayMutation:ga(s.Xi,o.mutation)}})(this.serializer,this.userId,t))}}function ei(r){return ut(r,ml)}/**
 * @license
 * Copyright 2024 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */class xS{hs(e){return ut(e,Ld)}getSessionToken(e){return this.hs(e).get("sessionToken").next((t=>{const n=t==null?void 0:t.value;return n?ve.fromUint8Array(n):ve.EMPTY_BYTE_STRING}))}setSessionToken(e,t){return this.hs(e).put({name:"sessionToken",value:t.toUint8Array()})}}/**
 * @license
 * Copyright 2021 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */class ps{constructor(){}Ts(e,t){this.Ps(e,t),t.Is()}Ps(e,t){var n;if("nullValue"in e)this.Rs(t,5);else if("booleanValue"in e)this.Rs(t,10),t.As(e.booleanValue?1:0);else if("integerValue"in e)this.Rs(t,15),t.As(ke(e.integerValue));else if("doubleValue"in e){const s=ke(e.doubleValue);this.Vs(s,t)}else if("timestampValue"in e)this.ds(e.timestampValue,t);else if("stringValue"in e)this.fs(e.stringValue,t),this.ps(t);else if("bytesValue"in e)this.Rs(t,30),t.gs(Cn(e.bytesValue)),this.ps(t);else if("referenceValue"in e)this.ys(e.referenceValue,t);else if("geoPointValue"in e)this.ws(e.geoPointValue,t);else if("mapValue"in e){const s=Ma(e);if(s===ie.fe)this.Rs(t,Number.MAX_SAFE_INTEGER);else if(s===ie.me)this.bs(e.mapValue,t);else if(s===ie.de)this.Rs(t,999);else if(s===ie.Ve)this.Rs(t,7);else if(s===ie.Ae){const i=(n=e.mapValue)==null?void 0:n.fields,o=i==null?void 0:i[Di],a=o==null?void 0:o.bytesValue,c=Cn(a).toUint8Array();if(c[0]===0){const l=c.slice(1);this.Rs(t,30),t.gs(ve.fromUint8Array(l)),this.ps(t)}else this.Ss(e.mapValue,t)}else if(s===ie.he)this.xs(e.mapValue,t);else if(s===ie.Re)this.vs(e.mapValue,t);else if(s===ie.Te)this.Ds(e.mapValue,t);else if(s===ie.Pe)this.Cs(e.mapValue,t);else if(s===ie.Ie){const i=parseFloat(e.mapValue.fields[nr].stringValue);this.Vs(i,t)}else this.Fs(e.mapValue,t),this.ps(t)}else"arrayValue"in e?(this.Os(e.arrayValue,t),this.ps(t)):Z(19022,{Ms:e})}fs(e,t){this.Rs(t,25),this.Ns(e,t)}Ns(e,t){t.Bs(e)}Vs(e,t){isNaN(e)?this.Rs(t,13):(this.Rs(t,15),Ii(e)?t.As(0):t.As(e))}Cs(e,t){this.Rs(t,15),t.As(ke(e.fields[Qr].integerValue))}ds(e,t){this.Rs(t,20),typeof e=="string"&&(e=tr(e)),t.Bs(`${e.seconds||""}`),t.As(e.nanos||0)}ws(e,t){this.Rs(t,45),t.As(e.latitude||0),t.As(e.longitude||0)}Fs(e,t){const n=e.fields||{};this.Rs(t,55);for(const s of Object.keys(n))this.fs(s,t),this.Ps(n[s],t)}bs(e,t){var o,a;const n=e.fields||{};this.Rs(t,53);const s=Ms,i=((a=(o=n[s].arrayValue)==null?void 0:o.values)==null?void 0:a.length)||0;this.Rs(t,15),t.As(ke(i)),this.fs(s,t),this.Ps(n[s],t)}Os(e,t){const n=e.values||[];this.Rs(t,50);for(const s of n)this.Ps(s,t)}ys(e,t){this.Rs(t,37);const n=e.split("/").filter((s=>s.length>0));W.fromSegments(n.slice(5)).path.forEach((s=>{this.Rs(t,60),this.Ns(s,t)}))}Rs(e,t){e.As(t)}ps(e){e.As(2)}vs(e,t){this.Rs(t,22);const n=e.fields||{};n&&this.Fs(n[Kn].mapValue,t)}Ds(e,t){var i;this.Rs(t,43);const n=e.fields||{},s=((i=n[Us])==null?void 0:i.stringValue)||"";t.gs(Cn(s))}Ss(e,t){var i;this.Rs(t,31);const n=e.fields||{},s=((i=n[Di])==null?void 0:i.bytesValue)||"";t.gs(Cn(s)),this.ps(t)}xs(e,t){var i,o,a,c;this.Rs(t,47);const n=e.fields||{},s=((o=(i=n[Tn])==null?void 0:i.mapValue)==null?void 0:o.fields)||{};s&&(t.Bs(((a=s[wi])==null?void 0:a.stringValue)||""),t.Bs(((c=s[yi])==null?void 0:c.stringValue)||"")),this.ps(t)}}ps.Ls=new ps;/**
 * @license
 * Copyright 2021 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law | agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES | CONDITIONS OF ANY KIND, either express | implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */const ti=255;function FS(r){if(r===0)return 8;let e=0;return r>>4||(e+=4,r<<=4),r>>6||(e+=2,r<<=2),r>>7||(e+=1),e}function Fg(r){const e=64-(function(n){let s=0;for(let i=0;i<8;++i){const o=FS(255&n[i]);if(s+=o,o!==8)break}return s})(r);return Math.ceil(e/8)}class LS{constructor(){this.buffer=new Uint8Array(1024),this.position=0}$s(e){const t=e[Symbol.iterator]();let n=t.next();for(;!n.done;)this.Us(n.value),n=t.next();this.ks()}Qs(e){const t=e[Symbol.iterator]();let n=t.next();for(;!n.done;)this.qs(n.value),n=t.next();this.Ks()}Ws(e){for(const t of e){const n=t.charCodeAt(0);if(n<128)this.Us(n);else if(n<2048)this.Us(960|n>>>6),this.Us(128|63&n);else if(t<"\uD800"||"\uDBFF"<t)this.Us(480|n>>>12),this.Us(128|63&n>>>6),this.Us(128|63&n);else{const s=t.codePointAt(0);this.Us(240|s>>>18),this.Us(128|63&s>>>12),this.Us(128|63&s>>>6),this.Us(128|63&s)}}this.ks()}Gs(e){for(const t of e){const n=t.charCodeAt(0);if(n<128)this.qs(n);else if(n<2048)this.qs(960|n>>>6),this.qs(128|63&n);else if(t<"\uD800"||"\uDBFF"<t)this.qs(480|n>>>12),this.qs(128|63&n>>>6),this.qs(128|63&n);else{const s=t.codePointAt(0);this.qs(240|s>>>18),this.qs(128|63&s>>>12),this.qs(128|63&s>>>6),this.qs(128|63&s)}}this.Ks()}js(e){const t=this.zs(e),n=Fg(t);this.Hs(1+n),this.buffer[this.position++]=255&n;for(let s=t.length-n;s<t.length;++s)this.buffer[this.position++]=255&t[s]}Js(e){const t=this.zs(e),n=Fg(t);this.Hs(1+n),this.buffer[this.position++]=~(255&n);for(let s=t.length-n;s<t.length;++s)this.buffer[this.position++]=~(255&t[s])}Ys(){this.Zs(ti),this.Zs(255)}Xs(){this.e_(ti),this.e_(255)}reset(){this.position=0}seed(e){this.Hs(e.length),this.buffer.set(e,this.position),this.position+=e.length}t_(){return this.buffer.slice(0,this.position)}zs(e){const t=(function(i){const o=new DataView(new ArrayBuffer(8));return o.setFloat64(0,i,!1),new Uint8Array(o.buffer)})(e),n=!!(128&t[0]);t[0]^=n?255:128;for(let s=1;s<t.length;++s)t[s]^=n?255:0;return t}Us(e){const t=255&e;t===0?(this.Zs(0),this.Zs(255)):t===ti?(this.Zs(ti),this.Zs(0)):this.Zs(t)}qs(e){const t=255&e;t===0?(this.e_(0),this.e_(255)):t===ti?(this.e_(ti),this.e_(0)):this.e_(e)}ks(){this.Zs(0),this.Zs(1)}Ks(){this.e_(0),this.e_(1)}Zs(e){this.Hs(1),this.buffer[this.position++]=e}e_(e){this.Hs(1),this.buffer[this.position++]=~e}Hs(e){const t=e+this.position;if(t<=this.buffer.length)return;let n=2*this.buffer.length;n<t&&(n=t);const s=new Uint8Array(n);s.set(this.buffer),this.buffer=s}}class VS{constructor(e){this.n_=e}gs(e){this.n_.$s(e)}Bs(e){this.n_.Ws(e)}As(e){this.n_.js(e)}Is(){this.n_.Ys()}}class MS{constructor(e){this.n_=e}gs(e){this.n_.Qs(e)}Bs(e){this.n_.Gs(e)}As(e){this.n_.Js(e)}Is(){this.n_.Xs()}}class Ao{constructor(){this.n_=new LS,this.ascending=new VS(this.n_),this.descending=new MS(this.n_)}seed(e){this.n_.seed(e)}r_(e){return e===0?this.ascending:this.descending}t_(){return this.n_.t_()}reset(){this.n_.reset()}}/**
 * @license
 * Copyright 2022 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */class gs{constructor(e,t,n,s){this.i_=e,this.s_=t,this.__=n,this.o_=s}a_(){const e=this.o_.length,t=e===0||this.o_[e-1]===255?e+1:e,n=new Uint8Array(t);return n.set(this.o_,0),t!==e?n.set([0],this.o_.length):++n[n.length-1],new gs(this.i_,this.s_,this.__,n)}u_(e,t,n){return{indexId:this.i_,uid:e,arrayValue:eu(this.__),directionalValue:eu(this.o_),orderedDocumentKey:eu(t),documentKey:n.path.toArray()}}c_(e,t,n){const s=this.u_(e,t,n);return[s.indexId,s.uid,s.arrayValue,s.directionalValue,s.orderedDocumentKey,s.documentKey]}}function mr(r,e){let t=r.i_-e.i_;return t!==0?t:(t=Lg(r.__,e.__),t!==0?t:(t=Lg(r.o_,e.o_),t!==0?t:W.comparator(r.s_,e.s_)))}function Lg(r,e){for(let t=0;t<r.length&&t<e.length;++t){const n=r[t]-e[t];if(n!==0)return n}return r.length-e.length}function eu(r){return Nm()?(function(t){let n="";for(let s=0;s<t.length;s++)n+=String.fromCharCode(t[s]);return n})(r):r}function Vg(r){return typeof r!="string"?r:(function(t){const n=new Uint8Array(t.length);for(let s=0;s<t.length;s++)n[s]=t.charCodeAt(s);return n})(r)}class Mg{constructor(e){this.l_=new Re(((t,n)=>rt.comparator(t.field,n.field))),this.collectionId=e.collectionGroup!=null?e.collectionGroup:e.path.lastSegment(),this.E_=e.orderBy,this.h_=[];for(const t of e.filters){const n=t;n.isInequality()?this.l_=this.l_.add(n):this.h_.push(n)}}get T_(){return this.l_.size>1}P_(e){if(K(e.collectionGroup===this.collectionId,49279),this.T_)return!1;const t=XB(e);if(t!==void 0&&!this.I_(t))return!1;const n=Bs(e);let s=new Set,i=0,o=0;for(;i<n.length&&this.I_(n[i]);++i)s=s.add(n[i].fieldPath.canonicalString());if(i===n.length)return!0;if(this.l_.size>0){const a=this.l_.getIterator().getNext();if(!s.has(a.field.canonicalString())){const c=n[i];if(!this.R_(a,c)||!this.A_(this.E_[o++],c))return!1}++i}for(;i<n.length;++i){const a=n[i];if(o>=this.E_.length||!this.A_(this.E_[o++],a))return!1}return!0}V_(){if(this.T_)return null;let e=new Re(rt.comparator);const t=[];for(const n of this.h_)if(!n.field.isKeyField())if(n.op==="array-contains"||n.op==="array-contains-any")t.push(new Wc(n.field,2));else{if(e.has(n.field))continue;e=e.add(n.field),t.push(new Wc(n.field,0))}for(const n of this.E_)n.field.isKeyField()||e.has(n.field)||(e=e.add(n.field),t.push(new Wc(n.field,n.dir==="asc"?0:1)));return new hu(hu.UNKNOWN_ID,this.collectionId,t,pa.empty())}I_(e){for(const t of this.h_)if(this.R_(t,e))return!0;return!1}R_(e,t){if(e===void 0||!e.field.isEqual(t.fieldPath))return!1;const n=e.op==="array-contains"||e.op==="array-contains-any";return t.kind===2===n}A_(e,t){return!!e.field.isEqual(t.fieldPath)&&(t.kind===0&&e.dir==="asc"||t.kind===1&&e.dir==="desc")}}/**
 * @license
 * Copyright 2022 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */function JI(r){var t,n;if(K(r instanceof Ee||r instanceof be,20012),r instanceof Ee){if(r instanceof A_){const s=((n=(t=r.value.arrayValue)==null?void 0:t.values)==null?void 0:n.map((i=>Ee.create(r.field,"==",i))))||[];return be.create(s,"or")}return r}const e=r.filters.map((s=>JI(s)));return be.create(e,r.op)}function US(r){if(r.getFilters().length===0)return[];const e=Ch(JI(r));return K(zI(e),7391),dh(e)||fh(e)?[e]:e.getFilters()}function dh(r){return r instanceof Ee}function fh(r){return r instanceof be&&ed(r)}function zI(r){return dh(r)||fh(r)||(function(t){if(t instanceof be&&QB(t)){for(const n of t.getFilters())if(!dh(n)&&!fh(n))return!1;return!0}return!1})(r)}function Ch(r){if(K(r instanceof Ee||r instanceof be,34018),r instanceof Ee)return r;if(r.filters.length===1)return Ch(r.filters[0]);const e=r.filters.map((n=>Ch(n)));let t=be.create(e,r.op);return t=Du(t),zI(t)?t:(K(t instanceof be,64498),K(Ni(t),40251),K(t.filters.length>1,57927),t.filters.reduce(((n,s)=>Ud(n,s))))}function Ud(r,e){let t;return K(r instanceof Ee||r instanceof be,38388),K(e instanceof Ee||e instanceof be,25473),t=r instanceof Ee?e instanceof Ee?(function(s,i){return be.create([s,i],"and")})(r,e):Ug(r,e):e instanceof Ee?Ug(e,r):(function(s,i){if(K(s.filters.length>0&&i.filters.length>0,48005),Ni(s)&&Ni(i))return y_(s,i.getFilters());const o=QB(s)?s:i,a=QB(s)?i:s,c=o.filters.map((l=>Ud(l,a)));return be.create(c,"or")})(r,e),Du(t)}function Ug(r,e){if(Ni(e))return y_(e,r.getFilters());{const t=e.filters.map((n=>Ud(r,n)));return be.create(t,"or")}}function Du(r){if(K(r instanceof Ee||r instanceof be,11850),r instanceof Ee)return r;const e=r.getFilters();if(e.length===1)return Du(e[0]);if(I_(r))return r;const t=e.map((s=>Du(s))),n=[];return t.forEach((s=>{s instanceof Ee?n.push(s):s instanceof be&&(s.op===r.op?n.push(...s.filters):n.push(s))})),n.length===1?n[0]:be.create(n,r.op)}/**
 * @license
 * Copyright 2019 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */class GS{constructor(){this.d_=new Gd}addToCollectionParentIndex(e,t){return this.d_.add(t),P.resolve()}getCollectionParents(e,t){return P.resolve(this.d_.getEntries(t))}addFieldIndex(e,t){return P.resolve()}deleteFieldIndex(e,t){return P.resolve()}deleteAllFieldIndexes(e){return P.resolve()}createTargetIndexes(e,t){return P.resolve()}getDocumentsMatchingTarget(e,t){return P.resolve(null)}getIndexType(e,t){return P.resolve(0)}getFieldIndexes(e,t){return P.resolve([])}getNextCollectionGroupToUpdate(e){return P.resolve(null)}getMinOffset(e,t){return P.resolve($t.min())}getMinOffsetFromCollectionGroup(e,t){return P.resolve($t.min())}updateCollectionGroup(e,t,n){return P.resolve()}updateIndexEntries(e,t){return P.resolve()}}class Gd{constructor(){this.index={}}add(e){const t=e.lastSegment(),n=e.popLast(),s=this.index[t]||new Re(pe.comparator),i=!s.has(n);return this.index[t]=s.add(n),i}has(e){const t=e.lastSegment(),n=e.popLast(),s=this.index[t];return s&&s.has(n)}getEntries(e){return(this.index[e]||new Re(pe.comparator)).toArray()}}/**
 * @license
 * Copyright 2019 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */const Gg="IndexedDbIndexManager",Sc=new Uint8Array(0);class HS{constructor(e,t){this.databaseId=t,this.f_=new Gd,this.m_=new ur((n=>du(n)),((n,s)=>nd(n,s))),this.uid=e.uid||""}addToCollectionParentIndex(e,t){if(!this.f_.has(t)){const n=t.lastSegment(),s=t.popLast();e.addOnCommittedListener((()=>{this.f_.add(t)}));const i={collectionId:n,parent:At(s)};return Hg(e).put(i)}return P.resolve()}getCollectionParents(e,t){const n=[],s=IDBKeyRange.bound([t,""],[JE(t),""],!1,!0);return Hg(e).ti(s).next((i=>{for(const o of i){if(o.collectionId!==t)break;n.push(vn(o.parent))}return n}))}addFieldIndex(e,t){const n=Ro(e),s=(function(a){return{indexId:a.indexId,collectionGroup:a.collectionGroup,fields:a.fields.map((c=>[c.fieldPath.canonicalString(),c.kind]))}})(t);delete s.indexId;const i=n.add(s);if(t.indexState){const o=ri(e);return i.next((a=>{o.put(Og(a,this.uid,t.indexState.sequenceNumber,t.indexState.offset))}))}return i.next()}deleteFieldIndex(e,t){const n=Ro(e),s=ri(e),i=ni(e);return n.delete(t.indexId).next((()=>s.delete(IDBKeyRange.bound([t.indexId],[t.indexId+1],!1,!0)))).next((()=>i.delete(IDBKeyRange.bound([t.indexId],[t.indexId+1],!1,!0))))}deleteAllFieldIndexes(e){const t=Ro(e),n=ni(e),s=ri(e);return t.ii().next((()=>n.ii())).next((()=>s.ii()))}createTargetIndexes(e,t){return P.forEach(this.p_(t),(n=>this.getIndexType(e,n).next((s=>{if(s===0||s===1){const i=new Mg(n).V_();if(i!=null)return this.addFieldIndex(e,i)}}))))}getDocumentsMatchingTarget(e,t){const n=ni(e);let s=!0;const i=new Map;return P.forEach(this.p_(t),(o=>this.g_(e,o).next((a=>{s&&(s=!!a),i.set(o,a)})))).next((()=>{if(s){let o=de();const a=[];return P.forEach(i,((c,l)=>{U(Gg,`Using index ${(function(X){return`id=${X.indexId}|cg=${X.collectionGroup}|f=${X.fields.map((oe=>`${oe.fieldPath}:${oe.kind}`)).join(",")}`})(c)} to execute ${du(t)}`);const B=(function(X,oe){const ue=XB(oe);if(ue===void 0)return null;for(const Be of fu(X,ue.fieldPath))switch(Be.op){case"array-contains-any":return Be.value.arrayValue.values||[];case"array-contains":return[Be.value]}return null})(l,c),d=(function(X,oe){const ue=new Map;for(const Be of Bs(oe))for(const D of fu(X,Be.fieldPath))switch(D.op){case"==":case"in":ue.set(Be.fieldPath.canonicalString(),D.value);break;case"not-in":case"!=":return ue.set(Be.fieldPath.canonicalString(),D.value),Array.from(ue.values())}return null})(l,c),C=(function(X,oe){const ue=[];let Be=!0;for(const D of Bs(oe)){const E=D.kind===0?ag(X,D.fieldPath,X.startAt):cg(X,D.fieldPath,X.startAt);ue.push(E.value),Be&&(Be=E.inclusive)}return new Si(ue,Be)})(l,c),g=(function(X,oe){const ue=[];let Be=!0;for(const D of Bs(oe)){const E=D.kind===0?cg(X,D.fieldPath,X.endAt):ag(X,D.fieldPath,X.endAt);ue.push(E.value),Be&&(Be=E.inclusive)}return new Si(ue,Be)})(l,c),m=this.y_(c,l,C),R=this.y_(c,l,g),O=this.w_(c,l,d),j=this.b_(c.indexId,B,m,C.inclusive,R,g.inclusive,O);return P.forEach(j,(q=>n.ri(q,t.limit).next((X=>{X.forEach((oe=>{const ue=W.fromSegments(oe.documentKey);o.has(ue)||(o=o.add(ue),a.push(ue))}))}))))})).next((()=>a))}return P.resolve(null)}))}p_(e){let t=this.m_.get(e);return t||(e.filters.length===0?t=[e]:t=US(be.create(e.filters,"and")).map((n=>ZB(e.path,e.collectionGroup,e.orderBy,n.getFilters(),e.limit,e.startAt,e.endAt))),this.m_.set(e,t),t)}b_(e,t,n,s,i,o,a){const c=(t!=null?t.length:1)*Math.max(n.length,i.length),l=c/(t!=null?t.length:1),B=[];for(let d=0;d<c;++d){const C=t?this.S_(t[d/l]):Sc,g=this.x_(e,C,n[d%l],s),m=this.v_(e,C,i[d%l],o),R=a.map((O=>this.x_(e,C,O,!0)));B.push(...this.createRange(g,m,R))}return B}x_(e,t,n,s){const i=new gs(e,W.empty(),t,n);return s?i:i.a_()}v_(e,t,n,s){const i=new gs(e,W.empty(),t,n);return s?i.a_():i}g_(e,t){const n=new Mg(t),s=t.collectionGroup!=null?t.collectionGroup:t.path.lastSegment();return this.getFieldIndexes(e,s).next((i=>{let o=null;for(const a of i)n.P_(a)&&(!o||a.fields.length>o.fields.length)&&(o=a);return o}))}getIndexType(e,t){let n=2;const s=this.p_(t);return P.forEach(s,(i=>this.g_(e,i).next((o=>{o?n!==0&&o.fields.length<(function(c){let l=new Re(rt.comparator),B=!1;for(const d of c.filters)for(const C of d.getFlattenedFilters())C.field.isKeyField()||(C.op==="array-contains"||C.op==="array-contains-any"?B=!0:l=l.add(C.field));for(const d of c.orderBy)d.field.isKeyField()||(l=l.add(d.field));return l.size+(B?1:0)})(i)&&(n=1):n=0})))).next((()=>(function(o){return o.limit!==null})(t)&&s.length>1&&n===2?1:n))}D_(e,t){const n=new Ao;for(const s of Bs(e)){const i=t.data.field(s.fieldPath);if(i==null)return null;const o=n.r_(s.kind);ps.Ls.Ts(i,o)}return n.t_()}S_(e){const t=new Ao;return ps.Ls.Ts(e,t.r_(0)),t.t_()}C_(e,t){const n=new Ao;return ps.Ls.Ts(Ai(this.databaseId,t),n.r_((function(i){const o=Bs(i);return o.length===0?0:o[o.length-1].kind})(e))),n.t_()}w_(e,t,n){if(n===null)return[];let s=[];s.push(new Ao);let i=0;for(const o of Bs(e)){const a=n[i++];for(const c of s)if(this.F_(t,o.fieldPath)&&Mr(a))s=this.O_(s,o,a);else{const l=c.r_(o.kind);ps.Ls.Ts(a,l)}}return this.M_(s)}y_(e,t,n){return this.w_(e,t,n.position)}M_(e){const t=[];for(let n=0;n<e.length;++n)t[n]=e[n].t_();return t}O_(e,t,n){const s=[...e],i=[];for(const o of n.arrayValue.values||[])for(const a of s){const c=new Ao;c.seed(a.t_()),ps.Ls.Ts(o,c.r_(t.kind)),i.push(c)}return i}F_(e,t){return!!e.filters.find((n=>n instanceof Ee&&n.field.isEqual(t)&&(n.op==="in"||n.op==="not-in")))}getFieldIndexes(e,t){const n=Ro(e),s=ri(e);return(t?n.ti(uh,IDBKeyRange.bound(t,t)):n.ti()).next((i=>{const o=[];return P.forEach(i,(a=>s.get([a.indexId,this.uid]).next((c=>{o.push((function(B,d){const C=d?new pa(d.sequenceNumber,new $t(Hs(d.readTime),new W(vn(d.documentKey)),d.largestBatchId)):pa.empty(),g=B.fields.map((([m,R])=>new Wc(rt.fromServerFormat(m),R)));return new hu(B.indexId,B.collectionGroup,g,C)})(a,c))})))).next((()=>o))}))}getNextCollectionGroupToUpdate(e){return this.getFieldIndexes(e).next((t=>t.length===0?null:(t.sort(((n,s)=>{const i=n.indexState.sequenceNumber-s.indexState.sequenceNumber;return i!==0?i:le(n.collectionGroup,s.collectionGroup)})),t[0].collectionGroup)))}updateCollectionGroup(e,t,n){const s=Ro(e),i=ri(e);return this.N_(e).next((o=>s.ti(uh,IDBKeyRange.bound(t,t)).next((a=>P.forEach(a,(c=>i.put(Og(c.indexId,this.uid,o,n))))))))}updateIndexEntries(e,t){const n=new Map;return P.forEach(t,((s,i)=>{const o=n.get(s.collectionGroup);return(o?P.resolve(o):this.getFieldIndexes(e,s.collectionGroup)).next((a=>(n.set(s.collectionGroup,a),P.forEach(a,(c=>this.B_(e,s,c).next((l=>{const B=this.L_(i,c);return l.isEqual(B)?P.resolve():this.U_(e,i,c,l,B)})))))))}))}k_(e,t,n,s){return ni(e).put(s.u_(this.uid,this.C_(n,t.key),t.key))}Q_(e,t,n,s){return ni(e).delete(s.c_(this.uid,this.C_(n,t.key),t.key))}B_(e,t,n){const s=ni(e);let i=new Re(mr);return s._i({index:kI,range:IDBKeyRange.only([n.indexId,this.uid,eu(this.C_(n,t))])},((o,a)=>{i=i.add(new gs(n.indexId,t,Vg(a.arrayValue),Vg(a.directionalValue)))})).next((()=>i))}L_(e,t){let n=new Re(mr);const s=this.D_(t,e);if(s==null)return n;const i=XB(t);if(i!=null){const o=e.data.field(i.fieldPath);if(Mr(o))for(const a of o.arrayValue.values||[])n=n.add(new gs(t.indexId,e.key,this.S_(a),s))}else n=n.add(new gs(t.indexId,e.key,Sc,s));return n}U_(e,t,n,s,i){U(Gg,"Updating index entries for document '%s'",t.key);const o=[];return(function(c,l,B,d,C){const g=c.getIterator(),m=l.getIterator();let R=Xs(g),O=Xs(m);for(;R||O;){let j=!1,q=!1;if(R&&O){const X=B(R,O);X<0?q=!0:X>0&&(j=!0)}else R!=null?q=!0:j=!0;j?(d(O),O=Xs(m)):q?(C(R),R=Xs(g)):(R=Xs(g),O=Xs(m))}})(s,i,mr,(a=>{o.push(this.k_(e,t,n,a))}),(a=>{o.push(this.Q_(e,t,n,a))})),P.waitFor(o)}N_(e){let t=1;return ri(e)._i({index:OI,reverse:!0,range:IDBKeyRange.upperBound([this.uid,Number.MAX_SAFE_INTEGER])},((n,s,i)=>{i.done(),t=s.sequenceNumber+1})).next((()=>t))}createRange(e,t,n){n=n.sort(((o,a)=>mr(o,a))).filter(((o,a,c)=>!a||mr(o,c[a-1])!==0));const s=[];s.push(e);for(const o of n){const a=mr(o,e),c=mr(o,t);if(a===0)s[0]=e.a_();else if(a>0&&c<0)s.push(o),s.push(o.a_());else if(c>0)break}s.push(t);const i=[];for(let o=0;o<s.length;o+=2){if(this.q_(s[o],s[o+1]))return[];const a=s[o].c_(this.uid,Sc,W.empty()),c=s[o+1].c_(this.uid,Sc,W.empty());i.push(IDBKeyRange.bound(a,c))}return i}q_(e,t){return mr(e,t)>0}getMinOffsetFromCollectionGroup(e,t){return this.getFieldIndexes(e,t).next(jg)}getMinOffset(e,t){return P.mapArray(this.p_(t),(n=>this.g_(e,n).next((s=>s||Z(44426))))).next(jg)}}function Hg(r){return ut(r,Aa)}function ni(r){return ut(r,Xo)}function Ro(r){return ut(r,Fd)}function ri(r){return ut(r,Yo)}function jg(r){K(r.length!==0,28825);let e=r[0].indexState.offset,t=e.largestBatchId;for(let n=1;n<r.length;n++){const s=r[n].indexState.offset;td(s,e)<0&&(e=s),t<s.largestBatchId&&(t=s.largestBatchId)}return new $t(e.readTime,e.documentKey,t)}/**
 * @license
 * Copyright 2017 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */class or{constructor(e){this.K_=e}next(){return this.K_+=2,this.K_}static W_(){return new or(0)}static G_(){return new or(-1)}}/**
 * @license
 * Copyright 2017 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */class jS{constructor(e,t){this.referenceDelegate=e,this.serializer=t}allocateTargetId(e){return this.j_(e).next((t=>{const n=new or(t.highestTargetId);return t.highestTargetId=n.next(),this.z_(e,t).next((()=>t.highestTargetId))}))}getLastRemoteSnapshotVersion(e){return this.j_(e).next((t=>ne.fromTimestamp(new ye(t.lastRemoteSnapshotVersion.seconds,t.lastRemoteSnapshotVersion.nanoseconds))))}getHighestSequenceNumber(e){return this.j_(e).next((t=>t.highestListenSequenceNumber))}setTargetsMetadata(e,t,n){return this.j_(e).next((s=>(s.highestListenSequenceNumber=t,n&&(s.lastRemoteSnapshotVersion=n.toTimestamp()),t>s.highestListenSequenceNumber&&(s.highestListenSequenceNumber=t),this.z_(e,s))))}addTargetData(e,t){return this.H_(e,t).next((()=>this.j_(e).next((n=>(n.targetCount+=1,this.J_(t,n),this.z_(e,n))))))}updateTargetData(e,t){return this.H_(e,t)}removeTargetData(e,t){return this.removeMatchingKeysForTargetId(e,t.targetId).next((()=>si(e).delete(t.targetId))).next((()=>this.j_(e))).next((n=>(K(n.targetCount>0,8065),n.targetCount-=1,this.z_(e,n))))}removeTargets(e,t,n){let s=0;const i=[];return si(e)._i(((o,a)=>{const c=Vo(this.serializer,a);c.sequenceNumber<=t&&n.get(c.targetId)===null&&(s++,i.push(this.removeTargetData(e,c)))})).next((()=>P.waitFor(i))).next((()=>s))}forEachTarget(e,t){return si(e)._i(((n,s)=>{const i=Vo(this.serializer,s);t(i)}))}j_(e){return qg(e).get(Iu).next((t=>(K(t!==null,2888),t)))}z_(e,t){return qg(e).put(Iu,t)}H_(e,t){return si(e).put(HI(this.serializer,t))}J_(e,t){let n=!1;return e.targetId>t.highestTargetId&&(t.highestTargetId=e.targetId,n=!0),e.sequenceNumber>t.highestListenSequenceNumber&&(t.highestListenSequenceNumber=e.sequenceNumber,n=!0),n}getTargetCount(e){return this.j_(e).next((t=>t.targetCount))}getTargetData(e,t){const n=Cl(t),s=IDBKeyRange.bound([n,Number.NEGATIVE_INFINITY],[n,Number.POSITIVE_INFINITY]);let i=null;return si(e)._i({range:s,index:NI},((o,a,c)=>{const l=Vo(this.serializer,a);Nd(t,l.target)&&(i=l,c.done())})).next((()=>i))}addMatchingKeys(e,t,n){const s=[],i=wr(e);return t.forEach((o=>{const a=At(o.path);s.push(i.put({targetId:n,path:a})),s.push(this.referenceDelegate.addReference(e,n,o))})),P.waitFor(s)}removeMatchingKeys(e,t,n){const s=wr(e);return P.forEach(t,(i=>{const o=At(i.path);return P.waitFor([s.delete([n,o]),this.referenceDelegate.removeReference(e,n,i)])}))}removeMatchingKeysForTargetId(e,t){const n=wr(e),s=IDBKeyRange.bound([t],[t+1],!1,!0);return n.delete(s)}getMatchingKeysForTargetId(e,t){const n=IDBKeyRange.bound([t],[t+1],!1,!0),s=wr(e);let i=de();return s._i({range:n,si:!0},((o,a,c)=>{const l=vn(o[1]),B=new W(l);i=i.add(B)})).next((()=>i))}containsKey(e,t){const n=At(t.path),s=IDBKeyRange.bound([n],[JE(n)],!1,!0);let i=0;return wr(e)._i({index:xd,si:!0,range:s},(([o,a],c,l)=>{o!==0&&(i++,l.done())})).next((()=>i>0))}Mt(e,t){return si(e).get(t).next((n=>n?Vo(this.serializer,n):null))}}function si(r){return ut(r,Fi)}function qg(r){return ut(r,Ps)}function wr(r){return ut(r,Li)}/**
 * @license
 * Copyright 2020 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */class qS{constructor(e,t){this.db=e,this.garbageCollector=iI(this,t)}Pi(e){const t=this.Y_(e);return this.db.getTargetCache().getTargetCount(e).next((n=>t.next((s=>n+s))))}Y_(e){let t=0;return this.Ii(e,(n=>{t++})).next((()=>t))}forEachTarget(e,t){return this.db.getTargetCache().forEachTarget(e,t)}Ii(e,t){return this.Z_(e,((n,s)=>t(s)))}addReference(e,t,n){return Nc(e,n)}removeReference(e,t,n){return Nc(e,n)}removeTargets(e,t,n){return this.db.getTargetCache().removeTargets(e,t,n)}markPotentiallyOrphaned(e,t){return Nc(e,t)}X_(e,t){return(function(s,i){let o=!1;return KI(s).oi((a=>qI(s,a,i).next((c=>(c&&(o=!0),P.resolve(!c)))))).next((()=>o))})(e,t)}removeOrphanedDocuments(e,t){const n=this.db.getRemoteDocumentCache().newChangeBuffer(),s=[];let i=0;return this.Z_(e,((o,a)=>{if(a<=t){const c=this.X_(e,o).next((l=>{if(!l)return i++,n.getEntry(e,o).next((()=>(n.removeEntry(o,ne.min()),wr(e).delete((function(d){return[0,At(d.path)]})(o)))))}));s.push(c)}})).next((()=>P.waitFor(s))).next((()=>n.apply(e))).next((()=>i))}removeTarget(e,t){const n=t.withSequenceNumber(e.currentSequenceNumber);return this.db.getTargetCache().updateTargetData(e,n)}updateLimboDocument(e,t){return Nc(e,t)}Z_(e,t){const n=wr(e);let s,i=Lt.Br;return n._i({index:xd},(([o,a],{path:c,sequenceNumber:l})=>{o===0?(i!==Lt.Br&&t(new W(vn(s)),i),i=l,s=c):i=Lt.Br})).next((()=>{i!==Lt.Br&&t(new W(vn(s)),i)}))}getCacheSize(e){return this.db.getRemoteDocumentCache().getSize(e)}}function Nc(r,e){return wr(r).put((function(n,s){return{targetId:0,path:At(n.path),sequenceNumber:s}})(e,r.currentSequenceNumber))}// Copyright 2024 Google LLC* @license
function WI(r,e){var n;let t=e;for(const s of r.stages)t=KS({serializer:r.serializer,serverTimestampBehavior:(n=r.listenOptions)==null?void 0:n.serverTimestampBehavior},s,t);return t}function Il(r,e){return WI(r,[e]).length>0}function $I(r,e){return Ge(r)?Il(r,e):sl(r,e)}function KS(r,e,t){if(e instanceof qa)return(function(s,i,o){return o.filter((a=>a.isFoundDocument()&&`/${a.key.getCollectionPath().canonicalString()}`===i.pi))})(0,e,t);if(e instanceof Ja)return(function(s,i,o){return o.filter((a=>{const c=Qo(ce(i.condition).evaluate(s,a));return c!==void 0&&cn(c,Ut)}))})(r,e,t);if(e instanceof Ka)return(function(s,i,o){return o.filter((a=>a.isFoundDocument()&&a.key.getCollectionPath().lastSegment()===i.collectionId))})(0,e,t);if(e instanceof Bl)return(function(s,i,o){return o.filter((a=>a.isFoundDocument()))})(0,0,t);if(e instanceof hl)return(function(s,i,o){return o.filter((a=>a.isFoundDocument()&&i.yi.has(a.key.path.toStringWithLeadingSlash())))})(0,e,t);if(e instanceof jr)return(function(s,i,o){return o.slice(0,i.limit)})(0,e,t);if(e instanceof bn)return(function(s,i,o){const a=i.orderings.map((c=>({eo:ce(c.expr),direction:c.direction})));return[...o].sort(((c,l)=>{for(const{eo:B,direction:d}of a){const C=Qo(B.evaluate(s,c)),g=Qo(B.evaluate(s,l)),m=Rt(C??rr,g??rr);if(m!==0)return d==="ascending"?m:-m}return 0}))})(r,e,t);throw new Error(`Unknown stage: ${e._name}`)}function ph(r){const e=(function(n){for(let s=n.stages.length-1;s>=0;s--){const i=n.stages[s];if(i instanceof bn)return i.orderings}throw new Error("Pipeline must contain at least one Sort stage")})(r);return(t,n)=>{for(const s of e){const i=Qo(ce(s.expr).evaluate({serializer:r.serializer},t)),o=Qo(ce(s.expr).evaluate({serializer:r.serializer},n)),a=Rt(i||rr,o||rr);if(a!==0)return s.direction==="ascending"?a:-a}return 0}}function mB(r){for(let e=r.stages.length-1;e>=0;e--){const t=r.stages[e];if(t instanceof jr)return{limit:t.limit}}}/**
 * @license
 * Copyright 2017 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */class QI{constructor(){this.changes=new ur((e=>e.toString()),((e,t)=>e.isEqual(t))),this.changesApplied=!1}addEntry(e){this.assertNotApplied(),this.changes.set(e.key,e)}removeEntry(e,t){this.assertNotApplied(),this.changes.set(e,Ve.newInvalidDocument(e).setReadTime(t))}getEntry(e,t){this.assertNotApplied();const n=this.changes.get(t);return n!==void 0?P.resolve(n):this.getFromCache(e,t)}getEntries(e,t){return this.getAllFromCache(e,t)}apply(e){return this.assertNotApplied(),this.changesApplied=!0,this.applyChanges(e)}assertNotApplied(){}}/**
 * @license
 * Copyright 2017 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */class JS{constructor(e){this.serializer=e}setIndexManager(e){this.indexManager=e}addEntry(e,t,n){return Er(e).put(n)}removeEntry(e,t,n){return Er(e).delete((function(i,o){const a=i.path.toArray();return[a.slice(0,a.length-2),a[a.length-2],yu(o),a[a.length-1]]})(t,n))}updateMetadata(e,t){return this.getMetadata(e).next((n=>(n.byteSize+=t,this.no(e,n))))}getEntry(e,t){let n=Ve.newInvalidDocument(t);return Er(e)._i({index:Zc,range:IDBKeyRange.only(bo(t))},((s,i)=>{n=this.ro(t,i)})).next((()=>n))}io(e,t){let n={size:0,document:Ve.newInvalidDocument(t)};return Er(e)._i({index:Zc,range:IDBKeyRange.only(bo(t))},((s,i)=>{n={document:this.ro(t,i),size:wu(i)}})).next((()=>n))}getEntries(e,t){let n=nt();return this.so(e,t,((s,i)=>{const o=this.ro(s,i);n=n.insert(s,o)})).next((()=>n))}getAllEntries(e){let t=nt();return Er(e)._i(((n,s)=>{const i=this.ro(W.fromSegments(s.prefixPath.concat(s.collectionGroup,s.documentId)),s);t=t.insert(i.key,i)})).next((()=>t))}_o(e,t){let n=nt(),s=new Ne(W.comparator);return this.so(e,t,((i,o)=>{const a=this.ro(i,o);n=n.insert(i,a),s=s.insert(i,wu(o))})).next((()=>({documents:n,oo:s})))}so(e,t,n){if(t.isEmpty())return P.resolve();let s=new Re(zg);t.forEach((c=>s=s.add(c)));const i=IDBKeyRange.bound(bo(s.first()),bo(s.last())),o=s.getIterator();let a=o.getNext();return Er(e)._i({index:Zc,range:i},((c,l,B)=>{const d=W.fromSegments([...l.prefixPath,l.collectionGroup,l.documentId]);for(;a&&zg(a,d)<0;)n(a,null),a=o.getNext();a&&a.isEqual(d)&&(n(a,l),a=o.hasNext()?o.getNext():null),a?B.ei(bo(a)):B.done()})).next((()=>{for(;a;)n(a,null),a=o.hasNext()?o.getNext():null}))}getDocumentsMatchingQuery(e,t,n,s,i){const o=Ge(t)?pe.fromString(za(t)):t.path,a=[o.popLast().toArray(),o.lastSegment(),yu(n.readTime),n.documentKey.path.isEmpty()?"":n.documentKey.path.lastSegment()],c=[o.popLast().toArray(),o.lastSegment(),[Number.MAX_SAFE_INTEGER,Number.MAX_SAFE_INTEGER],""];return Er(e).ti(IDBKeyRange.bound(a,c,!0)).next((l=>{i==null||i.incrementDocumentReadCount(l.length);let B=nt();for(const d of l){const C=this.ro(W.fromSegments(d.prefixPath.concat(d.collectionGroup,d.documentId)),d);C.isFoundDocument()&&($I(t,C)||s.has(C.key))&&(B=B.insert(C.key,C))}return B}))}getAllFromCollectionGroup(e,t,n,s){let i=nt();const o=Jg(t,n),a=Jg(t,$t.max());return Er(e)._i({index:SI,range:IDBKeyRange.bound(o,a,!0)},((c,l,B)=>{const d=this.ro(W.fromSegments(l.prefixPath.concat(l.collectionGroup,l.documentId)),l);i=i.insert(d.key,d),i.size===s&&B.done()})).next((()=>i))}newChangeBuffer(e){return new zS(this,!!e&&e.trackRemovals)}getSize(e){return this.getMetadata(e).next((t=>t.byteSize))}getMetadata(e){return Kg(e).get(ch).next((t=>(K(!!t,20021),t)))}no(e,t){return Kg(e).put(ch,t)}ro(e,t){if(t){const n=NS(this.serializer,t);if(!(n.isNoDocument()&&n.version.isEqual(ne.min())))return n}return Ve.newInvalidDocument(e)}}function YI(r){return new JS(r)}class zS extends QI{constructor(e,t){super(),this.ao=e,this.trackRemovals=t,this.uo=new ur((n=>n.toString()),((n,s)=>n.isEqual(s)))}applyChanges(e){const t=[];let n=0,s=new Re(((i,o)=>le(i.canonicalString(),o.canonicalString())));return this.changes.forEach(((i,o)=>{const a=this.uo.get(i);if(t.push(this.ao.removeEntry(e,i,a.readTime)),o.isValidDocument()){const c=Sg(this.ao.serializer,o);s=s.add(i.path.popLast());const l=wu(c);n+=l-a.size,t.push(this.ao.addEntry(e,i,c))}else if(n-=a.size,this.trackRemovals){const c=Sg(this.ao.serializer,o.convertToNoDocument(ne.min()));t.push(this.ao.addEntry(e,i,c))}})),s.forEach((i=>{t.push(this.ao.indexManager.addToCollectionParentIndex(e,i))})),t.push(this.ao.updateMetadata(e,n)),P.waitFor(t)}getFromCache(e,t){return this.ao.io(e,t).next((n=>(this.uo.set(t,{size:n.size,readTime:n.document.readTime}),n.document)))}getAllFromCache(e,t){return this.ao._o(e,t).next((({documents:n,oo:s})=>(s.forEach(((i,o)=>{this.uo.set(i,{size:o,readTime:n.get(i).readTime})})),n)))}}function Kg(r){return ut(r,Ta)}function Er(r){return ut(r,_u)}function bo(r){const e=r.path.toArray();return[e.slice(0,e.length-2),e[e.length-2],e[e.length-1]]}function Jg(r,e){const t=e.documentKey.path.toArray();return[r,yu(e.readTime),t.slice(0,t.length-2),t.length>0?t[t.length-1]:""]}function zg(r,e){const t=r.path.toArray(),n=e.path.toArray();let s=0;for(let i=0;i<t.length-2&&i<n.length-2;++i)if(s=le(t[i],n[i]),s)return s;return s=le(t.length,n.length),s||(s=le(t[t.length-2],n[n.length-2]),s||le(t[t.length-1],n[n.length-1]))}/**
 * @license
 * Copyright 2017 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 *//**
 * @license
 * Copyright 2022 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */class WS{constructor(e,t){this.overlayedDocument=e,this.mutatedFields=t}}/**
 * @license
 * Copyright 2017 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */class XI{constructor(e,t,n,s){this.remoteDocumentCache=e,this.mutationQueue=t,this.documentOverlayCache=n,this.indexManager=s}getDocument(e,t){let n=null;return this.documentOverlayCache.getOverlay(e,t).next((s=>(n=s,this.remoteDocumentCache.getEntry(e,t)))).next((s=>(n!==null&&qo(n.mutation,s,Ft.empty(),ye.now()),s)))}getDocuments(e,t){return this.remoteDocumentCache.getEntries(e,t).next((n=>this.getLocalViewOfDocuments(e,n,de()).next((()=>n))))}getLocalViewOfDocuments(e,t,n=de()){const s=sn();return this.populateOverlays(e,s,t).next((()=>this.computeViews(e,t,s,n).next((i=>{let o=ds();return i.forEach(((a,c)=>{o=o.insert(a,c.overlayedDocument)})),o}))))}getOverlayedDocuments(e,t){const n=sn();return this.populateOverlays(e,n,t).next((()=>this.computeViews(e,t,n,de())))}populateOverlays(e,t,n){const s=[];return n.forEach((i=>{t.has(i)||s.push(i)})),this.documentOverlayCache.getOverlays(e,s).next((i=>{i.forEach(((o,a)=>{t.set(o,a)}))}))}computeViews(e,t,n,s){let i=nt();const o=zo(),a=(function(){return zo()})();return t.forEach(((c,l)=>{const B=n.get(l.key);s.has(l.key)&&(B===void 0||B.mutation instanceof cr)?i=i.insert(l.key,l):B!==void 0?(o.set(l.key,B.mutation.getFieldMask()),qo(B.mutation,l,B.mutation.getFieldMask(),ye.now())):o.set(l.key,Ft.empty())})),this.recalculateAndSaveOverlays(e,i).next((c=>(c.forEach(((l,B)=>o.set(l,B))),t.forEach(((l,B)=>a.set(l,new WS(B,o.get(l)??null)))),a)))}recalculateAndSaveOverlays(e,t){const n=zo();let s=new Ne(((o,a)=>o-a)),i=de();return this.mutationQueue.getAllMutationBatchesAffectingDocumentKeys(e,t).next((o=>{for(const a of o)a.keys().forEach((c=>{const l=t.get(c);if(l===null)return;let B=n.get(c)||Ft.empty();B=a.applyToLocalView(l,B),n.set(c,B);const d=(s.get(a.batchId)||de()).add(c);s=s.insert(a.batchId,d)}))})).next((()=>{const o=[],a=s.getReverseIterator();for(;a.hasNext();){const c=a.getNext(),l=c.key,B=c.value,d=x_();B.forEach((C=>{if(!i.has(C)){const g=m_(t.get(C),n.get(C));g!==null&&d.set(C,g),i=i.add(C)}})),o.push(this.documentOverlayCache.saveOverlays(e,l,d))}return P.waitFor(o)})).next((()=>n))}recalculateAndSaveOverlaysForDocumentKeys(e,t){return this.remoteDocumentCache.getEntries(e,t).next((n=>this.recalculateAndSaveOverlays(e,n)))}getDocumentsMatchingQuery(e,t,n,s){return Ge(t)?this.getDocumentsMatchingPipeline(e,t,n,s):Nb(t)?this.getDocumentsMatchingDocumentQuery(e,t.path):P_(t)?this.getDocumentsMatchingCollectionGroupQuery(e,t,n,s):this.getDocumentsMatchingCollectionQuery(e,t,n,s)}getNextDocuments(e,t,n,s){return this.remoteDocumentCache.getAllFromCollectionGroup(e,t,n,s).next((i=>{const o=s-i.size>0?this.documentOverlayCache.getOverlaysForCollectionGroup(e,t,n.largestBatchId,s-i.size):P.resolve(sn());let a=Oi,c=i;return o.next((l=>P.forEach(l,((B,d)=>(a<d.largestBatchId&&(a=d.largestBatchId),i.get(B)?P.resolve():this.remoteDocumentCache.getEntry(e,B).next((C=>{c=c.insert(B,C)}))))).next((()=>this.populateOverlays(e,l,i))).next((()=>this.computeViews(e,c,l,de()))).next((B=>({batchId:a,changes:k_(B)})))))}))}getDocumentsMatchingDocumentQuery(e,t){return this.getDocument(e,new W(t)).next((n=>{let s=ds();return n.isFoundDocument()&&(s=s.insert(n.key,n)),s}))}getDocumentsMatchingCollectionGroupQuery(e,t,n,s){const i=t.collectionGroup;let o=ds();return this.indexManager.getCollectionParents(e,i).next((a=>P.forEach(a,(c=>{const l=(function(d,C){return new Ua(C,null,d.explicitOrderBy.slice(),d.filters.slice(),d.limit,d.limitType,d.startAt,d.endAt)})(t,c.child(i));return this.getDocumentsMatchingCollectionQuery(e,l,n,s).next((B=>{B.forEach(((d,C)=>{o=o.insert(d,C)}))}))})).next((()=>o))))}getDocumentsMatchingCollectionQuery(e,t,n,s){let i;return this.documentOverlayCache.getOverlaysForCollection(e,t.path,n.largestBatchId).next((o=>(i=o,this.remoteDocumentCache.getDocumentsMatchingQuery(e,t,n,i,s)))).next((o=>this.retrieveMatchingLocalDocuments(i,o,(a=>sl(t,a)))))}getDocumentsMatchingPipeline(e,t,n,s){if(Qn(t)==="collection_group"){const i=Td(t);let o=ds();return this.indexManager.getCollectionParents(e,i).next((a=>P.forEach(a,(c=>{const l=(function(d,C){const g=d.stages.map((m=>m instanceof Ka?new qa(C.canonicalString(),{}):m));return new Tt(d.serializer,g)})(t,c.child(i));return this.getDocumentsMatchingPipeline(e,l,n,s).next((B=>{B.forEach(((d,C)=>{o=o.insert(d,C)}))}))})).next((()=>o))))}{let i;return this.getOverlaysForPipeline(e,t,n.largestBatchId).next((o=>{switch(i=o,Qn(t)){case"collection":return this.remoteDocumentCache.getDocumentsMatchingQuery(e,t,n,i,s);case"documents":let a=de();for(const c of gu(t))a=a.add(W.fromPath(c));return this.remoteDocumentCache.getEntries(e,a);case"database":return this.remoteDocumentCache.getAllEntries(e);default:throw new H("invalid-argument",`Invalid pipeline source to execute offline: ${Yn(t)}`)}})).next((o=>this.retrieveMatchingLocalDocuments(i,o,(a=>Il(t,a)))))}}retrieveMatchingLocalDocuments(e,t,n){e.forEach(((i,o)=>{const a=o.getKey();t.get(a)===null&&(t=t.insert(a,Ve.newInvalidDocument(a)))}));let s=ds();return t.forEach(((i,o)=>{const a=e.get(i);a!==void 0&&qo(a.mutation,o,Ft.empty(),ye.now()),n(o)&&(s=s.insert(i,o))})),s}getOverlaysForPipeline(e,t,n){switch(Qn(t)){case"collection":return this.documentOverlayCache.getOverlaysForCollection(e,pe.fromString(za(t)),n);case"collection_group":throw new H("invalid-argument",`Unexpected collection group pipeline: ${Yn(t)}`);case"documents":return this.documentOverlayCache.getOverlays(e,gu(t).map((s=>W.fromPath(s))));case"database":return this.documentOverlayCache.getAllOverlays(e,n);default:throw new H("invalid-argument",`Failed to get overlays for pipeline: ${Yn(t)}`)}}}/**
 * @license
 * Copyright 2020 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */class $S{constructor(e){this.serializer=e,this.co=new Map,this.lo=new Map}getBundleMetadata(e,t){return P.resolve(this.co.get(t))}saveBundleMetadata(e,t){return this.co.set(t.id,(function(s){return{id:s.id,version:s.version,createTime:gt(s.createTime)}})(t)),P.resolve()}getNamedQuery(e,t){return P.resolve(this.lo.get(t))}saveNamedQuery(e,t){return this.lo.set(t.name,(function(s){return{name:s.name,query:jI(s.bundledQuery),readTime:gt(s.readTime)}})(t)),P.resolve()}}/**
 * @license
 * Copyright 2022 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */class QS{constructor(){this.overlays=new Ne(W.comparator),this.Eo=new Map}getOverlay(e,t){return P.resolve(this.overlays.get(t))}getOverlays(e,t){const n=sn();return P.forEach(t,(s=>this.getOverlay(e,s).next((i=>{i!==null&&n.set(s,i)})))).next((()=>n))}getAllOverlays(e,t){const n=sn();return this.overlays.forEach(((s,i)=>{i.largestBatchId>t&&n.set(s,i)})),P.resolve(n)}saveOverlays(e,t,n){return n.forEach(((s,i)=>{this.Es(e,t,i)})),P.resolve()}removeOverlaysForBatchId(e,t,n){const s=this.Eo.get(n);return s!==void 0&&(s.forEach((i=>this.overlays=this.overlays.remove(i))),this.Eo.delete(n)),P.resolve()}getOverlaysForCollection(e,t,n){const s=sn(),i=t.length+1,o=new W(t.child("")),a=this.overlays.getIteratorFrom(o);for(;a.hasNext();){const c=a.getNext().value,l=c.getKey();if(!t.isPrefixOf(l.path))break;l.path.length===i&&c.largestBatchId>n&&s.set(c.getKey(),c)}return P.resolve(s)}getOverlaysForCollectionGroup(e,t,n,s){let i=new Ne(((l,B)=>l-B));const o=this.overlays.getIterator();for(;o.hasNext();){const l=o.getNext().value;if(l.getKey().getCollectionGroup()===t&&l.largestBatchId>n){let B=i.get(l.largestBatchId);B===null&&(B=sn(),i=i.insert(l.largestBatchId,B)),B.set(l.getKey(),l)}}const a=sn(),c=i.getIterator();for(;c.hasNext()&&(c.getNext().value.forEach(((l,B)=>a.set(l,B))),!(a.size()>=s)););return P.resolve(a)}Es(e,t,n){const s=this.overlays.get(n.key);if(s!==null){const o=this.Eo.get(s.largestBatchId).delete(n.key);this.Eo.set(s.largestBatchId,o)}this.overlays=this.overlays.insert(n.key,new Md(t,n));let i=this.Eo.get(t);i===void 0&&(i=de(),this.Eo.set(t,i)),this.Eo.set(t,i.add(n.key))}}/**
 * @license
 * Copyright 2024 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */class YS{constructor(){this.sessionToken=ve.EMPTY_BYTE_STRING}getSessionToken(e){return P.resolve(this.sessionToken)}setSessionToken(e,t){return this.sessionToken=t,P.resolve()}}/**
 * @license
 * Copyright 2017 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */class Hd{constructor(){this.ho=new Re(ht.To),this.Po=new Re(ht.Io)}isEmpty(){return this.ho.isEmpty()}addReference(e,t){const n=new ht(e,t);this.ho=this.ho.add(n),this.Po=this.Po.add(n)}Ro(e,t){e.forEach((n=>this.addReference(n,t)))}removeReference(e,t){this.Ao(new ht(e,t))}Vo(e,t){e.forEach((n=>this.removeReference(n,t)))}fo(e){const t=new W(new pe([])),n=new ht(t,e),s=new ht(t,e+1),i=[];return this.Po.forEachInRange([n,s],(o=>{this.Ao(o),i.push(o.key)})),i}mo(){this.ho.forEach((e=>this.Ao(e)))}Ao(e){this.ho=this.ho.delete(e),this.Po=this.Po.delete(e)}po(e){const t=new W(new pe([])),n=new ht(t,e),s=new ht(t,e+1);let i=de();return this.Po.forEachInRange([n,s],(o=>{i=i.add(o.key)})),i}containsKey(e){const t=new ht(e,0),n=this.ho.firstAfterOrEqual(t);return n!==null&&e.isEqual(n.key)}}class ht{constructor(e,t){this.key=e,this.yo=t}static To(e,t){return W.comparator(e.key,t.key)||le(e.yo,t.yo)}static Io(e,t){return le(e.yo,t.yo)||W.comparator(e.key,t.key)}}/**
 * @license
 * Copyright 2017 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */class XS{constructor(e,t){this.indexManager=e,this.referenceDelegate=t,this.mutationQueue=[],this.rs=1,this.wo=new Re(ht.To)}checkEmpty(e){return P.resolve(this.mutationQueue.length===0)}addMutationBatch(e,t,n,s){const i=this.rs;this.rs++,this.mutationQueue.length>0&&this.mutationQueue[this.mutationQueue.length-1];const o=new Od(i,t,n,s);this.mutationQueue.push(o);for(const a of s)this.wo=this.wo.add(new ht(a.key,i)),this.indexManager.addToCollectionParentIndex(e,a.key.path.popLast());return P.resolve(o)}lookupMutationBatch(e,t){return P.resolve(this.bo(t))}getNextMutationBatchAfterBatchId(e,t){const n=t+1,s=this.So(n),i=s<0?0:s;return P.resolve(this.mutationQueue.length>i?this.mutationQueue[i]:null)}getHighestUnacknowledgedBatchId(){return P.resolve(this.mutationQueue.length===0?Rs:this.rs-1)}getAllMutationBatches(e){return P.resolve(this.mutationQueue.slice())}getAllMutationBatchesAffectingDocumentKey(e,t){const n=new ht(t,0),s=new ht(t,Number.POSITIVE_INFINITY),i=[];return this.wo.forEachInRange([n,s],(o=>{const a=this.bo(o.yo);i.push(a)})),P.resolve(i)}getAllMutationBatchesAffectingDocumentKeys(e,t){let n=new Re(le);return t.forEach((s=>{const i=new ht(s,0),o=new ht(s,Number.POSITIVE_INFINITY);this.wo.forEachInRange([i,o],(a=>{n=n.add(a.yo)}))})),P.resolve(this.xo(n))}getAllMutationBatchesAffectingQuery(e,t){const n=t.path,s=n.length+1;let i=n;W.isDocumentKey(i)||(i=i.child(""));const o=new ht(new W(i),0);let a=new Re(le);return this.wo.forEachWhile((c=>{const l=c.key.path;return!!n.isPrefixOf(l)&&(l.length===s&&(a=a.add(c.yo)),!0)}),o),P.resolve(this.xo(a))}xo(e){const t=[];return e.forEach((n=>{const s=this.bo(n);s!==null&&t.push(s)})),t}removeMutationBatch(e,t){K(this.vo(t.batchId,"removed")===0,55003),this.mutationQueue.shift();let n=this.wo;return P.forEach(t.mutations,(s=>{const i=new ht(s.key,t.batchId);return n=n.delete(i),this.referenceDelegate.markPotentiallyOrphaned(e,s.key)})).next((()=>{this.wo=n}))}us(e){}containsKey(e,t){const n=new ht(t,0),s=this.wo.firstAfterOrEqual(n);return P.resolve(t.isEqual(s&&s.key))}performConsistencyCheck(e){return this.mutationQueue.length,P.resolve()}vo(e,t){return this.So(e)}So(e){return this.mutationQueue.length===0?0:e-this.mutationQueue[0].batchId}bo(e){const t=this.So(e);return t<0||t>=this.mutationQueue.length?null:this.mutationQueue[t]}}/**
 * @license
 * Copyright 2017 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */class ZS{constructor(e){this.Do=e,this.docs=(function(){return new Ne(W.comparator)})(),this.size=0}setIndexManager(e){this.indexManager=e}addEntry(e,t){const n=t.key,s=this.docs.get(n),i=s?s.size:0,o=this.Do(t);return this.docs=this.docs.insert(n,{document:t.mutableCopy(),size:o}),this.size+=o-i,this.indexManager.addToCollectionParentIndex(e,n.path.popLast())}removeEntry(e){const t=this.docs.get(e);t&&(this.docs=this.docs.remove(e),this.size-=t.size)}getEntry(e,t){const n=this.docs.get(t);return P.resolve(n?n.document.mutableCopy():Ve.newInvalidDocument(t))}getEntries(e,t){let n=nt();return t.forEach((s=>{const i=this.docs.get(s);n=n.insert(s,i?i.document.mutableCopy():Ve.newInvalidDocument(s))})),P.resolve(n)}getAllEntries(e){let t=nt();return this.docs.forEach(((n,s)=>{t=t.insert(n,s.document)})),P.resolve(t)}getDocumentsMatchingQuery(e,t,n,s){let i,o;Ge(t)?(i=pe.fromString(za(t)),o=B=>Il(t,B)):(i=t.path,o=B=>sl(t,B));let a=nt();const c=new W(i.child("__id-9223372036854775808__")),l=this.docs.getIteratorFrom(c);for(;l.hasNext();){const{key:B,value:{document:d}}=l.getNext();if(!i.isPrefixOf(B.path))break;B.path.length>i.length+1||td(b_(d),n)<=0||(s.has(d.key)||o(d))&&(a=a.insert(d.key,d.mutableCopy()))}return P.resolve(a)}getAllFromCollectionGroup(e,t,n,s){Z(9500)}Co(e,t){return P.forEach(this.docs,(n=>t(n)))}newChangeBuffer(e){return new eN(this)}getSize(e){return P.resolve(this.size)}}class eN extends QI{constructor(e){super(),this.ao=e}applyChanges(e){const t=[];return this.changes.forEach(((n,s)=>{s.isValidDocument()?t.push(this.ao.addEntry(e,s)):this.ao.removeEntry(n)})),P.waitFor(t)}getFromCache(e,t){return this.ao.getEntry(e,t)}getAllFromCache(e,t){return this.ao.getEntries(e,t)}}/**
 * @license
 * Copyright 2017 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */class tN{constructor(e){this.persistence=e,this.Fo=new ur((t=>Cl(t)),Nd),this.lastRemoteSnapshotVersion=ne.min(),this.highestTargetId=0,this.Oo=0,this.Mo=new Hd,this.targetCount=0,this.No=or.W_()}forEachTarget(e,t){return this.Fo.forEach(((n,s)=>t(s))),P.resolve()}getLastRemoteSnapshotVersion(e){return P.resolve(this.lastRemoteSnapshotVersion)}getHighestSequenceNumber(e){return P.resolve(this.Oo)}allocateTargetId(e){return this.highestTargetId=this.No.next(),P.resolve(this.highestTargetId)}setTargetsMetadata(e,t,n){return n&&(this.lastRemoteSnapshotVersion=n),t>this.Oo&&(this.Oo=t),P.resolve()}H_(e){this.Fo.set(e.target,e);const t=e.targetId;t>this.highestTargetId&&(this.No=new or(t),this.highestTargetId=t),e.sequenceNumber>this.Oo&&(this.Oo=e.sequenceNumber)}addTargetData(e,t){return this.H_(t),this.targetCount+=1,P.resolve()}updateTargetData(e,t){return this.H_(t),P.resolve()}removeTargetData(e,t){return this.Fo.delete(t.target),this.Mo.fo(t.targetId),this.targetCount-=1,P.resolve()}removeTargets(e,t,n){let s=0;const i=[];return this.Fo.forEach(((o,a)=>{a.sequenceNumber<=t&&n.get(a.targetId)===null&&(this.Fo.delete(o),i.push(this.removeMatchingKeysForTargetId(e,a.targetId)),s++)})),P.waitFor(i).next((()=>s))}getTargetCount(e){return P.resolve(this.targetCount)}getTargetData(e,t){const n=this.Fo.get(t)||null;return P.resolve(n)}addMatchingKeys(e,t,n){return this.Mo.Ro(t,n),P.resolve()}removeMatchingKeys(e,t,n){this.Mo.Vo(t,n);const s=this.persistence.referenceDelegate,i=[];return s&&t.forEach((o=>{i.push(s.markPotentiallyOrphaned(e,o))})),P.waitFor(i)}removeMatchingKeysForTargetId(e,t){return this.Mo.fo(t),P.resolve()}getMatchingKeysForTargetId(e,t){const n=this.Mo.po(t);return P.resolve(n)}containsKey(e,t){return P.resolve(this.Mo.containsKey(t))}}/**
 * @license
 * Copyright 2017 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */class jd{constructor(e,t){this.Bo={},this.overlays={},this.Lo=new Lt(0),this.$o=!1,this.$o=!0,this.Uo=new YS,this.referenceDelegate=e(this),this.ko=new tN(this),this.indexManager=new GS,this.remoteDocumentCache=(function(s){return new ZS(s)})((n=>this.referenceDelegate.Qo(n))),this.serializer=new GI(t),this.qo=new $S(this.serializer)}start(){return Promise.resolve()}shutdown(){return this.$o=!1,Promise.resolve()}get started(){return this.$o}setDatabaseDeletedListener(){}setNetworkEnabled(){}getIndexManager(e){return this.indexManager}getDocumentOverlayCache(e){let t=this.overlays[e.toKey()];return t||(t=new QS,this.overlays[e.toKey()]=t),t}getMutationQueue(e,t){let n=this.Bo[e.toKey()];return n||(n=new XS(t,this.referenceDelegate),this.Bo[e.toKey()]=n),n}getGlobalsCache(){return this.Uo}getTargetCache(){return this.ko}getRemoteDocumentCache(){return this.remoteDocumentCache}getBundleCache(){return this.qo}runTransaction(e,t,n){U("MemoryPersistence","Starting transaction:",e);const s=new nN(this.Lo.next());return this.referenceDelegate.Ko(),n(s).next((i=>this.referenceDelegate.Wo(s).next((()=>i)))).toPromise().then((i=>(s.raiseOnCommittedEvent(),i)))}Go(e,t){return P.or(Object.values(this.Bo).map((n=>()=>n.containsKey(e,t))))}}class nN extends tI{constructor(e){super(),this.currentSequenceNumber=e}}class wl{constructor(e){this.persistence=e,this.jo=new Hd,this.zo=null}static Ho(e){return new wl(e)}get Jo(){if(this.zo)return this.zo;throw Z(60996)}addReference(e,t,n){return this.jo.addReference(n,t),this.Jo.delete(n.toString()),P.resolve()}removeReference(e,t,n){return this.jo.removeReference(n,t),this.Jo.add(n.toString()),P.resolve()}markPotentiallyOrphaned(e,t){return this.Jo.add(t.toString()),P.resolve()}removeTarget(e,t){this.jo.fo(t.targetId).forEach((s=>this.Jo.add(s.toString())));const n=this.persistence.getTargetCache();return n.getMatchingKeysForTargetId(e,t.targetId).next((s=>{s.forEach((i=>this.Jo.add(i.toString())))})).next((()=>n.removeTargetData(e,t)))}Ko(){this.zo=new Set}Wo(e){const t=this.persistence.getRemoteDocumentCache().newChangeBuffer();return P.forEach(this.Jo,(n=>{const s=W.fromPath(n);return this.Yo(e,s).next((i=>{i||t.removeEntry(s,ne.min())}))})).next((()=>(this.zo=null,t.apply(e))))}updateLimboDocument(e,t){return this.Yo(e,t).next((n=>{n?this.Jo.delete(t.toString()):this.Jo.add(t.toString())}))}Qo(e){return 0}Yo(e,t){return P.or([()=>P.resolve(this.jo.containsKey(t)),()=>this.persistence.getTargetCache().containsKey(e,t),()=>this.persistence.Go(e,t)])}}class Tu{constructor(e,t){this.persistence=e,this.Zo=new ur((n=>At(n.path)),((n,s)=>n.isEqual(s))),this.garbageCollector=iI(this,t)}static Ho(e,t){return new Tu(e,t)}Ko(){}Wo(e){return P.resolve()}forEachTarget(e,t){return this.persistence.getTargetCache().forEachTarget(e,t)}Pi(e){const t=this.Y_(e);return this.persistence.getTargetCache().getTargetCount(e).next((n=>t.next((s=>n+s))))}Y_(e){let t=0;return this.Ii(e,(n=>{t++})).next((()=>t))}Ii(e,t){return P.forEach(this.Zo,((n,s)=>this.X_(e,n,s).next((i=>i?P.resolve():t(s)))))}removeTargets(e,t,n){return this.persistence.getTargetCache().removeTargets(e,t,n)}removeOrphanedDocuments(e,t){let n=0;const s=this.persistence.getRemoteDocumentCache(),i=s.newChangeBuffer();return s.Co(e,(o=>this.X_(e,o,t).next((a=>{a||(n++,i.removeEntry(o,ne.min()))})))).next((()=>i.apply(e))).next((()=>n))}markPotentiallyOrphaned(e,t){return this.Zo.set(t,e.currentSequenceNumber),P.resolve()}removeTarget(e,t){const n=t.withSequenceNumber(e.currentSequenceNumber);return this.persistence.getTargetCache().updateTargetData(e,n)}addReference(e,t,n){return this.Zo.set(n,e.currentSequenceNumber),P.resolve()}removeReference(e,t,n){return this.Zo.set(n,e.currentSequenceNumber),P.resolve()}updateLimboDocument(e,t){return this.Zo.set(t,e.currentSequenceNumber),P.resolve()}Qo(e){let t=e.key.toString().length;return e.isFoundDocument()&&(t+=lu(e.data.value)),t}X_(e,t,n){return P.or([()=>this.persistence.Go(e,t),()=>this.persistence.getTargetCache().containsKey(e,t),()=>{const s=this.Zo.get(t);return P.resolve(s!==void 0&&s>n)}])}getCacheSize(e){return this.persistence.getRemoteDocumentCache().getSize(e)}}/**
 * @license
 * Copyright 2020 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */class rN{constructor(e){this.serializer=e}jr(e,t,n,s){const i=new al("createOrUpgrade",t);n<1&&s>=1&&((function(c){c.createObjectStore($a)})(e),(function(c){c.createObjectStore(Da,{keyPath:aS}),c.createObjectStore(Bn,{keyPath:vg,autoIncrement:!0}).createIndex(_s,Pg,{unique:!0}),c.createObjectStore(xi)})(e),Wg(e),(function(c){c.createObjectStore(hs)})(e));let o=P.resolve();return n<3&&s>=3&&(n!==0&&((function(c){c.deleteObjectStore(Li),c.deleteObjectStore(Fi),c.deleteObjectStore(Ps)})(e),Wg(e)),o=o.next((()=>(function(c){const l=c.store(Ps),B={highestTargetId:0,highestListenSequenceNumber:0,lastRemoteSnapshotVersion:ne.min().toTimestamp(),targetCount:0};return l.put(Iu,B)})(i)))),n<4&&s>=4&&(n!==0&&(o=o.next((()=>(function(c,l){return l.store(Bn).ti().next((d=>{c.deleteObjectStore(Bn),c.createObjectStore(Bn,{keyPath:vg,autoIncrement:!0}).createIndex(_s,Pg,{unique:!0});const C=l.store(Bn),g=d.map((m=>C.put(m)));return P.waitFor(g)}))})(e,i)))),o=o.next((()=>{(function(c){c.createObjectStore(Vi,{keyPath:pS})})(e)}))),n<5&&s>=5&&(o=o.next((()=>this.Xo(i)))),n<6&&s>=6&&(o=o.next((()=>((function(c){c.createObjectStore(Ta)})(e),this.ea(i))))),n<7&&s>=7&&(o=o.next((()=>this.ta(i)))),n<8&&s>=8&&(o=o.next((()=>this.na(e,i)))),n<9&&s>=9&&(o=o.next((()=>{(function(c){c.objectStoreNames.contains("remoteDocumentChanges")&&c.deleteObjectStore("remoteDocumentChanges")})(e)}))),n<10&&s>=10&&(o=o.next((()=>this.ra(i)))),n<11&&s>=11&&(o=o.next((()=>{(function(c){c.createObjectStore(pl,{keyPath:gS})})(e),(function(c){c.createObjectStore(gl,{keyPath:mS})})(e)}))),n<12&&s>=12&&(o=o.next((()=>{(function(c){const l=c.createObjectStore(ml,{keyPath:TS});l.createIndex(lh,AS,{unique:!1}),l.createIndex(xI,RS,{unique:!1})})(e)}))),n<13&&s>=13&&(o=o.next((()=>(function(c){const l=c.createObjectStore(_u,{keyPath:uS});l.createIndex(Zc,lS),l.createIndex(SI,BS)})(e))).next((()=>this.ia(e,i))).next((()=>e.deleteObjectStore(hs)))),n<14&&s>=14&&(o=o.next((()=>this.sa(e,i)))),n<15&&s>=15&&(o=o.next((()=>(function(c){c.createObjectStore(Fd,{keyPath:ES,autoIncrement:!0}).createIndex(uh,_S,{unique:!1}),c.createObjectStore(Yo,{keyPath:IS}).createIndex(OI,wS,{unique:!1}),c.createObjectStore(Xo,{keyPath:yS}).createIndex(kI,DS,{unique:!1})})(e)))),n<16&&s>=16&&(o=o.next((()=>{t.objectStore(Yo).clear()})).next((()=>{t.objectStore(Xo).clear()}))),n<17&&s>=17&&(o=o.next((()=>{(function(c){c.createObjectStore(Ld,{keyPath:bS})})(e)}))),n<18&&s>=18&&Nm()&&(o=o.next((()=>{t.objectStore(Yo).clear()})).next((()=>{t.objectStore(Xo).clear()}))),o}ea(e){let t=0;return e.store(hs)._i(((n,s)=>{t+=wu(s)})).next((()=>{const n={byteSize:t};return e.store(Ta).put(ch,n)}))}Xo(e){const t=e.store(Da),n=e.store(Bn);return t.ti().next((s=>P.forEach(s,(i=>{const o=IDBKeyRange.bound([i.userId,Rs],[i.userId,i.lastAcknowledgedBatchId]);return n.ti(_s,o).next((a=>P.forEach(a,(c=>{K(c.userId===i.userId,18650,"Cannot process batch from unexpected user",{batchId:c.batchId});const l=Cs(this.serializer,c);return UI(e,i.userId,l).next((()=>{}))}))))}))))}ta(e){const t=e.store(Li),n=e.store(hs);return e.store(Ps).get(Iu).next((s=>{const i=[];return n._i(((o,a)=>{const c=new pe(o),l=(function(d){return[0,At(d)]})(c);i.push(t.get(l).next((B=>B?P.resolve():(d=>t.put({targetId:0,path:At(d),sequenceNumber:s.highestListenSequenceNumber}))(c))))})).next((()=>P.waitFor(i)))}))}na(e,t){e.createObjectStore(Aa,{keyPath:CS});const n=t.store(Aa),s=new Gd,i=o=>{if(s.add(o)){const a=o.lastSegment(),c=o.popLast();return n.put({collectionId:a,parent:At(c)})}};return t.store(hs)._i({si:!0},((o,a)=>{const c=new pe(o);return i(c.popLast())})).next((()=>t.store(xi)._i({si:!0},(([o,a,c],l)=>{const B=vn(a);return i(B.popLast())}))))}ra(e){const t=e.store(Fi);return t._i(((n,s)=>{const i=Vo(this.serializer,s),o=HI(this.serializer,i);return t.put(o)}))}ia(e,t){const n=t.store(hs),s=[];return n._i(((i,o)=>{const a=t.store(_u),c=(function(d){return d.document?new W(pe.fromString(d.document.name).popFirst(5)):d.noDocument?W.fromSegments(d.noDocument.path):d.unknownDocument?W.fromSegments(d.unknownDocument.path):Z(36783)})(o).path.toArray(),l={prefixPath:c.slice(0,c.length-2),collectionGroup:c[c.length-2],documentId:c[c.length-1],readTime:o.readTime||[0,0],unknownDocument:o.unknownDocument,noDocument:o.noDocument,document:o.document,hasCommittedMutations:!!o.hasCommittedMutations};s.push(a.put(l))})).next((()=>P.waitFor(s)))}sa(e,t){const n=t.store(Bn),s=YI(this.serializer),i=new jd(wl.Ho,this.serializer.Xi);return n.ti().next((o=>{const a=new Map;return o.forEach((c=>{let l=a.get(c.userId)??de();Cs(this.serializer,c).keys().forEach((B=>l=l.add(B))),a.set(c.userId,l)})),P.forEach(a,((c,l)=>{const B=new dt(l),d=_l.ts(this.serializer,B),C=i.getIndexManager(B),g=El.ts(B,this.serializer,C,i.referenceDelegate);return new XI(s,g,d,C).recalculateAndSaveOverlaysForDocumentKeys(new Bh(t,Lt.Br),c).next()}))}))}}function Wg(r){r.createObjectStore(Li,{keyPath:dS}).createIndex(xd,fS,{unique:!0}),r.createObjectStore(Fi,{keyPath:"targetId"}).createIndex(NI,hS,{unique:!0}),r.createObjectStore(Ps)}const _r="IndexedDbPersistence",EB=18e5,_B=5e3,IB="Failed to obtain exclusive access to the persistence layer. To allow shared access, multi-tab synchronization has to be enabled in all tabs. If you are using `experimentalForceOwningTab:true`, make sure that only one tab has persistence enabled at any given time.",sN="main";class qd{constructor(e,t,n,s,i,o,a,c,l,B,d=18){if(this.allowTabSynchronization=e,this.persistenceKey=t,this.clientId=n,this.qn=i,this.window=o,this.document=a,this._a=l,this.oa=B,this.aa=d,this.Lo=null,this.$o=!1,this.isPrimary=!1,this.networkEnabled=!0,this.ua=null,this.inForeground=!1,this.ca=null,this.la=null,this.Ea=Number.NEGATIVE_INFINITY,this.ha=C=>Promise.resolve(),!qd.cn())throw new H(F.UNIMPLEMENTED,"This platform is either missing IndexedDB or is known to have an incomplete implementation. Offline persistence has been disabled.");this.referenceDelegate=new qS(this,s),this.Ta=t+sN,this.serializer=new GI(c),this.Pa=new Sr(this.Ta,this.aa,new rN(this.serializer)),this.Uo=new xS,this.ko=new jS(this.referenceDelegate,this.serializer),this.remoteDocumentCache=YI(this.serializer),this.qo=new kS,this.window&&this.window.localStorage?this.Ia=this.window.localStorage:(this.Ia=null,B===!1&&ze(_r,"LocalStorage is unavailable. As a result, persistence may not work reliably. In particular enablePersistence() could fail immediately after refreshing the page."))}start(){return this.Ra().then((()=>{if(!this.isPrimary&&!this.allowTabSynchronization)throw new H(F.FAILED_PRECONDITION,IB);return this.Aa(),this.Va(),this.da(),this.runTransaction("getHighestListenSequenceNumber","readonly",(e=>this.ko.getHighestSequenceNumber(e)))})).then((e=>{this.Lo=new Lt(e,this._a)})).then((()=>{this.$o=!0})).catch((e=>(this.Pa&&this.Pa.close(),Promise.reject(e))))}fa(e){return this.ha=async t=>{if(this.started)return e(t)},e(this.isPrimary)}setDatabaseDeletedListener(e){this.Pa.Hr((async t=>{t.newVersion===null&&await e()}))}setNetworkEnabled(e){this.networkEnabled!==e&&(this.networkEnabled=e,this.qn.enqueueAndForget((async()=>{this.started&&await this.Ra()})))}Ra(){return this.runTransaction("updateClientMetadataAndTryBecomePrimary","readwrite",(e=>Oc(e).put({clientId:this.clientId,updateTimeMs:Date.now(),networkEnabled:this.networkEnabled,inForeground:this.inForeground}).next((()=>{if(this.isPrimary)return this.ma(e).next((t=>{t||(this.isPrimary=!1,this.qn.enqueueRetryable((()=>this.ha(!1))))}))})).next((()=>this.pa(e))).next((t=>this.isPrimary&&!t?this.ga(e).next((()=>!1)):!!t&&this.ya(e).next((()=>!0)))))).catch((e=>{if(Xr(e))return U(_r,"Failed to extend owner lease: ",e),this.isPrimary;if(!this.allowTabSynchronization)throw e;return U(_r,"Releasing owner lease after error during lease refresh",e),!1})).then((e=>{this.isPrimary!==e&&this.qn.enqueueRetryable((()=>this.ha(e))),this.isPrimary=e}))}ma(e){return vo(e).get(Zs).next((t=>P.resolve(this.wa(t))))}ba(e){return Oc(e).delete(this.clientId)}async Sa(){if(this.isPrimary&&!this.xa(this.Ea,EB)){this.Ea=Date.now();const e=await this.runTransaction("maybeGarbageCollectMultiClientState","readwrite-primary",(t=>{const n=ut(t,Vi);return n.ti().next((s=>{const i=this.va(s,EB),o=s.filter((a=>i.indexOf(a)===-1));return P.forEach(o,(a=>n.delete(a.clientId))).next((()=>o))}))})).catch((()=>[]));if(this.Ia)for(const t of e)this.Ia.removeItem(this.Da(t.clientId))}}da(){this.la=this.qn.enqueueAfterDelay("client_metadata_refresh",4e3,(()=>this.Ra().then((()=>this.Sa())).then((()=>this.da()))))}wa(e){return!!e&&e.ownerId===this.clientId}pa(e){return this.oa?P.resolve(!0):vo(e).get(Zs).next((t=>{if(t!==null&&this.xa(t.leaseTimestampMs,_B)&&!this.Ca(t.ownerId)){if(this.wa(t)&&this.networkEnabled)return!0;if(!this.wa(t)){if(!t.allowTabSynchronization)throw new H(F.FAILED_PRECONDITION,IB);return!1}}return!(!this.networkEnabled||!this.inForeground)||Oc(e).ti().next((n=>this.va(n,_B).find((s=>{if(this.clientId!==s.clientId){const i=!this.networkEnabled&&s.networkEnabled,o=!this.inForeground&&s.inForeground,a=this.networkEnabled===s.networkEnabled;if(i||o&&a)return!0}return!1}))===void 0))})).next((t=>(this.isPrimary!==t&&U(_r,`Client ${t?"is":"is not"} eligible for a primary lease.`),t)))}async shutdown(){this.$o=!1,this.Fa(),this.la&&(this.la.cancel(),this.la=null),this.Oa(),this.Ma(),await this.Pa.runTransaction("shutdown","readwrite",[$a,Vi],(e=>{const t=new Bh(e,Lt.Br);return this.ga(t).next((()=>this.ba(t)))})),this.Pa.close(),this.Na()}va(e,t){return e.filter((n=>this.xa(n.updateTimeMs,t)&&!this.Ca(n.clientId)))}Ba(){return this.runTransaction("getActiveClients","readonly",(e=>Oc(e).ti().next((t=>this.va(t,EB).map((n=>n.clientId))))))}get started(){return this.$o}getGlobalsCache(){return this.Uo}getMutationQueue(e,t){return El.ts(e,this.serializer,t,this.referenceDelegate)}getTargetCache(){return this.ko}getRemoteDocumentCache(){return this.remoteDocumentCache}getIndexManager(e){return new HS(e,this.serializer.Xi.databaseId)}getDocumentOverlayCache(e){return _l.ts(this.serializer,e)}getBundleCache(){return this.qo}runTransaction(e,t,n){U(_r,"Starting transaction:",e);const s=t==="readonly"?"readonly":"readwrite",i=(function(c){return c===18?SS:c===17?MI:c===16?PS:c===15?Vd:c===14?VI:c===13?LI:c===12?vS:c===11?FI:void Z(60245)})(this.aa);let o;return this.Pa.runTransaction(e,s,i,(a=>(o=new Bh(a,this.Lo?this.Lo.next():Lt.Br),t==="readwrite-primary"?this.ma(o).next((c=>!!c||this.pa(o))).next((c=>{if(!c)throw ze(`Failed to obtain primary lease for action '${e}'.`),this.isPrimary=!1,this.qn.enqueueRetryable((()=>this.ha(!1))),new H(F.FAILED_PRECONDITION,eI);return n(o)})).next((c=>this.ya(o).next((()=>c)))):this.La(o).next((()=>n(o)))))).then((a=>(o.raiseOnCommittedEvent(),a)))}La(e){return vo(e).get(Zs).next((t=>{if(t!==null&&this.xa(t.leaseTimestampMs,_B)&&!this.Ca(t.ownerId)&&!this.wa(t)&&!(this.oa||this.allowTabSynchronization&&t.allowTabSynchronization))throw new H(F.FAILED_PRECONDITION,IB)}))}ya(e){const t={ownerId:this.clientId,allowTabSynchronization:this.allowTabSynchronization,leaseTimestampMs:Date.now()};return vo(e).put(Zs,t)}static cn(){return Sr.cn()}ga(e){const t=vo(e);return t.get(Zs).next((n=>this.wa(n)?(U(_r,"Releasing primary lease."),t.delete(Zs)):P.resolve()))}xa(e,t){const n=Date.now();return!(e<n-t)&&(!(e>n)||(ze(`Detected an update time that is in the future: ${e} > ${n}`),!1))}Aa(){this.document!==null&&typeof this.document.addEventListener=="function"&&(this.ca=()=>{this.qn.enqueueAndForget((()=>(this.inForeground=this.document.visibilityState==="visible",this.Ra())))},this.document.addEventListener("visibilitychange",this.ca),this.inForeground=this.document.visibilityState==="visible")}Oa(){this.ca&&(this.document.removeEventListener("visibilitychange",this.ca),this.ca=null)}Va(){var e;typeof((e=this.window)==null?void 0:e.addEventListener)=="function"&&(this.ua=()=>{this.Fa();const t=/(?:Version|Mobile)\/1[456]/;Sm()&&(navigator.appVersion.match(t)||navigator.userAgent.match(t))&&this.qn.enterRestrictedMode(!0),this.qn.enqueueAndForget((()=>this.shutdown()))},this.window.addEventListener("pagehide",this.ua))}Ma(){this.ua&&(this.window.removeEventListener("pagehide",this.ua),this.ua=null)}Ca(e){var t;try{const n=((t=this.Ia)==null?void 0:t.getItem(this.Da(e)))!==null;return U(_r,`Client '${e}' ${n?"is":"is not"} zombied in LocalStorage`),n}catch(n){return ze(_r,"Failed to get zombied client id.",n),!1}}Fa(){if(this.Ia)try{this.Ia.setItem(this.Da(this.clientId),String(Date.now()))}catch(e){ze("Failed to set zombie client id.",e)}}Na(){if(this.Ia)try{this.Ia.removeItem(this.Da(this.clientId))}catch{}}Da(e){return`firestore_zombie_${this.persistenceKey}_${e}`}}function vo(r){return ut(r,$a)}function Oc(r){return ut(r,Vi)}function ZI(r,e){let t=r.projectId;return r.isDefaultDatabase||(t+="."+r.database),"firestore/"+e+"/"+t+"/"}/**
 * @license
 * Copyright 2017 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */class Kd{constructor(e,t,n,s){this.targetId=e,this.fromCache=t,this.$a=n,this.Ua=s}static ka(e,t){let n=de(),s=de();for(const i of t.docChanges)switch(i.type){case 0:n=n.add(i.doc.key);break;case 1:s=s.add(i.doc.key)}return new Kd(e,t.fromCache,n,s)}}/**
 * @license
 * Copyright 2017 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */function iN(r,e){return W.comparator(r.key,e.key)}/**
 * @license
 * Copyright 2023 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */class oN{constructor(){this._documentReadCount=0}get documentReadCount(){return this._documentReadCount}incrementDocumentReadCount(e){this._documentReadCount+=e}}/**
 * @license
 * Copyright 2019 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */class ew{constructor(){this.Qa=!1,this.qa=!1,this.Ka=100,this.Wa=(function(){return Sm()?8:nI(it())>0?6:4})()}initialize(e,t){this.Ga=e,this.indexManager=t,this.Qa=!0}getDocumentsMatchingQuery(e,t,n,s){const i={result:null};return this.ja(e,t).next((o=>{i.result=o})).next((()=>{if(!i.result)return this.za(e,t,s,n).next((o=>{i.result=o}))})).next((()=>{if(i.result)return;const o=new oN;return this.Ha(e,t,o).next((a=>{if(i.result=a,this.qa)return this.Ja(e,t,o,a.size)}))})).next((()=>i.result))}Ja(e,t,n,s){return Ge(t)?P.resolve():n.documentReadCount<this.Ka?(oi()<=me.DEBUG&&U("QueryEngine","SDK will not create cache indexes for query:",Jo(t),"since it only creates cache indexes for collection contains","more than or equal to",this.Ka,"documents"),P.resolve()):(oi()<=me.DEBUG&&U("QueryEngine","Query:",Jo(t),"scans",n.documentReadCount,"local documents and returns",s,"documents as results."),n.documentReadCount>this.Wa*s?(oi()<=me.DEBUG&&U("QueryEngine","The SDK decides to create cache indexes for query:",Jo(t),"as using cache indexes may help improve performance."),this.indexManager.createTargetIndexes(e,Wt(t))):P.resolve())}ja(e,t){if(Ge(t))return P.resolve(null);let n=t;if(ug(n))return P.resolve(null);let s=Wt(n);return this.indexManager.getIndexType(e,s).next((i=>i===0?null:(n.limit!==null&&i===1&&(n=th(n,null,"F"),s=Wt(n)),this.indexManager.getDocumentsMatchingTarget(e,s).next((o=>{const a=de(...o);return this.Ga.getDocuments(e,a).next((c=>this.indexManager.getMinOffset(e,s).next((l=>{const B=this.Ya(n,c);return this.Za(n,B,a,l.readTime)?this.ja(e,th(n,null,"F")):this.Xa(e,B,n,l)}))))})))))}za(e,t,n,s){return(Ge(t)?(function(o){for(const a of o.stages){if(a instanceof jr||a instanceof Ag)return!1;if(a instanceof Ja){if(a.condition instanceof pI&&a.condition._expr.name==="exists"&&a.condition._expr.params[0]instanceof Ks&&a.condition._expr.params[0].fieldName===Dn)continue;return!1}}return!0})(t):ug(t))||s.isEqual(ne.min())?P.resolve(null):this.Ga.getDocuments(e,n).next((i=>{const o=this.Ya(t,i);return this.Za(t,o,n,s)?P.resolve(null):(oi()<=me.DEBUG&&U("QueryEngine","Re-using previous result from %s to execute query: %s",s.toString(),Rg(t)),this.Xa(e,o,t,R_(s,Oi)).next((a=>a)))}))}Ya(e,t){let n,s;return Ge(e)?(n=new Re(iN),s=i=>Il(e,i)):(n=new Re(sd(e)),s=i=>sl(e,i)),t.forEach(((i,o)=>{s(o)&&(n=n.add(o))})),n}Za(e,t,n,s){if(Ge(e))return(function(a){return a.stages.some((c=>c instanceof jr||c instanceof Ag))})(e);if(e.limit===null)return!1;if(n.size!==t.size)return!0;const i=e.limitType==="F"?t.last():t.first();return!!i&&(i.hasPendingWrites||i.version.compareTo(s)>0)}Ha(e,t,n){return oi()<=me.DEBUG&&U("QueryEngine","Using full collection scan to execute query:",Rg(t)),this.Ga.getDocumentsMatchingQuery(e,t,$t.min(),n)}Xa(e,t,n,s){return this.Ga.getDocumentsMatchingQuery(e,n,s).next((i=>(t.forEach((o=>{i=i.insert(o.key,o)})),i)))}}/**
 * @license
 * Copyright 2020 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */const Jd="LocalStore",aN=3e8;class cN{constructor(e,t,n,s){this.persistence=e,this.eu=t,this.serializer=s,this.tu=new Ne(le),this.nu=new ur((i=>Cl(i)),Nd),this.ru=new Map,this.iu=e.getRemoteDocumentCache(),this.ko=e.getTargetCache(),this.qo=e.getBundleCache(),this.su(n)}su(e){this.documentOverlayCache=this.persistence.getDocumentOverlayCache(e),this.indexManager=this.persistence.getIndexManager(e),this.mutationQueue=this.persistence.getMutationQueue(e,this.indexManager),this.localDocuments=new XI(this.iu,this.mutationQueue,this.documentOverlayCache,this.indexManager),this.iu.setIndexManager(this.indexManager),this.eu.initialize(this.localDocuments,this.indexManager)}collectGarbage(e){return this.persistence.runTransaction("Collect garbage","readwrite-primary",(t=>e.collect(t,this.tu)))}}function tw(r,e,t,n){return new cN(r,e,t,n)}async function nw(r,e){const t=te(r);return await t.persistence.runTransaction("Handle user change","readonly",(n=>{let s;return t.mutationQueue.getAllMutationBatches(n).next((i=>(s=i,t.su(e),t.mutationQueue.getAllMutationBatches(n)))).next((i=>{const o=[],a=[];let c=de();for(const l of s){o.push(l.batchId);for(const B of l.mutations)c=c.add(B.key)}for(const l of i){a.push(l.batchId);for(const B of l.mutations)c=c.add(B.key)}return t.localDocuments.getDocuments(n,c).next((l=>({_u:l,removedBatchIds:o,addedBatchIds:a})))}))}))}function uN(r,e){const t=te(r);return t.persistence.runTransaction("Acknowledge batch","readwrite-primary",(n=>{const s=e.batch.keys(),i=t.iu.newChangeBuffer({trackRemovals:!0});return(function(a,c,l,B){const d=l.batch,C=d.keys();let g=P.resolve();return C.forEach((m=>{g=g.next((()=>B.getEntry(c,m))).next((R=>{const O=l.docVersions.get(m);K(O!==null,48541),R.version.compareTo(O)<0&&(d.applyToRemoteDocument(R,l),R.isValidDocument()&&(R.setReadTime(l.commitVersion),B.addEntry(R)))}))})),g.next((()=>a.mutationQueue.removeMutationBatch(c,d)))})(t,n,e,i).next((()=>i.apply(n))).next((()=>t.mutationQueue.performConsistencyCheck(n))).next((()=>t.documentOverlayCache.removeOverlaysForBatchId(n,s,e.batch.batchId))).next((()=>t.localDocuments.recalculateAndSaveOverlaysForDocumentKeys(n,(function(a){let c=de();for(let l=0;l<a.mutationResults.length;++l)a.mutationResults[l].transformResults.length>0&&(c=c.add(a.batch.mutations[l].key));return c})(e)))).next((()=>t.localDocuments.getDocuments(n,s)))}))}function rw(r){const e=te(r);return e.persistence.runTransaction("Get last remote snapshot version","readonly",(t=>e.ko.getLastRemoteSnapshotVersion(t)))}function lN(r,e){const t=te(r),n=e.snapshotVersion;let s=t.tu;return t.persistence.runTransaction("Apply remote event","readwrite-primary",(i=>{const o=t.iu.newChangeBuffer({trackRemovals:!0});s=t.tu;const a=[];e.targetChanges.forEach(((B,d)=>{const C=s.get(d);if(!C)return;a.push(t.ko.removeMatchingKeys(i,B.removedDocuments,d).next((()=>t.ko.addMatchingKeys(i,B.addedDocuments,d))));let g=C.withSequenceNumber(i.currentSequenceNumber);e.targetMismatches.get(d)!==null?g=g.withResumeToken(ve.EMPTY_BYTE_STRING,ne.min()).withLastLimboFreeSnapshotVersion(ne.min()):B.resumeToken.approximateByteSize()>0&&(g=g.withResumeToken(B.resumeToken,n)),s=s.insert(d,g),(function(R,O,j){return R.resumeToken.approximateByteSize()===0||O.snapshotVersion.toMicroseconds()-R.snapshotVersion.toMicroseconds()>=aN?!0:j.addedDocuments.size+j.modifiedDocuments.size+j.removedDocuments.size>0})(C,g,B)&&a.push(t.ko.updateTargetData(i,g))}));let c=nt(),l=de();if(e.documentUpdates.forEach((B=>{e.resolvedLimboDocuments.has(B)&&a.push(t.persistence.referenceDelegate.updateLimboDocument(i,B))})),a.push(BN(i,o,e.documentUpdates).next((B=>{c=B.ou,l=B.au}))),!n.isEqual(ne.min())){const B=t.ko.getLastRemoteSnapshotVersion(i).next((d=>t.ko.setTargetsMetadata(i,i.currentSequenceNumber,n)));a.push(B)}return P.waitFor(a).next((()=>o.apply(i))).next((()=>t.localDocuments.getLocalViewOfDocuments(i,c,l))).next((()=>c))})).then((i=>(t.tu=s,i)))}function BN(r,e,t){let n=de(),s=de();return t.forEach((i=>n=n.add(i))),e.getEntries(r,n).next((i=>{let o=nt();return t.forEach(((a,c)=>{const l=i.get(a);c.isFoundDocument()!==l.isFoundDocument()&&(s=s.add(a)),c.isNoDocument()&&c.version.isEqual(ne.min())?(e.removeEntry(a,c.readTime),o=o.insert(a,c)):!l.isValidDocument()||c.version.compareTo(l.version)>0||c.version.compareTo(l.version)===0&&l.hasPendingWrites?(e.addEntry(c),o=o.insert(a,c)):U(Jd,"Ignoring outdated watch update for ",a,". Current version:",l.version," Watch version:",c.version)})),{ou:o,au:s}}))}function hN(r,e){const t=te(r);return t.persistence.runTransaction("Get next mutation batch","readonly",(n=>(e===void 0&&(e=Rs),t.mutationQueue.getNextMutationBatchAfterBatchId(n,e))))}function Au(r,e){const t=te(r);return t.persistence.runTransaction("Allocate target","readwrite",(n=>{let s;return t.ko.getTargetData(n,e).next((i=>i?(s=i,P.resolve(s)):t.ko.allocateTargetId(n).next((o=>(s=new Pn(e,o,"TargetPurposeListen",n.currentSequenceNumber),t.ko.addTargetData(n,s).next((()=>s)))))))})).then((n=>{const s=t.tu.get(n.targetId);return(s===null||n.snapshotVersion.compareTo(s.snapshotVersion)>0)&&(t.tu=t.tu.insert(n.targetId,n),t.nu.set(e,n.targetId)),n}))}async function Mi(r,e,t){const n=te(r),s=n.tu.get(e),i=t?"readwrite":"readwrite-primary";try{t||await n.persistence.runTransaction("Release target",i,(o=>n.persistence.referenceDelegate.removeTarget(o,s)))}catch(o){if(!Xr(o))throw o;U(Jd,`Failed to update sequence numbers for target ${e}: ${o}`)}n.tu=n.tu.remove(e),n.nu.delete(s.target)}function gh(r,e,t){const n=te(r);let s=ne.min(),i=de();return n.persistence.runTransaction("Execute query","readwrite",(o=>(function(c,l,B){const d=te(c),C=d.nu.get(B);return C!==void 0?P.resolve(d.tu.get(C)):d.ko.getTargetData(l,B)})(n,o,Ge(e)?e:Wt(e)).next((a=>{if(a)return s=a.lastLimboFreeSnapshotVersion,n.ko.getMatchingKeysForTargetId(o,a.targetId).next((c=>{i=c}))})).next((()=>n.eu.getDocumentsMatchingQuery(o,e,t?s:ne.min(),t?i:de()))).next((a=>(iw(n,a),{documents:a,uu:i})))))}function sw(r,e){const t=te(r),n=te(t.ko),s=t.tu.get(e);return s?Promise.resolve(s.target??null):t.persistence.runTransaction("Get target data","readonly",(i=>n.Mt(i,e).next((o=>(o==null?void 0:o.target)??null))))}function mh(r,e){const t=te(r),n=t.ru.get(e)||ne.min();return t.persistence.runTransaction("Get new document changes","readonly",(s=>t.iu.getAllFromCollectionGroup(s,e,R_(n,Oi),Number.MAX_SAFE_INTEGER))).then((s=>(iw(t,s),s)))}function iw(r,e){e.forEach(((t,n)=>{const s=n.key.getCollectionGroup(),i=r.ru.get(s)||ne.min();n.readTime.compareTo(i)>0&&r.ru.set(s,n.readTime)}))}/**
 * @license
 * Copyright 2020 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */class dN{constructor(e,t){this.asyncQueue=e,this.onlineStateHandler=t,this.state="Unknown",this.Pu=0,this.Iu=null,this.Ru=!0}Au(){this.Pu===0&&(this.Vu("Unknown"),this.Iu=this.asyncQueue.enqueueAfterDelay("online_state_timeout",1e4,(()=>(this.Iu=null,this.du("Backend didn't respond within 10 seconds."),this.Vu("Offline"),Promise.resolve()))))}fu(e){this.state==="Online"?this.Vu("Unknown"):(this.Pu++,this.Pu>=1&&(this.mu(),this.du(`Connection failed 1 times. Most recent error: ${e.toString()}`),this.Vu("Offline")))}set(e){this.mu(),this.Pu=0,e==="Online"&&(this.Ru=!1),this.Vu(e)}Vu(e){e!==this.state&&(this.state=e,this.onlineStateHandler(e))}du(e){const t=`Could not reach Cloud Firestore backend. ${e}
This typically indicates that your device does not have a healthy Internet connection at the moment. The client will operate in offline mode until it is able to successfully connect to the backend.`;this.Ru?(ze(t),this.Ru=!1):U("OnlineStateTracker",t)}mu(){this.Iu!==null&&(this.Iu.cancel(),this.Iu=null)}}/**
 * @license
 * Copyright 2017 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */const Ln="RemoteStore";class fN{constructor(e,t,n,s,i){this.localStore=e,this.datastore=t,this.asyncQueue=n,this.remoteSyncer={},this.pu=[],this.gu=new Map,this.yu=new Map,this.wu=new Map,this.bu=new or(1e3),this.Su=new or(1001),this.xu=new Set,this.vu=[],this.Du=i,this.Du.tn((o=>{n.enqueueAndForget((async()=>{zs(this)&&(U(Ln,"Restarting streams for network reachability change."),await(async function(c){const l=te(c);l.xu.add(4),await Qa(l),l.Cu.set("Unknown"),l.xu.delete(4),await yl(l)})(this))}))})),this.Cu=new dN(n,s)}}async function yl(r){if(zs(r))for(const e of r.vu)await e(!0)}async function Qa(r){for(const e of r.vu)await e(!1)}function Eh(r,e){return r.yu.get(e)||void 0}function Dl(r,e){const t=te(r),n=Eh(t,e.targetId);if(n!==void 0&&t.gu.has(n))return;const s=(function(a,c){const l=Eh(a,c);l!==void 0&&a.wu.delete(l);const B=(function(C,g){return g%2!=0?C.Su.next():C.bu.next()})(a,c);return a.yu.set(c,B),a.wu.set(B,c),B})(t,e.targetId);U(Ln,"remoteStoreListen mapping SDK target ID to remote",e.targetId,s);const i=new Pn(e.target,s,e.purpose,e.sequenceNumber,e.snapshotVersion,e.lastLimboFreeSnapshotVersion,e.resumeToken);t.gu.set(s,i),$d(t)?Wd(t):ro(t).ur()&&zd(t,i)}function Ui(r,e){const t=te(r),n=ro(t),s=Eh(t,e);U(Ln,"remoteStoreUnlisten removing mapping of SDK target ID to remote",e,s),t.gu.delete(s),t.yu.delete(e),t.wu.delete(s),n.ur()&&ow(t,s),t.gu.size===0&&(n.ur()?n.Er():zs(t)&&t.Cu.set("Unknown"))}function zd(r,e){if(r.Fu.rt(e.targetId),e.resumeToken.approximateByteSize()>0||e.snapshotVersion.compareTo(ne.min())>0){const t=r.wu.get(e.targetId);if(t===void 0)return void U(Ln,"SDK target ID not found for remote ID: "+e.targetId);const n=r.remoteSyncer.getRemoteKeysForTarget(t).size;e=e.withExpectedCount(n)}ro(r).yr(e)}function ow(r,e){r.Fu.rt(e),ro(r).wr(e)}function Wd(r){r.Fu=new jb({getRemoteKeysForTarget:e=>{const t=r.wu.get(e);return t!==void 0?r.remoteSyncer.getRemoteKeysForTarget(t):de()},Mt:e=>r.gu.get(e)||null,xt:()=>r.datastore.serializer.databaseId}),ro(r).start(),r.Cu.Au()}function $d(r){return zs(r)&&!ro(r).ar()&&r.gu.size>0}function zs(r){return te(r).xu.size===0}function aw(r){r.Fu=void 0}async function CN(r){r.Cu.set("Online")}async function pN(r){r.gu.forEach(((e,t)=>{zd(r,e)}))}async function gN(r,e){aw(r),$d(r)?(r.Cu.fu(e),Wd(r)):r.Cu.set("Unknown")}async function mN(r,e,t){if(r.Cu.set("Online"),e instanceof L_&&e.state===2&&e.cause)try{await(async function(s,i){const o=i.cause;for(const a of i.targetIds){if(s.gu.has(a)){const c=s.wu.get(a);c!==void 0&&(await s.remoteSyncer.rejectListen(c,o),s.yu.delete(c),s.wu.delete(a)),s.gu.delete(a)}s.Fu.removeTarget(a)}})(r,e)}catch(n){U(Ln,"Failed to remove targets %s: %s ",e.targetIds.join(","),n),await Ru(r,n)}else if(e instanceof $c?r.Fu.Tt(e):e instanceof F_?r.Fu.ft(e):r.Fu.Rt(e),!t.isEqual(ne.min()))try{const n=await rw(r.localStore);t.compareTo(n)>=0&&await(function(i,o){const a=i.Fu.Dt(o);a.targetChanges.forEach(((l,B)=>{if(l.resumeToken.approximateByteSize()>0){const d=i.gu.get(B);d&&i.gu.set(B,d.withResumeToken(l.resumeToken,o))}})),a.targetMismatches.forEach(((l,B)=>{const d=i.gu.get(l);if(!d)return;i.gu.set(l,d.withResumeToken(ve.EMPTY_BYTE_STRING,d.snapshotVersion)),ow(i,l);const C=new Pn(d.target,l,B,d.sequenceNumber);zd(i,C)}));const c=(function(B,d){const C=new Map;d.targetChanges.forEach(((m,R)=>{const O=B.wu.get(R);O!==void 0&&C.set(O,m)}));let g=new Ne(le);return d.targetMismatches.forEach(((m,R)=>{const O=B.wu.get(m);O!==void 0&&(g=g.insert(O,R))})),new Xi(d.snapshotVersion,C,g,d.documentUpdates,d.augmentedDocumentUpdates,d.resolvedLimboDocuments)})(i,a);return i.remoteSyncer.applyRemoteEvent(c)})(r,t)}catch(n){U(Ln,"Failed to raise snapshot:",n),await Ru(r,n)}}async function Ru(r,e,t){if(!Xr(e))throw e;r.xu.add(1),await Qa(r),r.Cu.set("Offline"),t||(t=()=>rw(r.localStore)),r.asyncQueue.enqueueRetryable((async()=>{U(Ln,"Retrying IndexedDB access"),await t(),r.xu.delete(1),await yl(r)}))}function cw(r,e){return e().catch((t=>Ru(r,t,e)))}async function no(r){const e=te(r),t=Kr(e);let n=e.pu.length>0?e.pu[e.pu.length-1].batchId:Rs;for(;EN(e);)try{const s=await hN(e.localStore,n);if(s===null){e.pu.length===0&&t.Er();break}n=s.batchId,_N(e,s)}catch(s){await Ru(e,s)}uw(e)&&lw(e)}function EN(r){return zs(r)&&r.pu.length<10}function _N(r,e){r.pu.push(e);const t=Kr(r);t.ur()&&t.br&&t.Sr(e.mutations)}function uw(r){return zs(r)&&!Kr(r).ar()&&r.pu.length>0}function lw(r){Kr(r).start()}async function IN(r){Kr(r).Cr()}async function wN(r){const e=Kr(r);for(const t of r.pu)e.Sr(t.mutations)}async function yN(r,e,t){const n=r.pu.shift(),s=kd.from(n,e,t);await cw(r,(()=>r.remoteSyncer.applySuccessfulWrite(s))),await no(r)}async function DN(r,e){e&&Kr(r).br&&await(async function(n,s){if((function(o){return S_(o)&&o!==F.ABORTED})(s.code)){const i=n.pu.shift();Kr(n).lr(),await cw(n,(()=>n.remoteSyncer.rejectFailedWrite(i.batchId,s))),await no(n)}})(r,e),uw(r)&&lw(r)}async function $g(r,e){const t=te(r);t.asyncQueue.verifyOperationInProgress(),U(Ln,"RemoteStore received new credentials");const n=zs(t);t.xu.add(3),await Qa(t),n&&t.Cu.set("Unknown"),await t.remoteSyncer.handleCredentialChange(e),t.xu.delete(3),await yl(t)}async function _h(r,e){const t=te(r);e?(t.xu.delete(2),await yl(t)):e||(t.xu.add(2),await Qa(t),t.Cu.set("Unknown"))}function ro(r){return r.Ou||(r.Ou=(function(t,n,s){const i=te(t);return i.Or(),new Cv(n,i.connection,i.authCredentials,i.appCheckCredentials,i.serializer,s)})(r.datastore,r.asyncQueue,{pn:CN.bind(null,r),yn:pN.bind(null,r),bn:gN.bind(null,r),gr:mN.bind(null,r)}),r.vu.push((async e=>{e?(r.Ou.lr(),$d(r)?Wd(r):r.Cu.set("Unknown")):(await r.Ou.stop(),aw(r))}))),r.Ou}function Kr(r){return r.Mu||(r.Mu=(function(t,n,s){const i=te(t);return i.Or(),new pv(n,i.connection,i.authCredentials,i.appCheckCredentials,i.serializer,s)})(r.datastore,r.asyncQueue,{pn:()=>Promise.resolve(),yn:IN.bind(null,r),bn:DN.bind(null,r),vr:wN.bind(null,r),Dr:yN.bind(null,r)}),r.vu.push((async e=>{e?(r.Mu.lr(),await no(r)):(await r.Mu.stop(),r.pu.length>0&&(U(Ln,`Stopping write stream with ${r.pu.length} pending writes`),r.pu=[]))}))),r.Mu}/**
 * @license
 * Copyright 2017 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */class Qd{constructor(e){this.observer=e,this.muted=!1}next(e){this.muted||this.observer.next&&this.Nu(this.observer.next,e)}error(e){this.muted||(this.observer.error?this.Nu(this.observer.error,e):ze("Uncaught Error in snapshot listener:",e.toString()))}Bu(){this.muted=!0}Nu(e,t){setTimeout((()=>{this.muted||e(t)}),0)}}/**
 * @license
 * Copyright 2017 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */class Yd{constructor(e,t,n,s,i){this.asyncQueue=e,this.timerId=t,this.targetTimeMs=n,this.op=s,this.removalCallback=i,this.deferred=new mn,this.then=this.deferred.promise.then.bind(this.deferred.promise),this.deferred.promise.catch((o=>{}))}get promise(){return this.deferred.promise}static createAndSchedule(e,t,n,s,i){const o=Date.now()+n,a=new Yd(e,t,o,s,i);return a.start(n),a}start(e){this.timerHandle=setTimeout((()=>this.handleDelayElapsed()),e)}skipDelay(){return this.handleDelayElapsed()}cancel(e){this.timerHandle!==null&&(this.clearTimeout(),this.deferred.reject(new H(F.CANCELLED,"Operation cancelled"+(e?": "+e:""))))}handleDelayElapsed(){this.asyncQueue.enqueueAndForget((()=>this.timerHandle!==null?(this.clearTimeout(),this.op().then((e=>this.deferred.resolve(e)))):Promise.resolve()))}clearTimeout(){this.timerHandle!==null&&(this.removalCallback(this),clearTimeout(this.timerHandle),this.timerHandle=null)}}function Xd(r,e){if(ze("AsyncQueue",`${e}: ${r}`),Xr(r))return new H(F.UNAVAILABLE,`${e}: ${r}`);throw r}const Zo="IndexBackfiller";class TN{constructor(e,t){this.asyncQueue=e,this.zu=t,this.task=null}start(){this.Hu(15e3)}stop(){this.task&&(this.task.cancel(),this.task=null)}get started(){return this.task!==null}Hu(e){U(Zo,`Scheduled in ${e}ms`),this.task=this.asyncQueue.enqueueAfterDelay("index_backfill",e,(async()=>{this.task=null;try{const t=await this.zu.Ju();U(Zo,`Documents written: ${t}`)}catch(t){Xr(t)?U(Zo,"Ignoring IndexedDB error during index backfill: ",t):await Yr(t)}await this.Hu(6e4)}))}}class AN{constructor(e,t){this.localStore=e,this.persistence=t}async Ju(e=50){return this.persistence.runTransaction("Backfill Indexes","readwrite-primary",(t=>this.Yu(t,e)))}Yu(e,t){const n=new Set;let s=t,i=!0;return P.doWhile((()=>i===!0&&s>0),(()=>this.localStore.indexManager.getNextCollectionGroupToUpdate(e).next((o=>{if(o!==null&&!n.has(o))return U(Zo,`Processing collection: ${o}`),this.Zu(e,o,s).next((a=>{s-=a,n.add(o)}));i=!1})))).next((()=>t-s))}Zu(e,t,n){return this.localStore.indexManager.getMinOffsetFromCollectionGroup(e,t).next((s=>this.localStore.localDocuments.getNextDocuments(e,t,s,n).next((i=>{const o=i.changes;return this.localStore.indexManager.updateIndexEntries(e,o).next((()=>this.Xu(s,i))).next((a=>(U(Zo,`Updating offset: ${a}`),this.localStore.indexManager.updateCollectionGroup(e,t,a)))).next((()=>o.size))}))))}Xu(e,t){let n=e;return t.changes.forEach(((s,i)=>{const o=b_(i);td(o,n)>0&&(n=o)})),new $t(n.readTime,n.documentKey,Math.max(t.batchId,e.largestBatchId))}}/**
 * @license
 * Copyright 2019 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */const Bw="firestore_clients";function Qg(r,e){return`${Bw}_${r}_${e}`}const hw="firestore_mutations";function Yg(r,e,t){let n=`${hw}_${r}_${t}`;return e.isAuthenticated()&&(n+=`_${e.uid}`),n}const dw="firestore_targets";function wB(r,e){return`${dw}_${r}_${e}`}/**
 * @license
 * Copyright 2018 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */const yn="SharedClientState";class bu{constructor(e,t,n,s){this.user=e,this.batchId=t,this.state=n,this.error=s}static ec(e,t,n){const s=JSON.parse(n);let i,o=typeof s=="object"&&["pending","acknowledged","rejected"].indexOf(s.state)!==-1&&(s.error===void 0||typeof s.error=="object");return o&&s.error&&(o=typeof s.error.message=="string"&&typeof s.error.code=="string",o&&(i=new H(s.error.code,s.error.message))),o?new bu(e,t,s.state,i):(ze(yn,`Failed to parse mutation state for ID '${t}': ${n}`),null)}tc(){const e={state:this.state,updateTimeMs:Date.now()};return this.error&&(e.error={code:this.error.code,message:this.error.message}),JSON.stringify(e)}}class ea{constructor(e,t,n){this.targetId=e,this.state=t,this.error=n}static ec(e,t){const n=JSON.parse(t);let s,i=typeof n=="object"&&["not-current","current","rejected"].indexOf(n.state)!==-1&&(n.error===void 0||typeof n.error=="object");return i&&n.error&&(i=typeof n.error.message=="string"&&typeof n.error.code=="string",i&&(s=new H(n.error.code,n.error.message))),i?new ea(e,n.state,s):(ze(yn,`Failed to parse target state for ID '${e}': ${t}`),null)}tc(){const e={state:this.state,updateTimeMs:Date.now()};return this.error&&(e.error={code:this.error.code,message:this.error.message}),JSON.stringify(e)}}class vu{constructor(e,t){this.clientId=e,this.activeTargetIds=t}static ec(e,t){const n=JSON.parse(t);let s=typeof n=="object"&&n.activeTargetIds instanceof Array,i=id();for(let o=0;s&&o<n.activeTargetIds.length;++o)s=e_(n.activeTargetIds[o]),i=i.add(n.activeTargetIds[o]);return s?new vu(e,i):(ze(yn,`Failed to parse client data for instance '${e}': ${t}`),null)}}class Zd{constructor(e,t){this.clientId=e,this.onlineState=t}static ec(e){const t=JSON.parse(e);return typeof t=="object"&&["Unknown","Online","Offline"].indexOf(t.onlineState)!==-1&&typeof t.clientId=="string"?new Zd(t.clientId,t.onlineState):(ze(yn,`Failed to parse online state: ${e}`),null)}}class Ih{constructor(){this.activeTargetIds=id()}nc(e){this.activeTargetIds=this.activeTargetIds.add(e)}rc(e){this.activeTargetIds=this.activeTargetIds.delete(e)}tc(){const e={activeTargetIds:this.activeTargetIds.toArray(),updateTimeMs:Date.now()};return JSON.stringify(e)}}class yB{constructor(e,t,n,s,i){this.window=e,this.qn=t,this.persistenceKey=n,this.sc=s,this.syncEngine=null,this.onlineStateHandler=null,this.sequenceNumberHandler=null,this._c=this.oc.bind(this),this.ac=new Ne(le),this.started=!1,this.uc=[];const o=n.replace(/[.*+?^${}()|[\]\\]/g,"\\$&");this.storage=this.window.localStorage,this.currentUser=i,this.cc=Qg(this.persistenceKey,this.sc),this.lc=(function(c){return`firestore_sequence_number_${c}`})(this.persistenceKey),this.ac=this.ac.insert(this.sc,new Ih),this.Ec=new RegExp(`^${Bw}_${o}_([^_]*)$`),this.hc=new RegExp(`^${hw}_${o}_(\\d+)(?:_(.*))?$`),this.Tc=new RegExp(`^${dw}_${o}_(\\d+)$`),this.Pc=(function(c){return`firestore_online_state_${c}`})(this.persistenceKey),this.Ic=(function(c){return`firestore_bundle_loaded_v2_${c}`})(this.persistenceKey),this.window.addEventListener("storage",this._c)}static cn(e){return!(!e||!e.localStorage)}async start(){const e=await this.syncEngine.Ba();for(const n of e){if(n===this.sc)continue;const s=this.getItem(Qg(this.persistenceKey,n));if(s){const i=vu.ec(n,s);i&&(this.ac=this.ac.insert(i.clientId,i))}}this.Rc();const t=this.storage.getItem(this.Pc);if(t){const n=this.Ac(t);n&&this.Vc(n)}for(const n of this.uc)this.oc(n);this.uc=[],this.window.addEventListener("pagehide",(()=>this.shutdown())),this.started=!0}writeSequenceNumber(e){this.setItem(this.lc,JSON.stringify(e))}getAllActiveQueryTargets(){return this.dc(this.ac)}isActiveQueryTarget(e){let t=!1;return this.ac.forEach(((n,s)=>{s.activeTargetIds.has(e)&&(t=!0)})),t}addPendingMutation(e){this.fc(e,"pending")}updateMutationState(e,t,n){this.fc(e,t,n),this.mc(e)}addLocalQueryTarget(e,t=!0){let n="not-current";if(this.isActiveQueryTarget(e)){const s=this.storage.getItem(wB(this.persistenceKey,e));if(s){const i=ea.ec(e,s);i&&(n=i.state)}}return t&&this.gc.nc(e),this.Rc(),n}removeLocalQueryTarget(e){this.gc.rc(e),this.Rc()}isLocalQueryTarget(e){return this.gc.activeTargetIds.has(e)}clearQueryState(e){this.removeItem(wB(this.persistenceKey,e))}updateQueryState(e,t,n){this.yc(e,t,n)}handleUserChange(e,t,n){t.forEach((s=>{this.mc(s)})),this.currentUser=e,n.forEach((s=>{this.addPendingMutation(s)}))}setOnlineState(e){this.wc(e)}notifyBundleLoaded(e){this.bc(e)}shutdown(){this.started&&(this.window.removeEventListener("storage",this._c),this.removeItem(this.cc),this.started=!1)}getItem(e){const t=this.storage.getItem(e);return U(yn,"READ",e,t),t}setItem(e,t){U(yn,"SET",e,t),this.storage.setItem(e,t)}removeItem(e){U(yn,"REMOVE",e),this.storage.removeItem(e)}oc(e){const t=e;if(t.storageArea===this.storage){if(U(yn,"EVENT",t.key,t.newValue),t.key===this.cc)return void ze("Received WebStorage notification for local change. Another client might have garbage-collected our state");this.qn.enqueueRetryable((async()=>{if(this.started){if(t.key!==null){if(this.Ec.test(t.key)){if(t.newValue==null){const n=this.Sc(t.key);return this.xc(n,null)}{const n=this.vc(t.key,t.newValue);if(n)return this.xc(n.clientId,n)}}else if(this.hc.test(t.key)){if(t.newValue!==null){const n=this.Dc(t.key,t.newValue);if(n)return this.Cc(n)}}else if(this.Tc.test(t.key)){if(t.newValue!==null){const n=this.Fc(t.key,t.newValue);if(n)return this.Oc(n)}}else if(t.key===this.Pc){if(t.newValue!==null){const n=this.Ac(t.newValue);if(n)return this.Vc(n)}}else if(t.key===this.lc){const n=(function(i){let o=Lt.Br;if(i!=null)try{const a=JSON.parse(i);K(typeof a=="number",30636,{Mc:i}),o=a}catch(a){ze(yn,"Failed to read sequence number from WebStorage",a)}return o})(t.newValue);n!==Lt.Br&&this.sequenceNumberHandler(n)}else if(t.key===this.Ic){const n=this.Nc(t.newValue);await Promise.all(n.map((s=>this.syncEngine.Bc(s))))}}}else this.uc.push(t)}))}}get gc(){return this.ac.get(this.sc)}Rc(){this.setItem(this.cc,this.gc.tc())}fc(e,t,n){const s=new bu(this.currentUser,e,t,n),i=Yg(this.persistenceKey,this.currentUser,e);this.setItem(i,s.tc())}mc(e){const t=Yg(this.persistenceKey,this.currentUser,e);this.removeItem(t)}wc(e){const t={clientId:this.sc,onlineState:e};this.storage.setItem(this.Pc,JSON.stringify(t))}yc(e,t,n){const s=wB(this.persistenceKey,e),i=new ea(e,t,n);this.setItem(s,i.tc())}bc(e){const t=JSON.stringify(Array.from(e));this.setItem(this.Ic,t)}Sc(e){const t=this.Ec.exec(e);return t?t[1]:null}vc(e,t){const n=this.Sc(e);return vu.ec(n,t)}Dc(e,t){const n=this.hc.exec(e),s=Number(n[1]),i=n[2]!==void 0?n[2]:null;return bu.ec(new dt(i),s,t)}Fc(e,t){const n=this.Tc.exec(e),s=Number(n[1]);return ea.ec(s,t)}Ac(e){return Zd.ec(e)}Nc(e){return JSON.parse(e)}async Cc(e){if(e.user.uid===this.currentUser.uid)return this.syncEngine.Lc(e.batchId,e.state,e.error);U(yn,`Ignoring mutation for non-active user ${e.user.uid}`)}Oc(e){return this.syncEngine.$c(e.targetId,e.state,e.error)}xc(e,t){const n=t?this.ac.insert(e,t):this.ac.remove(e),s=this.dc(this.ac),i=this.dc(n),o=[],a=[];return i.forEach((c=>{s.has(c)||o.push(c)})),s.forEach((c=>{i.has(c)||a.push(c)})),this.syncEngine.Uc(o,a).then((()=>{this.ac=n}))}Vc(e){this.ac.get(e.clientId)&&this.onlineStateHandler(e.onlineState)}dc(e){let t=id();return e.forEach(((n,s)=>{t=t.unionWith(s.activeTargetIds)})),t}}class fw{constructor(){this.kc=new Ih,this.Qc={},this.onlineStateHandler=null,this.sequenceNumberHandler=null}addPendingMutation(e){}updateMutationState(e,t,n){}addLocalQueryTarget(e,t=!0){return t&&this.kc.nc(e),this.Qc[e]||"not-current"}updateQueryState(e,t,n){this.Qc[e]=t}removeLocalQueryTarget(e){this.kc.rc(e)}isLocalQueryTarget(e){return this.kc.activeTargetIds.has(e)}clearQueryState(e){delete this.Qc[e]}getAllActiveQueryTargets(){return this.kc.activeTargetIds}isActiveQueryTarget(e){return this.kc.activeTargetIds.has(e)}start(){return this.kc=new Ih,Promise.resolve()}handleUserChange(e,t,n){}setOnlineState(e){}shutdown(){}writeSequenceNumber(e){}notifyBundleLoaded(e){}}/**
 * @license
 * Copyright 2020 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */function Cw(){return typeof window<"u"?window:null}function tu(){return typeof document<"u"?document:null}/**
 * @license
 * Copyright 2017 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */class Ss{static emptySet(e){return new Ss(e.comparator)}constructor(e){this.comparator=e?(t,n)=>e(t,n)||W.comparator(t.key,n.key):(t,n)=>W.comparator(t.key,n.key),this.keyedMap=ds(),this.sortedSet=new Ne(this.comparator)}has(e){return this.keyedMap.get(e)!=null}get(e){return this.keyedMap.get(e)}first(){return this.sortedSet.minKey()}last(){return this.sortedSet.maxKey()}isEmpty(){return this.sortedSet.isEmpty()}indexOf(e){const t=this.keyedMap.get(e);return t?this.sortedSet.indexOf(t):-1}get size(){return this.sortedSet.size}forEach(e){this.sortedSet.inorderTraversal(((t,n)=>(e(t),!1)))}add(e){const t=this.delete(e.key);return t.copy(t.keyedMap.insert(e.key,e),t.sortedSet.insert(e,null))}delete(e){const t=this.get(e);return t?this.copy(this.keyedMap.remove(e),this.sortedSet.remove(t)):this}isEqual(e){if(!(e instanceof Ss)||this.size!==e.size)return!1;const t=this.sortedSet.getIterator(),n=e.sortedSet.getIterator();for(;t.hasNext();){const s=t.getNext().key,i=n.getNext().key;if(!s.isEqual(i))return!1}return!0}toString(){const e=[];return this.forEach((t=>{e.push(t.toString())})),e.length===0?"DocumentSet ()":`DocumentSet (
  `+e.join(`  
`)+`
)`}copy(e,t){const n=new Ss;return n.comparator=this.comparator,n.keyedMap=e,n.sortedSet=t,n}}/**
 * @license
 * Copyright 2017 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */class Xg{constructor(){this.qc=new Ne(W.comparator)}track(e){const t=e.doc.key,n=this.qc.get(t);n?e.type!==0&&n.type===3?this.qc=this.qc.insert(t,e):e.type===3&&n.type!==1?this.qc=this.qc.insert(t,{type:n.type,doc:e.doc}):e.type===2&&n.type===2?this.qc=this.qc.insert(t,{type:2,doc:e.doc}):e.type===2&&n.type===0?this.qc=this.qc.insert(t,{type:0,doc:e.doc}):e.type===1&&n.type===0?this.qc=this.qc.remove(t):e.type===1&&n.type===2?this.qc=this.qc.insert(t,{type:1,doc:n.doc}):e.type===0&&n.type===1?this.qc=this.qc.insert(t,{type:2,doc:e.doc}):Z(63341,{Nt:e,Kc:n}):this.qc=this.qc.insert(t,e)}Wc(){const e=[];return this.qc.inorderTraversal(((t,n)=>{e.push(n)})),e}}class Gi{constructor(e,t,n,s,i,o,a,c,l){this.query=e,this.docs=t,this.oldDocs=n,this.docChanges=s,this.mutatedKeys=i,this.fromCache=o,this.syncStateChanged=a,this.excludesMetadataChanges=c,this.hasCachedResults=l}static fromInitialDocuments(e,t,n,s,i){const o=[];return t.forEach((a=>{o.push({type:0,doc:a})})),new Gi(e,t,Ss.emptySet(t),o,n,s,!0,!1,i)}get hasPendingWrites(){return!this.mutatedKeys.isEmpty()}isEqual(e){if(!(this.fromCache===e.fromCache&&this.hasCachedResults===e.hasCachedResults&&this.syncStateChanged===e.syncStateChanged&&this.mutatedKeys.isEqual(e.mutatedKeys)&&fl(this.query,e.query)&&this.docs.isEqual(e.docs)&&this.oldDocs.isEqual(e.oldDocs)))return!1;const t=this.docChanges,n=e.docChanges;if(t.length!==n.length)return!1;for(let s=0;s<t.length;s++)if(t[s].type!==n[s].type||!t[s].doc.isEqual(n[s].doc))return!1;return!0}}/**
 * @license
 * Copyright 2017 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */class RN{constructor(){this.Gc=void 0,this.jc=[]}zc(){return this.jc.some((e=>e.Hc()))}}class bN{constructor(){this.queries=Zg(),this.onlineState="Unknown",this.Jc=new Set}terminate(){(function(t,n){const s=te(t),i=s.queries;s.queries=Zg(),i.forEach(((o,a)=>{for(const c of a.jc)c.onError(n)}))})(this,new H(F.ABORTED,"Firestore shutting down"))}}function Zg(){return new ur((r=>vI(r)),fl)}async function ef(r,e){const t=te(r);let n=3;const s=e.query;let i=t.queries.get(s);i?!i.zc()&&e.Hc()&&(n=2):(i=new RN,n=e.Hc()?0:1);try{switch(n){case 0:i.Gc=await t.onListen(s,!0);break;case 1:i.Gc=await t.onListen(s,!1);break;case 2:await t.onFirstRemoteStoreListen(s)}}catch(o){const a=Xd(o,`Initialization of query '${Ge(e.query)?Yn(e.query):Jo(e.query)}' failed`);return void e.onError(a)}t.queries.set(s,i),i.jc.push(e),e.Yc(t.onlineState),i.Gc&&e.Zc(i.Gc)&&nf(t)}async function tf(r,e){const t=te(r),n=e.query;let s=3;const i=t.queries.get(n);if(i){const o=i.jc.indexOf(e);o>=0&&(i.jc.splice(o,1),i.jc.length===0?s=e.Hc()?0:1:!i.zc()&&e.Hc()&&(s=2))}switch(s){case 0:return t.queries.delete(n),t.onUnlisten(n,!0);case 1:return t.queries.delete(n),t.onUnlisten(n,!1);case 2:return t.onLastRemoteStoreUnlisten(n);default:return}}function vN(r,e){const t=te(r);let n=!1;for(const s of e){const i=s.query,o=t.queries.get(i);if(o){for(const a of o.jc)a.Zc(s)&&(n=!0);o.Gc=s}}n&&nf(t)}function PN(r,e,t){const n=te(r),s=n.queries.get(e);if(s)for(const i of s.jc)i.onError(t);n.queries.delete(e)}function nf(r){r.Jc.forEach((e=>{e.next()}))}var wh;(function(r){r.Default="default",r.Cache="cache"})(wh||(wh={}));class rf{constructor(e,t,n){this.query=e,this.Xc=t,this.el=!1,this.tl=null,this.onlineState="Unknown",this.options=n||{}}Zc(e){if(!this.options.includeMetadataChanges){const n=[];for(const s of e.docChanges)s.type!==3&&n.push(s);e=new Gi(e.query,e.docs,e.oldDocs,n,e.mutatedKeys,e.fromCache,e.syncStateChanged,!0,e.hasCachedResults)}let t=!1;return this.el?this.nl(e)&&(this.Xc.next(e),t=!0):this.rl(e,this.onlineState)&&(this.il(e),t=!0),this.tl=e,t}onError(e){this.Xc.error(e)}Yc(e){this.onlineState=e;let t=!1;return this.tl&&!this.el&&this.rl(this.tl,e)&&(this.il(this.tl),t=!0),t}rl(e,t){if(!e.fromCache||!this.Hc())return!0;const n=t!=="Offline";return(!this.options.waitForSyncWhenOnline||!n)&&(!e.docs.isEmpty()||e.hasCachedResults||t==="Offline")}nl(e){if(e.docChanges.length>0)return!0;const t=this.tl&&this.tl.hasPendingWrites!==e.hasPendingWrites;return!(!e.syncStateChanged&&!t)&&this.options.includeMetadataChanges===!0}il(e){e=Gi.fromInitialDocuments(e.query,e.docs,e.mutatedKeys,e.fromCache,e.hasCachedResults),this.el=!0,this.Xc.next(e)}Hc(){return this.options.source!==wh.Cache}}/**
 * @license
 * Copyright 2017 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */class pw{constructor(e){this.key=e}}class gw{constructor(e){this.key=e}}class SN{constructor(e,t){this.query=e,this.hl=t,this.Tl=null,this.hasCachedResults=!1,this.current=!1,this.Pl=de(),this.mutatedKeys=de(),this.Il=Ge(e)?ph(e):sd(e),this.Rl=new Ss(this.Il)}get Al(){return this.hl}Vl(e,t){const n=t?t.dl:new Xg,s=t?t.Rl:this.Rl;let i=t?t.mutatedKeys:this.mutatedKeys,o=s,a=!1;const[c,l]=this.fl(this.query,s);e.inorderTraversal(((d,C)=>{const g=s.get(d),m=$I(this.query,C)?C:null,R=!!g&&this.mutatedKeys.has(g.key),O=!!m&&(m.hasLocalMutations||this.mutatedKeys.has(m.key)&&m.hasCommittedMutations);let j=!1;g&&m?g.data.isEqual(m.data)?R!==O&&(n.track({type:3,doc:m}),j=!0):this.ml(g,m)||(n.track({type:2,doc:m}),j=!0,(c&&this.Il(m,c)>0||l&&this.Il(m,l)<0)&&(a=!0)):!g&&m?(n.track({type:0,doc:m}),j=!0):g&&!m&&(n.track({type:1,doc:g}),j=!0,(c||l)&&(a=!0)),j&&(m?(o=o.add(m),i=O?i.add(d):i.delete(d)):(o=o.delete(d),i=i.delete(d)))}));const B=this.pl(this.query);if(B)if(Ge(this.query)){const d=[];o.forEach((m=>d.push(m)));const C=WI(this.query,d);let g=new Ss(ph(this.query));for(const m of C)g=g.add(m);o.forEach((m=>{g.has(m.key)||(i=i.delete(m.key),n.track({type:1,doc:m}))})),o=g}else{const d=this.gl(this.query);for(;o.size>B;){const C=d==="F"?o.last():o.first();o=o.delete(C.key),i=i.delete(C.key),n.track({type:1,doc:C})}}return{Rl:o,dl:n,Za:a,mutatedKeys:i}}pl(e){var t;return Ge(e)?(t=mB(e))==null?void 0:t.limit:e.limit||void 0}gl(e){if(Ge(e)){const t=mB(e);return t&&t.limit<0?"L":"F"}return e.limitType}fl(e,t){var n;if(Ge(e)){const s=(n=mB(e))==null?void 0:n.limit;return[t.size===s?t.last():null,null]}return[e.limitType==="F"&&t.size===this.pl(this.query)?t.last():null,e.limitType==="L"&&t.size===this.pl(this.query)?t.first():null]}ml(e,t){return e.hasLocalMutations&&t.hasCommittedMutations&&!t.hasLocalMutations}applyChanges(e,t,n,s){const i=this.Rl;this.Rl=e.Rl,this.mutatedKeys=e.mutatedKeys;const o=e.dl.Wc();o.sort(((B,d)=>(function(g,m){const R=O=>{switch(O){case 0:return 1;case 2:case 3:return 2;case 1:return 0;default:return Z(20277,{Nt:O})}};return R(g)-R(m)})(B.type,d.type)||this.Il(B.doc,d.doc))),this.yl(n),s=s??!1;const a=t&&!s?this.wl():[],c=this.Pl.size===0&&this.current&&!s?1:0,l=c!==this.Tl;return this.Tl=c,o.length!==0||l?{snapshot:new Gi(this.query,e.Rl,i,o,e.mutatedKeys,c===0,l,!1,!!n&&n.resumeToken.approximateByteSize()>0),bl:a}:{bl:a}}Yc(e){return this.current&&e==="Offline"?(this.current=!1,this.applyChanges({Rl:this.Rl,dl:new Xg,mutatedKeys:this.mutatedKeys,Za:!1},!1)):{bl:[]}}Sl(e){return!this.hl.has(e)&&!!this.Rl.has(e)&&!this.Rl.get(e).hasLocalMutations}yl(e){e&&(e.addedDocuments.forEach((t=>this.hl=this.hl.add(t))),e.modifiedDocuments.forEach((t=>{})),e.removedDocuments.forEach((t=>this.hl=this.hl.delete(t))),this.current=e.current)}wl(){if(!this.current)return[];const e=this.Pl;this.Pl=de(),this.Rl.forEach((n=>{this.Sl(n.key)&&(this.Pl=this.Pl.add(n.key))}));const t=[];return e.forEach((n=>{this.Pl.has(n)||t.push(new gw(n))})),this.Pl.forEach((n=>{e.has(n)||t.push(new pw(n))})),t}xl(e){this.hl=e.uu,this.Pl=de();const t=this.Vl(e.documents);return this.applyChanges(t,!0)}vl(){return Gi.fromInitialDocuments(this.query,this.Rl,this.mutatedKeys,this.Tl===0,this.hasCachedResults)}}const so="SyncEngine";class NN{constructor(e,t,n){this.query=e,this.targetId=t,this.view=n}}class ON{constructor(e){this.key=e,this.Dl=!1}}class kN{constructor(e,t,n,s,i,o){this.localStore=e,this.remoteStore=t,this.eventManager=n,this.sharedClientState=s,this.currentUser=i,this.maxConcurrentLimboResolutions=o,this.Cl={},this.Fl=new ur((a=>vI(a)),fl),this.Ol=new Map,this.Ml=new Set,this.Nl=new Ne(W.comparator),this.Bl=new Map,this.Ll=new Hd,this.$l={},this.Ul=new Map,this.kl=or.G_(),this.onlineState="Unknown",this.Ql=void 0}get isPrimaryClient(){return this.Ql===!0}}async function xN(r,e,t=!0){const n=Tl(r);let s;const i=n.Fl.get(e);return i?(n.sharedClientState.addLocalQueryTarget(i.targetId),s=i.view.vl()):s=await mw(n,e,t,!0),s}async function FN(r,e){const t=Tl(r);await mw(t,e,!0,!1)}async function mw(r,e,t,n){const s=await Au(r.localStore,Ge(e)?e:Wt(e)),i=s.targetId,o=r.sharedClientState.addLocalQueryTarget(i,t);let a;return n&&(a=await sf(r,e,i,o==="current",s.resumeToken)),r.isPrimaryClient&&t&&Dl(r.remoteStore,s),a}async function sf(r,e,t,n,s){r.ql=(d,C,g)=>(async function(R,O,j,q){let X=O.view.Vl(j);X.Za&&(X=await gh(R.localStore,O.query,!1).then((({documents:D})=>O.view.Vl(D,X))));const oe=q&&q.targetChanges.get(O.targetId),ue=q&&q.targetMismatches.get(O.targetId)!=null,Be=O.view.applyChanges(X,R.isPrimaryClient,oe,ue);return yh(R,O.targetId,Be.bl),Be.snapshot})(r,d,C,g);const i=await gh(r.localStore,e,!0),o=new SN(e,i.uu),a=o.Vl(i.documents),c=Ha.createSynthesizedTargetChangeForCurrentChange(t,n&&r.onlineState!=="Offline",s),l=o.applyChanges(a,r.isPrimaryClient,c);yh(r,t,l.bl);const B=new NN(e,t,o);return r.Fl.set(e,B),r.Ol.has(t)?r.Ol.get(t).push(e):r.Ol.set(t,[e]),l.snapshot}async function LN(r,e,t){const n=te(r),s=n.Fl.get(e),i=n.Ol.get(s.targetId);if(i.length>1)return n.Ol.set(s.targetId,i.filter((o=>!fl(o,e)))),void n.Fl.delete(e);n.isPrimaryClient?(n.sharedClientState.removeLocalQueryTarget(s.targetId),n.sharedClientState.isActiveQueryTarget(s.targetId)||await Mi(n.localStore,s.targetId,!1).then((()=>{n.sharedClientState.clearQueryState(s.targetId),t&&Ui(n.remoteStore,s.targetId),Hi(n,s.targetId)})).catch(Yr)):(Hi(n,s.targetId),await Mi(n.localStore,s.targetId,!0))}async function VN(r,e){const t=te(r),n=t.Fl.get(e),s=t.Ol.get(n.targetId);t.isPrimaryClient&&s.length===1&&(t.sharedClientState.removeLocalQueryTarget(n.targetId),Ui(t.remoteStore,n.targetId))}async function MN(r,e,t){const n=uf(r);try{const s=await(function(o,a){const c=te(o),l=ye.now(),B=a.reduce(((g,m)=>g.add(m.key)),de());let d,C;return c.persistence.runTransaction("Locally write mutations","readwrite",(g=>{let m=nt(),R=de();return c.iu.getEntries(g,B).next((O=>{m=O,m.forEach(((j,q)=>{q.isValidDocument()||(R=R.add(j))}))})).next((()=>c.localDocuments.getOverlayedDocuments(g,m))).next((O=>{d=O;const j=[];for(const q of a){const X=yb(q,d.get(q.key).overlayedDocument);X!=null&&j.push(new cr(q.key,X,h_(X.value.mapValue),Me.exists(!0)))}return c.mutationQueue.addMutationBatch(g,l,j,a)})).next((O=>{C=O;const j=O.applyToLocalDocumentSet(d,R);return c.documentOverlayCache.saveOverlays(g,O.batchId,j)}))})).then((()=>({batchId:C.batchId,changes:k_(d)})))})(n.localStore,e);n.sharedClientState.addPendingMutation(s.batchId),(function(o,a,c){let l=o.$l[o.currentUser.toKey()];l||(l=new Ne(le)),l=l.insert(a,c),o.$l[o.currentUser.toKey()]=l})(n,s.batchId,t),await ts(n,s.changes),await no(n.remoteStore)}catch(s){const i=Xd(s,"Failed to persist write");t.reject(i)}}async function Ew(r,e){const t=te(r);try{const n=await lN(t.localStore,e);e.targetChanges.forEach(((s,i)=>{const o=t.Bl.get(i);o&&(K(s.addedDocuments.size+s.modifiedDocuments.size+s.removedDocuments.size<=1,22616),s.addedDocuments.size>0?o.Dl=!0:s.modifiedDocuments.size>0?K(o.Dl,14607):s.removedDocuments.size>0&&(K(o.Dl,42227),o.Dl=!1))})),await ts(t,n,e)}catch(n){await Yr(n)}}function em(r,e,t){const n=te(r);if(n.isPrimaryClient&&t===0||!n.isPrimaryClient&&t===1){const s=[];n.Fl.forEach(((i,o)=>{const a=o.view.Yc(e);a.snapshot&&s.push(a.snapshot)})),(function(o,a){const c=te(o);c.onlineState=a;let l=!1;c.queries.forEach(((B,d)=>{for(const C of d.jc)C.Yc(a)&&(l=!0)})),l&&nf(c)})(n.eventManager,e),s.length&&n.Cl.gr(s),n.onlineState=e,n.isPrimaryClient&&n.sharedClientState.setOnlineState(e)}}async function UN(r,e,t){const n=te(r);n.sharedClientState.updateQueryState(e,"rejected",t);const s=n.Bl.get(e),i=s&&s.key;if(i){let o=new Ne(W.comparator);o=o.insert(i,Ve.newNoDocument(i,ne.min()));const a=de().add(i),c=new Xi(ne.min(),new Map,new Ne(le),o,nt(),a);await Ew(n,c),n.Nl=n.Nl.remove(i),n.Bl.delete(e),cf(n)}else await Mi(n.localStore,e,!1).then((()=>Hi(n,e,t))).catch(Yr)}async function GN(r,e){const t=te(r),n=e.batch.batchId;try{const s=await uN(t.localStore,e);af(t,n,null),of(t,n),t.sharedClientState.updateMutationState(n,"acknowledged"),await ts(t,s)}catch(s){await Yr(s)}}async function HN(r,e,t){const n=te(r);try{const s=await(function(o,a){const c=te(o);return c.persistence.runTransaction("Reject batch","readwrite-primary",(l=>{let B;return c.mutationQueue.lookupMutationBatch(l,a).next((d=>(K(d!==null,37113),B=d.keys(),c.mutationQueue.removeMutationBatch(l,d)))).next((()=>c.mutationQueue.performConsistencyCheck(l))).next((()=>c.documentOverlayCache.removeOverlaysForBatchId(l,B,a))).next((()=>c.localDocuments.recalculateAndSaveOverlaysForDocumentKeys(l,B))).next((()=>c.localDocuments.getDocuments(l,B)))}))})(n.localStore,e);af(n,e,t),of(n,e),n.sharedClientState.updateMutationState(e,"rejected",t),await ts(n,s)}catch(s){await Yr(s)}}function of(r,e){(r.Ul.get(e)||[]).forEach((t=>{t.resolve()})),r.Ul.delete(e)}function af(r,e,t){const n=te(r);let s=n.$l[n.currentUser.toKey()];if(s){const i=s.get(e);i&&(t?i.reject(t):i.resolve(),s=s.remove(e)),n.$l[n.currentUser.toKey()]=s}}function Hi(r,e,t=null){r.sharedClientState.removeLocalQueryTarget(e);for(const n of r.Ol.get(e))r.Fl.delete(n),t&&r.Cl.Kl(n,t);r.Ol.delete(e),r.isPrimaryClient&&r.Ll.fo(e).forEach((n=>{r.Ll.containsKey(n)||_w(r,n)}))}function _w(r,e){r.Ml.delete(e.path.canonicalString());const t=r.Nl.get(e);t!==null&&(Ui(r.remoteStore,t),r.Nl=r.Nl.remove(e),r.Bl.delete(t),cf(r))}function yh(r,e,t){for(const n of t)n instanceof pw?(r.Ll.addReference(n.key,e),jN(r,n)):n instanceof gw?(U(so,"Document no longer in limbo: "+n.key),r.Ll.removeReference(n.key,e),r.Ll.containsKey(n.key)||_w(r,n.key)):Z(19791,{Wl:n})}function jN(r,e){const t=e.key,n=t.path.canonicalString();r.Nl.get(t)||r.Ml.has(n)||(U(so,"New document in limbo: "+t),r.Ml.add(n),cf(r))}function cf(r){for(;r.Ml.size>0&&r.Nl.size<r.maxConcurrentLimboResolutions;){const e=r.Ml.values().next().value;r.Ml.delete(e);const t=new W(pe.fromString(e)),n=r.kl.next();r.Bl.set(n,new ON(t)),r.Nl=r.Nl.insert(t,n),Dl(r.remoteStore,new Pn(Wt(Ga(t.path)),n,"TargetPurposeLimboResolution",Lt.Br))}}async function ts(r,e,t){const n=te(r),s=[],i=[],o=[];n.Fl.isEmpty()||(n.Fl.forEach(((a,c)=>{o.push(n.ql(c,e,t).then((l=>{var B;if((l||t)&&n.isPrimaryClient){const d=l?!l.fromCache:(B=t==null?void 0:t.targetChanges.get(c.targetId))==null?void 0:B.current;n.sharedClientState.updateQueryState(c.targetId,d?"current":"not-current")}if(l){s.push(l);const d=Kd.ka(c.targetId,l);i.push(d)}})))})),await Promise.all(o),n.Cl.gr(s),await(async function(c,l){const B=te(c);try{await B.persistence.runTransaction("notifyLocalViewChanges","readwrite",(d=>P.forEach(l,(C=>P.forEach(C.$a,(g=>B.persistence.referenceDelegate.addReference(d,C.targetId,g))).next((()=>P.forEach(C.Ua,(g=>B.persistence.referenceDelegate.removeReference(d,C.targetId,g)))))))))}catch(d){if(!Xr(d))throw d;U(Jd,"Failed to update sequence numbers: "+d)}for(const d of l){const C=d.targetId;if(!d.fromCache){const g=B.tu.get(C),m=g.snapshotVersion,R=g.withLastLimboFreeSnapshotVersion(m);B.tu=B.tu.insert(C,R)}}})(n.localStore,i))}async function qN(r,e){const t=te(r);if(!t.currentUser.isEqual(e)){U(so,"User change. New user:",e.toKey());const n=await nw(t.localStore,e);t.currentUser=e,(function(i,o){i.Ul.forEach((a=>{a.forEach((c=>{c.reject(new H(F.CANCELLED,o))}))})),i.Ul.clear()})(t,"'waitForPendingWrites' promise is rejected due to a user change."),t.sharedClientState.handleUserChange(e,n.removedBatchIds,n.addedBatchIds),await ts(t,n._u)}}function KN(r,e){const t=te(r),n=t.Bl.get(e);if(n&&n.Dl)return de().add(n.key);{let s=de();const i=t.Ol.get(e);if(!i)return s;for(const o of i??[]){const a=t.Fl.get(o);s=s.unionWith(a.view.Al)}return s}}async function JN(r,e){const t=te(r),n=await gh(t.localStore,e.query,!0),s=e.view.xl(n);return t.isPrimaryClient&&yh(t,e.targetId,s.bl),s}async function zN(r,e){const t=te(r);return mh(t.localStore,e).then((n=>ts(t,n)))}async function WN(r,e,t,n){const s=te(r),i=await(function(a,c){const l=te(a),B=te(l.mutationQueue);return l.persistence.runTransaction("Lookup mutation documents","readonly",(d=>B.ns(d,c).next((C=>C?l.localDocuments.getDocuments(d,C):P.resolve(null)))))})(s.localStore,e);i!==null?(t==="pending"?await no(s.remoteStore):t==="acknowledged"||t==="rejected"?(af(s,e,n||null),of(s,e),(function(a,c){te(te(a).mutationQueue).us(c)})(s.localStore,e)):Z(6720,"Unknown batchState",{Gl:t}),await ts(s,i)):U(so,"Cannot apply mutation batch with id: "+e)}async function $N(r,e){const t=te(r);if(Tl(t),uf(t),e===!0&&t.Ql!==!0){const n=t.sharedClientState.getAllActiveQueryTargets(),s=await tm(t,n.toArray());t.Ql=!0,await _h(t.remoteStore,!0);for(const i of s)Dl(t.remoteStore,i)}else if(e===!1&&t.Ql!==!1){const n=[];let s=Promise.resolve();t.Ol.forEach(((i,o)=>{t.sharedClientState.isLocalQueryTarget(o)?n.push(o):s=s.then((()=>(Hi(t,o),Mi(t.localStore,o,!0)))),Ui(t.remoteStore,o)})),await s,await tm(t,n),(function(o){const a=te(o);a.Bl.forEach(((c,l)=>{Ui(a.remoteStore,l)})),a.Ll.mo(),a.Bl=new Map,a.Nl=new Ne(W.comparator)})(t),t.Ql=!1,await _h(t.remoteStore,!1)}}async function tm(r,e,t){const n=te(r),s=[],i=[];for(const o of e){let a;const c=n.Ol.get(o);if(c&&c.length!==0){a=await Au(n.localStore,Ge(c[0])?c[0]:Wt(c[0]));for(const l of c){const B=n.Fl.get(l),d=await JN(n,B);d.snapshot&&i.push(d.snapshot)}}else{const l=await sw(n.localStore,o);a=await Au(n.localStore,l),await sf(n,Iw(l),o,!1,a.resumeToken)}s.push(a)}return n.Cl.gr(i),s}function Iw(r){return Gn(r)?r:v_(r.path,r.collectionGroup,r.orderBy,r.filters,r.limit,"F",r.startAt,r.endAt)}function QN(r){return(function(t){return te(te(t).persistence).Ba()})(te(r).localStore)}async function YN(r,e,t,n){const s=te(r);if(s.Ql)return void U(so,"Ignoring unexpected query state notification.");const i=s.Ol.get(e);if(i&&i.length>0)switch(t){case"current":case"not-current":{let o;if(Ge(i[0]))switch(Qn(i[0])){case"collection_group":case"collection":o=await mh(s.localStore,wI(i[0]));break;case"documents":o=await(function(l,B){const d=te(l),C=de(...gu(B).map((g=>W.fromPath(g))));return d.persistence.runTransaction("Get documents for pipeline","readonly",(g=>d.iu.getEntries(g,C))).then((g=>g))})(s.localStore,i[0]);break;default:an(""),o=ds()}else o=await mh(s.localStore,(function(l){return l.collectionGroup||(l.path.length%2==1?l.path.lastSegment():l.path.get(l.path.length-2))})(i[0]));const a=Xi.createSynthesizedRemoteEventForCurrentChange(e,t==="current",ve.EMPTY_BYTE_STRING);await ts(s,o,a);break}case"rejected":await Mi(s.localStore,e,!0),Hi(s,e,n);break;default:Z(64155,t)}}async function XN(r,e,t){const n=Tl(r);if(n.Ql){for(const s of e){if(n.Ol.has(s)&&n.sharedClientState.isActiveQueryTarget(s)){U(so,"Adding an already active target "+s);continue}const i=await sw(n.localStore,s),o=await Au(n.localStore,i);await sf(n,Iw(i),o.targetId,!1,o.resumeToken),Dl(n.remoteStore,o)}for(const s of t)n.Ol.has(s)&&await Mi(n.localStore,s,!1).then((()=>{Ui(n.remoteStore,s),Hi(n,s)})).catch(Yr)}}function Tl(r){const e=te(r);return e.remoteStore.remoteSyncer.applyRemoteEvent=Ew.bind(null,e),e.remoteStore.remoteSyncer.getRemoteKeysForTarget=KN.bind(null,e),e.remoteStore.remoteSyncer.rejectListen=UN.bind(null,e),e.Cl.gr=vN.bind(null,e.eventManager),e.Cl.Kl=PN.bind(null,e.eventManager),e}function uf(r){const e=te(r);return e.remoteStore.remoteSyncer.applySuccessfulWrite=GN.bind(null,e),e.remoteStore.remoteSyncer.rejectFailedWrite=HN.bind(null,e),e}class Ra{constructor(){this.kind="memory",this.synchronizeTabs=!1}async initialize(e){this.serializer=il(e.databaseInfo.databaseId),this.sharedClientState=this.jl(e),this.persistence=this.zl(e),await this.persistence.start(),this.localStore=this.Hl(e),this.gcScheduler=this.Jl(e,this.localStore),this.indexBackfillerScheduler=this.Yl(e,this.localStore)}Jl(e,t){return null}Yl(e,t){return null}Hl(e){return tw(this.persistence,new ew,e.initialUser,this.serializer)}zl(e){return new jd(wl.Ho,this.serializer)}jl(e){return new fw}async terminate(){var e,t;(e=this.gcScheduler)==null||e.stop(),(t=this.indexBackfillerScheduler)==null||t.stop(),this.sharedClientState.shutdown(),await this.persistence.shutdown()}}Ra.provider={build:()=>new Ra};class ww extends Ra{constructor(e){super(),this.cacheSizeBytes=e}Jl(e,t){K(this.persistence.referenceDelegate instanceof Tu,46915);const n=this.persistence.referenceDelegate.garbageCollector;return new sI(n,e.asyncQueue,t)}zl(e){const t=this.cacheSizeBytes!==void 0?Dt.withCacheSize(this.cacheSizeBytes):Dt.DEFAULT;return new jd((n=>Tu.Ho(n,t)),this.serializer)}}class yw extends Ra{constructor(e,t,n){super(),this.Zl=e,this.cacheSizeBytes=t,this.forceOwnership=n,this.kind="persistent",this.synchronizeTabs=!1}async initialize(e){await super.initialize(e),await this.Zl.initialize(this,e),await uf(this.Zl.syncEngine),await no(this.Zl.remoteStore),await this.persistence.fa((()=>(this.gcScheduler&&!this.gcScheduler.started&&this.gcScheduler.start(),this.indexBackfillerScheduler&&!this.indexBackfillerScheduler.started&&this.indexBackfillerScheduler.start(),Promise.resolve())))}Hl(e){return tw(this.persistence,new ew,e.initialUser,this.serializer)}Jl(e,t){const n=this.persistence.referenceDelegate.garbageCollector;return new sI(n,e.asyncQueue,t)}Yl(e,t){const n=new AN(t,this.persistence);return new TN(e.asyncQueue,n)}zl(e){const t=ZI(e.databaseInfo.databaseId,e.databaseInfo.persistenceKey),n=this.cacheSizeBytes!==void 0?Dt.withCacheSize(this.cacheSizeBytes):Dt.DEFAULT;return new qd(this.synchronizeTabs,t,e.clientId,n,e.asyncQueue,Cw(),tu(),this.serializer,this.sharedClientState,!!this.forceOwnership)}jl(e){return new fw}}class ZN extends yw{constructor(e,t){super(e,t,!1),this.Zl=e,this.cacheSizeBytes=t,this.synchronizeTabs=!0}async initialize(e){await super.initialize(e);const t=this.Zl.syncEngine;this.sharedClientState instanceof yB&&(this.sharedClientState.syncEngine={Lc:WN.bind(null,t),$c:YN.bind(null,t),Uc:XN.bind(null,t),Ba:QN.bind(null,t),Bc:zN.bind(null,t)},await this.sharedClientState.start()),await this.persistence.fa((async n=>{await $N(this.Zl.syncEngine,n),this.gcScheduler&&(n&&!this.gcScheduler.started?this.gcScheduler.start():n||this.gcScheduler.stop()),this.indexBackfillerScheduler&&(n&&!this.indexBackfillerScheduler.started?this.indexBackfillerScheduler.start():n||this.indexBackfillerScheduler.stop())}))}jl(e){const t=Cw();if(!yB.cn(t))throw new H(F.UNIMPLEMENTED,"IndexedDB persistence is only available on platforms that support LocalStorage.");const n=ZI(e.databaseInfo.databaseId,e.databaseInfo.persistenceKey);return new yB(t,e.asyncQueue,n,e.clientId,e.initialUser)}}class ji{async initialize(e,t){this.localStore||(this.localStore=e.localStore,this.sharedClientState=e.sharedClientState,this.datastore=this.createDatastore(t),this.remoteStore=this.createRemoteStore(t),this.eventManager=this.createEventManager(t),this.syncEngine=this.createSyncEngine(t,!e.synchronizeTabs),this.sharedClientState.onlineStateHandler=n=>em(this.syncEngine,n,1),this.remoteStore.remoteSyncer.handleCredentialChange=qN.bind(null,this.syncEngine),await _h(this.remoteStore,this.syncEngine.isPrimaryClient))}createEventManager(e){return(function(){return new bN})()}createDatastore(e){const t=il(e.databaseInfo.databaseId),n=fv(e.databaseInfo);return Ev(e.authCredentials,e.appCheckCredentials,n,t)}createRemoteStore(e){return(function(n,s,i,o,a){return new fN(n,s,i,o,a)})(this.localStore,this.datastore,e.asyncQueue,(t=>em(this.syncEngine,t,0)),(function(){return gg.cn()?new gg:new lv})())}createSyncEngine(e,t){return(function(s,i,o,a,c,l,B){const d=new kN(s,i,o,a,c,l);return B&&(d.Ql=!0),d})(this.localStore,this.remoteStore,this.eventManager,this.sharedClientState,e.initialUser,e.maxConcurrentLimboResolutions,t)}async terminate(){var e,t;await(async function(s){const i=te(s);U(Ln,"RemoteStore shutting down."),i.xu.add(5),await Qa(i),i.Du.shutdown(),i.Cu.set("Unknown")})(this.remoteStore),(e=this.datastore)==null||e.terminate(),(t=this.eventManager)==null||t.terminate()}}ji.provider={build:()=>new ji};/**
 * @license
 * Copyright 2017 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */let eO=class{constructor(e){this.datastore=e,this.readVersions=new Map,this.mutations=[],this.committed=!1,this.lastTransactionError=null,this.writtenDocs=new Set}async lookup(e){if(this.ensureCommitNotCalled(),this.mutations.length>0)throw this.lastTransactionError=new H(F.INVALID_ARGUMENT,"Firestore transactions require all reads to be executed before all writes."),this.lastTransactionError;const t=await(async function(s,i){const o=te(s),a={documents:i.map((d=>ki(o.serializer,d)))},c=await o.dn("BatchGetDocuments",o.serializer.databaseId,pe.emptyPath(),a,i.length),l=new Map;c.forEach((d=>{const C=$b(o.serializer,d);l.set(C.key.toString(),C)}));const B=[];return i.forEach((d=>{const C=l.get(d.toString());K(!!C,55234,{key:d}),B.push(C)})),B})(this.datastore,e);return t.forEach((n=>this.recordVersion(n))),t}set(e,t){this.write(t.toMutation(e,this.precondition(e))),this.writtenDocs.add(e.toString())}update(e,t){try{this.write(t.toMutation(e,this.preconditionForUpdate(e)))}catch(n){this.lastTransactionError=n}this.writtenDocs.add(e.toString())}delete(e){this.write(new Yi(e,this.precondition(e))),this.writtenDocs.add(e.toString())}async commit(){if(this.ensureCommitNotCalled(),this.lastTransactionError)throw this.lastTransactionError;const e=this.readVersions;this.mutations.forEach((t=>{e.delete(t.key.toString())})),e.forEach(((t,n)=>{const s=W.fromPath(n);this.mutations.push(new Zh(s,this.precondition(s)))})),await(async function(n,s){const i=te(n),o={writes:s.map((a=>ga(i.serializer,a)))};await i.In("Commit",i.serializer.databaseId,pe.emptyPath(),o)})(this.datastore,this.mutations),this.committed=!0}recordVersion(e){let t;if(e.isFoundDocument())t=e.version;else{if(!e.isNoDocument())throw Z(50498,{Xl:e.constructor.name});t=ne.min()}const n=this.readVersions.get(e.key.toString());if(n){if(!t.isEqual(n))throw new H(F.ABORTED,"Document version changed between two reads.")}else this.readVersions.set(e.key.toString(),t)}precondition(e){const t=this.readVersions.get(e.toString());return!this.writtenDocs.has(e.toString())&&t?t.isEqual(ne.min())?Me.exists(!1):Me.updateTime(t):Me.none()}preconditionForUpdate(e){const t=this.readVersions.get(e.toString());if(!this.writtenDocs.has(e.toString())&&t){if(t.isEqual(ne.min()))throw new H(F.INVALID_ARGUMENT,"Can't update a document that doesn't exist.");return Me.updateTime(t)}return Me.exists(!0)}write(e){this.ensureCommitNotCalled(),this.mutations.push(e)}ensureCommitNotCalled(){}};/**
 * @license
 * Copyright 2019 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */class tO{constructor(e,t,n,s,i){this.asyncQueue=e,this.datastore=t,this.options=n,this.updateFunction=s,this.deferred=i,this.eE=n.maxAttempts,this._r=new dd(this.asyncQueue,"transaction_retry")}tE(){this.eE-=1,this.nE()}nE(){this._r.Yn((async()=>{const e=new eO(this.datastore),t=this.rE(e);t&&t.then((n=>{this.asyncQueue.enqueueAndForget((()=>e.commit().then((()=>{this.deferred.resolve(n)})).catch((s=>{this.iE(s)}))))})).catch((n=>{this.iE(n)}))}))}rE(e){try{const t=this.updateFunction(e);return!La(t)&&t.catch&&t.then?t:(this.deferred.reject(Error("Transaction callback must return a Promise")),null)}catch(t){return this.deferred.reject(t),null}}iE(e){this.eE>0&&this.sE(e)?(this.eE-=1,this.asyncQueue.enqueueAndForget((()=>(this.nE(),Promise.resolve())))):this.deferred.reject(e)}sE(e){if((e==null?void 0:e.name)==="FirebaseError"){const t=e.code;return t==="aborted"||t==="failed-precondition"||t==="already-exists"||!S_(t)}return!1}}/**
 * @license
 * Copyright 2017 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */const Jr="FirestoreClient";class nO{constructor(e,t,n,s,i){this.authCredentials=e,this.appCheckCredentials=t,this.asyncQueue=n,this._databaseInfo=s,this.user=dt.UNAUTHENTICATED,this.clientId=Jh.newId(),this.authCredentialListener=()=>Promise.resolve(),this.appCheckCredentialListener=()=>Promise.resolve(),this._uninitializedComponentsProvider=i,this.authCredentials.start(n,(async o=>{U(Jr,"Received user=",o.uid),await this.authCredentialListener(o),this.user=o})),this.appCheckCredentials.start(n,(o=>(U(Jr,"Received new app check token=",o),this.appCheckCredentialListener(o,this.user))))}get configuration(){return{asyncQueue:this.asyncQueue,databaseInfo:this._databaseInfo,clientId:this.clientId,authCredentials:this.authCredentials,appCheckCredentials:this.appCheckCredentials,initialUser:this.user,maxConcurrentLimboResolutions:100}}setCredentialChangeListener(e){this.authCredentialListener=e}setAppCheckTokenChangeListener(e){this.appCheckCredentialListener=e}terminate(){this.asyncQueue.enterRestrictedMode();const e=new mn;return this.asyncQueue.enqueueAndForgetEvenWhileRestricted((async()=>{try{this._onlineComponents&&await this._onlineComponents.terminate(),this._offlineComponents&&await this._offlineComponents.terminate(),this.authCredentials.shutdown(),this.appCheckCredentials.shutdown(),e.resolve()}catch(t){const n=Xd(t,"Failed to shutdown persistence");e.reject(n)}})),e.promise}}async function DB(r,e){r.asyncQueue.verifyOperationInProgress(),U(Jr,"Initializing OfflineComponentProvider");const t=r.configuration;await e.initialize(t);let n=t.initialUser;r.setCredentialChangeListener((async s=>{n.isEqual(s)||(await nw(e.localStore,s),n=s)})),e.persistence.setDatabaseDeletedListener((()=>r.terminate())),r._offlineComponents=e}async function nm(r,e){r.asyncQueue.verifyOperationInProgress();const t=await rO(r);U(Jr,"Initializing OnlineComponentProvider"),await e.initialize(t,r.configuration),r.setCredentialChangeListener((n=>$g(e.remoteStore,n))),r.setAppCheckTokenChangeListener(((n,s)=>$g(e.remoteStore,s))),r._onlineComponents=e}async function rO(r){if(!r._offlineComponents)if(r._uninitializedComponentsProvider){U(Jr,"Using user provided OfflineComponentProvider");try{await DB(r,r._uninitializedComponentsProvider._offline)}catch(e){const t=e;if(!(function(s){return s.name==="FirebaseError"?s.code===F.FAILED_PRECONDITION||s.code===F.UNIMPLEMENTED:!(typeof DOMException<"u"&&s instanceof DOMException)||s.code===22||s.code===20||s.code===11})(t))throw t;an("Error using user provided cache. Falling back to memory cache: "+t),await DB(r,new Ra)}}else U(Jr,"Using default OfflineComponentProvider"),await DB(r,new ww(void 0));return r._offlineComponents}async function lf(r){return r._onlineComponents||(r._uninitializedComponentsProvider?(U(Jr,"Using user provided OnlineComponentProvider"),await nm(r,r._uninitializedComponentsProvider._online)):(U(Jr,"Using default OnlineComponentProvider"),await nm(r,new ji))),r._onlineComponents}function sO(r){return lf(r).then((e=>e.syncEngine))}function iO(r){return lf(r).then((e=>e.datastore))}async function Pu(r){const e=await lf(r),t=e.eventManager;return t.onListen=xN.bind(null,e.syncEngine),t.onUnlisten=LN.bind(null,e.syncEngine),t.onFirstRemoteStoreListen=FN.bind(null,e.syncEngine),t.onLastRemoteStoreUnlisten=VN.bind(null,e.syncEngine),t}function oO(r,e,t,n){const s=new Qd(n),i=new rf(e,s,t);return r.asyncQueue.enqueueAndForget((async()=>ef(await Pu(r),i))),()=>{s.Bu(),r.asyncQueue.enqueueAndForget((async()=>tf(await Pu(r),i)))}}function Dw(r,e,t={}){const n=new mn;return r.asyncQueue.enqueueAndForget((async()=>(function(i,o,a,c,l){const B=new Qd({next:C=>{B.Bu(),o.enqueueAndForget((()=>tf(i,d)));const g=C.docs.has(a);!g&&C.fromCache?l.reject(new H(F.UNAVAILABLE,"Failed to get document because the client is offline.")):g&&C.fromCache&&c&&c.source==="server"?l.reject(new H(F.UNAVAILABLE,'Failed to get document from server. (However, this document does exist in the local cache. Run again without setting source to "server" to retrieve the cached document.)')):l.resolve(C)},error:C=>l.reject(C)}),d=new rf(Ga(a.path),B,{includeMetadataChanges:!0,waitForSyncWhenOnline:!0});return ef(i,d)})(await Pu(r),r.asyncQueue,e,t,n))),n.promise}function Tw(r,e,t={}){const n=new mn;return r.asyncQueue.enqueueAndForget((async()=>(function(i,o,a,c,l){const B=new Qd({next:C=>{B.Bu(),o.enqueueAndForget((()=>tf(i,d))),C.fromCache&&c.source==="server"?l.reject(new H(F.UNAVAILABLE,'Failed to get documents from server. (However, these documents may exist in the local cache. Run again without setting source to "server" to retrieve the cached documents.)')):l.resolve(C)},error:C=>l.reject(C)}),d=new rf(a instanceof $o?iS(a):a,B,{includeMetadataChanges:!0,waitForSyncWhenOnline:!0});return ef(i,d)})(await Pu(r),r.asyncQueue,e,t,n))),n.promise}function aO(r,e){const t=new mn;return r.asyncQueue.enqueueAndForget((async()=>MN(await sO(r),e,t))),t.promise}function cO(r,e,t){const n=new mn;return r.asyncQueue.enqueueAndForget((async()=>{const s=await iO(r);new tO(r.asyncQueue,s,t,e,n).tE()})),n.promise}/**
 * @license
 * Copyright 2020 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */let Su=class{constructor(e,t,n,s,i){this._firestore=e,this._userDataWriter=t,this._key=n,this._document=s,this._converter=i}get id(){return this._key.path.lastSegment()}get ref(){return new Le(this._firestore,this._converter,this._key)}exists(){return this._document!==null}data(){if(this._document){if(this._converter){const e=new uO(this._firestore,this._userDataWriter,this._key,this._document,null);return this._converter.fromFirestore(e)}return this._userDataWriter.convertValue(this._document.data.value)}}_fieldsProto(){var e;return((e=this._document)==null?void 0:e.data.clone().value.mapValue.fields)??void 0}get(e){if(this._document){const t=this._document.data.field(Gr("DocumentSnapshot.get",e));if(t!==null)return this._userDataWriter.convertValue(t)}}},uO=class extends Su{data(){return super.data()}};/**
 * @license
 * Copyright 2020 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */class Aw{convertValue(e,t="none"){switch(Ze(e)){case 0:return null;case 2:return e.booleanValue;case 3:if("mapValue"in e){if(Vr(e))return this.convertToInt32Value(e.mapValue);if(un(e))return this.convertToDecimal128Value(e.mapValue)}return ke(e.integerValue||e.doubleValue);case 4:return this.convertTimestamp(e.timestampValue);case 6:return this.convertServerTimestamp(e,t);case 7:return e.stringValue;case 8:return"bytesValue"in e?this.convertBytes(Cn(e.bytesValue)):this.convertToBytesWithSubtype(e.mapValue);case 9:return this.convertReference(e.referenceValue);case 11:return this.convertGeoPoint(e.geoPointValue);case 13:return this.convertArray(e.arrayValue,t);case 15:return this.convertObject(e.mapValue,t);case 14:return this.convertVectorValue(e.mapValue);case 12:return this.convertToRegexValue(e.mapValue);case 10:return this.convertToBsonObjectId(e.mapValue);case 5:return this.convertToBsonTimestamp(e.mapValue);case 16:return Jn.instance();case 1:return zn.instance();default:throw Z(62114,{value:e})}}convertObject(e,t){return this.convertObjectMap(e.fields,t)}convertObjectMap(e,t="none"){const n={};return $r(e,((s,i)=>{n[s]=this.convertValue(i,t)})),n}convertVectorValue(e){var n,s,i;const t=(i=(s=(n=e.fields)==null?void 0:n[Ms].arrayValue)==null?void 0:s.values)==null?void 0:i.map((o=>ke(o.doubleValue)));return new Mt(t)}convertToBsonObjectId(e){var n,s;const t=((s=(n=e.fields)==null?void 0:n[Us])==null?void 0:s.stringValue)??"";return new ud(t)}convertToBytesWithSubtype(e){var a;const t=(a=e.fields)==null?void 0:a[Di],n=t==null?void 0:t.bytesValue;if(!n)throw new Error("Received incorrect bytesValue for Bytes with subtype");const s=Cn(n).toUint8Array();if(s.length===0)throw new Error("Received empty bytesValue for Bytes with subtype");const i=s[0],o=s.slice(1);return new xt(ve.fromUint8Array(o),i)}convertToBsonTimestamp(e){var i,o,a,c,l,B,d;const t=(i=e.fields)==null?void 0:i[Kn],n=Number((c=(a=(o=t==null?void 0:t.mapValue)==null?void 0:o.fields)==null?void 0:a[ua])==null?void 0:c.integerValue),s=Number((d=(B=(l=t==null?void 0:t.mapValue)==null?void 0:l.fields)==null?void 0:B[la])==null?void 0:d.integerValue);return new ld(n,s)}convertToRegexValue(e){var s,i,o,a,c,l,B,d,C,g;const t=((c=(a=(o=(i=(s=e.fields)==null?void 0:s[Tn])==null?void 0:i.mapValue)==null?void 0:o.fields)==null?void 0:a[wi])==null?void 0:c.stringValue)??"",n=((g=(C=(d=(B=(l=e.fields)==null?void 0:l[Tn])==null?void 0:B.mapValue)==null?void 0:d.fields)==null?void 0:C[yi])==null?void 0:g.stringValue)??"";return new Cd(t,n)}convertToInt32Value(e){var n,s;const t=Number((s=(n=e.fields)==null?void 0:n[Qr])==null?void 0:s.integerValue);return new hd(t)}convertToDecimal128Value(e){var n,s;const t=((s=(n=e.fields)==null?void 0:n[nr])==null?void 0:s.stringValue)??"";return new Bd(t)}convertGeoPoint(e){return new Sn(ke(e.latitude),ke(e.longitude))}convertArray(e,t){return(e.values||[]).map((n=>this.convertValue(n,t)))}convertServerTimestamp(e,t){switch(t){case"previous":const n=Fa(e);return n==null?null:this.convertValue(n,t);case"estimate":return this.convertTimestamp(_i(e));default:return null}}convertTimestamp(e){const t=tr(e);return new ye(t.seconds,t.nanos)}convertDocumentKey(e,t){const n=pe.fromString(e);K(W_(n),9688,{name:e});const s=new Lr(n.get(1),n.get(3)),i=new W(n.popFirst(5));return s.isEqual(t)||ze(`A document reference to ${i} refers to a different database (${s.projectId}/${s.database}), which is not supported. It will be treated as a reference in the current database (${t.projectId}/${t.database}) instead.`),i}}/**
 * @license
 * Copyright 2020 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */function Bf(r,e,t){let n;return n=r?t&&(t.merge||t.mergeFields)?r.toFirestore(e,t):r.toFirestore(e):e,n}class lO extends Aw{constructor(e){super(),this.firestore=e}convertBytes(e){return new xt(e)}convertReference(e){const t=this.convertDocumentKey(e,this.firestore._databaseId);return new Le(this.firestore,null,t)}}/**
 * @license
 * Copyright 2020 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */const rm="AsyncQueue";class sm{constructor(e=Promise.resolve()){this._E=[],this.oE=!1,this.aE=[],this.uE=null,this.cE=!1,this.lE=!1,this.EE=[],this._r=new dd(this,"async_queue_retry"),this.hE=()=>{const n=tu();n&&U(rm,"Visibility state changed to "+n.visibilityState),this._r.Xn()},this.TE=e;const t=tu();t&&typeof t.addEventListener=="function"&&t.addEventListener("visibilitychange",this.hE)}get isShuttingDown(){return this.oE}enqueueAndForget(e){this.enqueue(e)}enqueueAndForgetEvenWhileRestricted(e){this.PE(),this.IE(e)}enterRestrictedMode(e){if(!this.oE){this.oE=!0,this.lE=e||!1;const t=tu();t&&typeof t.removeEventListener=="function"&&t.removeEventListener("visibilitychange",this.hE)}}enqueue(e){if(this.PE(),this.oE)return new Promise((()=>{}));const t=new mn;return this.IE((()=>this.oE&&this.lE?Promise.resolve():(e().then(t.resolve,t.reject),t.promise))).then((()=>t.promise))}enqueueRetryable(e){this.enqueueAndForget((()=>(this._E.push(e),this.RE())))}async RE(){if(this._E.length!==0){try{await this._E[0](),this._E.shift(),this._r.reset()}catch(e){if(!Xr(e))throw e;U(rm,"Operation failed with retryable error: "+e)}this._E.length>0&&this._r.Yn((()=>this.RE()))}}IE(e){const t=this.TE.then((()=>(this.cE=!0,e().catch((n=>{throw this.uE=n,this.cE=!1,ze("INTERNAL UNHANDLED ERROR: ",im(n)),n})).then((n=>(this.cE=!1,n))))));return this.TE=t,t}enqueueAfterDelay(e,t,n){this.PE(),this.EE.indexOf(e)>-1&&(t=0);const s=Yd.createAndSchedule(this,e,t,n,(i=>this.AE(i)));return this.aE.push(s),s}PE(){this.uE&&Z(47125,{VE:im(this.uE)})}verifyOperationInProgress(){}async dE(){let e;do e=this.TE,await e;while(e!==this.TE)}fE(e){for(const t of this.aE)if(t.timerId===e)return!0;return!1}mE(e){return this.dE().then((()=>{this.aE.sort(((t,n)=>t.targetTimeMs-n.targetTimeMs));for(const t of this.aE)if(t.skipDelay(),e!=="all"&&t.timerId===e)break;return this.dE()}))}pE(e){this.EE.push(e)}AE(e){const t=this.aE.indexOf(e);this.aE.splice(t,1)}}function im(r){let e=r.message||"";return r.stack&&(e=r.stack.includes(r.message)?r.stack:r.message+`
`+r.stack),e}class ln extends cl{constructor(e,t,n,s){super(e,t,n,s),this.type="firestore",this._queue=new sm,this._persistenceKey=(s==null?void 0:s.name)||"[DEFAULT]"}async _terminate(){if(this._firestoreClient){const e=this._firestoreClient.terminate();this._queue=new sm(e),this._firestoreClient=void 0,await e}}}function Jx(r,e,t){const n=Wr(r,"firestore");if(n.isInitialized(t)){const s=n.getImmediate({identifier:t}),i=n.getOptions(t);if(Fr(i,e))return s;throw new H(F.FAILED_PRECONDITION,"initializeFirestore() has already been called with different options. To avoid this error, call initializeFirestore() with the same options as when it was originally called, or call getFirestore() to return the already initialized instance.")}if(e.cacheSizeBytes!==void 0&&e.localCache!==void 0)throw new H(F.INVALID_ARGUMENT,"cache and cacheSizeBytes cannot be specified at the same time as cacheSizeBytes willbe deprecated. Instead, specify the cache size in the cache object");if(e.cacheSizeBytes!==void 0&&e.cacheSizeBytes!==-1&&e.cacheSizeBytes<rI)throw new H(F.INVALID_ARGUMENT,"cacheSizeBytes must be at least 1048576");return e.host&&zr(e.host)&&Lu(e.host),n.initialize({options:e,instanceIdentifier:t})}function zx(r,e){const t=typeof r=="object"?r:ks(),n=typeof r=="string"?r:e,s=Wr(t,"firestore").getImmediate({identifier:n});if(!s._initialized){const i=Am("firestore");i&&Av(s,...i)}return s}function ns(r){if(r._terminated)throw new H(F.FAILED_PRECONDITION,"The client has already been terminated.");return r._firestoreClient||BO(r),r._firestoreClient}function BO(r){var n,s,i,o;const e=r._freezeSettings(),t=Iv(r._databaseId,((n=r._app)==null?void 0:n.options.appId)||"",r._persistenceKey,(s=r._app)==null?void 0:s.options.apiKey,e);r._componentsProvider||(i=e.localCache)!=null&&i._offlineComponentProvider&&((o=e.localCache)!=null&&o._onlineComponentProvider)&&(r._componentsProvider={_offline:e.localCache._offlineComponentProvider,_online:e.localCache._onlineComponentProvider}),r._firestoreClient=new nO(r._authCredentials,r._appCheckCredentials,r._queue,t,r._componentsProvider&&(function(c){const l=c==null?void 0:c._online.build();return{_offline:c==null?void 0:c._offline.build(l),_online:l}})(r._componentsProvider))}/**
 * @license
 * Copyright 2024 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */class Ya extends Aw{constructor(e){super(),this.firestore=e}convertBytes(e){return new xt(e)}convertReference(e){const t=this.convertDocumentKey(e,this.firestore._databaseId);return new Le(this.firestore,null,t)}}class hi{constructor(e,t){this.hasPendingWrites=e,this.fromCache=t}isEqual(e){return this.hasPendingWrites===e.hasPendingWrites&&this.fromCache===e.fromCache}}class kr extends Su{constructor(e,t,n,s,i,o){super(e,t,n,s,o),this._firestore=e,this._firestoreImpl=e,this.metadata=i}exists(){return super.exists()}data(e={}){if(this._document){if(this._converter){const t=new nu(this._firestore,this._userDataWriter,this._key,this._document,this.metadata,null);return this._converter.fromFirestore(t,e)}return this._userDataWriter.convertValue(this._document.data.value,e.serverTimestamps)}}get(e,t={}){if(this._document){const n=this._document.data.field(Gr("DocumentSnapshot.get",e));if(n!==null)return this._userDataWriter.convertValue(n,t.serverTimestamps)}}toJSON(){if(this.metadata.hasPendingWrites)throw new H(F.FAILED_PRECONDITION,"DocumentSnapshot.toJSON() attempted to serialize a document with pending writes. Await waitForPendingWrites() before invoking toJSON().");const e=this._document,t={};return t.type=kr._jsonSchemaVersion,t.bundle="",t.bundleSource="DocumentSnapshot",t.bundleName=this._key.toString(),!e||!e.isValidDocument()||!e.isFoundDocument()?t:(this._userDataWriter.convertObjectMap(e.data.value.mapValue.fields,"previous"),t.bundle=(this._firestore,this.ref.path,"NOT SUPPORTED"),t)}}kr._jsonSchemaVersion="firestore/documentSnapshot/1.0",kr._jsonSchema={type:We("string",kr._jsonSchemaVersion),bundleSource:We("string","DocumentSnapshot"),bundleName:We("string"),bundle:We("string")};class nu extends kr{data(e={}){return super.data(e)}}class xr{constructor(e,t,n,s){this._firestore=e,this._userDataWriter=t,this._snapshot=s,this.metadata=new hi(s.hasPendingWrites,s.fromCache),this.query=n}get docs(){const e=[];return this.forEach((t=>e.push(t))),e}get size(){return this._snapshot.docs.size}get empty(){return this.size===0}forEach(e,t){this._snapshot.docs.forEach((n=>{e.call(t,new nu(this._firestore,this._userDataWriter,n.key,n,new hi(this._snapshot.mutatedKeys.has(n.key),this._snapshot.fromCache),this.query.converter))}))}docChanges(e={}){const t=!!e.includeMetadataChanges;if(t&&this._snapshot.excludesMetadataChanges)throw new H(F.INVALID_ARGUMENT,"To include metadata changes with your document changes, you must also pass { includeMetadataChanges:true } to onSnapshot().");return this._cachedChanges&&this._cachedChangesIncludeMetadataChanges===t||(this._cachedChanges=(function(s,i){if(s._snapshot.oldDocs.isEmpty()){let o=0;return s._snapshot.docChanges.map((a=>{Ge(s._snapshot.query)?ph(s._snapshot.query):sd(s.query._query);const c=new nu(s._firestore,s._userDataWriter,a.doc.key,a.doc,new hi(s._snapshot.mutatedKeys.has(a.doc.key),s._snapshot.fromCache),s.query.converter);return a.doc,{type:"added",doc:c,oldIndex:-1,newIndex:o++}}))}{let o=s._snapshot.oldDocs;return s._snapshot.docChanges.filter((a=>i||a.type!==3)).map((a=>{const c=new nu(s._firestore,s._userDataWriter,a.doc.key,a.doc,new hi(s._snapshot.mutatedKeys.has(a.doc.key),s._snapshot.fromCache),s.query.converter);let l=-1,B=-1;return a.type!==0&&(l=o.indexOf(a.doc.key),o=o.delete(a.doc.key)),a.type!==1&&(o=o.add(a.doc),B=o.indexOf(a.doc.key)),{type:hO(a.type),doc:c,oldIndex:l,newIndex:B}}))}})(this,t),this._cachedChangesIncludeMetadataChanges=t),this._cachedChanges}toJSON(){if(this.metadata.hasPendingWrites)throw new H(F.FAILED_PRECONDITION,"QuerySnapshot.toJSON() attempted to serialize a document with pending writes. Await waitForPendingWrites() before invoking toJSON().");const e={};e.type=xr._jsonSchemaVersion,e.bundleSource="QuerySnapshot",e.bundleName=Jh.newId(),this._firestore._databaseId.database,this._firestore._databaseId.projectId;const t=[],n=[],s=[];return this.docs.forEach((i=>{i._document!==null&&(t.push(i._document),n.push(this._userDataWriter.convertObjectMap(i._document.data.value.mapValue.fields,"previous")),s.push(i.ref.path))})),e.bundle=(this._firestore,this.query._query,e.bundleName,"NOT SUPPORTED"),e}}function hO(r){switch(r){case 0:return"added";case 2:case 3:return"modified";case 1:return"removed";default:return Z(61501,{type:r})}}/**
 * @license
 * Copyright 2025 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */xr._jsonSchemaVersion="firestore/querySnapshot/1.0",xr._jsonSchema={type:We("string",xr._jsonSchemaVersion),bundleSource:We("string","QuerySnapshot"),bundleName:We("string"),bundle:We("string")};/**
 * @license
 * Copyright 2020 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */function Rw(r){if(r.limitType==="L"&&r.explicitOrderBy.length===0)throw new H(F.UNIMPLEMENTED,"limitToLast() queries require specifying at least one orderBy() clause")}class hf{}class dO extends hf{}function Wx(r,e,...t){let n=[];e instanceof hf&&n.push(e),n=n.concat(t),(function(i){const o=i.filter((c=>c instanceof df)).length,a=i.filter((c=>c instanceof Al)).length;if(o>1||o>0&&a>0)throw new H(F.INVALID_ARGUMENT,"InvalidQuery. When using composite filters, you cannot use more than one filter at the top level. Consider nesting the multiple filters within an `and(...)` statement. For example: change `query(query, where(...), or(...))` to `query(query, and(where(...), or(...)))`.")})(n);for(const s of n)r=s._apply(r);return r}class Al extends dO{constructor(e,t,n){super(),this._field=e,this._op=t,this._value=n,this.type="where"}static _create(e,t,n){return new Al(e,t,n)}_apply(e){const t=this._parse(e);return bw(e._query,t),new Zr(e.firestore,e.converter,eh(e._query,t))}_parse(e){const t=ja(e.firestore);return(function(i,o,a,c,l,B,d){let C;if((function(R,O){if(typeof R=="number"&&isNaN(R)&&O!=="=="&&O!=="!="&&O!=="array-contains")throw new Error("Invalid query. You can only perform '==' and '!=' comparisons on NaN.");if(R===null&&O!=="=="&&O!=="!="&&O!=="array-contains")throw new Error("Invalid query. You can only perform '==' and '!=' comparisons on Null.")})(d,B),l.isKeyField()){if(B==="array-contains"||B==="array-contains-any")throw new H(F.INVALID_ARGUMENT,`Invalid Query. You can't perform '${B}' queries on documentId().`);if(B==="in"||B==="not-in"){am(d,B);const m=[];for(const R of d)m.push(om(c,i,R));C={arrayValue:{values:m}}}else C=om(c,i,d)}else B!=="in"&&B!=="not-in"&&B!=="array-contains-any"||am(d,B),C=Pv(a,o,d,B==="in"||B==="not-in");return Ee.create(l,B,C)})(e._query,"where",t,e.firestore._databaseId,this._field,this._op,this._value)}}function $x(r,e,t){const n=e,s=Gr("where",r);return Al._create(s,n,t)}class df extends hf{constructor(e,t){super(),this.type=e,this._queryConstraints=t}static _create(e,t){return new df(e,t)}_parse(e){const t=this._queryConstraints.map((n=>n._parse(e))).filter((n=>n.getFilters().length>0));return t.length===1?t[0]:be.create(t,this._getOperator())}_apply(e){const t=this._parse(e);return t.getFilters().length===0?e:((function(s,i){let o=s;const a=i.getFlattenedFilters();for(const c of a)bw(o,c),o=eh(o,c)})(e._query,t),new Zr(e.firestore,e.converter,eh(e._query,t)))}_getQueryConstraints(){return this._queryConstraints}_getOperator(){return this.type==="and"?"and":"or"}}function om(r,e,t){if(typeof(t=he(t))=="string"){if(t==="")throw new H(F.INVALID_ARGUMENT,"Invalid query. When querying with documentId(), you must provide a valid document ID, but it was an empty string.");if(!P_(e)&&t.indexOf("/")!==-1)throw new H(F.INVALID_ARGUMENT,`Invalid query. When querying a collection by documentId(), you must provide a plain document ID, but '${t}' contains a '/' character.`);const n=e.path.child(pe.fromString(t));if(!W.isDocumentKey(n))throw new H(F.INVALID_ARGUMENT,`Invalid query. When querying a collection group by documentId(), the value provided must result in a valid document path, but '${n}' is not because it has an odd number of segments (${n.length}).`);return Ai(r,new W(n))}if(t instanceof Le)return Ai(r,t._key);throw new H(F.INVALID_ARGUMENT,`Invalid query. When querying with documentId(), you must provide a valid string or a DocumentReference, but it was: ${Xu(t)}.`)}function am(r,e){if(!Array.isArray(r)||r.length===0)throw new H(F.INVALID_ARGUMENT,`Invalid Query. A non-empty array is required for '${e.toString()}' filters.`)}function bw(r,e){const t=(function(s,i){for(const o of s)for(const a of o.getFlattenedFilters())if(i.indexOf(a.op)>=0)return a.op;return null})(r.filters,(function(s){switch(s){case"!=":return["!=","not-in"];case"array-contains-any":case"in":return["not-in"];case"not-in":return["array-contains-any","in","not-in","!="];default:return[]}})(e.op));if(t!==null)throw t===e.op?new H(F.INVALID_ARGUMENT,`Invalid query. You cannot use more than one '${e.op.toString()}' filter.`):new H(F.INVALID_ARGUMENT,`Invalid query. You cannot use '${e.op.toString()}' filters with '${t.toString()}' filters.`)}/**
 * @license
 * Copyright 2017 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */function cm(r){return(function(t,n){if(typeof t!="object"||t===null)return!1;const s=t;for(const i of n)if(i in s&&typeof s[i]=="function")return!0;return!1})(r,["next","error","complete"])}class fO{constructor(e){this.kind="memory",this._onlineComponentProvider=ji.provider,this._offlineComponentProvider=e!=null&&e.garbageCollector?e.garbageCollector._offlineComponentProvider:{build:()=>new ww(void 0)}}toJSON(){return{kind:this.kind}}}class CO{constructor(e){let t;this.kind="persistent",e!=null&&e.tabManager?(e.tabManager._initialize(e),t=e.tabManager):(t=mO(void 0),t._initialize(e)),this._onlineComponentProvider=t._onlineComponentProvider,this._offlineComponentProvider=t._offlineComponentProvider}toJSON(){return{kind:this.kind}}}function Qx(r){return new fO(r)}function Yx(r){return new CO(r)}class pO{constructor(e){this.forceOwnership=e,this.kind="persistentSingleTab"}toJSON(){return{kind:this.kind}}_initialize(e){this._onlineComponentProvider=ji.provider,this._offlineComponentProvider={build:t=>new yw(t,e==null?void 0:e.cacheSizeBytes,this.forceOwnership)}}}class gO{constructor(){this.kind="PersistentMultipleTab"}toJSON(){return{kind:this.kind}}_initialize(e){this._onlineComponentProvider=ji.provider,this._offlineComponentProvider={build:t=>new ZN(t,e==null?void 0:e.cacheSizeBytes)}}}function mO(r){return new pO(r==null?void 0:r.forceOwnership)}function Xx(){return new gO}/**
 * @license
 * Copyright 2022 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */const EO={maxAttempts:5};/**
 * @license
 * Copyright 2020 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */class _O{constructor(e,t){this._firestore=e,this._commitHandler=t,this._mutations=[],this._committed=!1,this._dataReader=ja(e)}set(e,t,n){this._verifyNotCommitted();const s=Tr(e,this._firestore),i=Bf(s.converter,t,n),o=gd(this._dataReader,"WriteBatch.set",s._key,i,s.converter!==null,n);return this._mutations.push(o.toMutation(s._key,Me.none())),this}update(e,t,n,...s){this._verifyNotCommitted();const i=Tr(e,this._firestore);let o;return o=typeof(t=he(t))=="string"||t instanceof Zi?_d(this._dataReader,"WriteBatch.update",i._key,t,n,s):Ed(this._dataReader,"WriteBatch.update",i._key,t),this._mutations.push(o.toMutation(i._key,Me.exists(!0))),this}delete(e){this._verifyNotCommitted();const t=Tr(e,this._firestore);return this._mutations=this._mutations.concat(new Yi(t._key,Me.none())),this}commit(){return this._verifyNotCommitted(),this._committed=!0,this._mutations.length>0?this._commitHandler(this._mutations):Promise.resolve()}_verifyNotCommitted(){if(this._committed)throw new H(F.FAILED_PRECONDITION,"A write batch can no longer be used after commit() has been called.")}}function Tr(r,e){if((r=he(r)).firestore!==e)throw new H(F.INVALID_ARGUMENT,"Provided document reference is from a different Firestore instance.");return r}/**
 * @license
 * Copyright 2020 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */let IO=class{constructor(e,t){this._firestore=e,this._transaction=t,this._dataReader=ja(e)}get(e){const t=Tr(e,this._firestore),n=new lO(this._firestore);return this._transaction.lookup([t._key]).then((s=>{if(!s||s.length!==1)return Z(24041);const i=s[0];if(i.isFoundDocument())return new Su(this._firestore,n,i.key,i,t.converter);if(i.isNoDocument())return new Su(this._firestore,n,t._key,null,t.converter);throw Z(18433,{doc:i})}))}set(e,t,n){const s=Tr(e,this._firestore),i=Bf(s.converter,t,n),o=gd(this._dataReader,"Transaction.set",s._key,i,s.converter!==null,n);return this._transaction.set(s._key,o),this}update(e,t,n,...s){const i=Tr(e,this._firestore);let o;return o=typeof(t=he(t))=="string"||t instanceof Zi?_d(this._dataReader,"Transaction.update",i._key,t,n,s):Ed(this._dataReader,"Transaction.update",i._key,t),this._transaction.update(i._key,o),this}delete(e){const t=Tr(e,this._firestore);return this._transaction.delete(t._key),this}};/**
 * @license
 * Copyright 2020 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */class wO extends IO{constructor(e,t){super(e,t),this._firestore=e}get(e){const t=Tr(e,this._firestore),n=new Ya(this._firestore);return super.get(e).then((s=>new kr(this._firestore,n,t._key,s._document,new hi(!1,!1),t.converter)))}}function eF(r,e,t){r=st(r,ln);const n={...EO,...t};(function(o){if(o.maxAttempts<1)throw new H(F.INVALID_ARGUMENT,"Max attempts must be at least 1")})(n);const s=ns(r);return cO(s,(i=>e(new wO(r,i))),n)}/**
 * @license
 * Copyright 2020 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */function tF(r){r=st(r,Le);const e=st(r.firestore,ln),t=ns(e);return Dw(t,r._key).then((n=>ff(e,r,n)))}function nF(r){r=st(r,Le);const e=st(r.firestore,ln),t=ns(e);return Dw(t,r._key,{source:"server"}).then((n=>ff(e,r,n)))}function rF(r){r=st(r,Zr);const e=st(r.firestore,ln),t=ns(e),n=new Ya(e);return Rw(r._query),Tw(t,r._query).then((s=>new xr(e,n,r,s)))}function sF(r){r=st(r,Zr);const e=st(r.firestore,ln),t=ns(e),n=new Ya(e);return Tw(t,r._query,{source:"server"}).then((s=>new xr(e,n,r,s)))}function iF(r,e,t){r=st(r,Le);const n=st(r.firestore,ln),s=Bf(r.converter,e,t),i=ja(n);return Rl(n,[gd(i,"setDoc",r._key,s,r.converter!==null,t).toMutation(r._key,Me.none())])}function oF(r,e,t,...n){r=st(r,Le);const s=st(r.firestore,ln),i=ja(s);let o;return o=typeof(e=he(e))=="string"||e instanceof Zi?_d(i,"updateDoc",r._key,e,t,n):Ed(i,"updateDoc",r._key,e),Rl(s,[o.toMutation(r._key,Me.exists(!0))])}function aF(r){return Rl(st(r.firestore,ln),[new Yi(r._key,Me.none())])}function cF(r,...e){var l,B,d;r=he(r);let t={includeMetadataChanges:!1,source:"default"},n=0;typeof e[n]!="object"||cm(e[n])||(t=e[n++]);const s={includeMetadataChanges:t.includeMetadataChanges,source:t.source};if(cm(e[n])){const C=e[n];e[n]=(l=C.next)==null?void 0:l.bind(C),e[n+1]=(B=C.error)==null?void 0:B.bind(C),e[n+2]=(d=C.complete)==null?void 0:d.bind(C)}let i,o,a;if(r instanceof Le)o=st(r.firestore,ln),a=Ga(r._key.path),i={next:C=>{e[n]&&e[n](ff(o,r,C))},error:e[n+1],complete:e[n+2]};else{const C=st(r,Zr);o=st(C.firestore,ln),a=C._query;const g=new Ya(o);i={next:m=>{e[n]&&e[n](new xr(o,g,C,m))},error:e[n+1],complete:e[n+2]},Rw(r._query)}const c=ns(o);return oO(c,a,s,i)}function Rl(r,e){const t=ns(r);return aO(t,e)}function ff(r,e,t){const n=t.docs.get(e._key),s=new Ya(r);return new kr(r,s,e._key,n,new hi(t.hasPendingWrites,t.fromCache),e.converter)}function uF(r){return r=st(r,ln),ns(r),new _O(r,(e=>Rl(r,e)))}const um="@firebase/firestore",lm="4.20.0";(function(e,t=!0){sb(qs),Xn(new Nn("firestore",((n,{instanceIdentifier:s,options:i})=>{const o=n.getProvider("app").getImmediate(),a=new ln(new ov(n.getProvider("auth-internal")),new uv(o,n.getProvider("app-check-internal")),db(o,s),o);return i={useFetchStreams:t,...i},a._setSettings(i),a}),"PUBLIC").setMultipleInstances(!0)),gn(um,lm,e),gn(um,lm,"esm2020")})();/**
 * @license
 * Copyright 2020 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */const Dh=new Map,vw={activated:!1,tokenObservers:[]},yO={initialized:!1,enabled:!1};function He(r){return Dh.get(r)||{...vw}}function DO(r,e){return Dh.set(r,e),Dh.get(r)}function bl(){return yO}/**
 * @license
 * Copyright 2020 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */const Cf="https://content-firebaseappcheck.googleapis.com/v1",TO="exchangeRecaptchaV3Token",AO="exchangeRecaptchaEnterpriseToken",RO="exchangeDebugToken",Bm={RETRIAL_MIN_WAIT:30*1e3,RETRIAL_MAX_WAIT:960*1e3},bO=1440*60*1e3;/**
 * @license
 * Copyright 2020 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */class vO{constructor(e,t,n,s,i){if(this.operation=e,this.retryPolicy=t,this.getWaitDuration=n,this.lowerBound=s,this.upperBound=i,this.pending=null,this.nextErrorWaitInterval=s,s>i)throw new Error("Proactive refresh lower bound greater than upper bound!")}start(){this.nextErrorWaitInterval=this.lowerBound,this.process(!0).catch(()=>{})}stop(){this.pending&&(this.pending.reject("cancelled"),this.pending=null)}isRunning(){return!!this.pending}async process(e){this.stop();try{this.pending=new Os,this.pending.promise.catch(t=>{}),await PO(this.getNextRun(e)),this.pending.resolve(),await this.pending.promise,this.pending=new Os,this.pending.promise.catch(t=>{}),await this.operation(),this.pending.resolve(),await this.pending.promise,this.process(!0).catch(()=>{})}catch(t){this.retryPolicy(t)?this.process(!1).catch(()=>{}):this.stop()}}getNextRun(e){if(e)return this.nextErrorWaitInterval=this.lowerBound,this.getWaitDuration();{const t=this.nextErrorWaitInterval;return this.nextErrorWaitInterval*=2,this.nextErrorWaitInterval>this.upperBound&&(this.nextErrorWaitInterval=this.upperBound),t}}}function PO(r){return new Promise(e=>{setTimeout(e,r)})}/**
 * @license
 * Copyright 2020 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */const SO={"already-initialized":"You have already called initializeAppCheck() for FirebaseApp {$appName} with different options. To avoid this error, call initializeAppCheck() with the same options as when it was originally called. This will return the already initialized instance.","use-before-activation":"App Check is being used before initializeAppCheck() is called for FirebaseApp {$appName}. Call initializeAppCheck() before instantiating other Firebase services.","fetch-network-error":"Fetch failed to connect to a network. Check Internet connection. Original error: {$originalErrorMessage}.","fetch-parse-error":"Fetch client could not parse response. Original error: {$originalErrorMessage}.","fetch-status-error":"Fetch server returned an HTTP error status. HTTP status: {$httpStatus}.","storage-open":"Error thrown when opening storage. Original error: {$originalErrorMessage}.","storage-get":"Error thrown when reading from storage. Original error: {$originalErrorMessage}.","storage-set":"Error thrown when writing to storage. Original error: {$originalErrorMessage}.","recaptcha-error":"ReCAPTCHA error.","initial-throttle":"{$httpStatus} error. Attempts allowed again after {$time}",throttled:"Requests throttled due to previous {$httpStatus} error. Attempts allowed again after {$time}"},_t=new Ki("appCheck","AppCheck",SO);/**
 * @license
 * Copyright 2020 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */function Nu(r=!1){var e;return r?(e=self.grecaptcha)==null?void 0:e.enterprise:self.grecaptcha}function pf(r){if(!He(r).activated)throw _t.create("use-before-activation",{appName:r.name})}function gf(r){const e=Math.round(r/1e3),t=Math.floor(e/(3600*24)),n=Math.floor((e-t*3600*24)/3600),s=Math.floor((e-t*3600*24-n*3600)/60),i=e-t*3600*24-n*3600-s*60;let o="";return t&&(o+=kc(t)+"d:"),n&&(o+=kc(n)+"h:"),o+=kc(s)+"m:"+kc(i)+"s",o}function kc(r){return r===0?"00":r>=10?r.toString():"0"+r}/**
 * @license
 * Copyright 2020 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */async function vl({url:r,body:e},t){const n={"Content-Type":"application/json"},s=t.getImmediate({optional:!0});if(s){const d=await s.getHeartbeatsHeader();d&&(n["X-Firebase-Client"]=d)}const i={method:"POST",body:JSON.stringify(e),headers:n};let o;try{o=await fetch(r,i)}catch(d){throw _t.create("fetch-network-error",{originalErrorMessage:d==null?void 0:d.message})}if(o.status!==200)throw _t.create("fetch-status-error",{httpStatus:o.status});let a;try{a=await o.json()}catch(d){throw _t.create("fetch-parse-error",{originalErrorMessage:d==null?void 0:d.message})}const c=a.ttl.match(/^([\d.]+)(s)$/);if(!c||!c[2]||isNaN(Number(c[1])))throw _t.create("fetch-parse-error",{originalErrorMessage:`ttl field (timeToLive) is not in standard Protobuf Duration format: ${a.ttl}`});const l=Number(c[1])*1e3,B=Date.now();return{token:a.token,expireTimeMillis:B+l,issuedAtTimeMillis:B}}function NO(r,e){const{projectId:t,appId:n,apiKey:s}=r.options;return{url:`${Cf}/projects/${t}/apps/${n}:${TO}?key=${s}`,body:{recaptcha_v3_token:e}}}function OO(r,e){const{projectId:t,appId:n,apiKey:s}=r.options;return{url:`${Cf}/projects/${t}/apps/${n}:${AO}?key=${s}`,body:{recaptcha_enterprise_token:e}}}function Pw(r,e){const{projectId:t,appId:n,apiKey:s}=r.options;return{url:`${Cf}/projects/${t}/apps/${n}:${RO}?key=${s}`,body:{debug_token:e}}}/**
 * @license
 * Copyright 2020 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */const kO="firebase-app-check-database",xO=1,ba="firebase-app-check-store",Sw="debug-token";let xc=null;function Nw(){return xc||(xc=new Promise((r,e)=>{try{const t=indexedDB.open(kO,xO);t.onsuccess=n=>{r(n.target.result)},t.onerror=n=>{var s;e(_t.create("storage-open",{originalErrorMessage:(s=n.target.error)==null?void 0:s.message}))},t.onupgradeneeded=n=>{const s=n.target.result;switch(n.oldVersion){case 0:s.createObjectStore(ba,{keyPath:"compositeKey"})}}}catch(t){e(_t.create("storage-open",{originalErrorMessage:t==null?void 0:t.message}))}}),xc)}function FO(r){return kw(xw(r))}function LO(r,e){return Ow(xw(r),e)}function VO(r){return Ow(Sw,r)}function MO(){return kw(Sw)}async function Ow(r,e){const n=(await Nw()).transaction(ba,"readwrite"),i=n.objectStore(ba).put({compositeKey:r,value:e});return new Promise((o,a)=>{i.onsuccess=c=>{o()},n.onerror=c=>{var l;a(_t.create("storage-set",{originalErrorMessage:(l=c.target.error)==null?void 0:l.message}))}})}async function kw(r){const t=(await Nw()).transaction(ba,"readonly"),s=t.objectStore(ba).get(r);return new Promise((i,o)=>{s.onsuccess=a=>{const c=a.target.result;i(c?c.value:void 0)},t.onerror=a=>{var c;o(_t.create("storage-get",{originalErrorMessage:(c=a.target.error)==null?void 0:c.message}))}})}function xw(r){return`${r.options.appId}-${r.name}`}/**
 * @license
 * Copyright 2020 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */const Ar=new Vu("@firebase/app-check");/**
 * @license
 * Copyright 2020 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */async function UO(r){if(Fu()){let e;try{e=await FO(r)}catch(t){Ar.warn(`Failed to read token from IndexedDB. Error: ${t}`)}return e}}function TB(r,e){return Fu()?LO(r,e).catch(t=>{Ar.warn(`Failed to write token to IndexedDB. Error: ${t}`)}):Promise.resolve()}async function GO(r){let e;try{e=await MO()}catch{}if(e)return e;{const t=crypto.randomUUID();let n=`To use this token for app debugging, register it with your project.

Firebase App Check debug token: ${t}

`;const s=r==null?void 0:r.options.appId,i=r==null?void 0:r.options.projectId;return i&&s?n+=`You can do so in the Firebase Console:
https://console.firebase.google.com/project/${i}/appcheck/apps?selectedAppId=${s}

Or using the Firebase CLI:
firebase appcheck:debugtokens:create ${t} --project ${i} --app ${s}

`:n+=`You will need to add it to your app's App Check settings in the Firebase Console for it to work.

`,n+=`Note: To keep your project secure, please revoke and delete this token using the
Firebase Console or the CLI (\`firebase appcheck:debugtokens:delete\`) when you finish debugging.

Warning: This debug token is a secret and should not be shared or uploaded to source code.

Debug Token Guide: https://firebase.google.com/docs/app-check/web/debug-provider
Firebase CLI install instructions: https://firebase.google.com/docs/cli
`,console.log(n),VO(t).catch(o=>Ar.warn(`Failed to persist debug token to IndexedDB. Error: ${o}`)),t}}/**
 * @license
 * Copyright 2020 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */function mf(){return bl().enabled}async function Ef(){const r=bl();if(r.enabled&&r.token)return r.token.promise;throw Error(`
            Can't get debug token in production mode.
        `)}function HO(r){const e=bh(),t=bl();if(t.initialized=!0,typeof e.FIREBASE_APPCHECK_DEBUG_TOKEN!="string"&&e.FIREBASE_APPCHECK_DEBUG_TOKEN!==!0)return;t.enabled=!0;const n=new Os;t.token=n,typeof e.FIREBASE_APPCHECK_DEBUG_TOKEN=="string"?n.resolve(e.FIREBASE_APPCHECK_DEBUG_TOKEN):n.resolve(GO(r))}/**
 * @license
 * Copyright 2020 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */const jO={error:"UNKNOWN_ERROR"};function qO(r){return Rh.encodeString(JSON.stringify(r),!1)}async function Ou(r,e=!1,t=!1){const n=r.app;pf(n);const s=He(n);let i=s.token,o;if(i&&!di(i)&&(s.token=void 0,i=void 0),!i){const l=await s.cachedTokenPromise;l&&(di(l)?i=l:await TB(n,void 0))}if(!e&&i&&di(i))return{token:i.token};let a=!1;if(mf())try{const l=await Ef();s.exchangeTokenPromise||(s.exchangeTokenPromise=vl(Pw(n,l),r.heartbeatServiceProvider).finally(()=>{s.exchangeTokenPromise=void 0}),a=!0);const B=await s.exchangeTokenPromise;return await TB(n,B),s.token=B,{token:B.token}}catch(l){return l.code==="appCheck/throttled"||l.code==="appCheck/initial-throttle"?Ar.warn(l.message):t&&Ar.error(l),AB(l)}try{s.exchangeTokenPromise||(s.exchangeTokenPromise=s.provider.getToken().finally(()=>{s.exchangeTokenPromise=void 0}),a=!0),i=await He(n).exchangeTokenPromise}catch(l){l.code==="appCheck/throttled"||l.code==="appCheck/initial-throttle"?Ar.warn(l.message):t&&Ar.error(l),o=l}let c;return i?o?di(i)?c={token:i.token,internalError:o}:c=AB(o):(c={token:i.token},s.token=i,await TB(n,i)):c=AB(o),a&&Fw(n,c),c}async function KO(r){const e=r.app;pf(e);const{provider:t}=He(e);if(mf()){const n=await Ef(),s=Pw(e,n);s.body.limited_use=!0;const{token:i}=await vl(s,r.heartbeatServiceProvider);return{token:i}}else{const{token:n}=await t.getToken(!0);return{token:n}}}function _f(r,e,t,n){const{app:s}=r,i=He(s),o={next:t,error:n,type:e};if(i.tokenObservers=[...i.tokenObservers,o],i.token&&di(i.token)){const a=i.token;Promise.resolve().then(()=>{t({token:a.token}),hm(r)}).catch(()=>{})}i.cachedTokenPromise.then(()=>hm(r))}function If(r,e){const t=He(r),n=t.tokenObservers.filter(s=>s.next!==e);n.length===0&&t.tokenRefresher&&t.tokenRefresher.isRunning()&&t.tokenRefresher.stop(),t.tokenObservers=n}function hm(r){const{app:e}=r,t=He(e);let n=t.tokenRefresher;n||(n=JO(r),t.tokenRefresher=n),!n.isRunning()&&t.isTokenAutoRefreshEnabled&&n.start()}function JO(r){const{app:e}=r;return new vO(async()=>{const t=He(e);let n;if(t.token?n=await Ou(r,!0):n=await Ou(r),n.error)throw n.error;if(n.internalError)throw n.internalError},()=>!0,()=>{const t=He(e);if(t.token){let n=t.token.issuedAtTimeMillis+(t.token.expireTimeMillis-t.token.issuedAtTimeMillis)*.5+3e5;const s=t.token.expireTimeMillis-300*1e3;return n=Math.min(n,s),Math.max(0,n-Date.now())}else return 0},Bm.RETRIAL_MIN_WAIT,Bm.RETRIAL_MAX_WAIT)}function Fw(r,e){const t=He(r).tokenObservers;for(const n of t)try{n.type==="EXTERNAL"&&e.error!=null?n.error(e.error):n.next(e)}catch{}}function di(r){return r.expireTimeMillis-Date.now()>0}function AB(r){return{token:qO(jO),error:r}}/**
 * @license
 * Copyright 2020 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */class zO{constructor(e,t){this.app=e,this.heartbeatServiceProvider=t}_delete(){const{tokenObservers:e}=He(this.app);for(const t of e)If(this.app,t.next);return Promise.resolve()}}function WO(r,e){return new zO(r,e)}function $O(r){return{getToken:e=>Ou(r,e),getLimitedUseToken:()=>KO(r),addTokenListener:e=>_f(r,"INTERNAL",e),removeTokenListener:e=>If(r.app,e)}}const QO="@firebase/app-check",YO="0.13.2";/**
 * @license
 * Copyright 2020 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */const XO="https://www.google.com/recaptcha/api.js",ZO="https://www.google.com/recaptcha/enterprise.js";function ek(r,e){const t=new Os,n=He(r);n.reCAPTCHAState={initialized:t};const s=Lw(r),i=Nu(!1);return i?ku(r,e,i,s,t):rk(()=>{const o=Nu(!1);if(!o)throw new Error("no recaptcha");ku(r,e,o,s,t)}),t.promise}function tk(r,e){const t=new Os,n=He(r);n.reCAPTCHAState={initialized:t};const s=Lw(r),i=Nu(!0);return i?ku(r,e,i,s,t):sk(()=>{const o=Nu(!0);if(!o)throw new Error("no recaptcha");ku(r,e,o,s,t)}),t.promise}function ku(r,e,t,n,s){t.ready(()=>{nk(r,e,t,n),s.resolve(t)})}function Lw(r){const e=`fire_app_check_${r.name}`,t=document.createElement("div");return t.id=e,t.style.display="none",document.body.appendChild(t),e}async function Vw(r){pf(r);const t=await He(r).reCAPTCHAState.initialized.promise;return new Promise((n,s)=>{const i=He(r).reCAPTCHAState;t.ready(()=>{n(t.execute(i.widgetId,{action:"fire_app_check"}))})})}function nk(r,e,t,n){const s=t.render(n,{sitekey:e,size:"invisible",callback:()=>{He(r).reCAPTCHAState.succeeded=!0},"error-callback":()=>{He(r).reCAPTCHAState.succeeded=!1}}),i=He(r);i.reCAPTCHAState={...i.reCAPTCHAState,widgetId:s}}function rk(r){const e=document.createElement("script");Ph(e,XO),e.onload=r,document.head.appendChild(e)}function sk(r){const e=document.createElement("script");Ph(e,ZO+"?render=explicit"),e.onload=r,document.head.appendChild(e)}/**
 * @license
 * Copyright 2021 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */class wf{constructor(e){this._siteKey=e,this._throttleData=null}async getToken(e=!1){var s,i,o;Uw(this._throttleData);const t=await Vw(this._app).catch(a=>{throw _t.create("recaptcha-error")});if(!((s=He(this._app).reCAPTCHAState)!=null&&s.succeeded))throw _t.create("recaptcha-error");let n;try{const a=NO(this._app,t);e&&(a.body.limited_use=!0),n=await vl(a,this._heartbeatServiceProvider)}catch(a){throw(i=a.code)!=null&&i.includes("fetch-status-error")?(this._throttleData=Mw(Number((o=a.customData)==null?void 0:o.httpStatus),this._throttleData),_t.create("initial-throttle",{time:gf(this._throttleData.allowRequestsAfter-Date.now()),httpStatus:this._throttleData.httpStatus})):a}return this._throttleData=null,n}initialize(e){this._app=e,this._heartbeatServiceProvider=Wr(e,"heartbeat"),ek(e,this._siteKey).catch(()=>{})}isEqual(e){return e instanceof wf?this._siteKey===e._siteKey:!1}}class yf{constructor(e){this._siteKey=e,this._throttleData=null}async getToken(e=!1){var s,i,o;Uw(this._throttleData);const t=await Vw(this._app).catch(a=>{throw _t.create("recaptcha-error")});if(!((s=He(this._app).reCAPTCHAState)!=null&&s.succeeded))throw _t.create("recaptcha-error");let n;try{const a=OO(this._app,t);e&&(a.body.limited_use=!0),n=await vl(a,this._heartbeatServiceProvider)}catch(a){throw(i=a.code)!=null&&i.includes("fetch-status-error")?(this._throttleData=Mw(Number((o=a.customData)==null?void 0:o.httpStatus),this._throttleData),_t.create("initial-throttle",{time:gf(this._throttleData.allowRequestsAfter-Date.now()),httpStatus:this._throttleData.httpStatus})):a}return this._throttleData=null,n}initialize(e){this._app=e,this._heartbeatServiceProvider=Wr(e,"heartbeat"),tk(e,this._siteKey).catch(()=>{})}isEqual(e){return e instanceof yf?this._siteKey===e._siteKey:!1}}function Mw(r,e){if(r===404||r===403)return{backoffCount:1,allowRequestsAfter:Date.now()+bO,httpStatus:r};{const t=e?e.backoffCount:0,n=BD(t,1e3,2);return{backoffCount:t+1,allowRequestsAfter:Date.now()+n,httpStatus:r}}}function Uw(r){if(r&&Date.now()-r.allowRequestsAfter<=0)throw _t.create("throttled",{time:gf(r.allowRequestsAfter-Date.now()),httpStatus:r.httpStatus})}/**
 * @license
 * Copyright 2020 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */function Gw(r=ks(),e){var s;r=he(r);const t=Wr(r,"app-check");if(bl().initialized||HO(r),mf()&&Ef().then(i=>{console.log(`Firebase App Check debug token: ${i}`)}),t.isInitialized()){const i=t.getImmediate(),o=t.getOptions();if(o&&!!o.isTokenAutoRefreshEnabled==!!e.isTokenAutoRefreshEnabled&&((s=o.provider)!=null&&s.isEqual(e.provider)))return i;throw _t.create("already-initialized",{appName:r.name})}const n=t.initialize({options:e});return ik(r,e.provider,e.isTokenAutoRefreshEnabled),He(r).isTokenAutoRefreshEnabled&&_f(n,"INTERNAL",()=>{}),n}function ik(r,e,t=!1){const n=DO(r,{...vw});n.activated=!0,n.provider=e,n.cachedTokenPromise=UO(r).then(s=>(s&&di(s)&&(n.token=s,Fw(r,{token:s.token})),s)),n.isTokenAutoRefreshEnabled=t&&r.automaticDataCollectionEnabled,!r.automaticDataCollectionEnabled&&t&&Ar.warn("`isTokenAutoRefreshEnabled` is true but `automaticDataCollectionEnabled` was set to false during `initializeApp()`. This blocks automatic token refresh."),n.provider.initialize(r)}function Hw(r,e){const t=r.app,n=He(t);n.tokenRefresher&&(e===!0?n.tokenRefresher.start():n.tokenRefresher.stop()),n.isTokenAutoRefreshEnabled=e}async function jw(r,e){const t=await Ou(r,e);if(t.error)throw t.error;if(t.internalError)throw t.internalError;return{token:t.token}}function qw(r,e,t,n){let s=()=>{},i=()=>{};return e.next!=null?s=e.next.bind(e):s=e,e.error!=null&&(i=e.error.bind(e)),_f(r,"EXTERNAL",s,i),()=>If(r.app,s)}/**
 * @license
 * Copyright 2021 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */const ok="app-check",dm="app-check-internal";function ak(){Xn(new Nn(ok,r=>{const e=r.getProvider("app").getImmediate(),t=r.getProvider("heartbeat");return WO(e,t)},"PUBLIC").setInstantiationMode("EXPLICIT").setInstanceCreatedCallback((r,e,t)=>{r.getProvider(dm).initialize()})),Xn(new Nn(dm,r=>{const e=r.getProvider("app-check").getImmediate();return $O(e)},"PUBLIC").setInstantiationMode("EXPLICIT")),gn(QO,YO)}ak();const ck=Object.freeze(Object.defineProperty({__proto__:null,ReCaptchaEnterpriseProvider:yf,ReCaptchaV3Provider:wf,getToken:jw,initializeAppCheck:Gw,onTokenChanged:qw,setTokenAutoRefreshEnabled:Hw},Symbol.toStringTag,{value:"Module"}));/**
 * @license
 * Copyright 2017 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */const Kw="firebasestorage.googleapis.com",Jw="storageBucket",uk=120*1e3,lk=600*1e3;/**
 * @license
 * Copyright 2017 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */class qe extends Vn{constructor(e,t,n=0){super(RB(e),`Firebase Storage: ${t} (${RB(e)})`),this.status_=n,this.customData={serverResponse:null},this._baseMessage=this.message,Object.setPrototypeOf(this,qe.prototype)}get status(){return this.status_}set status(e){this.status_=e}_codeEquals(e){return RB(e)===this.code}get serverResponse(){return this.customData.serverResponse}set serverResponse(e){this.customData.serverResponse=e,this.customData.serverResponse?this.message=`${this._baseMessage}
${this.customData.serverResponse}`:this.message=this._baseMessage}}var je;(function(r){r.UNKNOWN="unknown",r.OBJECT_NOT_FOUND="object-not-found",r.BUCKET_NOT_FOUND="bucket-not-found",r.PROJECT_NOT_FOUND="project-not-found",r.QUOTA_EXCEEDED="quota-exceeded",r.UNAUTHENTICATED="unauthenticated",r.UNAUTHORIZED="unauthorized",r.UNAUTHORIZED_APP="unauthorized-app",r.RETRY_LIMIT_EXCEEDED="retry-limit-exceeded",r.INVALID_CHECKSUM="invalid-checksum",r.CANCELED="canceled",r.INVALID_EVENT_NAME="invalid-event-name",r.INVALID_URL="invalid-url",r.INVALID_DEFAULT_BUCKET="invalid-default-bucket",r.NO_DEFAULT_BUCKET="no-default-bucket",r.CANNOT_SLICE_BLOB="cannot-slice-blob",r.SERVER_FILE_WRONG_SIZE="server-file-wrong-size",r.NO_DOWNLOAD_URL="no-download-url",r.INVALID_ARGUMENT="invalid-argument",r.INVALID_ARGUMENT_COUNT="invalid-argument-count",r.APP_DELETED="app-deleted",r.INVALID_ROOT_OPERATION="invalid-root-operation",r.INVALID_FORMAT="invalid-format",r.INTERNAL_ERROR="internal-error",r.UNSUPPORTED_ENVIRONMENT="unsupported-environment"})(je||(je={}));function RB(r){return"storage/"+r}function Df(){const r="An unknown error occurred, please check the error payload for server response.";return new qe(je.UNKNOWN,r)}function Bk(r){return new qe(je.OBJECT_NOT_FOUND,"Object '"+r+"' does not exist.")}function hk(r){return new qe(je.QUOTA_EXCEEDED,"Quota for bucket '"+r+"' exceeded, please view quota on https://firebase.google.com/pricing/.")}function dk(){const r="User is not authenticated, please authenticate using Firebase Authentication and try again.";return new qe(je.UNAUTHENTICATED,r)}function fk(){return new qe(je.UNAUTHORIZED_APP,"This app does not have permission to access Firebase Storage on this project.")}function Ck(r){return new qe(je.UNAUTHORIZED,"User does not have permission to access '"+r+"'.")}function pk(){return new qe(je.RETRY_LIMIT_EXCEEDED,"Max retry time for operation exceeded, please try again.")}function gk(){return new qe(je.CANCELED,"User canceled the upload/download.")}function mk(r){return new qe(je.INVALID_URL,"Invalid URL '"+r+"'.")}function Ek(r){return new qe(je.INVALID_DEFAULT_BUCKET,"Invalid default bucket '"+r+"'.")}function _k(){return new qe(je.NO_DEFAULT_BUCKET,"No default bucket found. Did you set the '"+Jw+"' property when initializing the app?")}function Ik(){return new qe(je.CANNOT_SLICE_BLOB,"Cannot slice blob for upload. Please retry the upload.")}function wk(){return new qe(je.NO_DOWNLOAD_URL,"The given file does not have any download URLs.")}function yk(r){return new qe(je.UNSUPPORTED_ENVIRONMENT,`${r} is missing. Make sure to install the required polyfills. See https://firebase.google.com/docs/web/environments-js-sdk#polyfills for more information.`)}function Th(r){return new qe(je.INVALID_ARGUMENT,r)}function zw(){return new qe(je.APP_DELETED,"The Firebase app was deleted.")}function Dk(r){return new qe(je.INVALID_ROOT_OPERATION,"The operation '"+r+"' cannot be performed on a root reference, create a non-root reference using child, such as .child('file.png').")}function ta(r,e){return new qe(je.INVALID_FORMAT,"String does not match format '"+r+"': "+e)}function Po(r){throw new qe(je.INTERNAL_ERROR,"Internal error: "+r)}/**
 * @license
 * Copyright 2017 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */class zt{constructor(e,t){this.bucket=e,this.path_=t}get path(){return this.path_}get isRoot(){return this.path.length===0}fullServerUrl(){const e=encodeURIComponent;return"/b/"+e(this.bucket)+"/o/"+e(this.path)}bucketOnlyServerUrl(){return"/b/"+encodeURIComponent(this.bucket)+"/o"}static makeFromBucketSpec(e,t){let n;try{n=zt.makeFromUrl(e,t)}catch{return new zt(e,"")}if(n.path==="")return n;throw Ek(e)}static makeFromUrl(e,t){let n=null;const s="([A-Za-z0-9.\\-_]+)";function i(oe){oe.path.charAt(oe.path.length-1)==="/"&&(oe.path_=oe.path_.slice(0,-1))}const o="(/(.*))?$",a=new RegExp("^gs://"+s+o,"i"),c={bucket:1,path:3};function l(oe){oe.path_=decodeURIComponent(oe.path)}const B="v[A-Za-z0-9_]+",d=t.replace(/[.]/g,"\\."),C="(/([^?#]*).*)?$",g=new RegExp(`^https?://${d}/${B}/b/${s}/o${C}`,"i"),m={bucket:1,path:3},R=t===Kw?"(?:storage.googleapis.com|storage.cloud.google.com)":t,O="([^?#]*)",j=new RegExp(`^https?://${R}/${s}/${O}`,"i"),X=[{regex:a,indices:c,postModify:i},{regex:g,indices:m,postModify:l},{regex:j,indices:{bucket:1,path:2},postModify:l}];for(let oe=0;oe<X.length;oe++){const ue=X[oe],Be=ue.regex.exec(e);if(Be){const D=Be[ue.indices.bucket];let E=Be[ue.indices.path];E||(E=""),n=new zt(D,E),ue.postModify(n);break}}if(n==null)throw mk(e);return n}}class Tk{constructor(e){this.promise_=Promise.reject(e)}getPromise(){return this.promise_}cancel(e=!1){}}/**
 * @license
 * Copyright 2017 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */function Ak(r,e,t){let n=1,s=null,i=null,o=!1,a=0;function c(){return a===2}let l=!1;function B(...O){l||(l=!0,e.apply(null,O))}function d(O){s=setTimeout(()=>{s=null,r(g,c())},O)}function C(){i&&clearTimeout(i)}function g(O,...j){if(l){C();return}if(O){C(),B.call(null,O,...j);return}if(c()||o){C(),B.call(null,O,...j);return}n<64&&(n*=2);let X;a===1?(a=2,X=0):X=(n+Math.random())*1e3,d(X)}let m=!1;function R(O){m||(m=!0,C(),!l&&(s!==null?(O||(a=2),clearTimeout(s),d(0)):O||(a=1)))}return d(0),i=setTimeout(()=>{o=!0,R(!0)},t),R}function Rk(r){r(!1)}/**
 * @license
 * Copyright 2017 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */function bk(r){return r!==void 0}function vk(r){return typeof r=="object"&&!Array.isArray(r)}function Tf(r){return typeof r=="string"||r instanceof String}function fm(r){return Af()&&r instanceof Blob}function Af(){return typeof Blob<"u"}function Cm(r,e,t,n){if(n<e)throw Th(`Invalid value for '${r}'. Expected ${e} or greater.`);if(n>t)throw Th(`Invalid value for '${r}'. Expected ${t} or less.`)}/**
 * @license
 * Copyright 2017 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */function Pl(r,e,t){let n=e;return t==null&&(n=`https://${e}`),`${t}://${n}/v0${r}`}function Ww(r){const e=encodeURIComponent;let t="?";for(const n in r)if(r.hasOwnProperty(n)){const s=e(n)+"="+e(r[n]);t=t+s+"&"}return t=t.slice(0,-1),t}var Ns;(function(r){r[r.NO_ERROR=0]="NO_ERROR",r[r.NETWORK_ERROR=1]="NETWORK_ERROR",r[r.ABORT=2]="ABORT"})(Ns||(Ns={}));/**
 * @license
 * Copyright 2022 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */function Pk(r,e){const t=r>=500&&r<600,s=[408,429].indexOf(r)!==-1,i=e.indexOf(r)!==-1;return t||s||i}/**
 * @license
 * Copyright 2017 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */class Sk{constructor(e,t,n,s,i,o,a,c,l,B,d,C=!0,g=!1){this.url_=e,this.method_=t,this.headers_=n,this.body_=s,this.successCodes_=i,this.additionalRetryCodes_=o,this.callback_=a,this.errorCallback_=c,this.timeout_=l,this.progressCallback_=B,this.connectionFactory_=d,this.retry=C,this.isUsingEmulator=g,this.pendingConnection_=null,this.backoffId_=null,this.canceled_=!1,this.appDelete_=!1,this.promise_=new Promise((m,R)=>{this.resolve_=m,this.reject_=R,this.start_()})}start_(){const e=(n,s)=>{if(s){n(!1,new Fc(!1,null,!0));return}const i=this.connectionFactory_();this.pendingConnection_=i;const o=a=>{const c=a.loaded,l=a.lengthComputable?a.total:-1;this.progressCallback_!==null&&this.progressCallback_(c,l)};this.progressCallback_!==null&&i.addUploadProgressListener(o),i.send(this.url_,this.method_,this.isUsingEmulator,this.body_,this.headers_).then(()=>{this.progressCallback_!==null&&i.removeUploadProgressListener(o),this.pendingConnection_=null;const a=i.getErrorCode()===Ns.NO_ERROR,c=i.getStatus();if(!a||Pk(c,this.additionalRetryCodes_)&&this.retry){const B=i.getErrorCode()===Ns.ABORT;n(!1,new Fc(!1,null,B));return}const l=this.successCodes_.indexOf(c)!==-1;n(!0,new Fc(l,i))})},t=(n,s)=>{const i=this.resolve_,o=this.reject_,a=s.connection;if(s.wasSuccessCode)try{const c=this.callback_(a,a.getResponse());bk(c)?i(c):i()}catch(c){o(c)}else if(a!==null){const c=Df();c.serverResponse=a.getErrorText(),this.errorCallback_?o(this.errorCallback_(a,c)):o(c)}else if(s.canceled){const c=this.appDelete_?zw():gk();o(c)}else{const c=pk();o(c)}};this.canceled_?t(!1,new Fc(!1,null,!0)):this.backoffId_=Ak(e,t,this.timeout_)}getPromise(){return this.promise_}cancel(e){this.canceled_=!0,this.appDelete_=e||!1,this.backoffId_!==null&&Rk(this.backoffId_),this.pendingConnection_!==null&&this.pendingConnection_.abort()}}class Fc{constructor(e,t,n){this.wasSuccessCode=e,this.connection=t,this.canceled=!!n}}function Nk(r,e){e!==null&&e.length>0&&(r.Authorization="Firebase "+e)}function Ok(r,e){r["X-Firebase-Storage-Version"]="webjs/"+(e??"AppManager")}function kk(r,e){e&&(r["X-Firebase-GMPID"]=e)}function xk(r,e){e!==null&&(r["X-Firebase-AppCheck"]=e)}function Fk(r,e,t,n,s,i,o=!0,a=!1){const c=Ww(r.urlParams),l=r.url+c,B=Object.assign({},r.headers);return kk(B,e),Nk(B,t),Ok(B,i),xk(B,n),new Sk(l,r.method,B,r.body,r.successCodes,r.additionalRetryCodes,r.handler,r.errorHandler,r.timeout,r.progressCallback,s,o,a)}/**
 * @license
 * Copyright 2017 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */function Lk(){return typeof BlobBuilder<"u"?BlobBuilder:typeof WebKitBlobBuilder<"u"?WebKitBlobBuilder:void 0}function Vk(...r){const e=Lk();if(e!==void 0){const t=new e;for(let n=0;n<r.length;n++)t.append(r[n]);return t.getBlob()}else{if(Af())return new Blob(r);throw new qe(je.UNSUPPORTED_ENVIRONMENT,"This browser doesn't seem to support creating Blobs")}}function Mk(r,e,t){return r.webkitSlice?r.webkitSlice(e,t):r.mozSlice?r.mozSlice(e,t):r.slice?r.slice(e,t):null}/**
 * @license
 * Copyright 2021 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */function Uk(r){if(typeof atob>"u")throw yk("base-64");return atob(r)}/**
 * @license
 * Copyright 2017 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */const pn={RAW:"raw",BASE64:"base64",BASE64URL:"base64url",DATA_URL:"data_url"};class bB{constructor(e,t){this.data=e,this.contentType=t||null}}function $w(r,e){switch(r){case pn.RAW:return new bB(Qw(e));case pn.BASE64:case pn.BASE64URL:return new bB(Yw(r,e));case pn.DATA_URL:return new bB(Hk(e),jk(e))}throw Df()}function Qw(r){const e=[];for(let t=0;t<r.length;t++){let n=r.charCodeAt(t);if(n<=127)e.push(n);else if(n<=2047)e.push(192|n>>6,128|n&63);else if((n&64512)===55296)if(!(t<r.length-1&&(r.charCodeAt(t+1)&64512)===56320))e.push(239,191,189);else{const i=n,o=r.charCodeAt(++t);n=65536|(i&1023)<<10|o&1023,e.push(240|n>>18,128|n>>12&63,128|n>>6&63,128|n&63)}else(n&64512)===56320?e.push(239,191,189):e.push(224|n>>12,128|n>>6&63,128|n&63)}return new Uint8Array(e)}function Gk(r){let e;try{e=decodeURIComponent(r)}catch{throw ta(pn.DATA_URL,"Malformed data URL.")}return Qw(e)}function Yw(r,e){switch(r){case pn.BASE64:{const s=e.indexOf("-")!==-1,i=e.indexOf("_")!==-1;if(s||i)throw ta(r,"Invalid character '"+(s?"-":"_")+"' found: is it base64url encoded?");break}case pn.BASE64URL:{const s=e.indexOf("+")!==-1,i=e.indexOf("/")!==-1;if(s||i)throw ta(r,"Invalid character '"+(s?"+":"/")+"' found: is it base64 encoded?");e=e.replace(/-/g,"+").replace(/_/g,"/");break}}let t;try{t=Uk(e)}catch(s){throw s.message.includes("polyfill")?s:ta(r,"Invalid character found")}const n=new Uint8Array(t.length);for(let s=0;s<t.length;s++)n[s]=t.charCodeAt(s);return n}class Xw{constructor(e){this.base64=!1,this.contentType=null;const t=e.match(/^data:([^,]+)?,/);if(t===null)throw ta(pn.DATA_URL,"Must be formatted 'data:[<mediatype>][;base64],<data>");const n=t[1]||null;n!=null&&(this.base64=qk(n,";base64"),this.contentType=this.base64?n.substring(0,n.length-7):n),this.rest=e.substring(e.indexOf(",")+1)}}function Hk(r){const e=new Xw(r);return e.base64?Yw(pn.BASE64,e.rest):Gk(e.rest)}function jk(r){return new Xw(r).contentType}function qk(r,e){return r.length>=e.length?r.substring(r.length-e.length)===e:!1}/**
 * @license
 * Copyright 2017 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */class yr{constructor(e,t){let n=0,s="";fm(e)?(this.data_=e,n=e.size,s=e.type):e instanceof ArrayBuffer?(t?this.data_=new Uint8Array(e):(this.data_=new Uint8Array(e.byteLength),this.data_.set(new Uint8Array(e))),n=this.data_.length):e instanceof Uint8Array&&(t?this.data_=e:(this.data_=new Uint8Array(e.length),this.data_.set(e)),n=e.length),this.size_=n,this.type_=s}size(){return this.size_}type(){return this.type_}slice(e,t){if(fm(this.data_)){const n=this.data_,s=Mk(n,e,t);return s===null?null:new yr(s)}else{const n=new Uint8Array(this.data_.buffer,e,t-e);return new yr(n,!0)}}static getBlob(...e){if(Af()){const t=e.map(n=>n instanceof yr?n.data_:n);return new yr(Vk.apply(null,t))}else{const t=e.map(o=>Tf(o)?$w(pn.RAW,o).data:o.data_);let n=0;t.forEach(o=>{n+=o.byteLength});const s=new Uint8Array(n);let i=0;return t.forEach(o=>{for(let a=0;a<o.length;a++)s[i++]=o[a]}),new yr(s,!0)}}uploadData(){return this.data_}}/**
 * @license
 * Copyright 2017 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */function Zw(r){let e;try{e=JSON.parse(r)}catch{return null}return vk(e)?e:null}/**
 * @license
 * Copyright 2017 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */function Kk(r){if(r.length===0)return null;const e=r.lastIndexOf("/");return e===-1?"":r.slice(0,e)}function Jk(r,e){const t=e.split("/").filter(n=>n.length>0).join("/");return r.length===0?t:r+"/"+t}function ey(r){const e=r.lastIndexOf("/",r.length-2);return e===-1?r:r.slice(e+1)}/**
 * @license
 * Copyright 2017 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */function zk(r,e){return e}class St{constructor(e,t,n,s){this.server=e,this.local=t||e,this.writable=!!n,this.xform=s||zk}}let Lc=null;function Wk(r){return!Tf(r)||r.length<2?r:ey(r)}function ty(){if(Lc)return Lc;const r=[];r.push(new St("bucket")),r.push(new St("generation")),r.push(new St("metageneration")),r.push(new St("name","fullPath",!0));function e(i,o){return Wk(o)}const t=new St("name");t.xform=e,r.push(t);function n(i,o){return o!==void 0?Number(o):o}const s=new St("size");return s.xform=n,r.push(s),r.push(new St("timeCreated")),r.push(new St("updated")),r.push(new St("md5Hash",null,!0)),r.push(new St("cacheControl",null,!0)),r.push(new St("contentDisposition",null,!0)),r.push(new St("contentEncoding",null,!0)),r.push(new St("contentLanguage",null,!0)),r.push(new St("contentType",null,!0)),r.push(new St("metadata","customMetadata",!0)),Lc=r,Lc}function $k(r,e){function t(){const n=r.bucket,s=r.fullPath,i=new zt(n,s);return e._makeStorageReference(i)}Object.defineProperty(r,"ref",{get:t})}function Qk(r,e,t){const n={};n.type="file";const s=t.length;for(let i=0;i<s;i++){const o=t[i];n[o.local]=o.xform(n,e[o.server])}return $k(n,r),n}function ny(r,e,t){const n=Zw(e);return n===null?null:Qk(r,n,t)}function Yk(r,e,t,n){const s=Zw(e);if(s===null||!Tf(s.downloadTokens))return null;const i=s.downloadTokens;if(i.length===0)return null;const o=encodeURIComponent;return i.split(",").map(l=>{const B=r.bucket,d=r.fullPath,C="/b/"+o(B)+"/o/"+o(d),g=Pl(C,t,n),m=Ww({alt:"media",token:l});return g+m})[0]}function Xk(r,e){const t={},n=e.length;for(let s=0;s<n;s++){const i=e[s];i.writable&&(t[i.server]=r[i.local])}return JSON.stringify(t)}class Rf{constructor(e,t,n,s){this.url=e,this.method=t,this.handler=n,this.timeout=s,this.urlParams={},this.headers={},this.body=null,this.errorHandler=null,this.progressCallback=null,this.successCodes=[200],this.additionalRetryCodes=[]}}/**
 * @license
 * Copyright 2017 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */function ry(r){if(!r)throw Df()}function Zk(r,e){function t(n,s){const i=ny(r,s,e);return ry(i!==null),i}return t}function ex(r,e){function t(n,s){const i=ny(r,s,e);return ry(i!==null),Yk(i,s,r.host,r._protocol)}return t}function sy(r){function e(t,n){let s;return t.getStatus()===401?t.getErrorText().includes("Firebase App Check token is invalid")?s=fk():s=dk():t.getStatus()===402?s=hk(r.bucket):t.getStatus()===403?s=Ck(r.path):s=n,s.status=t.getStatus(),s.serverResponse=n.serverResponse,s}return e}function iy(r){const e=sy(r);function t(n,s){let i=e(n,s);return n.getStatus()===404&&(i=Bk(r.path)),i.serverResponse=s.serverResponse,i}return t}function tx(r,e,t){const n=e.fullServerUrl(),s=Pl(n,r.host,r._protocol),i="GET",o=r.maxOperationRetryTime,a=new Rf(s,i,ex(r,t),o);return a.errorHandler=iy(e),a}function nx(r,e){const t=e.fullServerUrl(),n=Pl(t,r.host,r._protocol),s="DELETE",i=r.maxOperationRetryTime;function o(c,l){}const a=new Rf(n,s,o,i);return a.successCodes=[200,204],a.errorHandler=iy(e),a}function rx(r,e){return r&&r.contentType||e&&e.type()||"application/octet-stream"}function sx(r,e,t){const n=Object.assign({},t);return n.fullPath=r.path,n.size=e.size(),n.contentType||(n.contentType=rx(null,e)),n}function ix(r,e,t,n,s){const i=e.bucketOnlyServerUrl(),o={"X-Goog-Upload-Protocol":"multipart"};function a(){let X="";for(let oe=0;oe<2;oe++)X=X+Math.random().toString().slice(2);return X}const c=a();o["Content-Type"]="multipart/related; boundary="+c;const l=sx(e,n,s),B=Xk(l,t),d="--"+c+`\r
Content-Type: application/json; charset=utf-8\r
\r
`+B+`\r
--`+c+`\r
Content-Type: `+l.contentType+`\r
\r
`,C=`\r
--`+c+"--",g=yr.getBlob(d,n,C);if(g===null)throw Ik();const m={name:l.fullPath},R=Pl(i,r.host,r._protocol),O="POST",j=r.maxUploadRetryTime,q=new Rf(R,O,Zk(r,t),j);return q.urlParams=m,q.headers=o,q.body=g.uploadData(),q.errorHandler=sy(e),q}/**
 * @license
 * Copyright 2017 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */class ox{constructor(){this.sent_=!1,this.xhr_=new XMLHttpRequest,this.initXhr(),this.errorCode_=Ns.NO_ERROR,this.sendPromise_=new Promise(e=>{this.xhr_.addEventListener("abort",()=>{this.errorCode_=Ns.ABORT,e()}),this.xhr_.addEventListener("error",()=>{this.errorCode_=Ns.NETWORK_ERROR,e()}),this.xhr_.addEventListener("load",()=>{e()})})}send(e,t,n,s,i){if(this.sent_)throw Po("cannot .send() more than once");if(zr(e)&&n&&(this.xhr_.withCredentials=!0),this.sent_=!0,this.xhr_.open(t,e,!0),i!==void 0)for(const o in i)i.hasOwnProperty(o)&&this.xhr_.setRequestHeader(o,i[o].toString());return s!==void 0?this.xhr_.send(s):this.xhr_.send(),this.sendPromise_}getErrorCode(){if(!this.sent_)throw Po("cannot .getErrorCode() before sending");return this.errorCode_}getStatus(){if(!this.sent_)throw Po("cannot .getStatus() before sending");try{return this.xhr_.status}catch{return-1}}getResponse(){if(!this.sent_)throw Po("cannot .getResponse() before sending");return this.xhr_.response}getErrorText(){if(!this.sent_)throw Po("cannot .getErrorText() before sending");return this.xhr_.statusText}abort(){this.xhr_.abort()}getResponseHeader(e){return this.xhr_.getResponseHeader(e)}addUploadProgressListener(e){this.xhr_.upload!=null&&this.xhr_.upload.addEventListener("progress",e)}removeUploadProgressListener(e){this.xhr_.upload!=null&&this.xhr_.upload.removeEventListener("progress",e)}}class ax extends ox{initXhr(){this.xhr_.responseType="text"}}function bf(){return new ax}/**
 * @license
 * Copyright 2019 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */class js{constructor(e,t){this._service=e,t instanceof zt?this._location=t:this._location=zt.makeFromUrl(t,e.host)}toString(){return"gs://"+this._location.bucket+"/"+this._location.path}_newRef(e,t){return new js(e,t)}get root(){const e=new zt(this._location.bucket,"");return this._newRef(this._service,e)}get bucket(){return this._location.bucket}get fullPath(){return this._location.path}get name(){return ey(this._location.path)}get storage(){return this._service}get parent(){const e=Kk(this._location.path);if(e===null)return null;const t=new zt(this._location.bucket,e);return new js(this._service,t)}_throwIfRoot(e){if(this._location.path==="")throw Dk(e)}}function cx(r,e,t){r._throwIfRoot("uploadBytes");const n=ix(r.storage,r._location,ty(),new yr(e,!0),t);return r.storage.makeRequestWithTokens(n,bf).then(s=>({metadata:s,ref:r}))}function ux(r,e,t=pn.RAW,n){r._throwIfRoot("uploadString");const s=$w(t,e),i={...n};return i.contentType==null&&s.contentType!=null&&(i.contentType=s.contentType),cx(r,s.data,i)}function lx(r){r._throwIfRoot("getDownloadURL");const e=tx(r.storage,r._location,ty());return r.storage.makeRequestWithTokens(e,bf).then(t=>{if(t===null)throw wk();return t})}function Bx(r){r._throwIfRoot("deleteObject");const e=nx(r.storage,r._location);return r.storage.makeRequestWithTokens(e,bf)}function hx(r,e){const t=Jk(r._location.path,e),n=new zt(r._location.bucket,t);return new js(r.storage,n)}/**
 * @license
 * Copyright 2017 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */function dx(r){return/^[A-Za-z]+:\/\//.test(r)}function fx(r,e){return new js(r,e)}function oy(r,e){if(r instanceof vf){const t=r;if(t._bucket==null)throw _k();const n=new js(t,t._bucket);return e!=null?oy(n,e):n}else return e!==void 0?hx(r,e):r}function Cx(r,e){if(e&&dx(e)){if(r instanceof vf)return fx(r,e);throw Th("To use ref(service, url), the first argument must be a Storage instance.")}else return oy(r,e)}function pm(r,e){const t=e==null?void 0:e[Jw];return t==null?null:zt.makeFromBucketSpec(t,r)}function px(r,e,t,n={}){r.host=`${e}:${t}`;const s=zr(e);s&&Lu(`https://${r.host}/b`).catch(()=>{}),r._isUsingEmulator=!0,r._protocol=s?"https":"http";const{mockUserToken:i}=n;i&&(r._overrideAuthToken=typeof i=="string"?i:vm(i,r.app.options.projectId))}class vf{constructor(e,t,n,s,i,o=!1){this.app=e,this._authProvider=t,this._appCheckProvider=n,this._url=s,this._firebaseVersion=i,this._isUsingEmulator=o,this._bucket=null,this._host=Kw,this._protocol="https",this._appId=null,this._deleted=!1,this._maxOperationRetryTime=uk,this._maxUploadRetryTime=lk,this._requests=new Set,s!=null?this._bucket=zt.makeFromBucketSpec(s,this._host):this._bucket=pm(this._host,this.app.options)}get host(){return this._host}set host(e){this._host=e,this._url!=null?this._bucket=zt.makeFromBucketSpec(this._url,e):this._bucket=pm(e,this.app.options)}get maxUploadRetryTime(){return this._maxUploadRetryTime}set maxUploadRetryTime(e){Cm("time",0,Number.POSITIVE_INFINITY,e),this._maxUploadRetryTime=e}get maxOperationRetryTime(){return this._maxOperationRetryTime}set maxOperationRetryTime(e){Cm("time",0,Number.POSITIVE_INFINITY,e),this._maxOperationRetryTime=e}async _getAuthToken(){if(this._overrideAuthToken)return this._overrideAuthToken;const e=this._authProvider.getImmediate({optional:!0});if(e){const t=await e.getToken();if(t!==null)return t.accessToken}return null}async _getAppCheckToken(){if(Xe(this.app)&&this.app.settings.appCheckToken)return this.app.settings.appCheckToken;const e=this._appCheckProvider.getImmediate({optional:!0});return e?(await e.getToken()).token:null}_delete(){return this._deleted||(this._deleted=!0,this._requests.forEach(e=>e.cancel()),this._requests.clear()),Promise.resolve()}_makeStorageReference(e){return new js(this,e)}_makeRequest(e,t,n,s,i=!0){if(this._deleted)return new Tk(zw());{const o=Fk(e,this._appId,n,s,t,this._firebaseVersion,i,this._isUsingEmulator);return this._requests.add(o),o.getPromise().then(()=>this._requests.delete(o),()=>this._requests.delete(o)),o}}async makeRequestWithTokens(e,t){const[n,s]=await Promise.all([this._getAuthToken(),this._getAppCheckToken()]);return this._makeRequest(e,t,n,s).getPromise()}}const gm="@firebase/storage",mm="0.14.6";/**
 * @license
 * Copyright 2020 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */const ay="storage";function lF(r,e,t,n){return r=he(r),ux(r,e,t,n)}function BF(r){return r=he(r),lx(r)}function hF(r){return r=he(r),Bx(r)}function dF(r,e){return r=he(r),Cx(r,e)}function fF(r=ks(),e){r=he(r);const n=Wr(r,ay).getImmediate({identifier:e}),s=Am("storage");return s&&gx(n,...s),n}function gx(r,e,t,n={}){px(r,e,t,n)}/**
 * @license
 * Copyright 2020 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */function mx(r,{instanceIdentifier:e}){const t=r.getProvider("app").getImmediate(),n=r.getProvider("auth-internal"),s=r.getProvider("app-check-internal");return new vf(t,n,s,e,qs)}function Ex(){Xn(new Nn(ay,mx,"PUBLIC").setMultipleInstances(!0)),gn(gm,mm,""),gn(gm,mm,"esm2020")}Ex();/*! Capacitor: https://capacitorjs.com/ - MIT License */var qi;(function(r){r.Unimplemented="UNIMPLEMENTED",r.Unavailable="UNAVAILABLE"})(qi||(qi={}));class vB extends Error{constructor(e,t,n){super(e),this.message=e,this.code=t,this.data=n}}const _x=r=>{var e,t;return r!=null&&r.androidBridge?"android":!((t=(e=r==null?void 0:r.webkit)===null||e===void 0?void 0:e.messageHandlers)===null||t===void 0)&&t.bridge?"ios":"web"},Ix=r=>{const e=r.CapacitorCustomPlatform||null,t=r.Capacitor||{},n=t.Plugins=t.Plugins||{},s=()=>e!==null?e.name:_x(r),i=()=>s()!=="web",o=d=>{const C=l.get(d);return!!(C!=null&&C.platforms.has(s())||a(d))},a=d=>{var C;return(C=t.PluginHeaders)===null||C===void 0?void 0:C.find(g=>g.name===d)},c=d=>r.console.error(d),l=new Map,B=(d,C={})=>{const g=l.get(d);if(g)return console.warn(`Capacitor plugin "${d}" already registered. Cannot register plugins twice.`),g.proxy;const m=s(),R=a(d);let O;const j=async()=>(!O&&m in C?O=typeof C[m]=="function"?O=await C[m]():O=C[m]:e!==null&&!O&&"web"in C&&(O=typeof C.web=="function"?O=await C.web():O=C.web),O),q=(E,y)=>{var v,A;if(R){const S=R==null?void 0:R.methods.find(w=>y===w.name);if(S)return S.rtype==="promise"?w=>t.nativePromise(d,y.toString(),w):(w,et)=>t.nativeCallback(d,y.toString(),w,et);if(E)return(v=E[y])===null||v===void 0?void 0:v.bind(E)}else{if(E)return(A=E[y])===null||A===void 0?void 0:A.bind(E);throw new vB(`"${d}" plugin is not implemented on ${m}`,qi.Unimplemented)}},X=E=>{let y;const v=(...A)=>{const S=j().then(w=>{const et=q(w,E);if(et){const Yt=et(...A);return y=Yt==null?void 0:Yt.remove,Yt}else throw new vB(`"${d}.${E}()" is not implemented on ${m}`,qi.Unimplemented)});return E==="addListener"&&(S.remove=async()=>y()),S};return v.toString=()=>`${E.toString()}() { [capacitor code] }`,Object.defineProperty(v,"name",{value:E,writable:!1,configurable:!1}),v},oe=X("addListener"),ue=X("removeListener"),Be=(E,y)=>{const v=oe({eventName:E},y).then(w=>w),A=async()=>{const w=await v;await ue({eventName:E,callbackId:w})},S=new Promise(w=>v.then(()=>w({remove:A})));return S.remove=async()=>{console.warn("Using addListener() without 'await' is deprecated."),await A()},S},D=new Proxy({},{get(E,y){switch(y){case"$$typeof":return;case"toJSON":return()=>({});case"addListener":return R?Be:oe;case"removeListener":return ue;default:return X(y)}}});return n[d]=D,l.set(d,{name:d,proxy:D,platforms:new Set([...Object.keys(C),...R?[m]:[]])}),D};return t.convertFileSrc||(t.convertFileSrc=d=>d),t.getPlatform=s,t.handleError=c,t.isNativePlatform=i,t.isPluginAvailable=o,t.registerPlugin=B,t.Exception=vB,t.DEBUG=!!t.DEBUG,t.isLoggingEnabled=!!t.isLoggingEnabled,t},wx=r=>r.Capacitor=Ix(r),Ah=wx(typeof globalThis<"u"?globalThis:typeof self<"u"?self:typeof window<"u"?window:typeof global<"u"?global:{}),Xa=Ah.registerPlugin;class Za{constructor(){this.listeners={},this.retainedEventArguments={},this.windowListeners={}}addListener(e,t){let n=!1;this.listeners[e]||(this.listeners[e]=[],n=!0),this.listeners[e].push(t);const i=this.windowListeners[e];i&&!i.registered&&this.addWindowListener(i),n&&this.sendRetainedArgumentsForEvent(e);const o=async()=>this.removeListener(e,t);return Promise.resolve({remove:o})}async removeAllListeners(){this.listeners={};for(const e in this.windowListeners)this.removeWindowListener(this.windowListeners[e]);this.windowListeners={}}notifyListeners(e,t,n){const s=this.listeners[e];if(!s){if(n){let i=this.retainedEventArguments[e];i||(i=[]),i.push(t),this.retainedEventArguments[e]=i}return}s.forEach(i=>i(t))}hasListeners(e){var t;return!!(!((t=this.listeners[e])===null||t===void 0)&&t.length)}registerWindowListener(e,t){this.windowListeners[t]={registered:!1,windowEventName:e,pluginEventName:t,handler:n=>{this.notifyListeners(t,n)}}}unimplemented(e="not implemented"){return new Ah.Exception(e,qi.Unimplemented)}unavailable(e="not available"){return new Ah.Exception(e,qi.Unavailable)}async removeListener(e,t){const n=this.listeners[e];if(!n)return;const s=n.indexOf(t);s!==-1&&this.listeners[e].splice(s,1),this.listeners[e].length||this.removeWindowListener(this.windowListeners[e])}addWindowListener(e){window.addEventListener(e.windowEventName,e.handler),e.registered=!0}removeWindowListener(e){e&&(window.removeEventListener(e.windowEventName,e.handler),e.registered=!1)}sendRetainedArgumentsForEvent(e){const t=this.retainedEventArguments[e];t&&(delete this.retainedEventArguments[e],t.forEach(n=>{this.notifyListeners(e,n)}))}}const Em=r=>encodeURIComponent(r).replace(/%(2[346B]|5E|60|7C)/g,decodeURIComponent).replace(/[()]/g,escape),_m=r=>r.replace(/(%[\dA-F]{2})+/gi,decodeURIComponent);class yx extends Za{async getCookies(){const e=document.cookie,t={};return e.split(";").forEach(n=>{if(n.length<=0)return;let[s,i]=n.replace(/=/,"CAP_COOKIE").split("CAP_COOKIE");s=_m(s).trim(),i=_m(i).trim(),t[s]=i}),t}async setCookie(e){try{const t=Em(e.key),n=Em(e.value),s=e.expires?`; expires=${e.expires.replace("expires=","")}`:"",i=(e.path||"/").replace("path=",""),o=e.url!=null&&e.url.length>0?`domain=${e.url}`:"";document.cookie=`${t}=${n||""}${s}; path=${i}; ${o};`}catch(t){return Promise.reject(t)}}async deleteCookie(e){try{document.cookie=`${e.key}=; Max-Age=0`}catch(t){return Promise.reject(t)}}async clearCookies(){try{const e=document.cookie.split(";")||[];for(const t of e)document.cookie=t.replace(/^ +/,"").replace(/=.*/,`=;expires=${new Date().toUTCString()};path=/`)}catch(e){return Promise.reject(e)}}async clearAllCookies(){try{await this.clearCookies()}catch(e){return Promise.reject(e)}}}Xa("CapacitorCookies",{web:()=>new yx});const Dx=async r=>new Promise((e,t)=>{const n=new FileReader;n.onload=()=>{const s=n.result;e(s.indexOf(",")>=0?s.split(",")[1]:s)},n.onerror=s=>t(s),n.readAsDataURL(r)}),Tx=(r={})=>{const e=Object.keys(r);return Object.keys(r).map(s=>s.toLocaleLowerCase()).reduce((s,i,o)=>(s[i]=r[e[o]],s),{})},Ax=(r,e=!0)=>r?Object.entries(r).reduce((n,s)=>{const[i,o]=s;let a,c;return Array.isArray(o)?(c="",o.forEach(l=>{a=e?encodeURIComponent(l):l,c+=`${i}=${a}&`}),c.slice(0,-1)):(a=e?encodeURIComponent(o):o,c=`${i}=${a}`),`${n}&${c}`},"").substr(1):null,Rx=(r,e={})=>{const t=Object.assign({method:r.method||"GET",headers:r.headers},e),s=Tx(r.headers)["content-type"]||"";if(typeof r.data=="string")t.body=r.data;else if(s.includes("application/x-www-form-urlencoded")){const i=new URLSearchParams;for(const[o,a]of Object.entries(r.data||{}))i.set(o,a);t.body=i.toString()}else if(s.includes("multipart/form-data")||r.data instanceof FormData){const i=new FormData;if(r.data instanceof FormData)r.data.forEach((a,c)=>{i.append(c,a)});else for(const a of Object.keys(r.data))i.append(a,r.data[a]);t.body=i;const o=new Headers(t.headers);o.delete("content-type"),t.headers=o}else(s.includes("application/json")||typeof r.data=="object")&&(t.body=JSON.stringify(r.data));return t};class bx extends Za{async request(e){const t=Rx(e,e.webFetchExtra),n=Ax(e.params,e.shouldEncodeUrlParams),s=n?`${e.url}?${n}`:e.url,i=await fetch(s,t),o=i.headers.get("content-type")||"";let{responseType:a="text"}=i.ok?e:{};o.includes("application/json")&&(a="json");let c,l;switch(a){case"arraybuffer":case"blob":l=await i.blob(),c=await Dx(l);break;case"json":c=await i.json();break;case"document":case"text":default:c=await i.text()}const B={};return i.headers.forEach((d,C)=>{B[C]=d}),{data:c,headers:B,status:i.status,url:i.url}}async get(e){return this.request(Object.assign(Object.assign({},e),{method:"GET"}))}async post(e){return this.request(Object.assign(Object.assign({},e),{method:"POST"}))}async put(e){return this.request(Object.assign(Object.assign({},e),{method:"PUT"}))}async patch(e){return this.request(Object.assign(Object.assign({},e),{method:"PATCH"}))}async delete(e){return this.request(Object.assign(Object.assign({},e),{method:"DELETE"}))}}Xa("CapacitorHttp",{web:()=>new bx});var Im;(function(r){r.Dark="DARK",r.Light="LIGHT",r.Default="DEFAULT"})(Im||(Im={}));var wm;(function(r){r.StatusBar="StatusBar",r.NavigationBar="NavigationBar"})(wm||(wm={}));class vx extends Za{async setStyle(){this.unavailable("not available for web")}async setAnimation(){this.unavailable("not available for web")}async show(){this.unavailable("not available for web")}async hide(){this.unavailable("not available for web")}}Xa("SystemBars",{web:()=>new vx});const Px=Xa("FirebaseAppCheck",{web:()=>Gh(()=>Promise.resolve().then(()=>Nx),void 0).then(r=>new r.FirebaseAppCheckWeb)}),CF=Object.freeze(Object.defineProperty({__proto__:null,FirebaseAppCheck:Px},Symbol.toStringTag,{value:"Module"}));var Is;(function(r){r.IndexedDbLocal="INDEXED_DB_LOCAL",r.InMemory="IN_MEMORY",r.BrowserLocal="BROWSER_LOCAL",r.BrowserSession="BROWSER_SESSION"})(Is||(Is={}));var Mn;(function(r){r.APPLE="apple.com",r.FACEBOOK="facebook.com",r.GAME_CENTER="gc.apple.com",r.GITHUB="github.com",r.GOOGLE="google.com",r.MICROSOFT="microsoft.com",r.PLAY_GAMES="playgames.google.com",r.TWITTER="twitter.com",r.YAHOO="yahoo.com",r.PASSWORD="password",r.PHONE="phone"})(Mn||(Mn={}));const Sx=Xa("FirebaseAuthentication",{web:()=>Gh(()=>Promise.resolve().then(()=>Ox),void 0).then(r=>new r.FirebaseAuthenticationWeb)}),pF=Object.freeze(Object.defineProperty({__proto__:null,FirebaseAuthentication:Sx,get Persistence(){return Is},get ProviderId(){return Mn}},Symbol.toStringTag,{value:"Module"}));class Wn extends Za{get appCheckInstance(){return this._appCheckInstance}set appCheckInstance(e){this._appCheckInstance=e,e?this.registerOnTokenChangedListener():this.unregisterOnTokenChangedListener()}async getToken(e){if(!this.appCheckInstance)throw new Error(Wn.errorNotInitialized);return{token:(await jw(this.appCheckInstance,e==null?void 0:e.forceRefresh)).token}}async initialize(e){e!=null&&e.debugToken?self.FIREBASE_APPCHECK_DEBUG_TOKEN=e.debugToken:e!=null&&e.debug&&(self.FIREBASE_APPCHECK_DEBUG_TOKEN=!0);let t=e==null?void 0:e.provider;if(!t){if(!(e!=null&&e.siteKey))throw new Error(Wn.errorSiteKeyMissing);const{ReCaptchaV3Provider:s}=await Gh(async()=>{const{ReCaptchaV3Provider:i}=await Promise.resolve().then(()=>ck);return{ReCaptchaV3Provider:i}},void 0);t=new s(e==null?void 0:e.siteKey)}const n=ks();this.appCheckInstance=Gw(n,{provider:t,isTokenAutoRefreshEnabled:e==null?void 0:e.isTokenAutoRefreshEnabled})}async setTokenAutoRefreshEnabled(e){if(!this.appCheckInstance)throw new Error(Wn.errorNotInitialized);Hw(this.appCheckInstance,e.enabled)}registerOnTokenChangedListener(){this.appCheckInstance&&(this.onTokenChangedListenerUnsubscribe=qw(this.appCheckInstance,e=>this.handleTokenChanged(e.token)))}unregisterOnTokenChangedListener(){this.onTokenChangedListenerUnsubscribe&&this.onTokenChangedListenerUnsubscribe()}handleTokenChanged(e){const t={token:e};this.notifyListeners(Wn.tokenChangedEvent,t)}}Wn.tokenChangedEvent="tokenChanged";Wn.errorNotInitialized="AppCheck has not been initialized.";Wn.errorSiteKeyMissing="siteKey must be provided.";const Nx=Object.freeze(Object.defineProperty({__proto__:null,FirebaseAppCheckWeb:Wn},Symbol.toStringTag,{value:"Module"}));class ge extends Za{constructor(){super(),this.lastConfirmationResult=new Map;const e=In();e.onAuthStateChanged(t=>this.handleAuthStateChange(t)),e.onIdTokenChanged(t=>void this.handleIdTokenChange(t))}async applyActionCode(e){const t=await this.getAuthInstance(e==null?void 0:e.appName);return x0(t,e.oobCode)}async createUserWithEmailAndPassword(e){const t=await this.getAuthInstance(e==null?void 0:e.appName),n=await F0(t,e.email,e.password);return this.createSignInResult(n,null)}async confirmPasswordReset(e){const t=await this.getAuthInstance(e==null?void 0:e.appName);return k0(t,e.oobCode,e.newPassword)}async confirmVerificationCode(e){const{verificationCode:t,verificationId:n}=e;if(!n)throw new Error(ge.ERROR_VERIFICATION_ID_MISSING);if(!t)throw new Error(ge.ERROR_VERIFICATION_CODE_MISSING);const s=this.lastConfirmationResult.get(n);if(!s){const o=As.credential(n,t),a=await Ju(In(),o);return this.createSignInResult(a,null)}const i=await s.confirm(t);return this.createSignInResult(i,null)}async deleteUser(e){const n=(await this.getAuthInstance(e==null?void 0:e.appName)).currentUser;if(!n)throw new Error(ge.ERROR_NO_USER_SIGNED_IN);return sA(n)}async fetchSignInMethodsForEmail(e){const t=await this.getAuthInstance(e==null?void 0:e.appName);return{signInMethods:await H0(t,e.email)}}async getPendingAuthResult(){throw this.unimplemented("Not implemented on web.")}async getCurrentUser(e){const t=await this.getAuthInstance(e==null?void 0:e.appName);return{user:this.createUserResult(t.currentUser)}}async getIdToken(e){const t=await this.getAuthInstance(e==null?void 0:e.appName);if(!t.currentUser)throw new Error(ge.ERROR_NO_USER_SIGNED_IN);return{token:await t.currentUser.getIdToken(e==null?void 0:e.forceRefresh)||""}}async getIdTokenResult(e){const t=await this.getAuthInstance(e==null?void 0:e.appName);if(!t.currentUser)throw new Error(ge.ERROR_NO_USER_SIGNED_IN);const n=await t.currentUser.getIdTokenResult(e==null?void 0:e.forceRefresh);return Object.assign(Object.assign({},n),{authTime:Date.parse(n.authTime),expirationTime:Date.parse(n.expirationTime),issuedAtTime:Date.parse(n.issuedAtTime)})}async getRedirectResult(){const e=In(),t=await UA(e),n=t?Ke.credentialFromResult(t):null;return this.createSignInResult(t,n)}async getTenantId(e){return{tenantId:(await this.getAuthInstance(e==null?void 0:e.appName)).tenantId}}async isSignInWithEmailLink(e){const t=In();return{isSignInWithEmailLink:M0(t,e.emailLink)}}async linkWithApple(e){const t=new Ke(Mn.APPLE);this.applySignInOptions(e||{},t);const n=await this.linkCurrentUserWithPopupOrRedirect(t,e==null?void 0:e.mode),s=Ke.credentialFromResult(n);return this.createSignInResult(n,s)}async linkWithEmailAndPassword(e){const t=er.credential(e.email,e.password),n=await this.getAuthInstance(e==null?void 0:e.appName),s=await this.linkCurrentUserWithCredential(n,t);return this.createSignInResult(s,t)}async linkWithEmailLink(e){const t=er.credentialWithLink(e.email,e.emailLink),n=await this.getAuthInstance(e==null?void 0:e.appName),s=await this.linkCurrentUserWithCredential(n,t);return this.createSignInResult(s,t)}async linkWithFacebook(e){const t=new en;this.applySignInOptions(e||{},t);const n=await this.linkCurrentUserWithPopupOrRedirect(t,e==null?void 0:e.mode),s=en.credentialFromResult(n);return this.createSignInResult(n,s)}async linkWithGameCenter(){throw this.unimplemented("Not implemented on web.")}async linkWithGithub(e){const t=new nn;this.applySignInOptions(e||{},t);const n=await this.linkCurrentUserWithPopupOrRedirect(t,e==null?void 0:e.mode),s=nn.credentialFromResult(n);return this.createSignInResult(n,s)}async linkWithGoogle(e){const t=new tn;this.applySignInOptions(e||{},t);const n=await this.linkCurrentUserWithPopupOrRedirect(t,e==null?void 0:e.mode),s=tn.credentialFromResult(n);return this.createSignInResult(n,s)}async linkWithMicrosoft(e){const t=new Ke(Mn.MICROSOFT);this.applySignInOptions(e||{},t);const n=await this.linkCurrentUserWithPopupOrRedirect(t,e==null?void 0:e.mode),s=Ke.credentialFromResult(n);return this.createSignInResult(n,s)}async linkWithOpenIdConnect(e){const t=new Ke(e.providerId);this.applySignInOptions(e,t);const n=await this.linkCurrentUserWithPopupOrRedirect(t,e.mode),s=Ke.credentialFromResult(n);return this.createSignInResult(n,s)}async linkWithPhoneNumber(e){const n=In().currentUser;if(!n)throw new Error(ge.ERROR_NO_USER_SIGNED_IN);if(!e.phoneNumber)throw new Error(ge.ERROR_PHONE_NUMBER_MISSING);if(!e.recaptchaVerifier||!(e.recaptchaVerifier instanceof rp))throw new Error(ge.ERROR_RECAPTCHA_VERIFIER_MISSING);try{const s=await TA(n,e.phoneNumber,e.recaptchaVerifier),{verificationId:i}=s;this.lastConfirmationResult.set(i,s);const o={verificationId:i};this.notifyListeners(ge.PHONE_CODE_SENT_EVENT,o)}catch(s){const i={message:this.getErrorMessage(s),code:this.getErrorCode(s)};this.notifyListeners(ge.PHONE_VERIFICATION_FAILED_EVENT,i)}}async linkWithPlayGames(){throw this.unimplemented("Not implemented on web.")}async linkWithTwitter(e){const t=new rn;this.applySignInOptions(e||{},t);const n=await this.linkCurrentUserWithPopupOrRedirect(t,e==null?void 0:e.mode),s=rn.credentialFromResult(n);return this.createSignInResult(n,s)}async linkWithYahoo(e){const t=new Ke(Mn.YAHOO);this.applySignInOptions(e||{},t);const n=await this.linkCurrentUserWithPopupOrRedirect(t,e==null?void 0:e.mode),s=Ke.credentialFromResult(n);return this.createSignInResult(n,s)}async reload(e){const n=(await this.getAuthInstance(e==null?void 0:e.appName)).currentUser;if(!n)throw new Error(ge.ERROR_NO_USER_SIGNED_IN);return zm(n)}async revokeAccessToken(e){const t=await this.getAuthInstance(e==null?void 0:e.appName);return rA(t,e.token)}async sendEmailVerification(e){const n=(await this.getAuthInstance(e==null?void 0:e.appName)).currentUser;if(!n)throw new Error(ge.ERROR_NO_USER_SIGNED_IN);return j0(n,e==null?void 0:e.actionCodeSettings)}async sendPasswordResetEmail(e){const t=await this.getAuthInstance(e==null?void 0:e.appName);return O0(t,e.email,e.actionCodeSettings)}async sendSignInLinkToEmail(e){const t=await this.getAuthInstance(e==null?void 0:e.appName);return V0(t,e.email,e.actionCodeSettings)}async setLanguageCode(e){const t=await this.getAuthInstance(e==null?void 0:e.appName);t.languageCode=e.languageCode}async setPersistence(e){const t=await this.getAuthInstance(e==null?void 0:e.appName);switch(e.persistence){case Is.BrowserLocal:await gc(t,gE);break;case Is.BrowserSession:await gc(t,Lh);break;case Is.IndexedDbLocal:await gc(t,yE);break;case Is.InMemory:await gc(t,VB);break}}async setTenantId(e){const t=await this.getAuthInstance(e==null?void 0:e.appName);t.tenantId=e.tenantId}async signInAnonymously(e){const t=await this.getAuthInstance(e==null?void 0:e.appName),n=await b0(t);return this.createSignInResult(n,null)}async signInWithApple(e){const t=new Ke(Mn.APPLE);this.applySignInOptions(e||{},t);const n=await this.signInWithPopupOrRedirect(t,e==null?void 0:e.mode),s=Ke.credentialFromResult(n);return this.createSignInResult(n,s)}async signInWithCustomToken(e){const t=await this.getAuthInstance(e==null?void 0:e.appName),n=await N0(t,e.token);return this.createSignInResult(n,null)}async signInWithEmailAndPassword(e){const t=await this.getAuthInstance(e==null?void 0:e.appName),n=await L0(t,e.email,e.password);return this.createSignInResult(n,null)}async signInWithEmailLink(e){const t=await this.getAuthInstance(e==null?void 0:e.appName),n=await U0(t,e.email,e.emailLink);return this.createSignInResult(n,null)}async signInWithFacebook(e){const t=new en;this.applySignInOptions(e||{},t);const n=await this.signInWithPopupOrRedirect(t,e==null?void 0:e.mode),s=en.credentialFromResult(n);return this.createSignInResult(n,s)}async signInWithGithub(e){const t=new nn;this.applySignInOptions(e||{},t);const n=await this.signInWithPopupOrRedirect(t,e==null?void 0:e.mode),s=nn.credentialFromResult(n);return this.createSignInResult(n,s)}async signInWithGoogle(e){const t=new tn;this.applySignInOptions(e||{},t);const n=await this.signInWithPopupOrRedirect(t,e==null?void 0:e.mode),s=tn.credentialFromResult(n);return this.createSignInResult(n,s)}async signInWithMicrosoft(e){const t=new Ke(Mn.MICROSOFT);this.applySignInOptions(e||{},t);const n=await this.signInWithPopupOrRedirect(t,e==null?void 0:e.mode),s=Ke.credentialFromResult(n);return this.createSignInResult(n,s)}async signInWithOpenIdConnect(e){const t=new Ke(e.providerId);this.applySignInOptions(e,t);const n=await this.signInWithPopupOrRedirect(t,e.mode),s=Ke.credentialFromResult(n);return this.createSignInResult(n,s)}async signInWithPhoneNumber(e){if(!e.phoneNumber)throw new Error(ge.ERROR_PHONE_NUMBER_MISSING);if(!e.recaptchaVerifier||!(e.recaptchaVerifier instanceof rp))throw new Error(ge.ERROR_RECAPTCHA_VERIFIER_MISSING);const t=In();try{const n=await DA(t,e.phoneNumber,e.recaptchaVerifier),{verificationId:s}=n;this.lastConfirmationResult.set(s,n);const i={verificationId:s};this.notifyListeners(ge.PHONE_CODE_SENT_EVENT,i)}catch(n){const s={message:this.getErrorMessage(n),code:this.getErrorCode(n)};this.notifyListeners(ge.PHONE_VERIFICATION_FAILED_EVENT,s)}}async signInWithPlayGames(){throw this.unimplemented("Not implemented on web.")}async signInWithGameCenter(){throw this.unimplemented("Not implemented on web.")}async signInWithTwitter(e){const t=new rn;this.applySignInOptions(e||{},t);const n=await this.signInWithPopupOrRedirect(t,e==null?void 0:e.mode),s=rn.credentialFromResult(n);return this.createSignInResult(n,s)}async signInWithYahoo(e){const t=new Ke(Mn.YAHOO);this.applySignInOptions(e||{},t);const n=await this.signInWithPopupOrRedirect(t,e==null?void 0:e.mode),s=Ke.credentialFromResult(n);return this.createSignInResult(n,s)}async signOut(e){await(await this.getAuthInstance(e==null?void 0:e.appName)).signOut()}async unlink(e){const t=await this.getAuthInstance(e==null?void 0:e.appName);if(!t.currentUser)throw new Error(ge.ERROR_NO_USER_SIGNED_IN);const n=await v0(t.currentUser,e.providerId);return{user:this.createUserResult(n)}}async updateEmail(e){const n=(await this.getAuthInstance(e==null?void 0:e.appName)).currentUser;if(!n)throw new Error(ge.ERROR_NO_USER_SIGNED_IN);return z0(n,e.newEmail)}async updatePassword(e){const n=(await this.getAuthInstance(e==null?void 0:e.appName)).currentUser;if(!n)throw new Error(ge.ERROR_NO_USER_SIGNED_IN);return W0(n,e.newPassword)}async updateProfile(e){const n=(await this.getAuthInstance(e==null?void 0:e.appName)).currentUser;if(!n)throw new Error(ge.ERROR_NO_USER_SIGNED_IN);return J0(n,{displayName:e.displayName,photoURL:e.photoUrl})}async useAppLanguage(e){(await this.getAuthInstance(e==null?void 0:e.appName)).useDeviceLanguage()}async useEmulator(e){const t=In(ks(e==null?void 0:e.appName)),n=e.port||9099,s=e.scheme||"http",i=e.disableWarnings===void 0?void 0:{disableWarnings:e.disableWarnings};e.host.includes("://")?MB(t,`${e.host}:${n}`,i):MB(t,`${s}://${e.host}:${n}`,i)}async verifyBeforeUpdateEmail(e){const n=(await this.getAuthInstance(e==null?void 0:e.appName)).currentUser;if(!n)throw new Error(ge.ERROR_NO_USER_SIGNED_IN);return q0(n,e==null?void 0:e.newEmail,e==null?void 0:e.actionCodeSettings)}handleAuthStateChange(e){const n={user:this.createUserResult(e)};this.notifyListeners(ge.AUTH_STATE_CHANGE_EVENT,n,!0)}async handleIdTokenChange(e){if(!e)return;const n={token:await e.getIdToken(!1)};this.notifyListeners(ge.ID_TOKEN_CHANGE_EVENT,n,!0)}applySignInOptions(e,t){if(e.customParameters){const n={};e.customParameters.map(s=>{n[s.key]=s.value}),t.setCustomParameters(n)}if(e.scopes)for(const n of e.scopes)t.addScope(n)}signInWithPopupOrRedirect(e,t){const n=In();return t==="redirect"?FA(n,e):PA(n,e)}linkCurrentUserWithPopupOrRedirect(e,t){const n=In();if(!n.currentUser)throw new Error(ge.ERROR_NO_USER_SIGNED_IN);return t==="redirect"?VA(n.currentUser,e):SA(n.currentUser,e)}linkCurrentUserWithCredential(e,t){if(!e.currentUser)throw new Error(ge.ERROR_NO_USER_SIGNED_IN);return hE(e.currentUser,t)}requestAppTrackingTransparencyPermission(){throw this.unimplemented("Not implemented on web.")}checkAppTrackingTransparencyPermission(){throw this.unimplemented("Not implemented on web.")}createSignInResult(e,t){const n=this.createUserResult((e==null?void 0:e.user)||null),s=this.createCredentialResult(t),i=this.createAdditionalUserInfoResult(e);return{user:n,credential:s,additionalUserInfo:i}}createCredentialResult(e){if(!e)return null;const t={providerId:e.providerId};return e instanceof kn&&(t.accessToken=e.accessToken,t.idToken=e.idToken,t.secret=e.secret),t}createUserResult(e){return e?{displayName:e.displayName,email:e.email,emailVerified:e.emailVerified,isAnonymous:e.isAnonymous,metadata:this.createUserMetadataResult(e.metadata),phoneNumber:e.phoneNumber,photoUrl:e.photoURL,providerData:this.createUserProviderDataResult(e.providerData),providerId:e.providerId,tenantId:e.tenantId,uid:e.uid}:null}createUserMetadataResult(e){const t={};return e.creationTime&&(t.creationTime=Date.parse(e.creationTime)),e.lastSignInTime&&(t.lastSignInTime=Date.parse(e.lastSignInTime)),t}createUserProviderDataResult(e){return e.map(t=>({displayName:t.displayName,email:t.email,phoneNumber:t.phoneNumber,photoUrl:t.photoURL,providerId:t.providerId,uid:t.uid}))}createAdditionalUserInfoResult(e){if(!e)return null;const t=eA(e);if(!t)return null;const{isNewUser:n,profile:s,providerId:i,username:o}=t,a={isNewUser:n};return i!==null&&(a.providerId=i),s!==null&&(a.profile=s),o!=null&&(a.username=o),a}async getAuthInstance(e){const t=In(ks(e));return e&&await t.authStateReady(),t}getErrorCode(e){if(e instanceof Object&&"code"in e&&typeof e.code=="string")return e.code}getErrorMessage(e){return e instanceof Object&&"message"in e&&typeof e.message=="string"?e.message:JSON.stringify(e)}}ge.AUTH_STATE_CHANGE_EVENT="authStateChange";ge.ID_TOKEN_CHANGE_EVENT="idTokenChange";ge.PHONE_CODE_SENT_EVENT="phoneCodeSent";ge.PHONE_VERIFICATION_FAILED_EVENT="phoneVerificationFailed";ge.ERROR_NO_USER_SIGNED_IN="No user is signed in.";ge.ERROR_PHONE_NUMBER_MISSING="phoneNumber must be provided.";ge.ERROR_RECAPTCHA_VERIFIER_MISSING="recaptchaVerifier must be provided and must be an instance of RecaptchaVerifier.";ge.ERROR_VERIFICATION_CODE_MISSING="verificationCode must be provided.";ge.ERROR_VERIFICATION_ID_MISSING="verificationId must be provided.";const Ox=Object.freeze(Object.defineProperty({__proto__:null,FirebaseAuthenticationWeb:ge},Symbol.toStringTag,{value:"Module"}));export{Rx as $,j0 as A,L0 as B,Ju as C,jw as D,BF as E,dF as F,tn as G,hF as H,lF as I,cF as J,tF as K,oF as L,iF as M,Wx as N,$x as O,Ux as P,sF as Q,yf as R,Hx as S,aF as T,eF as U,rF as V,uF as W,ye as X,Xa as Y,Za as Z,Gh as _,Gw as a,CF as a0,pF as a1,Jx as b,Xx as c,mO as d,zx as e,o0 as f,fF as g,mR as h,BT as i,yE as j,gE as k,In as l,Qx as m,xx as n,Fx as o,Yx as p,VB as q,UA as r,nF as s,Gx as t,Lx as u,PA as v,FA as w,O0 as x,F0 as y,J0 as z};
