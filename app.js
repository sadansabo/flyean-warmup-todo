(() => {
  'use strict';
  const $ = (s) => document.querySelector(s);
  const cfg = window.APP_CONFIG || {};
  if (!cfg.SUPABASE_URL || !cfg.SUPABASE_ANON_KEY || cfg.SUPABASE_URL.includes('YOUR-PROJECT')) {
    $('#configBanner').hidden = false;
    $('#authView').hidden = false;
    return;
  }
  const db = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY);
  const state = { user: null, lists: [], items: [], selected: null, filter: 'all' };

  // ---------- helpers ----------
  function el(tag, attrs = {}, ...kids) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (k === 'class') n.className = v;
      else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
      else if (v === true) n.setAttribute(k, '');
      else if (v !== false && v != null) n.setAttribute(k, v);
    }
    for (const k of kids.flat()) {
      if (k == null || k === false) continue;
      n.append(k.nodeType ? k : document.createTextNode(String(k)));
    }
    return n;
  }
  let toastTimer;
  function toast(msg) {
    const t = $('#toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), 3500);
  }
  function ask({ title, message = '', input = false, value = '', okText = 'OK', danger = false }) {
    return new Promise((resolve) => {
      const d = $('#dlg'), inp = $('#dlgInput'), ok = $('#dlgOk');
      $('#dlgTitle').textContent = title;
      $('#dlgMsg').textContent = message;
      $('#dlgErr').textContent = '';
      inp.hidden = !input;
      inp.value = value;
      ok.textContent = okText;
      ok.className = danger ? 'btn danger' : 'btn primary';
      const finish = (v) => { d.close(); resolve(v); };
      d.oncancel = (e) => { e.preventDefault(); finish(null); };
      $('#dlgCancel').onclick = () => finish(null);
      inp.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); ok.click(); } };
      ok.onclick = () => {
        if (!input) return finish(true);
        const v = inp.value.trim();
        if (!v) { $('#dlgErr').textContent = 'Please enter some text.'; return; }
        finish(v);
      };
      d.showModal();
      if (input) { inp.focus(); inp.select(); }
    });
  }

  // ---------- auth ----------
  let mode = 'login';
  function setMode(m) {
    mode = m;
    $('#tabLogin').setAttribute('aria-selected', m === 'login');
    $('#tabSignup').setAttribute('aria-selected', m === 'signup');
    $('#authSubmit').textContent = m === 'login' ? 'Log in' : 'Create account';
    $('#password').autocomplete = m === 'login' ? 'current-password' : 'new-password';
    setAuthMsg('');
  }
  function setAuthMsg(text, info = false) {
    const m = $('#authMsg');
    m.textContent = text;
    m.className = 'msg' + (info ? ' info' : '');
  }
  $('#tabLogin').addEventListener('click', () => setMode('login'));
  $('#tabSignup').addEventListener('click', () => setMode('signup'));

  $('#authForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = $('#email').value.trim();
    const password = $('#password').value;
    if (!email || !password) return setAuthMsg('Please enter your email and password.');
    if (!/^\S+@\S+\.\S+$/.test(email)) return setAuthMsg('Please enter a valid email address.');
    if (mode === 'signup' && password.length < 6) return setAuthMsg('Password must be at least 6 characters.');
    const btn = $('#authSubmit');
    btn.disabled = true;
    setAuthMsg('');
    try {
      if (mode === 'login') {
        const { error } = await db.auth.signInWithPassword({ email, password });
        if (error) {
          const m = error.message.toLowerCase();
          setAuthMsg(m.includes('invalid') ? 'Wrong email or password.' :
                     m.includes('confirm') ? 'Please confirm your email first, then log in.' : error.message);
        }
      } else {
        const { data, error } = await db.auth.signUp({ email, password });
        if (error) {
          const m = error.message.toLowerCase();
          setAuthMsg(m.includes('already') ? 'An account with this email already exists. Try logging in.' : error.message);
        } else if (data.user && data.user.identities && data.user.identities.length === 0) {
          setAuthMsg('An account with this email already exists. Try logging in.');
        } else if (!data.session) {
          setAuthMsg('Account created. Check your email to confirm it, then log in.', true);
        }
      }
    } catch (err) {
      setAuthMsg('Network problem. Please try again.');
    } finally {
      btn.disabled = false;
    }
  });

  $('#logoutBtn').addEventListener('click', async () => { await db.auth.signOut(); });

  db.auth.onAuthStateChange((event, session) => {
    const user = session ? session.user : null;
    if (user && state.user && user.id === state.user.id) return; // token refresh etc.
    state.user = user;
    setTimeout(() => (user ? enterApp() : leaveApp()), 0);
  });

  function leaveApp() {
    state.lists = []; state.items = []; state.selected = null; state.filter = 'all';
    $('#lists').replaceChildren();
    $('#main').replaceChildren();
    $('#appView').hidden = true;
    $('#authView').hidden = false;
    $('#password').value = '';
  }
  async function enterApp() {
    $('#authView').hidden = true;
    $('#appView').hidden = false;
    $('#userEmail').textContent = state.user.email || '';
    const [l, i] = await Promise.all([
      db.from('lists').select('*').order('created_at'),
      db.from('items').select('*').order('created_at'),
    ]);
    if (l.error || i.error) return toast((l.error || i.error).message);
    state.lists = l.data; state.items = i.data;
    state.selected = state.lists.length ? state.lists[0].id : null;
    render();
  }

  // ---------- actions ----------
  async function createList(name) {
    const { data, error } = await db.from('lists').insert({ name }).select().single();
    if (error) return toast(error.message);
    state.lists.push(data); state.selected = data.id; state.filter = 'all';
    render();
  }
  async function renameList(list) {
    const name = await ask({ title: 'Rename list', input: true, value: list.name, okText: 'Save' });
    if (!name || name === list.name) return;
    const { error } = await db.from('lists').update({ name }).eq('id', list.id);
    if (error) return toast(error.message);
    list.name = name; render();
  }
  async function deleteList(list) {
    const ok = await ask({ title: 'Delete list?', message: `"${list.name}" and all its items will be permanently deleted.`, okText: 'Delete', danger: true });
    if (!ok) return;
    const { error } = await db.from('lists').delete().eq('id', list.id);
    if (error) return toast(error.message);
    state.lists = state.lists.filter((l) => l.id !== list.id);
    state.items = state.items.filter((i) => i.list_id !== list.id);
    state.selected = state.lists.length ? state.lists[0].id : null;
    render();
  }
  async function addItem(listId, text) {
    const { data, error } = await db.from('items').insert({ list_id: listId, text }).select().single();
    if (error) return toast(error.message);
    state.items.push(data); render();
  }
  async function editItem(item) {
    const text = await ask({ title: 'Edit item', input: true, value: item.text, okText: 'Save' });
    if (!text || text === item.text) return;
    const { error } = await db.from('items').update({ text }).eq('id', item.id);
    if (error) return toast(error.message);
    item.text = text; render();
  }
  async function toggleItem(item) {
    const done = !item.done;
    const { error } = await db.from('items').update({ done }).eq('id', item.id);
    if (error) { toast(error.message); return render(); }
    item.done = done; render();
  }
  async function deleteItem(item) {
    const { error } = await db.from('items').delete().eq('id', item.id);
    if (error) return toast(error.message);
    state.items = state.items.filter((i) => i.id !== item.id); render();
  }
  async function clearCompleted(list) {
    const n = state.items.filter((i) => i.list_id === list.id && i.done).length;
    if (!n) return toast('No completed items to clear.');
    const ok = await ask({ title: 'Clear completed?', message: `${n} completed item(s) will be deleted.`, okText: 'Clear', danger: true });
    if (!ok) return;
    const { error } = await db.from('items').delete().eq('list_id', list.id).eq('done', true);
    if (error) return toast(error.message);
    state.items = state.items.filter((i) => !(i.list_id === list.id && i.done)); render();
  }

  // ---------- rendering ----------
  const openCount = (id) => state.items.filter((i) => i.list_id === id && !i.done).length;

  function render() { renderLists(); renderMain(); }

  function renderLists() {
    const ul = $('#lists');
    ul.replaceChildren();
    if (!state.lists.length) {
      ul.append(el('li', { class: 'muted pad' }, 'No lists yet. Create your first one above.'));
      return;
    }
    for (const l of state.lists) {
      const active = l.id === state.selected;
      ul.append(el('li', {},
        el('button', {
          class: 'list-btn' + (active ? ' active' : ''),
          'aria-current': active ? 'true' : 'false',
          onclick: () => { state.selected = l.id; state.filter = 'all'; render(); },
        }, el('span', { class: 'list-name' }, l.name),
           el('span', { class: 'badge', title: 'Open items', 'aria-label': `${openCount(l.id)} open` }, openCount(l.id)))));
    }
  }

  function renderMain() {
    const box = $('#main');
    box.replaceChildren();
    const list = state.lists.find((l) => l.id === state.selected);
    if (!list) {
      box.append(el('div', { class: 'empty' }, el('h2', {}, 'Welcome'),
        el('p', {}, 'Create a list on the left to start adding items.')));
      return;
    }
    const all = state.items.filter((i) => i.list_id === list.id);
    const open = all.filter((i) => !i.done).length;
    const shown = all
      .filter((i) => state.filter === 'all' || (state.filter === 'open' ? !i.done : i.done))
      .sort((a, b) => (a.done - b.done) || a.created_at.localeCompare(b.created_at));

    box.append(
      el('div', { class: 'head' },
        el('div', {}, el('h2', {}, list.name),
          el('div', { class: 'muted small' }, `${open} open · ${all.length - open} done`)),
        el('div', { class: 'row wrap' },
          el('button', { class: 'btn mini', onclick: () => renameList(list) }, 'Rename'),
          el('button', { class: 'btn mini', onclick: () => deleteList(list) }, 'Delete list'))),
      el('form', { class: 'row', onsubmit: (e) => {
          e.preventDefault();
          const inp = e.target.elements.text, text = inp.value.trim();
          if (!text) return toast('Please type an item first.');
          inp.value = ''; addItem(list.id, text);
        } },
        el('input', { type: 'text', name: 'text', placeholder: 'Add an item', maxlength: '200', 'aria-label': 'New item' }),
        el('button', { class: 'btn primary', type: 'submit' }, 'Add')),
      el('div', { class: 'filters' },
        ...['all', 'open', 'done'].map((f) =>
          el('button', { class: 'btn mini', 'aria-pressed': String(state.filter === f),
            onclick: () => { state.filter = f; renderMain(); } }, f[0].toUpperCase() + f.slice(1))),
        el('span', { class: 'spacer' }),
        el('button', { class: 'btn mini', onclick: () => clearCompleted(list) }, 'Clear completed')),
      shown.length
        ? el('ul', { class: 'items' }, shown.map((it) =>
            el('li', { class: 'item' + (it.done ? ' done' : '') },
              el('input', { type: 'checkbox', checked: it.done, 'aria-label': `Mark "${it.text}" as ${it.done ? 'not done' : 'done'}`,
                onchange: () => toggleItem(it) }),
              el('span', { class: 't' }, it.text),
              el('button', { class: 'btn mini', onclick: () => editItem(it) }, 'Edit'),
              el('button', { class: 'btn mini', 'aria-label': `Delete "${it.text}"`, onclick: () => deleteItem(it) }, 'Delete'))))
        : el('p', { class: 'empty' }, all.length ? 'Nothing here with this filter.' : 'This list is empty. Add your first item above.'));
  }

  $('#listForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const inp = $('#listName'), name = inp.value.trim();
    if (!name) return toast('Please enter a list name.');
    inp.value = ''; createList(name);
  });

  setMode('login');
  $('#authView').hidden = false; // shown until the session check says otherwise
})();
