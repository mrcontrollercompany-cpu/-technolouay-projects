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

  // ---------- مشهدا الذراع والكلب: يتحركان وحدهما ما دام المشهد ظاهراً ----------
  const reels = [...document.querySelectorAll('.reel')].map(el => {
    const v = el.querySelector('video'), text = el.querySelector('.reel-text'), src = `assets/film/${el.dataset.film}${size}`;
    const r = { el, v, on: false, tries: 0 }, still = reduced || save;
    r.play = () => { if (r.on && !still) v.play().catch(() => {}); };
    v.addEventListener('error', () => { if (r.tries < 5) setTimeout(() => { v.load(); r.play(); }, 500 * ++r.tries); });
    // نحمّل قبل الوصول إلى المشهد
    new IntersectionObserver(([e], o) => { if (!e.isIntersecting) return; o.disconnect(); v.poster = src + '.jpg'; if (!still) { v.preload = 'auto'; v.src = src + '.mp4'; r.play(); } }, { rootMargin: '120% 0px' }).observe(el);
    new IntersectionObserver(([e]) => { r.on = e.isIntersecting; r.on ? r.play() : v.pause(); }, { threshold: .05 }).observe(el);
    if (!reduced) { text.classList.add('out'); new IntersectionObserver(([e], o) => { if (e.isIntersecting) { o.disconnect(); text.classList.remove('out'); } }, { threshold: .15 }).observe(text); }
    return r;
  });
  // توفير الطاقة في بعض الهواتف يمنع التشغيل التلقائي، فنعيد المحاولة مع أول لمسة وعند العودة إلى الصفحة
  const wake = () => { reels.forEach(r => r.v.paused && r.play()); if (settled && !film && visible && hero.paused) playHero(); };
  addEventListener('touchend', wake, { passive: true }); addEventListener('click', wake);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) wake(); });
  const nav = $('nav'), solid = () => nav.classList.toggle('solid', scrollY > innerHeight * .8);
  addEventListener('scroll', solid, { passive: true }); solid();
  window.__cinema = { state: () => ({ on, pos: on ? position() : null, film, introT: intro.currentTime, hero: !hero.paused, ctx: ctx?.state }), reels, analyser: () => { const a = ctx.createAnalyser(); gain.connect(a); return a; } };
})();
