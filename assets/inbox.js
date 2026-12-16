/* Private inbox page: Supabase sign-in, message list, mark as read, delete */
(() => {
  const $ = (s) => document.querySelector(s);
  const cfg = window.SITE_CONFIG || {};
  const ready = !!(cfg.supabaseUrl && cfg.supabaseAnonKey && window.supabase);
  const demo = !ready && new URLSearchParams(location.search).has('demo');
  const db = ready ? window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey) : null;
  let rows = [], show = 'all';

  const fmt = (iso) => new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date(iso));
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

  const render = () => {
    const list = $('#list');
    list.textContent = '';
    const unread = rows.filter((r) => !r.is_read).length;
    $('#count').textContent = `${rows.length} total, ${unread} unread`;
    const shown = show === 'unread' ? rows.filter((r) => !r.is_read) : rows;
    if (!shown.length) {
      const li = el('li', 'empty');
      li.append(el('h3', '', show === 'unread' ? 'All caught up.' : 'No messages yet.'), el('p', '', show === 'unread' ? 'Every message has been read.' : 'When someone uses your contact form, their message will appear here.'));
      list.append(li);
      return;
    }
    shown.forEach((r) => {
      const li = el('li', 'item' + (r.is_read ? '' : ' unread'));
      const when = el('div', 'when', fmt(r.created_at));
      when.append(el('span', 'topic', r.topic || 'General'));
      const mid = el('div');
      const who = el('div', 'who-line');
      const mail = el('a', '', r.email);
      mail.href = 'mailto:' + encodeURIComponent(r.email) + '?subject=' + encodeURIComponent('Re: ' + (r.topic || 'your message'));
      who.append(el('b', '', r.name), mail);
      if (!r.is_read) who.append(el('span', 'new', 'New'));
      mid.append(who, el('p', 'body', r.message));
      const act = el('div', 'actions');
      const read = el('button', 'btn small line', r.is_read ? 'Mark as unread' : 'Mark as read');
      read.type = 'button';
      read.addEventListener('click', () => setRead(r, !r.is_read, read));
      const del = el('button', 'btn small danger', 'Delete');
      del.type = 'button';
      del.addEventListener('click', () => askDelete(r, act));
      act.append(read, del);
      li.append(when, mid, act);
      list.append(li);
    });
  };

  const load = async () => {
    if (demo) { render(); return; }
    $('#list').innerHTML = '<li class="empty"><p>Loading messages...</p></li>';
    const { data, error } = await db.from('messages').select('*').order('created_at', { ascending: false });
    if (error) { $('#list').innerHTML = ''; const li = el('li', 'empty'); li.append(el('h3', '', 'Couldn’t load messages.'), el('p', '', error.message)); $('#list').append(li); return; }
    rows = data || [];
    render();
    if (!rows.length && !demo) $('#list .empty p').textContent = 'When someone uses your contact form, their message will appear here. If you expected messages, check that this email is listed as an inbox owner in Supabase.';
  };

  const setRead = async (r, value, btn) => {
    btn.disabled = true;
    if (!demo) { const { error } = await db.from('messages').update({ is_read: value }).eq('id', r.id); if (error) { btn.disabled = false; alertRow(btn, error.message); return; } }
    r.is_read = value;
    render();
  };

  const askDelete = (r, act) => {
    act.textContent = '';
    const box = el('div', 'confirm', 'Delete for good?');
    const yes = el('button', 'btn small danger', 'Yes, delete'); yes.type = 'button';
    const no = el('button', 'btn small line', 'Cancel'); no.type = 'button';
    yes.addEventListener('click', async () => {
      yes.disabled = true;
      if (!demo) { const { error } = await db.from('messages').delete().eq('id', r.id); if (error) { yes.disabled = false; alertRow(yes, error.message); return; } }
      rows = rows.filter((x) => x.id !== r.id);
      render();
    });
    no.addEventListener('click', render);
    box.append(yes, no);
    act.append(box);
    no.focus();
  };

  const alertRow = (near, text) => { const p = el('p', 'msg', text); near.parentElement.append(p); };

  const openApp = (email) => {
    $('#login').hidden = true;
    $('#app').hidden = false;
    $('#who').textContent = email || '';
    if (demo) $('#title').innerHTML = 'Messages<span class="demo-tag">Sample preview</span>';
    load();
  };
  const openLogin = () => { $('#app').hidden = true; $('#login').hidden = false; };

  document.querySelectorAll('[data-show]').forEach((b) => b.addEventListener('click', () => {
    show = b.dataset.show;
    document.querySelectorAll('[data-show]').forEach((x) => x.setAttribute('aria-pressed', x === b));
    render();
  }));
  $('#refresh').addEventListener('click', load);

  $('#signin').addEventListener('submit', async (e) => {
    e.preventDefault();
    const msg = $('#msg');
    msg.className = 'msg';
    if (!ready) { msg.textContent = 'This inbox isn’t connected to the database yet.'; return; }
    const email = $('#email').value.trim(), password = $('#password').value;
    if (!email || !password) { msg.textContent = 'Enter your email and password.'; return; }
    $('#go').disabled = true; msg.className = 'msg info'; msg.textContent = 'Signing in...';
    const { data, error } = await db.auth.signInWithPassword({ email, password });
    $('#go').disabled = false;
    if (error) {
      msg.className = 'msg';
      msg.textContent = error.status === 400 || error.status === 401 ? 'That email and password don’t match. Please try again.'
        : error.status === 429 ? 'Too many attempts. Please wait a few minutes and try again.'
        : 'Couldn’t reach the inbox. Check your connection and try again.';
      return;
    }
    msg.textContent = '';
    $('#password').value = '';
    openApp(data.user.email);
  });

  $('#out').addEventListener('click', async () => {
    if (db) await db.auth.signOut();
    rows = [];
    if (demo) { location.search = ''; return; }
    openLogin();
  });

  if (demo) {
    const now = Date.now();
    rows = [
      { id: 1, created_at: new Date(now - 36e5 * 2).toISOString(), name: 'Amaka Obi', email: 'amaka@example.com', topic: 'Speaking', message: 'Hello Micheal, we would love you to give a 30 minute talk on service leadership at our MedTech meetup in March. Are you available?', is_read: false },
      { id: 2, created_at: new Date(now - 36e5 * 26).toISOString(), name: 'James Carter', email: 'james@example.com', topic: 'Mentoring', message: 'I am a graduate biomedical engineer and would really value your advice on moving into field service.', is_read: false },
      { id: 3, created_at: new Date(now - 36e5 * 80).toISOString(), name: 'Priya Shah', email: 'priya@example.com', topic: 'Professional opportunity', message: 'We are building a new global aftersales team and I would like to talk about a leadership role.', is_read: true }
    ];
    openApp('sample preview');
  } else if (!ready) {
    $('#setup').hidden = false;
    /* setup hints only on a computer used for building the site, never on the public address */
    if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname) || location.protocol === 'file:') $('#setup .dev').hidden = false;
  } else {
    db.auth.getSession().then(({ data }) => { if (data.session) openApp(data.session.user.email); });
    db.auth.onAuthStateChange((event) => { if (event === 'SIGNED_OUT') openLogin(); });
  }
})();
