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

  importScripts("./sw-notifications.js");
  self.skipWaiting();
  workbox.clientsClaim();
  /**
   * The precacheAndRoute() method efficiently caches and responds to
   * requests for URLs in the manifest.
   * See https://goo.gl/S9QRab
   */
  workbox.precacheAndRoute([{
    "url": "sw-notifications.js",
    "revision": "fb8cadce195341fdd6bbde5b7a5055ce"
  }, {
    "url": "pwa-maskable-512x512.png",
    "revision": "104805116a901788085b180ee164f54b"
  }, {
    "url": "pwa-512x512.png",
    "revision": "5bdad8450d9d5946eaf4856c8bf348f1"
  }, {
    "url": "pwa-192x192.png",
    "revision": "06ae66f2f3b6a0910b22722a1ab30ead"
  }, {
    "url": "index.html",
    "revision": "592b8aced3fa9cf69d23d61d6d5dce11"
  }, {
    "url": "icon.svg",
    "revision": "c3e7b23fabacdb868bc61c16652d9a99"
  }, {
    "url": "apple-touch-icon.png",
    "revision": "8c85def8bd2d9c3f0f6c094b1d6b492a"
  }, {
    "url": "src/assets/images/neko_sprites_1795964300736.jpg",
    "revision": "7c8434f5028aae27e8f0e03738401982"
  }, {
    "url": "src/assets/images/miyabi_sprites_1795964300076.jpg",
    "revision": "62c633efa4ebb057bdb4b354095a3b00"
  }, {
    "url": "src/assets/images/lofi_sakura_bg_1795964298621.jpg",
    "revision": "8d08d28baf8b5be8f91b4262ca06e303"
  }, {
    "url": "src/assets/images/lifeos_pwa_icon_1795964299819.jpg",
    "revision": "9b8dd77f7f6d190d084b35be8aea5d0f"
  }, {
    "url": "src/assets/images/anime_study_hero_1795966625515.jpg",
    "revision": "8d24a524d3ec9660afc813649452eefd"
  }, {
    "url": "src/assets/images/anime_stickers_1795964338223.jpg",
    "revision": "ba9a5afbbb769d4d5bfa67fce4e84c39"
  }, {
    "url": "src/assets/images/anime_neon_bg_1795966625506.jpg",
    "revision": "1c99d38ac91afcf49f9d26d841c41279"
  }, {
    "url": "src/assets/images/anime_avatar_sora_1795966625599.jpg",
    "revision": "8dc33fd8b088248db561033ea63b66c8"
  }, {
    "url": "src/assets/images/anime_avatar_hana_1795966625947.jpg",
    "revision": "14f9f910e985b21e045746ad0c40bd10"
  }, {
    "url": "assets/workbox-window.prod.es5-Bd17z0YL.js",
    "revision": null
  }, {
    "url": "assets/neko_sprites_1795964300736-9wyB7zJ_.jpg",
    "revision": null
  }, {
    "url": "assets/miyabi_sprites_1795964300076-DzwHXiGw.jpg",
    "revision": null
  }, {
    "url": "assets/lofi_sakura_bg_1795964298621-tAYUjUWo.jpg",
    "revision": null
  }, {
    "url": "assets/index-COQJm3Fd.js",
    "revision": null
  }, {
    "url": "assets/index-BO7dHGwk.css",
    "revision": null
  }, {
    "url": "assets/anime_study_hero_1795966625515-BE94OxjT.jpg",
    "revision": null
  }, {
    "url": "assets/anime_stickers_1795964338223-DvJRgW5v.jpg",
    "revision": null
  }, {
    "url": "assets/anime_neon_bg_1795966625506-LlaeTbcz.jpg",
    "revision": null
  }, {
    "url": "assets/anime_avatar_sora_1795966625599-BU6DyZOm.jpg",
    "revision": null
  }, {
    "url": "assets/anime_avatar_hana_1795966625947-BErEMa1_.jpg",
    "revision": null
  }, {
    "url": "assets/aistudio/index_930f9928.css",
    "revision": null
  }, {
    "url": "assets/aistudio/index_4d7959bb.html",
    "revision": null
  }, {
    "url": "assets/aistudio/fox-reactions_f7a0e7a0.webp",
    "revision": null
  }, {
    "url": "assets/aistudio/fox-directions_b3e47f96.webp",
    "revision": null
  }, {
    "url": "assets/aistudio/Plushie_character_sheet_poses_67b0f283_04cb5fde.jpg",
    "revision": null
  }, {
    "url": "apple-touch-icon.png",
    "revision": "8c85def8bd2d9c3f0f6c094b1d6b492a"
  }, {
    "url": "icon.svg",
    "revision": "c3e7b23fabacdb868bc61c16652d9a99"
  }, {
    "url": "manifest.json",
    "revision": "850a32ca9243f6e2264882129e032c13"
  }, {
    "url": "manifest.webmanifest",
    "revision": "850a32ca9243f6e2264882129e032c13"
  }, {
    "url": "pwa-192x192.png",
    "revision": "06ae66f2f3b6a0910b22722a1ab30ead"
  }, {
    "url": "pwa-512x512.png",
    "revision": "5bdad8450d9d5946eaf4856c8bf348f1"
  }, {
    "url": "pwa-maskable-512x512.png",
    "revision": "104805116a901788085b180ee164f54b"
  }, {
    "url": "sw-notifications.js",
    "revision": "fb8cadce195341fdd6bbde5b7a5055ce"
  }], {});
  workbox.cleanupOutdatedCaches();
  workbox.registerRoute(new workbox.NavigationRoute(workbox.createHandlerBoundToURL("index.html")));
  workbox.registerRoute(/^https:\/\/fonts\.googleapis\.com\/.*/i, new workbox.CacheFirst({
    "cacheName": "google-fonts-cache",
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 10,
      maxAgeSeconds: 31536000
    }), new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');
  workbox.registerRoute(/^https:\/\/fonts\.gstatic\.com\/.*/i, new workbox.CacheFirst({
    "cacheName": "gstatic-fonts-cache",
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 10,
      maxAgeSeconds: 31536000
    }), new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');

}));
