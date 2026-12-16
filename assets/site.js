/* Micheal Achilihu: site interactions */
(() => {
  document.documentElement.classList.add('js'); /* switches on the scroll reveals */
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];

  /* Speaking topics: accessible tabs; on phones the chosen talk's details sit right under it */
  const tabs = $$('#talks [role=tab]'), panels = $$('#talks [role=tabpanel]');
  const pick = (i, focus) => {
    tabs.forEach((t, k) => { t.setAttribute('aria-selected', k === i); t.tabIndex = k === i ? 0 : -1; });
    panels.forEach((p, k) => { p.hidden = k !== i; });
    if (focus) tabs[i].focus();
  };
  tabs.forEach((t, i) => {
    t.addEventListener('click', () => pick(i));
    t.addEventListener('keydown', (e) => {
      const n = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
      if (n) { e.preventDefault(); pick((i + n + tabs.length) % tabs.length, true); }
      if (e.key === 'Home') { e.preventDefault(); pick(0, true); }
      if (e.key === 'End') { e.preventDefault(); pick(tabs.length - 1, true); }
    });
  });

  $('#yr').textContent = new Date().getFullYear();

  /* Header: clear over the photo, solid once you scroll */
  const top = $('#top');
  const onScroll = () => top.classList.toggle('on', scrollY > 40);
  addEventListener('scroll', onScroll, { passive: true });
  requestAnimationFrame(onScroll); /* first check after the page has laid itself out */

  /* Mobile menu: while open, the rest of the page is set aside so keyboard focus stays in the menu */
  const burger = $('#burger'), behind = [$('main'), $('.foot')];
  const isOpen = () => document.body.classList.contains('open');
  const setMenu = (o, back) => {
    document.body.classList.toggle('open', o);
    burger.setAttribute('aria-expanded', o);
    burger.setAttribute('aria-label', o ? 'Close menu' : 'Open menu');
    behind.forEach((el) => { el.inert = o; });
    if (o) $('#menu a').focus(); else if (back) burger.focus();
  };
  burger.addEventListener('click', () => setMenu(!isOpen()));
  $$('#menu a').forEach((a) => a.addEventListener('click', () => setMenu(false)));
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && isOpen()) setMenu(false, true); });
  /* if the screen grows past the menu breakpoint, close the drawer */
  matchMedia('(min-width: 1025px)').addEventListener('change', (m) => { if (m.matches && isOpen()) setMenu(false); });

  /* "Invite me to speak" pre-selects the form topic */
  $$('[data-topic]').forEach((a) => a.addEventListener('click', () => { $('#f-topic').value = a.dataset.topic; }));

  /* Live prayer: daily 8:00 to 8:30pm Nigeria time; UK time follows the clock changes */
  try {
    const HOME = 'Africa/Lagos';
    const parts = (t, tz) => Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }).formatToParts(new Date(t)).map((p) => [p.type, p.value]));
    const offset = (t, tz) => { const p = parts(t, tz); return (Date.UTC(+p.year, p.month - 1, +p.day, +p.hour, +p.minute, +p.second) - Math.floor(t / 1000) * 1000) / 60000; };
    const homeDay = (t) => { const p = parts(t, HOME); return [+p.year, +p.month, +p.day]; };
    const at = (y, m, d, h, mi) => { const t = Date.UTC(y, m - 1, d, h, mi); return t - offset(t, HOME) * 60000; };
    const fmt = (t, tz) => new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: 'numeric', minute: '2-digit', hour12: true }).format(new Date(t)).replace(':00', '').replace(' ', '').toLowerCase();
    const tick = () => {
      const now = Date.now(), [y, m, d] = homeDay(now);
      const start = at(y, m, d, 20, 0), end = at(y, m, d, 20, 30);
      const next = now < end ? start : at(...homeDay(now + 86400000), 20, 0);
      $('#msn-time').textContent = `${fmt(next, HOME)} Nigeria, ${fmt(next, 'Europe/London')} UK`;
      if (now >= start && now < end) { $('#msn-cd').textContent = '(live now)'; return; }
      const mins = Math.max(0, Math.round((next - now) / 60000));
      $('#msn-cd').textContent = mins <= 180 ? `(starts in ${mins >= 60 ? Math.floor(mins / 60) + 'h ' : ''}${mins % 60}m)` : '';
    };
    tick(); setInterval(tick, 30000);
  } catch (e) { /* keep the fixed times */ }

  /* Career path: each stop shows a one-line milestone when hovered, focused or tapped */
  const path = $('.path');
  if (path) {
    const stops = $$('li', path), hits = $$('.hit', path), note = $('.note', path), hint = note.textContent;
    let pinned = -1;
    const show = (i) => {
      stops.forEach((s, k) => s.classList.toggle('on-stop', k === i));
      path.style.setProperty('--a', i < 0 ? 0 : i);
      path.classList.toggle('has-note', i >= 0);
      const span = document.createElement('span');
      span.className = 'swap';
      span.textContent = i < 0 ? hint : stops[i].dataset.note;
      note.replaceChildren(span);
    };
    hits.forEach((h, i) => {
      const li = stops[i];
      li.addEventListener('mouseenter', () => show(i));
      li.addEventListener('mouseleave', () => show(pinned));
      h.addEventListener('focus', () => show(i));
      h.addEventListener('blur', () => show(pinned));
      h.addEventListener('click', () => {
        pinned = pinned === i ? -1 : i;
        hits.forEach((x, k) => x.setAttribute('aria-pressed', k === pinned));
        show(pinned);
      });
    });
  }

  /* Smooth reveals as each section scrolls into view */
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const groups = ['.about .pic', '.about .kick', '.about h2', '.about .wrap > div > p:not(.cap)', '.creds', '.path', '.strip', '.nums .kick', '.nums li', '.lead3 .kick', '.lead3 h2', '.cols article', '.exp .kick', '.exp h2', '.exp .hint', '.role', '.phil .kick', '.phil h2', '.phil .intro', '.phil li', '.phil figure', '.speak .pic', '.speak .kick', '.speak h2', '.speak .intro', '.talks', '.formats', '.proof-pic', '.quote', '.mentees .kick', '.mentees h2', '.mentees .intro', '.ctrl', '.faith figure', '.faith .kick', '.faith .mark', '.faith h2', '.faith p', '.faith .cta', '.contact .kick', '.contact h2', '.contact .intro', '.direct li', '#form', '.foot .sig'];
  const items = [];
  groups.forEach((sel) => $$(sel).forEach((el, i) => { el.classList.add('rv'); if (el.matches('.pic,figure')) el.classList.add('pic-in'); el.style.setProperty('--d', Math.min(i, 5) * 0.07 + 's'); items.push(el); }));
  if (reduce || !('IntersectionObserver' in window)) items.forEach((el) => el.classList.add('on'));
  else {
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('on'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
    items.forEach((el) => io.observe(el));
    /* links that jump down the page show their section straight away */
    addEventListener('hashchange', () => { const t = document.querySelector(location.hash); if (t) $$('.rv', t).forEach((el) => el.classList.add('on')); });
  }


  /* Results: numbers count up once when the band scrolls into view */
  const nums = $$('.nums b[data-to]');
  const runCount = (el) => {
    const to = parseFloat(el.dataset.to), dp = (el.dataset.to.split('.')[1] || '').length, suf = el.dataset.suf || '', t0 = performance.now(), dur = 1600;
    const tick = (t) => { const p = Math.min(1, Math.max(0, (t - t0) / dur)), e = 1 - Math.pow(1 - p, 4); el.textContent = (p < 1 ? (to * e).toFixed(dp) : el.dataset.to) + suf; if (p < 1) requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
  };
  if (!reduce && 'IntersectionObserver' in window) {
    const co = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { runCount(e.target); co.unobserve(e.target); } }), { threshold: 0.6 });
    nums.forEach((el) => { el.setAttribute('aria-label', el.textContent); el.textContent = '0' + (el.dataset.suf || ''); co.observe(el); });
  }

  /* Mentoring carousel: arrows and arrow keys step one card at a time; swiping works natively */
  const track = $('.track');
  if (track && !track.closest('[hidden]')) {
    const cards = $$('.card', track), [prev, next] = $$('.ctrl .arrow'), fill = $('.ctrl .bar i');
    cards.forEach((c, i) => c.setAttribute('aria-label', `${i + 1} of ${cards.length}`)); /* stays right when cards are added or removed */
    let cur = 0, timer;
    const step = () => (cards[1] ? cards[1].offsetLeft - cards[0].offsetLeft : track.clientWidth);
    const last = () => Math.max(0, Math.ceil((track.scrollWidth - track.clientWidth) / step() - 0.01));
    const go = (i) => { cur = Math.max(0, Math.min(last(), i)); track.scrollTo({ left: cur * step(), behavior: reduce ? 'auto' : 'smooth' }); paint(); };
    const paint = () => {
      const end = track.scrollWidth - track.clientWidth;
      prev.disabled = cur === 0; next.disabled = cur >= last();
      fill.style.transform = 'scaleX(' + (end > 0 ? (track.clientWidth + Math.min(end, cur * step())) / track.scrollWidth : 1) + ')';
    };
    [prev, next].forEach((btn) => btn.addEventListener('click', () => go(cur + +btn.dataset.dir)));
    track.addEventListener('keydown', (e) => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d) { e.preventDefault(); go(cur + d); } });
    /* after a swipe settles, pick up where the person left the row */
    track.addEventListener('scroll', () => { clearTimeout(timer); timer = setTimeout(() => { const end = track.scrollWidth - track.clientWidth; cur = track.scrollLeft >= end - 4 ? last() : Math.round(track.scrollLeft / step()); paint(); }, 140); }, { passive: true });
    addEventListener('resize', paint); paint();
  }

  /* Hero depth: on computers the portraits drift a few pixels with the mouse and on scroll */
  const hero = $('.hero');
  if (!reduce && matchMedia('(hover: hover) and (pointer: fine) and (min-width: 761px)').matches) {
    let tx = 0, ty = 0, x = 0, y = 0, raf = 0, on = true;
    const set = (k, v) => hero.style.setProperty(k, v.toFixed(2) + 'px');
    const step = () => {
      x += (tx - x) * 0.08; y += (ty - y) * 0.08;
      const s = Math.min(1, Math.max(0, scrollY / hero.offsetHeight));
      set('--mx', x * 6); set('--my', y * 6 - s * 6);
      set('--sx', x * 3); set('--sy', y * 3 - s * 2);
      set('--bx', x * -2); set('--by', y * -2);
      raf = Math.abs(tx - x) + Math.abs(ty - y) > 0.002 ? requestAnimationFrame(step) : 0;
    };
    const kick = () => { if (!raf && on) raf = requestAnimationFrame(step); };
    hero.addEventListener('pointermove', (e) => { const r = hero.getBoundingClientRect(); tx = (e.clientX - r.left) / r.width * 2 - 1; ty = (e.clientY - r.top) / r.height * 2 - 1; kick(); });
    hero.addEventListener('pointerleave', () => { tx = 0; ty = 0; kick(); });
    addEventListener('scroll', () => { on = scrollY < hero.offsetHeight; if (on) { if (raf) cancelAnimationFrame(raf); raf = requestAnimationFrame(step); } }, { passive: true });
  }

  /* Contact form: saves each message to the Supabase database and emails it through Formspree */
  const form = $('#form'), status = $('#status'), send = $('#send'), thanks = $('#thanks');
  const cfg = window.SITE_CONFIG || {};
  const checks = [
    ['f-name', 'e-name', (v) => (v.trim() ? '' : 'Enter your name')],
    ['f-email', 'e-email', (v) => (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim()) ? '' : 'Enter a valid email address')],
    ['f-msg', 'e-msg', (v) => (v.trim() ? '' : 'Write a short message')]
  ];
  checks.forEach(([f, e]) => $('#' + f).addEventListener('input', () => { $('#' + e).textContent = ''; }));
  const preview = /claude\.ai|claudeusercontent|anthropic/.test(location.hostname);
  /* "Verify you are human" box (Cloudflare Turnstile) */
  const humanBox = $('#human'), humanErr = $('#e-human');
  let humanToken = '', humanId = null;
  const humanOn = !!cfg.turnstileSiteKey && !preview;
  if (preview) {
    humanBox.innerHTML = '<div class="human-demo"><span class="tick" aria-hidden="true"></span>Verify you are human<small>Cloudflare check appears here on your live site</small></div>';
  } else if (humanOn) {
    const draw = () => {
      if (!window.turnstile) { setTimeout(draw, 200); return; }
      humanId = window.turnstile.render(humanBox, {
        sitekey: cfg.turnstileSiteKey, theme: 'light', appearance: 'always', size: 'flexible', 'response-field': false,
        callback: (t) => { humanToken = t; humanErr.textContent = ''; },
        'expired-callback': () => { humanToken = ''; },
        'error-callback': () => { humanToken = ''; }
      });
    };
    draw();
  } else {
    humanBox.hidden = true;
  }
  const resetHuman = () => { humanToken = ''; if (humanId !== null && window.turnstile) window.turnstile.reset(humanId); };

  /* Sends the message through the Supabase Edge Function, which checks the human box with Cloudflare,
     validates the message, saves it and (once set up) emails it. The answer's state is one of:
     ok (accepted by the server), human, limit, invalid, off (not set up yet) or error */
  const viaServer = async (row) => {
    if (!cfg.supabaseUrl || !cfg.supabaseAnonKey || !humanOn) return { state: 'off' };
    try {
      const r = await fetch(cfg.supabaseUrl.replace(/\/$/, '') + '/functions/v1/send-message', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', apikey: cfg.supabaseAnonKey },
        body: JSON.stringify({ ...row, token: humanToken })
      });
      const j = await r.json().catch(() => ({}));
      if (r.ok && j.ok) return { state: 'ok', emailed: !!j.emailed };
      if (j.error === 'human') return { state: 'human' };
      if (r.status === 429) return { state: 'limit' };
      if (r.status === 400) return { state: 'invalid' };
      return { state: 'error' };
    } catch (e) { return { state: 'error' }; }
  };
  /* Email through Formspree: used until server-side email is switched on, and as a fallback */
  const sendEmail = async () => {
    const r = await fetch('https://formspree.io/f/xqaynvng', { method: 'POST', body: new FormData(form), headers: { Accept: 'application/json' } });
    return r.ok;
  };
  const showThanks = (name, email) => {
    const first = name.trim().split(/\s+/)[0];
    $('#thanks-title').textContent = `Thank you, ${first}.`;
    $('#thanks-text').textContent = `Your message is safe with me, and I’ll reply to ${email.trim()} soon.`;
    form.classList.add('sent');
    thanks.hidden = false;
    thanks.focus({ preventScroll: true });
  };
  $('#again').addEventListener('click', () => { form.reset(); form.classList.remove('sent'); thanks.hidden = true; status.textContent = ''; humanErr.textContent = ''; resetHuman(); $('#f-name').focus(); });
  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    let ok = true;
    checks.forEach(([f, e, test]) => { const m = test($('#' + f).value); $('#' + e).textContent = m; if (m) ok = false; });
    status.className = 'status';
    if (!ok) { status.textContent = ''; return; }
    const name = $('#f-name').value, email = $('#f-email').value;
    if ($('#f-web').value) { showThanks(name, email); return; } /* a robot filled the hidden trap: pretend it worked */
    if (preview) { status.textContent = 'Preview only: on your live site this message is saved to your inbox and emailed to you.'; return; }
    if (humanOn && !humanToken) { humanErr.textContent = 'Please tick “Verify you are human” first.'; return; }
    const fields = $$('input, select, textarea', form);
    const busy = (on) => { send.disabled = on; form.setAttribute('aria-busy', on); fields.forEach((f) => { f.readOnly = on; }); send.textContent = on ? 'Sending...' : 'Send message'; };
    busy(true); status.textContent = 'Sending your message...';
    const row = { name: name.trim().slice(0, 200), email: email.trim().slice(0, 320), topic: $('#f-topic').value, message: $('#f-msg').value.trim().slice(0, 5000) };
    const res = await viaServer(row);
    const stop = (text, human) => { busy(false); resetHuman(); status.textContent = human ? '' : text; if (human) humanErr.textContent = text; };
    if (res.state === 'human') return stop('The human check didn’t go through. Please tick the box again.', true);
    if (res.state === 'limit') return stop('You’ve sent several messages in the last few minutes. Please wait ten minutes and try again.');
    if (res.state === 'invalid') return stop('Something in the form wasn’t accepted. Please check your name, email and message.');
    /* the server saved it and emailed it: done. Otherwise the browser emails it too */
    const emailed = res.state === 'ok' && res.emailed ? true : await sendEmail().catch(() => false);
    busy(false); resetHuman();
    if (res.state === 'ok' || emailed) { status.textContent = ''; showThanks(name, email); }
    else { status.textContent = 'Your message couldn’t be sent. Check your connection and try again, or reach me on LinkedIn.'; }
  });
})();
