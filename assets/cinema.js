// الافتتاحية، الموسيقا، ومشاهد التمرير
(() => {
  const $ = s => document.querySelector(s), root = document.documentElement;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches, small = innerWidth <= 900, save = navigator.connection?.saveData;
  const intro = $('#introVideo'), hero = $('#heroVideo'), btn = $('#soundBtn'), modal = $('#modalOverlay');
  const size = small ? '-m' : '';

  // ---------- الموسيقا (0-16 ثانية افتتاحية، ثم 16-32 تتكرر) ----------
  const DROP = 8, LOOP = 16, END = 32;
  let ctx, gain, src, pack, bufP, on = false, starting = false, t0 = 0, offset = 0, film = false, decide;
  const decided = new Promise(r => decide = r); // هل سيُعرض الفيلم؟ الموسيقا تنتظر الجواب لتبدأ معه
  const store = (k, v) => { try { return v === undefined ? localStorage.getItem(k) : localStorage.setItem(k, v); } catch { return null; } };
  // JSON بدل mp3 لأن برامج التحميل (مثل IDM) تعترض ملفات الصوت
  const fetchMusic = () => pack ||= fetch('assets/film/music.json').then(r => r.json()).catch(e => { pack = null; throw e; });
  const position = () => { let p = ctx.currentTime - t0 + offset; return p < END ? p : LOOP + (p - LOOP) % (END - LOOP); };
  const context = () => ctx ||= new (window.AudioContext || window.webkitAudioContext)();
  const decode = () => bufP ||= fetchMusic().then(m => context().decodeAudioData(Uint8Array.from(atob(m.mp3), c => c.charCodeAt(0)).buffer)).catch(e => { bufP = null; throw e; });
  // يرجع true فقط إذا سمح المتصفح بالصوت فعلاً
  async function musicOn() {
    if (on || starting) return on; starting = true;
    try {
      context(); await Promise.race([ctx.resume(), new Promise(r => setTimeout(r, 400))]);
      if (ctx.state !== 'running') return false;
      const buf = await decode(); await decided; if (!gain) { gain = ctx.createGain(); gain.gain.value = 0; gain.connect(ctx.destination); }
      const at = film ? intro.currentTime : DROP, pad = Math.max(0, buf.duration - END) / 2;
      src = ctx.createBufferSource(); src.buffer = buf; src.loop = true; src.loopStart = LOOP + pad; src.loopEnd = END + pad;
      src.connect(gain); src.start(0, at + pad); t0 = ctx.currentTime; offset = at; on = true; level(); label(); return true;
    } catch { return false; } finally { starting = false; }
  }
  function musicOff() { on = false; level(); label(); const s = src; setTimeout(() => { try { s.stop(); } catch {} }, 900); }
  function level() { if (gain) gain.gain.setTargetAtTime(on && !modal.classList.contains('open') ? .7 : 0, ctx.currentTime, on ? .1 : .18); }
  function label() { btn.classList.remove('wait'); btn.setAttribute('aria-pressed', on); btn.querySelector('span').textContent = on ? 'إيقاف الموسيقا' : 'تشغيل الموسيقا'; }
  btn.addEventListener('click', () => { if (on) { store('tl-music', '0'); musicOff(); } else { store('tl-music', '1'); musicOn(); } });
  new MutationObserver(level).observe(modal, { attributes: true, attributeFilter: ['class'] });
  document.addEventListener('visibilitychange', () => { if (!ctx) return; document.hidden ? ctx.suspend() : on && ctx.resume(); });

  // تبدأ الموسيقا فور الفتح إن سمح المتصفح، وإلا فمع أول لمسة أو ضغطة في أي مكان
  if (store('tl-music') !== '0') {
    fetchMusic().catch(() => {});
    const events = ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown'];
    const stop = () => events.forEach(n => removeEventListener(n, touch, true));
    const touch = async e => { if (e.target.closest?.('#soundBtn')) return stop(); if (await musicOn()) stop(); };
    events.forEach(n => addEventListener(n, touch, true));
    musicOn().then(ok => ok ? stop() : btn.classList.add('wait'));
  }

  // ---------- فيديو الواجهة: الفيلم مرة في الجلسة ثم المشهد المتكرر ----------
  let visible = true, settled = false, seen; try { seen = sessionStorage.getItem('tl-film'); } catch {}
  const playHero = () => { loadHero(); if (!reduced && !save) hero.play().catch(() => {}); };
  const loadHero = () => { if (!save && !hero.src) hero.src = `assets/film/hero${size}.mp4`; };
  // إن انقطع تحميل فيديو الواجهة نعيد طلبه
  let heroTry = 0;
  hero.addEventListener('error', () => { if (save || heroTry >= 5) return; setTimeout(() => { hero.load(); if (!film && visible) playHero(); }, 500 * ++heroTry); });
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (film || !settled) return; visible ? playHero() : hero.pause(); }).observe(hero);
  function endFilm(flash) {
    if (!film) return; film = false; intro.pause(); playHero(); intro.style.transition = 'none'; intro.classList.remove('on');
    if (flash) $('.cut').animate([{ opacity: .6 }, { opacity: 0 }], { duration: 650, easing: 'ease-out' });
    setTimeout(() => intro.remove(), 200);
  }
  const settle = () => { settled = true; decide(); };
  if (!seen && !location.hash && !reduced && !save) (async () => {
    // نحمّل الفيلم كاملاً أولاً حتى لا يتقطع؛ إن لم يجهز خلال 3 ثوانٍ ندخل الواجهة مباشرة
    const stop = new AbortController(), t = setTimeout(() => stop.abort(), 3000); let url;
    for (let i = 0; i < 4 && !url && !stop.signal.aborted; i++) try {
      if (i) await new Promise(r => setTimeout(r, 250 * i));
      const res = await fetch(`assets/film/intro${size}.mp4`, { signal: stop.signal }); if (!res.ok) throw 0;
      url = URL.createObjectURL(await res.blob());
    } catch {}
    clearTimeout(t);
    try { if (!url || scrollY > innerHeight * .5) throw 0; intro.src = url; await intro.play(); } catch { intro.remove(); settle(); return playHero(); }
    try { sessionStorage.setItem('tl-film', '1'); } catch {}
    film = true; intro.classList.add('on'); settle(); loadHero();
    (function tick() {
      if (!film) return;
      if (on && position() < DROP) intro.playbackRate = 1 + Math.max(-.12, Math.min(.12, (position() - intro.currentTime) * .5));
      if (intro.ended || intro.currentTime >= 7.96 || (on && position() >= DROP)) return endFilm(visible);
      requestAnimationFrame(tick);
    })();
  })(); else { intro.remove(); settle(); playHero(); }

  // ---------- مشاهد يتحكم بها التمرير ----------
  const nav = $('nav');
  // الصور تُفك خارج مسار الرسم (ImageBitmap)، ونُبقي في الذاكرة القريبة من موضع التمرير فقط
  const step = small ? 2 : 1, focusX = { arm: .5, dog: .44 };
  const reels = reduced || save ? [] : [...document.querySelectorAll('.reel')].map(el => {
    const cv = el.querySelector('canvas'), total = +el.dataset.count, name = el.dataset.frames, ids = [];
    for (let i = 0; i < total; i += step) ids.push(i);
    const r = { el, cv, name, n: ids.length, x: cv.getContext('2d', { alpha: false }), blob: [], bmp: [], busy: new Set(), loaded: 0, text: el.querySelector('.reel-text'), pic: el.querySelector('img'), cur: 0, drawn: -1 };
    async function get(k, tries = 0) {
      try {
        const res = await fetch(`assets/film/${name}/${String(ids[k]).padStart(3, '0')}.webp`); if (!res.ok) throw 0;
        r.blob[k] = await res.blob(); r.loaded++; keep(r);
      } catch { if (tries < 4) { await new Promise(f => setTimeout(f, 400 * (tries + 1))); return get(k, tries + 1); } }
    }
    // الترتيب من الخشن إلى الدقيق: الحركة تعمل كاملة منذ أول الصور المحمّلة
    const order = [], seen = new Set(); for (const g of [16, 8, 4, 2, 1]) for (let k = 0; k < r.n; k += g) if (!seen.has(k)) { seen.add(k); order.push(k); }
    r.load = () => { if (r.started) return; r.started = true; let q = 0; const work = async () => { while (q < order.length) await get(order[q++]); }; for (let w = 0; w < 6; w++) work(); };
    new IntersectionObserver(([e], o) => { if (e.isIntersecting) { o.disconnect(); r.load(); } }, { rootMargin: '150% 0px' }).observe(el);
    return r;
  });
  // نافذة حول الصورة الحالية، مع صورة ثابتة كل 8 حتى لا يفرغ المشهد عند التمرير السريع
  const WIN = small ? 7 : 14;
  function keep(r) {
    const c = Math.round(r.cur * (r.n - 1));
    for (let k = 0; k < r.n; k++) {
      const want = Math.abs(k - c) <= WIN || k % 8 === 0;
      if (want && r.blob[k] && !r.bmp[k] && !r.busy.has(k)) { r.busy.add(k); createImageBitmap(r.blob[k]).then(b => { r.bmp[k] = b; r.dirty = true; }).catch(() => {}).finally(() => r.busy.delete(k)); }
      else if (!want && r.bmp[k] && Math.abs(k - c) > WIN + 4) { r.bmp[k].close(); r.bmp[k] = null; }
    }
    r.center = c;
  }
  const nearest = (r, i) => { for (let d = 0; d < r.n; d++) { if (r.bmp[i - d]) return i - d; if (r.bmp[i + d]) return i + d; } return -1; };
  function draw(r) {
    const i = nearest(r, Math.round(r.cur * (r.n - 1))); if (i < 0 || r.drawn === i) return; if (r.drawn < 0) r.pic.style.visibility = 'hidden'; r.drawn = i;
    const m = r.bmp[i], W = r.cv.width, H = r.cv.height, tall = H > W * 1.2, f = focusX[r.name];
    const k = tall ? W / (m.width * .58) : Math.max(W / m.width, H / m.height), w = m.width * k, h = m.height * k;
    const x = tall ? Math.min(0, Math.max(W - w, W / 2 - w * f)) : (W - w) / 2, y = tall ? H * .4 - h / 2 : (H - h) / 2;
    if (tall) { r.x.fillStyle = '#020409'; r.x.fillRect(0, 0, W, H); }
    r.x.drawImage(m, x, y, w, h);
    // على الشاشات الطولية تذوب حواف الصورة في الخلفية
    if (tall) for (const [a, b] of [[y - 1, y + h * .3], [y + h + 1, y + h * .7]]) { const g = r.x.createLinearGradient(0, a, 0, b); g.addColorStop(0, '#020409'); g.addColorStop(1, 'rgba(2,4,9,0)'); r.x.fillStyle = g; r.x.fillRect(0, Math.min(a, b), W, Math.abs(b - a)); }
  }
  function fit() { reels.forEach(r => { const d = Math.min(devicePixelRatio, small ? 1.5 : 1.25), W = Math.round(r.cv.clientWidth * d), H = Math.round(r.cv.clientHeight * d); if (r.cv.width !== W || r.cv.height !== H) { r.cv.width = W; r.cv.height = H; r.drawn = -1; } }); }
  addEventListener('resize', fit); fit();
  let last = 0, solid = null;
  requestAnimationFrame(function loop(now) {
    requestAnimationFrame(loop); const dt = Math.min(.1, Math.max(0, (now - last) / 1000)); last = now;
    const sol = scrollY > innerHeight * .8; if (sol !== solid) nav.classList.toggle('solid', solid = sol);
    for (const r of reels) {
      const b = r.el.getBoundingClientRect(); if (b.bottom < -50 || b.top > innerHeight + 50) continue;
      const p = Math.min(1, Math.max(0, (innerHeight * .5 - b.top) / (b.height - innerHeight * .5)));
      r.cur += (p - r.cur) * (1 - Math.exp(-dt * 13)); if (r.dirty) { r.dirty = false; if (r.drawn >= 0 && r.drawn !== Math.round(r.cur * (r.n - 1))) r.drawn = -2; } if (Math.abs(Math.round(r.cur * (r.n - 1)) - (r.center ?? -99)) >= 3) keep(r); draw(r);
      const s = Math.min(1, Math.max(0, (p - .15) / .2)); if (s !== r.s) { r.s = s; r.text.style.opacity = s; r.text.style.transform = `translate3d(0,${(1 - s) * 50}px,0)`; }
    }
  });
  window.__cinema = { state: () => ({ on, pos: on ? position() : null, film, introT: intro.currentTime, hero: !hero.paused, ctx: ctx?.state }), reels, analyser: () => { const a = ctx.createAnalyser(); gain.connect(a); return a; } };
})();
