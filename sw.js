// 자동 생성됨 (vite.config.ts)
const SHELL = 'ca-shell-mxkuuvdr';
const RUNTIME = 'ca-runtime-v1';
const PRECACHE = ["./","index.html","manifest.webmanifest","favicon.svg","icon-192.png","icon-512.png","assets/index-CTNmitQz.js","assets/Academy-DQT9aSDh.js","assets/Assistant-Wes-yjFA.js","assets/ChordPicker-1XWBGgx9.js","assets/Corpus-DYEo7_Gj.js","assets/Dashboard-CAzJ-HLi.js","assets/Dictionary-CtTT1okC.js","assets/EarTraining-BNOmS6HN.js","assets/GenreStudy-DpLlRIE2.js","assets/Lab-NrMBvp27.js","assets/Library-D6nOsZQw.js","assets/MelodyBass-D-TydWsF.js","assets/MidiStudio-Oa7Sv_Yu.js","assets/Modulation-brhF9w_3.js","assets/ProgressionInput-122oMmOB.js","assets/Quiz-CEG_MwPM.js","assets/Settings-CHgbwueU.js","assets/StaffNotation-C4JMoQGM.js","assets/Training-LohRuPOj.js","assets/VoicingLab-BApOCPb2.js","assets/curriculum-CI8-YO3d.js","assets/generators-C70tJQnt.js","assets/modulation-D-s1kjrY.js","assets/node.browser-BX7ioquc.js","assets/node.browser-C_vHFnbA.js","assets/progression-C7HXl-DJ.js","assets/rolldown-runtime-BLXQ4ufn.js","assets/suggest-BgyE_D62.js","assets/tension-B-hmytzU.js","assets/transform-C-SEgSZh.js","assets/ui-BV5bqLeo.js","assets/voiceLeading-NtLiLGLW.js","assets/index-CCXpb0yY.css"];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(SHELL).then((c) => c.addAll(PRECACHE)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('ca-shell-') && k !== SHELL).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  if (url.pathname.includes('/samples/') || url.pathname.includes('/corpus/')) {
    e.respondWith(caches.open(RUNTIME).then(async (c) => (await c.match(e.request)) || fetch(e.request).then((r) => { if (r.ok) c.put(e.request, r.clone()); return r; })));
    return;
  }
  if (e.request.mode === 'navigate') { e.respondWith(fetch(e.request).catch(() => caches.match('index.html'))); return; }
  e.respondWith(caches.match(e.request).then((r) => r || fetch(e.request)));
});
