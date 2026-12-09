/**
 * Copyright 2018 Google Inc. All Rights Reserved.
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *     http://www.apache.org/licenses/LICENSE-2.0
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

// If the loader is already loaded, just stop.
if (!self.define) {
  let registry = {};

  // Used for `eval` and `importScripts` where we can't get script URL by other means.
  // In both cases, it's safe to use a global var because those functions are synchronous.
  let nextDefineUri;

  const singleRequire = (uri, parentUri) => {
    uri = new URL(uri + ".js", parentUri).href;
    return registry[uri] || (
      
        new Promise(resolve => {
          if ("document" in self) {
            const script = document.createElement("script");
            script.src = uri;
            script.onload = resolve;
            document.head.appendChild(script);
          } else {
            nextDefineUri = uri;
            importScripts(uri);
            resolve();
          }
        })
      
      .then(() => {
        let promise = registry[uri];
        if (!promise) {
          throw new Error(`Module ${uri} didn’t register its module`);
        }
        return promise;
      })
    );
  };

  self.define = (depsNames, factory) => {
    const uri = nextDefineUri || ("document" in self ? document.currentScript.src : "") || location.href;
    if (registry[uri]) {
      // Module is already loading or loaded.
      return;
    }
    let exports = {};
    const require = depUri => singleRequire(depUri, uri);
    const specialDeps = {
      module: { uri },
      exports,
      require
    };
    registry[uri] = Promise.all(depsNames.map(
      depName => specialDeps[depName] || require(depName)
    )).then(deps => {
      factory(...deps);
      return exports;
    });
  };
}
define(['./workbox-afac4cd2'], (function (workbox) { 'use strict';

  self.skipWaiting();
  workbox.clientsClaim();
  /**
   * The precacheAndRoute() method efficiently caches and responds to
   * requests for URLs in the manifest.
   * See https://goo.gl/S9QRab
   */
  workbox.precacheAndRoute([{
    "url": "vardiya112logo.png",
    "revision": "925ab761cd0b5568ae03fb01227a3af3"
  }, {
    "url": "pwa-maskable-512x512.png",
    "revision": "9cc74d7f16e7a72cd6aa1f54af733ea0"
  }, {
    "url": "pwa-512x512.png",
    "revision": "925ab761cd0b5568ae03fb01227a3af3"
  }, {
    "url": "pwa-192x192.png",
    "revision": "dcfc59e3c0cdc4e246ad6d2bb6ac57e7"
  }, {
    "url": "index.html",
    "revision": "a69c6fbc8ba721c8730d8bac29c72744"
  }, {
    "url": "favicon.png",
    "revision": "9cff4715f353387a8c73f53c45c15cb9"
  }, {
    "url": "favicon.ico",
    "revision": "f41e1f9f07954a258da7c01163368d31"
  }, {
    "url": "apple-touch-icon.png",
    "revision": "b597e22b0b7a0eb9890d5870cec92d7f"
  }, {
    "url": "textures/earth-water.png",
    "revision": "44670f840dfe730cddfcc24d79695e12"
  }, {
    "url": "textures/earth-clouds.png",
    "revision": "9c6ea74e6ca1cdb828d108d342b99482"
  }, {
    "url": "textures/earth-bump.png",
    "revision": "56e5c0687430c9eff705e6ffbd82ce31"
  }, {
    "url": "assets/web-ROV0eGfQ.js",
    "revision": null
  }, {
    "url": "assets/web-Dwvqz0yo.js",
    "revision": null
  }, {
    "url": "assets/web-CaeGhMeQ.js",
    "revision": null
  }, {
    "url": "assets/web-BH0ScYoq.js",
    "revision": null
  }, {
    "url": "assets/vendor-three-CVYss9pN.js",
    "revision": null
  }, {
    "url": "assets/vendor-pdfjs-CVYQ7zct.js",
    "revision": null
  }, {
    "url": "assets/vendor-icons-DJ9ywjea.js",
    "revision": null
  }, {
    "url": "assets/vendor-firebase-DHCQLk3o.js",
    "revision": null
  }, {
    "url": "assets/plus-jakarta-sans-vietnamese-800-normal-CxbopLd3.woff2",
    "revision": null
  }, {
    "url": "assets/plus-jakarta-sans-vietnamese-700-normal-CV6qDkkj.woff2",
    "revision": null
  }, {
    "url": "assets/plus-jakarta-sans-vietnamese-600-normal-Y4VTTRme.woff2",
    "revision": null
  }, {
    "url": "assets/plus-jakarta-sans-vietnamese-500-normal-DiU8zqi-.woff2",
    "revision": null
  }, {
    "url": "assets/plus-jakarta-sans-vietnamese-400-normal-Cg2kxhWu.woff2",
    "revision": null
  }, {
    "url": "assets/plus-jakarta-sans-latin-ext-800-normal-B6BjB2Ju.woff2",
    "revision": null
  }, {
    "url": "assets/plus-jakarta-sans-latin-ext-700-normal-BajbvANd.woff2",
    "revision": null
  }, {
    "url": "assets/plus-jakarta-sans-latin-ext-600-normal-DQgPU_Cg.woff2",
    "revision": null
  }, {
    "url": "assets/plus-jakarta-sans-latin-ext-500-normal-9VZagAe1.woff2",
    "revision": null
  }, {
    "url": "assets/plus-jakarta-sans-latin-ext-400-normal-D127hM_v.woff2",
    "revision": null
  }, {
    "url": "assets/plus-jakarta-sans-latin-800-normal-CusIZhrK.woff2",
    "revision": null
  }, {
    "url": "assets/plus-jakarta-sans-latin-700-normal-CfpNZvy6.woff2",
    "revision": null
  }, {
    "url": "assets/plus-jakarta-sans-latin-600-normal-DLTa1BUW.woff2",
    "revision": null
  }, {
    "url": "assets/plus-jakarta-sans-latin-500-normal-Bf-nb4oT.woff2",
    "revision": null
  }, {
    "url": "assets/plus-jakarta-sans-latin-400-normal-Dhut76fR.woff2",
    "revision": null
  }, {
    "url": "assets/outfit-latin-ext-900-normal-D2Agn9b_.woff2",
    "revision": null
  }, {
    "url": "assets/outfit-latin-ext-800-normal-DRv2ic_2.woff2",
    "revision": null
  }, {
    "url": "assets/outfit-latin-ext-700-normal-CI4iH74K.woff2",
    "revision": null
  }, {
    "url": "assets/outfit-latin-ext-600-normal-B85nYjL1.woff2",
    "revision": null
  }, {
    "url": "assets/outfit-latin-ext-500-normal-zeox_O30.woff2",
    "revision": null
  }, {
    "url": "assets/outfit-latin-900-normal-D7VxKg29.woff2",
    "revision": null
  }, {
    "url": "assets/outfit-latin-800-normal-CQna6-G7.woff2",
    "revision": null
  }, {
    "url": "assets/outfit-latin-700-normal-Cu9v6i1X.woff2",
    "revision": null
  }, {
    "url": "assets/outfit-latin-600-normal-B7SfZ07L.woff2",
    "revision": null
  }, {
    "url": "assets/outfit-latin-500-normal-DKnIMDSk.woff2",
    "revision": null
  }, {
    "url": "assets/official-112-badge.png",
    "revision": null
  }, {
    "url": "assets/login-112-callcenter.png",
    "revision": null
  }, {
    "url": "assets/kutahya-valilik-logo.png",
    "revision": null
  }, {
    "url": "assets/jetbrains-mono-latin-ext-700-normal-CZipNAKV.woff2",
    "revision": null
  }, {
    "url": "assets/jetbrains-mono-latin-ext-500-normal-Cut-4mMH.woff2",
    "revision": null
  }, {
    "url": "assets/jetbrains-mono-latin-700-normal-BYuf6tUa.woff2",
    "revision": null
  }, {
    "url": "assets/jetbrains-mono-latin-500-normal-BWZEU5yA.woff2",
    "revision": null
  }, {
    "url": "assets/jetbrains-mono-greek-700-normal-C6CZE3T8.woff2",
    "revision": null
  }, {
    "url": "assets/jetbrains-mono-greek-500-normal-JpySY46c.woff2",
    "revision": null
  }, {
    "url": "assets/jetbrains-mono-cyrillic-700-normal-BWTpRfYl.woff2",
    "revision": null
  }, {
    "url": "assets/jetbrains-mono-cyrillic-500-normal-DmUKJPL_.woff2",
    "revision": null
  }, {
    "url": "assets/index-BhH0Ty5d.css",
    "revision": null
  }, {
    "url": "assets/index-B4cWJdSY.js",
    "revision": null
  }, {
    "url": "assets/esm-Tg4iBk0U.js",
    "revision": null
  }, {
    "url": "assets/esm-Djwk_Oxd.js",
    "revision": null
  }, {
    "url": "assets/esm-D6iCcKDM.js",
    "revision": null
  }, {
    "url": "assets/esm-Cn0pZkE9.js",
    "revision": null
  }, {
    "url": "apple-touch-icon.png",
    "revision": "b597e22b0b7a0eb9890d5870cec92d7f"
  }, {
    "url": "favicon.ico",
    "revision": "f41e1f9f07954a258da7c01163368d31"
  }, {
    "url": "favicon.png",
    "revision": "9cff4715f353387a8c73f53c45c15cb9"
  }, {
    "url": "pwa-192x192.png",
    "revision": "dcfc59e3c0cdc4e246ad6d2bb6ac57e7"
  }, {
    "url": "pwa-512x512.png",
    "revision": "925ab761cd0b5568ae03fb01227a3af3"
  }, {
    "url": "pwa-maskable-512x512.png",
    "revision": "9cc74d7f16e7a72cd6aa1f54af733ea0"
  }, {
    "url": "vardiya112logo.png",
    "revision": "925ab761cd0b5568ae03fb01227a3af3"
  }, {
    "url": "manifest.webmanifest",
    "revision": "a857458fa26cfac711785916fba9c1d1"
  }], {});
  workbox.cleanupOutdatedCaches();
  workbox.registerRoute(new workbox.NavigationRoute(workbox.createHandlerBoundToURL("index.html"), {
    denylist: [/^\/api\//, /^\/app-version\.json$/]
  }));
  workbox.registerRoute(/^https:\/\/fonts\.(googleapis|gstatic)\.com\/.*/i, new workbox.CacheFirst({
    "cacheName": "vardiya112-google-fonts",
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 24,
      maxAgeSeconds: 31536000
    }), new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');

}));
