(function () {
  'use strict';

  const TOKEN_KEYS = ['afshow_admin_token', 'admin_token', 'token', 'auth_token', 'access_token', 'afshow_token'];
  const POLL_MS = 5000;

  const state = {
    token: null,
    tokenKey: null,
    conversations: [],
    currentId: null,
    messages: [],
    timer: null,
    sending: false,
    loadingThread: false,
  };

  const el = (id) => document.getElementById(id);

  function jwtLike(value) {
    return typeof value === 'string' && /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(value.trim());
  }

  function findToken() {
    for (const key of TOKEN_KEYS) {
      const value = localStorage.getItem(key);
      if (jwtLike(value)) return { token: value.trim(), key };
    }
    for (let index = 0; index < localStorage.length; index += 1) {
      const key = localStorage.key(index);
      const value = localStorage.getItem(key);
      if (jwtLike(value)) return { token: value.trim(), key };
    }
    return null;
  }

  async function api(path, options) {
    const opts = options || {};
    const headers = { Accept: 'application/json' };
    if (state.token) headers.Authorization = 'Bearer ' + state.token;
    if (opts.body) headers['Content-Type'] = 'application/json';

    const response = await fetch(path, {
      method: opts.method || 'GET',
      headers,
      body: opts.body ? JSON.stringify(opts.body) : undefined,
      cache: 'no-store',
    });

    let payload = null;
    try {
      payload = await response.json();
    } catch (error) {
      payload = null;
    }

    if (!response.ok) {
      const message = payload && payload.error && payload.error.message
        ? payload.error.message
        : 'خطأ ' + response.status;
      const failure = new Error(message);
      failure.status = response.status;
      throw failure;
    }

    return payload || {};
  }

  function setStatus(message) {
    el('status').textContent = message || '';
  }

  function timeLabel(iso) {
    if (!iso) return '';
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return '';
    return date.toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit', hour12: false });
  }

  function listTime(iso) {
    if (!iso) return '';
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return '';
    const today = new Date();
    const sameDay = date.getFullYear() === today.getFullYear()
      && date.getMonth() === today.getMonth()
      && date.getDate() === today.getDate();
    if (sameDay) return timeLabel(iso);
    return date.toLocaleDateString('ar-EG', { day: '2-digit', month: '2-digit' });
  }

  function showLogin(message) {
    stopPolling();
    el('app-view').hidden = true;
    el('login-view').hidden = false;
    el('logout').hidden = true;
    el('refresh').hidden = true;
    el('login-error').textContent = message || '';
    setStatus('');
  }

  function showApp() {
    el('login-view').hidden = true;
    el('app-view').hidden = false;
    el('logout').hidden = false;
    el('refresh').hidden = false;
    el('login-error').textContent = '';
  }

  function renderList() {
    const list = el('conversation-list');
    list.textContent = '';

    const total = state.conversations.reduce((sum, item) => sum + (Number(item.unread) || 0), 0);
    const badge = el('unread-total');
    badge.hidden = total === 0;
    badge.textContent = String(total);
    el('list-empty').hidden = state.conversations.length > 0;

    state.conversations.forEach((item) => {
      const row = document.createElement('div');
      row.className = 'row' + (item.id === state.currentId ? ' active' : '');
      row.addEventListener('click', () => openConversation(item.id));

      const name = document.createElement('div');
      name.className = 'row-name';
      const label = document.createElement('span');
      label.textContent = item.user_name || 'مستخدم';
      name.appendChild(label);
      if (Number(item.unread) > 0) {
        const count = document.createElement('span');
        count.className = 'row-count';
        count.textContent = String(item.unread);
        name.appendChild(count);
      }

      const time = document.createElement('div');
      time.className = 'row-time';
      time.textContent = listTime(item.last_message_at || item.created_at);

      const preview = document.createElement('div');
      preview.className = 'row-preview';
      const prefix = item.last_sender_role === 'admin' ? 'أنت: ' : '';
      preview.textContent = prefix + (item.last_message || 'مفيش رسائل لسه');

      row.append(name, time, preview);
      list.appendChild(row);
    });
  }

  function renderMessages() {
    const box = el('messages');
    const atBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 90;
    box.textContent = '';

    if (!state.messages.length) {
      const empty = document.createElement('p');
      empty.className = 'empty';
      empty.textContent = state.currentId ? 'مفيش رسائل في المحادثة دي' : 'اختار محادثة من القائمة';
      box.appendChild(empty);
      return;
    }

    state.messages.forEach((message) => {
      const bubble = document.createElement('div');
      bubble.className = 'bubble ' + (message.sender_role === 'admin' ? 'out' : 'in');

      const text = document.createElement('span');
      text.textContent = message.body;

      const time = document.createElement('span');
      time.className = 'time';
      time.textContent = timeLabel(message.created_at);

      bubble.append(text, time);
      box.appendChild(bubble);
    });

    if (atBottom) box.scrollTop = box.scrollHeight;
  }

  async function loadConversations(silent) {
    try {
      const payload = await api('/api/admin/support/conversations?page=1&limit=50');
      state.conversations = Array.isArray(payload.data) ? payload.data : [];
      renderList();
      return true;
    } catch (error) {
      if (error.status === 401 || error.status === 403) {
        showLogin('الجلسة انتهت، سجّل الدخول من جديد.');
        return false;
      }
      if (!silent) setStatus(error.message);
      return false;
    }
  }

  async function loadThread() {
    if (!state.currentId || state.loadingThread) return;
    state.loadingThread = true;
    try {
      const payload = await api('/api/admin/support/conversations/' + state.currentId + '/messages?page=1&limit=50');
      state.messages = Array.isArray(payload.data) ? payload.data : [];
      renderMessages();
    } catch (error) {
      if (error.status === 401 || error.status === 403) {
        showLogin('الجلسة انتهت، سجّل الدخول من جديد.');
      } else {
        setStatus(error.message);
      }
    } finally {
      state.loadingThread = false;
    }
  }

  async function openConversation(id) {
    state.currentId = id;
    state.messages = [];
    const item = state.conversations.find((entry) => entry.id === id);
    const name = item && item.user_name ? item.user_name : 'مستخدم';
    el('thread-name').textContent = name;
    el('thread-sub').textContent = item && item.user_phone ? item.user_phone : 'عميل';
    el('thread-avatar').textContent = name.trim().charAt(0) || '؟';
    el('reply').disabled = false;
    renderList();
    await loadThread();
    try {
      await api('/api/admin/support/conversations/' + id + '/read', { method: 'POST' });
    } catch (error) {
      setStatus(error.message);
    }
    await loadConversations(true);
  }

  async function sendReply(event) {
    if (event) event.preventDefault();
    const input = el('reply');
    const body = input.value.trim();
    if (!body || !state.currentId || state.sending) return;

    state.sending = true;
    el('send').disabled = true;
    try {
      const payload = await api('/api/admin/support/conversations/' + state.currentId + '/messages', {
        method: 'POST',
        body: { body },
      });
      input.value = '';
      if (payload.data) {
        state.messages = state.messages.concat([payload.data]);
        renderMessages();
        const box = el('messages');
        box.scrollTop = box.scrollHeight;
      }
      await loadConversations(true);
    } catch (error) {
      setStatus(error.message);
    } finally {
      state.sending = false;
      el('send').disabled = false;
      input.focus();
    }
  }

  function stopPolling() {
    if (state.timer) {
      window.clearInterval(state.timer);
      state.timer = null;
    }
  }

  function startPolling() {
    stopPolling();
    state.timer = window.setInterval(async () => {
      if (document.visibilityState !== 'visible' || !state.token) return;
      await loadConversations(true);
      if (state.currentId) await loadThread();
    }, POLL_MS);
  }

  async function doLogin(event) {
    event.preventDefault();
    const button = el('login-button');
    el('login-error').textContent = '';
    button.disabled = true;
    try {
      const payload = await api('/api/auth/login', {
        method: 'POST',
        body: { phone: el('phone').value.trim(), password: el('password').value },
      });
      const data = payload.data || {};
      if (!data.token) throw new Error('مفيش توكن في رد السيرفر');
      if (!data.user || data.user.role !== 'admin') throw new Error('الحساب ده مش حساب مدير');
      state.token = data.token;
      state.tokenKey = 'afshow_admin_token';
      localStorage.setItem('afshow_admin_token', data.token);
      el('password').value = '';
      await boot();
    } catch (error) {
      el('login-error').textContent = error.message;
    } finally {
      button.disabled = false;
    }
  }

  function logout() {
    if (state.tokenKey) localStorage.removeItem(state.tokenKey);
    state.token = null;
    state.tokenKey = null;
    state.currentId = null;
    state.messages = [];
    state.conversations = [];
    el('messages').textContent = '';
    el('thread-name').textContent = 'اختار محادثة';
    el('thread-sub').textContent = 'من القائمة اللي على اليمين';
    el('thread-avatar').textContent = '؟';
    el('reply').disabled = true;
    showLogin('');
  }

  async function boot() {
    if (!state.token) {
      showLogin('');
      return;
    }
    showApp();
    const ok = await loadConversations(true);
    if (!ok) return;
    startPolling();
  }

  document.addEventListener('DOMContentLoaded', () => {
    const found = findToken();
    if (found) {
      state.token = found.token;
      state.tokenKey = found.key;
    }

    el('login-form').addEventListener('submit', doLogin);
    el('composer').addEventListener('submit', sendReply);
    el('logout').addEventListener('click', logout);
    el('refresh').addEventListener('click', async () => {
      await loadConversations(false);
      if (state.currentId) await loadThread();
    });
    el('reply').addEventListener('keydown', (event) => {
      if (event.key === 'Enter' && !event.shiftKey) {
        event.preventDefault();
        sendReply();
      }
    });
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && state.token) {
        loadConversations(true);
        if (state.currentId) loadThread();
      }
    });

    el('reply').disabled = true;
    boot();
  });
})();
