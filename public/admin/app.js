(function () {
  'use strict';

  const TOKEN_KEYS = ['afshow_admin_token', 'admin_token', 'token', 'auth_token', 'access_token', 'afshow_token'];
  const CURRENCY = 'ريال';
  const DAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];

  const state = {
    token: null,
    tokenKey: null,
    screen: 'home',
    chatId: null,
    chatTimer: null,
    chatFilter: '',
    bookingRange: 'today',
    customers: [],
  };

  const el = (id) => document.getElementById(id);

  const NAV = [
    { id: 'home', label: 'الرئيسية' },
    { id: 'customers', label: 'العملاء' },
    { id: 'providers', label: 'مقدمو الخدمات' },
    { id: 'bookings', label: 'الحجوزات' },
    { id: 'payments', label: 'المدفوعات' },
    { id: 'catalog', label: 'الأقسام والخدمات' },
    { id: 'reports', label: 'التقارير' },
    { id: 'chats', label: 'المحادثات' },
    { id: 'payout', label: 'الحساب البنكي' },
    { id: 'settings', label: 'الإعدادات' },
  ];

  const SUBTITLES = {
    home: 'ملخص سريع لحركة المنصة اليوم',
    customers: 'العملاء وأعداد حجوزاتهم وآخر زيارة وإجمالي الإنفاق',
    providers: 'مقدمو الخدمات وحالة كل نشاط وعدد خدماته',
    bookings: 'كل الحجوزات مع فلترة بالتاريخ والحالة',
    payments: 'رصيد المنصة وطلبات التحويل المعلقة',
    catalog: 'أقسام المنصة وخدماتها وأسعارها',
    reports: 'الإيرادات والعمولة وأعلى مقدمي الخدمات',
    chats: 'محادثات الدعم مع العملاء',
    payout: 'بيانات الحساب البنكي وطلبات السحب',
    settings: 'إعدادات المنصة وطرق الدفع والإشعارات',
  };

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

  function money(value) {
    const number = Number(value || 0);
    return number.toLocaleString('en-US', { maximumFractionDigits: 2 }) + ' ' + CURRENCY;
  }

  function num(value) {
    return Number(value || 0).toLocaleString('en-US');
  }

  function shortDate(value) {
    if (!value) return '—';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '—';
    return date.toLocaleDateString('ar-EG', { day: '2-digit', month: '2-digit', year: 'numeric' });
  }

  function shortTime(value) {
    if (!value) return '';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '';
    return date.toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit', hour12: false });
  }

  function maskedIban(value) {
    if (!value) return '—';
    const clean = String(value).replace(/\s+/g, '');
    if (clean.length <= 8) return clean;
    return clean.slice(0, 4) + ' •••• •••• ' + clean.slice(-4);
  }

  function bookingRef(item) {
    const raw = item.id === undefined || item.id === null ? '' : String(item.id);
    return raw ? '#' + raw.padStart(4, '0') : '—';
  }

  function cell(text, className) {
    const td = document.createElement('td');
    if (className) td.className = className;
    td.textContent = text === undefined || text === null || text === '' ? '—' : String(text);
    return td;
  }

  function statusPill(status) {
    const map = {
      pending: ['بانتظار الرد', 'amber'],
      accepted: ['مؤكد', 'green'],
      completed: ['مكتمل', 'green'],
      rejected: ['مرفوض', 'red'],
      cancelled: ['ملغي', 'grey'],
      approved: ['مفعل', 'green'],
    };
    const entry = map[status] || [status || '—', 'grey'];
    const span = document.createElement('span');
    span.className = 'pill ' + entry[1];
    span.textContent = entry[0];
    return span;
  }

  function pillCell(status) {
    const td = document.createElement('td');
    td.appendChild(statusPill(status));
    return td;
  }

  function plainPill(text, tone) {
    const td = document.createElement('td');
    const span = document.createElement('span');
    span.className = 'pill ' + (tone || 'grey');
    span.textContent = text;
    td.appendChild(span);
    return td;
  }

  function buttonCell(label, onClick, extraClass) {
    const td = document.createElement('td');
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'btn' + (extraClass ? ' ' + extraClass : '');
    button.textContent = label;
    button.addEventListener('click', onClick);
    td.appendChild(button);
    return td;
  }

  function renderTable(container, headers, rows, emptyText) {
    container.textContent = '';
    if (!rows.length) {
      const empty = document.createElement('p');
      empty.className = 'empty';
      empty.textContent = emptyText || 'مفيش بيانات لعرضها';
      container.appendChild(empty);
      return;
    }
    const table = document.createElement('table');
    const thead = document.createElement('thead');
    const headRow = document.createElement('tr');
    headers.forEach((header) => {
      const th = document.createElement('th');
      th.textContent = header;
      headRow.appendChild(th);
    });
    thead.appendChild(headRow);
    const tbody = document.createElement('tbody');
    rows.forEach((cells) => {
      const tr = document.createElement('tr');
      cells.forEach((item) => tr.appendChild(item));
      tbody.appendChild(tr);
    });
    table.append(thead, tbody);
    container.appendChild(table);
  }

  function statCard(label, value, hint) {
    const box = document.createElement('div');
    box.className = 'stat';
    const l = document.createElement('div');
    l.className = 'label';
    l.textContent = label;
    const v = document.createElement('div');
    v.className = 'value';
    v.textContent = value;
    box.append(l, v);
    if (hint) {
      const h = document.createElement('div');
      h.className = 'hint';
      h.textContent = hint;
      box.appendChild(h);
    }
    return box;
  }

  function summaryRow(label, value, hint) {
    const row = document.createElement('div');
    row.className = 'summary-row';
    const left = document.createElement('div');
    const l = document.createElement('span');
    l.className = 'summary-label';
    l.textContent = label;
    left.appendChild(l);
    if (hint) {
      const h = document.createElement('span');
      h.className = 'summary-hint';
      h.textContent = hint;
      left.appendChild(h);
    }
    const v = document.createElement('span');
    v.className = 'summary-value';
    v.textContent = value;
    row.append(left, v);
    return row;
  }

  function buildNav() {
    const nav = el('nav');
    nav.textContent = '';
    NAV.forEach((item) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'nav-item' + (state.screen === item.id ? ' active' : '');
      const dot = document.createElement('span');
      dot.className = 'dot';
      const label = document.createElement('span');
      label.textContent = item.label;
      button.append(dot, label);
      button.addEventListener('click', () => show(item.id));
      nav.appendChild(button);
    });
  }

  function show(screen) {
    state.screen = screen;
    buildNav();
    document.querySelectorAll('.view').forEach((view) => {
      view.hidden = view.id !== 'view-' + screen;
    });
    el('page-title').textContent = (NAV.find((item) => item.id === screen) || {}).label || '';
    el('page-sub').textContent = SUBTITLES[screen] || '';
    if (screen === 'chats') startChatPolling();
    else stopChatPolling();
    loadScreen(screen);
  }

  function loadScreen(screen) {
    setStatus('');
    if (screen === 'home') loadHome();
    if (screen === 'customers') loadCustomers();
    if (screen === 'providers') loadProviders();
    if (screen === 'bookings') loadBookings();
    if (screen === 'payments') loadPayments();
    if (screen === 'catalog') loadCatalog();
    if (screen === 'reports') loadReports();
    if (screen === 'chats') loadChatList(true);
    if (screen === 'payout') loadPayout();
    if (screen === 'settings') loadSettings();
  }

  async function loadHome() {
    const box = el('home-stats');
    box.textContent = '';
    try {
      const data = (await api('/api/admin/overview')).data || {};
      box.append(
        statCard('حجوزات اليوم', num(data.bookings_today), 'إجمالي الحجوزات ' + num(data.bookings_total)),
        statCard('قيد الانتظار', num(data.bookings_pending), 'طلبات مقدمين جديدة ' + num(data.providers_pending)),
        statCard('مكتملة', num(data.bookings_completed)),
        statCard('إيراد الشهر', money(data.revenue_month), 'اليوم ' + money(data.revenue_today))
      );
      el('home-support-count').textContent = num(data.support_unread);
      el('home-support-sub').textContent = Number(data.support_unread) > 0
        ? 'عندك ' + num(data.support_unread) + ' رسالة لم يتم الرد عليها'
        : 'مفيش رسائل غير مقروءة';
    } catch (error) {
      setStatus(error.message);
    }

    try {
      const payload = await api('/api/admin/bookings?page=1&limit=6');
      const rows = (payload.data || []).map((item) => [
        cell(bookingRef(item)),
        cell(item.customer && item.customer.name ? item.customer.name : '—', 'cell-strong'),
        cell(item.provider && item.provider.business_name ? item.provider.business_name : '—'),
        cell(shortDate(item.scheduled_at) + ' ' + shortTime(item.scheduled_at)),
        pillCell(item.status),
      ]);
      renderTable(el('home-bookings'), ['رقم الحجز', 'العميل', 'مقدم الخدمة', 'التاريخ', 'الحالة'], rows, 'مفيش حجوزات لسه');
    } catch (error) {
      setStatus(error.message);
    }

    try {
      const payload = await api('/api/admin/providers?status=pending&page=1&limit=6');
      const rows = (payload.data || []).map((item) => [
        cell(item.business_name || item.owner_name || '—', 'cell-strong'),
        cell(item.owner_name || '—'),
        cell(item.category || '—'),
        pillCell(item.status),
      ]);
      renderTable(el('home-providers'), ['النشاط', 'صاحب النشاط', 'القسم', 'الحالة'], rows, 'مفيش طلبات جديدة');
    } catch (error) {
      setStatus(error.message);
    }
  }

  function rangeDates(range) {
    const now = new Date();
    const iso = (date) => {
      const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
      return local.toISOString().slice(0, 10);
    };
    if (range === 'today') return { from: iso(now), to: iso(now) };
    if (range === 'week') {
      const start = new Date(now);
      start.setDate(start.getDate() - start.getDay());
      return { from: iso(start), to: iso(now) };
    }
    if (range === 'month') {
      const start = new Date(now.getFullYear(), now.getMonth(), 1);
      return { from: iso(start), to: iso(now) };
    }
    return {};
  }

  function buildRangeBar() {
    const bar = el('booking-range');
    bar.textContent = '';
    [['today', 'اليوم'], ['week', 'الأسبوع'], ['month', 'الشهر'], ['all', 'الكل']].forEach(([id, label]) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = label;
      if (state.bookingRange === id) button.className = 'active';
      button.addEventListener('click', () => {
        state.bookingRange = id;
        buildRangeBar();
        loadBookings();
      });
      bar.appendChild(button);
    });
  }

  async function loadBookings() {
    buildRangeBar();
    const select = el('booking-status');
    if (!select.dataset.ready) {
      [['', 'كل الحالات'], ['pending', 'بانتظار الرد'], ['accepted', 'مؤكد'], ['completed', 'مكتمل'], ['rejected', 'مرفوض'], ['cancelled', 'ملغي']].forEach(([value, label]) => {
        const option = document.createElement('option');
        option.value = value;
        option.textContent = label;
        select.appendChild(option);
      });
      select.dataset.ready = '1';
      select.addEventListener('change', () => loadBookings());
    }

    try {
      const data = (await api('/api/admin/overview')).data || {};
      const stats = el('booking-stats');
      stats.textContent = '';
      stats.append(
        statCard('حجوزات اليوم', num(data.bookings_today)),
        statCard('قيد الانتظار', num(data.bookings_pending)),
        statCard('مكتملة', num(data.bookings_completed))
      );
    } catch (error) {
      setStatus(error.message);
    }

    const dates = rangeDates(state.bookingRange);
    const params = new URLSearchParams({ page: '1', limit: '50' });
    if (dates.from) params.set('from', dates.from);
    if (dates.to) params.set('to', dates.to);
    if (select.value) params.set('status', select.value);

    try {
      const payload = await api('/api/admin/bookings?' + params.toString());
      const rows = (payload.data || []).map((item) => [
        cell(bookingRef(item), 'cell-strong'),
        cell(item.customer && item.customer.name ? item.customer.name : '—'),
        cell(item.provider && item.provider.business_name ? item.provider.business_name : '—'),
        cell(shortDate(item.scheduled_at) + ' ' + shortTime(item.scheduled_at)),
        pillCell(item.status),
      ]);
      renderTable(el('bookings-table'), ['رقم الحجز', 'العميل', 'مقدم الخدمة', 'التاريخ', 'الحالة'], rows, 'مفيش حجوزات في الفترة دي');
    } catch (error) {
      setStatus(error.message);
    }
  }

  async function loadProviders() {
    const select = el('provider-status');
    if (!select.dataset.ready) {
      [['', 'كل الحالات'], ['pending', 'بانتظار المراجعة'], ['approved', 'مفعل'], ['rejected', 'مرفوض']].forEach(([value, label]) => {
        const option = document.createElement('option');
        option.value = value;
        option.textContent = label;
        select.appendChild(option);
      });
      select.dataset.ready = '1';
      select.addEventListener('change', () => loadProviders());

      let timer = null;
      el('provider-q').addEventListener('input', () => {
        window.clearTimeout(timer);
        timer = window.setTimeout(() => loadProviders(), 350);
      });
    }

    const params = new URLSearchParams({ page: '1', limit: '50' });
    if (select.value) params.set('status', select.value);
    const query = el('provider-q').value.trim();
    if (query) params.set('q', query);

    try {
      const payload = await api('/api/admin/providers?' + params.toString());
      const rows = (payload.data || []).map((item) => {
        const tr = [
          cell(item.business_name || '—', 'cell-strong'),
          cell(item.owner_name || '—'),
          cell(item.category || '—'),
          cell(num(item.services_count) + (Number(item.active_services_count) ? ' (' + num(item.active_services_count) + ' مفعلة)' : '')),
          pillCell(item.status),
        ];
        if (item.status === 'pending') {
          tr.push(buttonCell('قبول', () => decideProvider(item.id, 'approve'), 'primary'));
          tr.push(buttonCell('رفض', () => decideProvider(item.id, 'reject'), 'danger'));
        } else {
          tr.push(cell('—'));
          tr.push(cell('—'));
        }
        return tr;
      });
      renderTable(el('providers-table'), ['النشاط', 'صاحب النشاط', 'القسم', 'عدد الخدمات', 'الحالة', 'قبول', 'رفض'], rows, 'مفيش مقدمي خدمة');
    } catch (error) {
      setStatus(error.message);
    }
  }

  async function decideProvider(id, action) {
    let body;
    if (action === 'reject') {
      const reason = window.prompt('سبب الرفض (هيظهر لمقدم الخدمة)');
      if (!reason || reason.trim().length < 3) return;
      body = { reason: reason.trim() };
    }
    try {
      await api('/api/admin/providers/' + id + '/' + action, { method: 'POST', body });
      await loadProviders();
    } catch (error) {
      setStatus(error.message);
    }
  }

  async function loadCustomers() {
    try {
      const data = (await api('/api/admin/overview')).data || {};
      const stats = el('customer-stats');
      stats.textContent = '';
      stats.append(
        statCard('إجمالي العملاء', num(data.customers)),
        statCard('عملاء جدد هذا الشهر', num(data.new_customers_month))
      );
    } catch (error) {
      setStatus(error.message);
    }

    const search = el('customer-q');
    if (!search.dataset.ready) {
      search.dataset.ready = '1';
      let timer = null;
      search.addEventListener('input', () => {
        window.clearTimeout(timer);
        timer = window.setTimeout(() => loadCustomers(), 350);
      });
    }

    const params = new URLSearchParams({ page: '1', limit: '50' });
    if (search.value.trim()) params.set('q', search.value.trim());

    try {
      const payload = await api('/api/admin/customers?' + params.toString());
      state.customers = payload.data || [];
      const rows = state.customers.map((item) => [
        cell(item.name || '—', 'cell-strong'),
        cell(num(item.bookings_count)),
        cell(shortDate(item.last_visit_at)),
        cell(money(item.spend)),
        plainPill(item.is_active ? 'نشط' : 'موقوف', item.is_active ? 'green' : 'grey'),
      ]);
      renderTable(el('customers-table'), ['العميل', 'عدد الحجوزات', 'آخر زيارة', 'إجمالي الإنفاق', 'الحالة'], rows, 'مفيش عملاء');
    } catch (error) {
      setStatus(error.message);
    }

    try {
      const payload = await api('/api/admin/users');
      const rows = (payload.data || []).map((item) => {
        const role = item.role === 'customer' ? 'عميل' : item.role === 'provider' ? 'مقدم خدمة' : item.role === 'admin' ? 'مدير' : item.role || '—';
        return [
          cell(item.name || '—', 'cell-strong'),
          cell(item.phone || '—'),
          cell(role),
          pillCell(item.is_active ? 'approved' : 'cancelled'),
          cell(shortDate(item.created_at)),
          buttonCell(item.is_active ? 'إيقاف' : 'تفعيل', () => setUserStatus(item.id, !item.is_active), item.is_active ? 'danger' : ''),
        ];
      });
      renderTable(el('accounts-table'), ['الاسم', 'الجوال', 'الدور', 'الحالة', 'تاريخ التسجيل', 'إجراء'], rows, 'مفيش مستخدمين');
    } catch (error) {
      setStatus(error.message);
    }
  }

  async function setUserStatus(id, isActive) {
    try {
      await api('/api/admin/users/' + id + '/status', { method: 'PATCH', body: { is_active: isActive } });
      await loadCustomers();
    } catch (error) {
      setStatus(error.message);
    }
  }

  function exportCustomers() {
    if (!state.customers.length) {
      setStatus('مفيش عملاء للتصدير');
      return;
    }
    const lines = ['العميل,الجوال,عدد الحجوزات,آخر زيارة,إجمالي الإنفاق,الحالة'];
    state.customers.forEach((item) => {
      lines.push([
        '"' + String(item.name || '').replace(/"/g, '""') + '"',
        '"' + String(item.phone || '') + '"',
        item.bookings_count,
        item.last_visit_at ? String(item.last_visit_at).slice(0, 10) : '',
        item.spend,
        item.is_active ? 'نشط' : 'موقوف',
      ].join(','));
    });
    const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = 'customers.csv';
    link.click();
    URL.revokeObjectURL(link.href);
  }

  async function loadPayments() {
    try {
      const data = (await api('/api/admin/payments')).data || {};
      const account = data.account || {};
      const summary = data.summary || {};

      const stats = el('payment-stats');
      stats.textContent = '';
      stats.append(
        statCard('طلبات تحويل معلقة', num(summary.pending_count), money(summary.pending_total) + ' بانتظار الاعتماد'),
        statCard('إجمالي المدفوعات هذا الشهر', money(summary.month_paid)),
        statCard('رصيد حساب المنصة', money(account.balance))
      );

      el('pay-balance').textContent = money(account.balance);
      el('pay-iban').textContent = maskedIban(account.iban);
      el('pay-holder').textContent = [account.account_holder, account.bank_name].filter(Boolean).join(' • ') || '—';

      const list = el('payment-summary');
      list.textContent = '';
      list.append(
        summaryRow('رصيد المنصة', money(account.balance), 'محفوظ في جدول حساب المنصة'),
        summaryRow('طلبات معلقة', num(summary.pending_count), money(summary.pending_total)),
        summaryRow('مدفوعات الشهر', money(summary.month_paid), 'تحويلات مكتملة هذا الشهر'),
        summaryRow('آخر تحديث للرصيد', shortDate(account.updated_at))
      );

      const rows = (data.transfers || []).map((item) => {
        const tr = [
          cell(item.provider_name || 'المنصة', 'cell-strong'),
          cell(money(item.amount)),
          pillCell(item.status === 'pending' ? 'pending' : 'completed'),
        ];
        if (item.status === 'pending') {
          tr.push(buttonCell('اعتماد', () => approveTransfer(item.id), 'primary'));
        } else {
          tr.push(cell('—'));
        }
        return tr;
      });
      renderTable(el('payments-table'), ['مقدم الخدمة', 'المبلغ', 'الحالة', 'الإجراء'], rows, 'مفيش تحويلات لسه');
    } catch (error) {
      setStatus(error.message);
    }
  }

  async function approveTransfer(id) {
    try {
      await api('/api/admin/payments/transfers/' + id + '/approve', { method: 'POST' });
      await loadPayments();
    } catch (error) {
      setStatus(error.message);
    }
  }

  async function loadCatalog() {
    try {
      const payload = await api('/api/admin/categories');
      const rows = (payload.data || []).map((item) => {
        const tr = [
          cell(item.name || '—', 'cell-strong'),
          cell(num(item.services_count)),
          cell(money(item.avg_price)),
          plainPill(item.is_active ? 'مفعل' : 'معطل', item.is_active ? 'green' : 'grey'),
        ];
        tr.push(buttonCell(item.is_active ? 'إيقاف' : 'تفعيل', () => toggleCategory(item.id), item.is_active ? 'danger' : ''));
        return tr;
      });
      renderTable(el('categories-table'), ['القسم', 'عدد الخدمات', 'متوسط السعر', 'الحالة', 'إجراء'], rows, 'مفيش أقسام');
    } catch (error) {
      setStatus(error.message);
    }

    const search = el('service-q');
    const active = el('service-active');
    if (!search.dataset.ready) {
      search.dataset.ready = '1';
      let timer = null;
      search.addEventListener('input', () => {
        window.clearTimeout(timer);
        timer = window.setTimeout(() => loadServices(), 350);
      });
      active.addEventListener('change', () => loadServices());
    }

    await loadServices();
  }

  async function loadServices() {
    const params = new URLSearchParams({ page: '1', limit: '50' });
    const query = el('service-q').value.trim();
    if (query) params.set('q', query);
    if (el('service-active').value) params.set('active', el('service-active').value);

    try {
      const payload = await api('/api/admin/services?' + params.toString());
      const rows = (payload.data || []).map((item) => {
        const statePill = document.createElement('td');
        const span = document.createElement('span');
        span.className = 'pill ' + (item.is_active ? 'green' : 'grey');
        span.textContent = item.is_active ? 'مفعل' : 'معطل';
        statePill.appendChild(span);
        return [
          cell(item.name || '—', 'cell-strong'),
          cell(item.provider && item.provider.business_name ? item.provider.business_name : '—'),
          cell(item.category || '—'),
          cell(money(item.price)),
          cell(item.duration_minutes ? item.duration_minutes + ' دقيقة' : '—'),
          statePill,
          buttonCell(item.is_active ? 'إيقاف' : 'تفعيل', () => toggleService(item.id), item.is_active ? 'danger' : ''),
        ];
      });
      renderTable(el('services-table'), ['الخدمة', 'مقدم الخدمة', 'القسم', 'السعر', 'المدة', 'الحالة', 'إجراء'], rows, 'مفيش خدمات');
    } catch (error) {
      setStatus(error.message);
    }
  }

  async function toggleService(id) {
    try {
      await api('/api/admin/services/' + id + '/toggle', { method: 'PATCH' });
      await loadServices();
    } catch (error) {
      setStatus(error.message);
    }
  }

  async function toggleCategory(id) {
    try {
      await api('/api/admin/categories/' + id + '/toggle', { method: 'PATCH' });
      await loadCatalog();
    } catch (error) {
      setStatus(error.message);
    }
  }

  async function addCategory() {
    const name = window.prompt('اسم القسم الجديد');
    if (!name || name.trim().length < 2) return;
    try {
      await api('/api/admin/categories', { method: 'POST', body: { name: name.trim() } });
      await loadCatalog();
    } catch (error) {
      setStatus(error.message);
    }
  }

  async function loadReports() {
    try {
      const data = (await api('/api/admin/revenue?months=6')).data || {};
      const totals = data.totals || {};

      const stats = el('report-stats');
      stats.textContent = '';
      stats.append(
        statCard('إجمالي الإيرادات', money(totals.all_time), 'هذا الشهر ' + money(totals.month)),
        statCard('عمولة المنصة', money(totals.commission), 'بنسبة ' + num(totals.commission_percent) + '% من الإجمالي'),
        statCard('إجمالي المستخدمين', num(totals.users))
      );
      el('report-note').textContent = 'العمولة محسوبة من نسبة العمولة في الإعدادات';

      const chart = el('revenue-chart');
      chart.textContent = '';
      const monthly = data.monthly || [];
      const max = Math.max.apply(null, monthly.map((item) => Number(item.total) || 0).concat([1]));
      monthly.forEach((item) => {
        const bar = document.createElement('div');
        bar.className = 'bar';
        const value = document.createElement('div');
        value.className = 'bar-value';
        value.textContent = num(item.total);
        const fill = document.createElement('div');
        fill.className = 'bar-fill';
        fill.style.height = Math.max(4, Math.round((Number(item.total) / max) * 150)) + 'px';
        const label = document.createElement('div');
        label.className = 'bar-label';
        label.textContent = item.month;
        bar.append(value, fill, label);
        chart.appendChild(bar);
      });
      if (!monthly.length) {
        const empty = document.createElement('p');
        empty.className = 'empty';
        empty.textContent = 'مفيش إيرادات مسجلة لسه';
        chart.appendChild(empty);
      }

      const rows = (data.top_providers || []).map((item) => [
        cell(item.name || '—', 'cell-strong'),
        cell(money(item.total)),
        cell(num(item.bookings)),
      ]);
      renderTable(el('top-providers'), ['المقدم', 'الإيرادات', 'الحجوزات'], rows, 'مفيش بيانات');
    } catch (error) {
      setStatus(error.message);
    }
  }

  async function loadChatList(silent) {
    try {
      const payload = await api('/api/admin/support/conversations?page=1&limit=50');
      const list = el('chat-list');
      list.textContent = '';
      const all = payload.data || [];
      const filter = state.chatFilter.trim();
      const conversations = filter
        ? all.filter((item) => String(item.user_name || '').indexOf(filter) >= 0 || String(item.user_phone || '').indexOf(filter) >= 0)
        : all;

      const unreadTotal = all.reduce((sum, item) => sum + Number(item.unread || 0), 0);
      el('chat-count').textContent = all.length ? num(all.length) + ' محادثة • ' + num(unreadTotal) + ' غير مقروءة' : '—';

      if (!conversations.length) {
        const empty = document.createElement('p');
        empty.className = 'empty';
        empty.textContent = filter ? 'مفيش نتائج للبحث ده' : 'مفيش محادثات لسه';
        list.appendChild(empty);
        return;
      }
      conversations.forEach((item) => {
        const row = document.createElement('div');
        row.className = 'chat-row' + (item.id === state.chatId ? ' active' : '');
        row.addEventListener('click', () => openChat(item.id));
        const name = document.createElement('div');
        name.className = 'name';
        const label = document.createElement('span');
        label.textContent = item.user_name || 'مستخدم';
        name.appendChild(label);
        if (Number(item.unread) > 0) {
          const badge = document.createElement('span');
          badge.className = 'pill purple';
          badge.textContent = String(item.unread);
          name.appendChild(badge);
        }
        const preview = document.createElement('div');
        preview.className = 'preview';
        preview.textContent = (item.last_sender_role === 'admin' ? 'أنت: ' : '') + (item.last_message || 'مفيش رسائل');
        row.append(name, preview);
        list.appendChild(row);
      });
    } catch (error) {
      if (!silent) setStatus(error.message);
    }
  }

  async function openChat(id) {
    state.chatId = id;
    try {
      const item = (await api('/api/admin/support/conversations/' + id)).data || {};
      el('chat-name').textContent = item.user_name || 'مستخدم';
      el('chat-sub').textContent = item.user_phone || 'عميل';
      el('chat-avatar').textContent = (item.user_name || '؟').trim().charAt(0);
      el('chat-reply').disabled = false;
      await loadChatThread();
      await api('/api/admin/support/conversations/' + id + '/read', { method: 'POST' });
      await loadChatList(true);
    } catch (error) {
      setStatus(error.message);
    }
  }

  async function loadChatThread() {
    if (!state.chatId) return;
    try {
      const payload = await api('/api/admin/support/conversations/' + state.chatId + '/messages?page=1&limit=50');
      const box = el('chat-messages');
      const atBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 90;
      box.textContent = '';
      const messages = payload.data || [];
      if (!messages.length) {
        const empty = document.createElement('p');
        empty.className = 'empty';
        empty.textContent = 'مفيش رسائل في المحادثة دي';
        box.appendChild(empty);
        return;
      }
      messages.forEach((message) => {
        const bubble = document.createElement('div');
        bubble.className = 'bubble ' + (message.sender_role === 'admin' ? 'out' : 'in');
        const text = document.createElement('span');
        text.textContent = message.body;
        const time = document.createElement('span');
        time.className = 'time';
        time.textContent = shortTime(message.created_at);
        bubble.append(text, time);
        box.appendChild(bubble);
      });
      if (atBottom) box.scrollTop = box.scrollHeight;
    } catch (error) {
      setStatus(error.message);
    }
  }

  async function sendChatReply(event) {
    if (event) event.preventDefault();
    const input = el('chat-reply');
    const body = input.value.trim();
    if (!body || !state.chatId) return;
    el('chat-send').disabled = true;
    try {
      await api('/api/admin/support/conversations/' + state.chatId + '/messages', {
        method: 'POST',
        body: { body },
      });
      input.value = '';
      await loadChatThread();
      const box = el('chat-messages');
      box.scrollTop = box.scrollHeight;
      await loadChatList(true);
    } catch (error) {
      setStatus(error.message);
    } finally {
      el('chat-send').disabled = false;
    }
  }

  function startChatPolling() {
    stopChatPolling();
    state.chatTimer = window.setInterval(() => {
      if (document.visibilityState !== 'visible' || !state.token) return;
      loadChatList(true);
      if (state.chatId) loadChatThread();
    }, 6000);
  }

  function stopChatPolling() {
    if (state.chatTimer) {
      window.clearInterval(state.chatTimer);
      state.chatTimer = null;
    }
  }

  async function loadPayout() {
    try {
      const data = (await api('/api/admin/payout')).data || {};
      const account = data.account || {};
      el('bank-balance').textContent = money(account.balance);
      el('bank-iban').textContent = maskedIban(account.iban);
      el('bank-holder').textContent = [account.account_holder, account.bank_name].filter(Boolean).join(' • ') || '—';
      el('payout-holder').value = account.account_holder || '';
      el('payout-bank').value = account.bank_name || '';
      el('payout-iban').value = account.iban || '';

      const rows = (data.transfers || []).map((item) => [
        cell(shortDate(item.created_at)),
        cell(money(item.amount), 'cell-strong'),
        cell(maskedIban(item.iban)),
        pillCell(item.status === 'pending' ? 'pending' : 'completed'),
        cell(item.note || '—'),
      ]);
      renderTable(el('transfers-table'), ['التاريخ', 'المبلغ', 'الآيبان', 'الحالة', 'ملاحظة'], rows, 'مفيش تحويلات لسه');
    } catch (error) {
      setStatus(error.message);
    }
  }

  async function savePayout(event) {
    event.preventDefault();
    el('payout-msg').textContent = '';
    try {
      await api('/api/admin/payout', {
        method: 'PUT',
        body: {
          account_holder: el('payout-holder').value.trim(),
          bank_name: el('payout-bank').value.trim(),
          iban: el('payout-iban').value.trim(),
        },
      });
      await loadPayout();
    } catch (error) {
      el('payout-msg').textContent = error.message;
    }
  }

  async function requestTransfer(event) {
    event.preventDefault();
    el('transfer-msg').textContent = '';
    try {
      await api('/api/admin/payout/transfers', {
        method: 'POST',
        body: {
          amount: Number(el('transfer-amount').value),
          note: el('transfer-note').value.trim(),
        },
      });
      el('transfer-amount').value = '';
      el('transfer-note').value = '';
      await loadPayout();
    } catch (error) {
      el('transfer-msg').textContent = error.message;
    }
  }

  function fillDayOptions() {
    const select = el('set-day');
    if (select.dataset.ready) return;
    DAYS.forEach((label, index) => {
      const option = document.createElement('option');
      option.value = String(index);
      option.textContent = label;
      select.appendChild(option);
    });
    select.dataset.ready = '1';
  }

  function readToggles() {
    return {
      payments_mada: el('pm-mada').checked,
      payments_cards: el('pm-cards').checked,
      payments_apple_pay: el('pm-apple').checked,
      payments_cash: el('pm-cash').checked,
      notify_bookings: el('nt-bookings').checked,
      notify_payments: el('nt-payments').checked,
      notify_messages: el('nt-messages').checked,
    };
  }

  async function loadSettings() {
    fillDayOptions();
    try {
      const data = (await api('/api/admin/settings')).data || {};
      el('set-name').value = data.platform_name || '';
      el('set-phone').value = data.support_phone || '';
      el('set-email').value = data.support_email || '';
      el('set-commission').value = data.commission_percent === undefined ? 0 : data.commission_percent;
      el('set-day').value = String(data.weekly_transfer_day === undefined ? 1 : data.weekly_transfer_day);
      el('set-maintenance').checked = Boolean(data.maintenance_mode);
      el('pm-mada').checked = data.payments_mada !== false;
      el('pm-cards').checked = data.payments_cards !== false;
      el('pm-apple').checked = data.payments_apple_pay !== false;
      el('pm-cash').checked = data.payments_cash !== false;
      el('nt-bookings').checked = data.notify_bookings !== false;
      el('nt-payments').checked = data.notify_payments !== false;
      el('nt-messages').checked = data.notify_messages !== false;
    } catch (error) {
      setStatus(error.message);
    }
  }

  async function saveSettings(event, targetMessage) {
    if (event) event.preventDefault();
    const box = el(targetMessage || 'settings-msg');
    box.textContent = '';
    try {
      await api('/api/admin/settings', {
        method: 'PUT',
        body: Object.assign(
          {
            platform_name: el('set-name').value.trim(),
            support_phone: el('set-phone').value.trim(),
            support_email: el('set-email').value.trim(),
            commission_percent: Number(el('set-commission').value || 0),
            weekly_transfer_day: Number(el('set-day').value || 1),
            maintenance_mode: el('set-maintenance').checked,
          },
          readToggles()
        ),
      });
      await loadSettings();
    } catch (error) {
      box.textContent = error.message;
    }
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
      el('who').textContent = data.user.name || 'مدير';
      await boot();
    } catch (error) {
      el('login-error').textContent = error.message;
    } finally {
      button.disabled = false;
    }
  }

  function showLogin(message) {
    stopChatPolling();
    el('views').hidden = true;
    el('login-view').hidden = false;
    el('logout').hidden = true;
    el('refresh').hidden = true;
    el('login-error').textContent = message || '';
    setStatus('');
  }

  function logout() {
    if (state.tokenKey) localStorage.removeItem(state.tokenKey);
    state.token = null;
    state.tokenKey = null;
    state.chatId = null;
    el('who').textContent = '';
    showLogin('');
  }

  async function boot() {
    if (!state.token) {
      showLogin('');
      return;
    }
    el('login-view').hidden = true;
    el('views').hidden = false;
    el('logout').hidden = false;
    el('refresh').hidden = false;
    if (!el('who').textContent) el('who').textContent = 'مدير النظام';
    show(state.screen);
  }

  document.addEventListener('DOMContentLoaded', () => {
    const found = findToken();
    if (found) {
      state.token = found.token;
      state.tokenKey = found.key;
    }

    el('login-form').addEventListener('submit', doLogin);
    el('chat-form').addEventListener('submit', sendChatReply);
    el('payout-form').addEventListener('submit', savePayout);
    el('transfer-form').addEventListener('submit', requestTransfer);
    el('settings-form').addEventListener('submit', (event) => saveSettings(event, 'settings-msg'));
    el('toggles-save').addEventListener('click', () => saveSettings(null, 'toggles-msg'));
    el('category-add').addEventListener('click', addCategory);
    el('customer-export').addEventListener('click', exportCustomers);
    el('home-all-bookings').addEventListener('click', () => show('bookings'));
    el('home-all-providers').addEventListener('click', () => show('providers'));
    el('home-support-open').addEventListener('click', () => show('chats'));
    el('logout').addEventListener('click', logout);
    el('refresh').addEventListener('click', () => loadScreen(state.screen));
    el('chat-q').addEventListener('input', () => {
      state.chatFilter = el('chat-q').value;
      loadChatList(true);
    });
    el('chat-reply').addEventListener('keydown', (event) => {
      if (event.key === 'Enter' && !event.shiftKey) {
        event.preventDefault();
        sendChatReply();
      }
    });

    el('chat-reply').disabled = true;
    buildNav();
    boot();
  });
})();
