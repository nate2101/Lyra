/* Aurelia online banking demo — fully client-side, persisted in localStorage. */
(function () {
  'use strict';

  const A = window.Aurelia;
  if (!A) return;

  /* ------------------------------------------------------------------ */
  /* Session                                                             */
  /* ------------------------------------------------------------------ */

  const params = new URLSearchParams(window.location.search);

  if (params.get('demo') === '1') {
    A.writeSession({
      name: A.DEMO.name,
      email: A.DEMO.email,
      signedInAt: new Date().toISOString()
    }, true);
  }

  const session = A.readSession();
  if (!session || !session.email) {
    window.location.replace('login.html');
    return;
  }

  if (params.get('demo') === '1' || params.get('welcome')) {
    try {
      window.history.replaceState(null, '', window.location.pathname + window.location.hash);
    } catch (error) { /* file:// URLs may disallow this */ }
  }

  /* ------------------------------------------------------------------ */
  /* State                                                               */
  /* ------------------------------------------------------------------ */

  const STORAGE_KEY = A.stateKey(session.email);
  let state = A.read(STORAGE_KEY, null);

  function isValidState(candidate) {
    return !!(
      candidate &&
      candidate.version === 1 &&
      candidate.user &&
      candidate.user.email &&
      candidate.user.email.toLowerCase() === String(session.email).toLowerCase() &&
      Array.isArray(candidate.accounts) &&
      Array.isArray(candidate.transactions)
    );
  }

  function fillDefaults() {
    if (!state.settings) state.settings = { hideBalances: false };
    if (typeof state.settings.hideBalances !== 'boolean') state.settings.hideBalances = false;
    if (!Array.isArray(state.transfers)) state.transfers = [];
    if (!Array.isArray(state.scheduledTransfers)) state.scheduledTransfers = [];
    if (!Array.isArray(state.notifications)) state.notifications = [];
    if (!Array.isArray(state.recipients)) state.recipients = [];
    if (!Array.isArray(state.goals)) state.goals = [];
    if (!Array.isArray(state.bills)) state.bills = [];
    if (!Array.isArray(state.monthlyHistory)) state.monthlyHistory = [];
    if (!state.cards) state.cards = {};
    if (!state.user || !state.user.name) state.user = { name: session.name || 'Member', email: session.email };
    state.user.name = session.name || state.user.name;
  }

  if (!isValidState(state)) {
    state = A.createInitialState({ name: session.name || A.DEMO.name, email: session.email });
  }
  fillDefaults();

  function saveState() {
    A.write(STORAGE_KEY, state);
  }
  saveState();

  /* ------------------------------------------------------------------ */
  /* Small helpers                                                       */
  /* ------------------------------------------------------------------ */

  const esc = A.escapeHTML;
  const ic = function (name, size, extraClass) { return A.icon(name, size || 18, extraClass); };
  const $ = function (sel, root) { return (root || document).querySelector(sel); };
  const $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };
  const clamp = function (n, min, max) { return Math.min(max, Math.max(min, n)); };
  const round2 = function (n) { return Math.round((Number(n) || 0) * 100) / 100; };
  const sumBy = function (list, fn) { return list.reduce(function (acc, item) { return acc + (Number(fn(item)) || 0); }, 0); };

  function accountById(id) {
    return state.accounts.find(function (a) { return a.id === id; }) || null;
  }

  function recipientById(id) {
    return state.recipients.find(function (r) { return r.id === id; }) || null;
  }

  function categoryColor(category) {
    return (A.CATEGORY_COLORS && A.CATEGORY_COLORS[category]) || '#A7B3AA';
  }

  function categoryIcon(category) {
    return (A.CATEGORY_ICONS && A.CATEGORY_ICONS[category]) || 'circle-dollar-sign';
  }

  function shortDate(value) {
    return A.fmtDate(value, { month: 'short', day: 'numeric' });
  }

  function longDate(value) {
    return A.fmtDate(value, { month: 'long', day: 'numeric', year: 'numeric' });
  }

  function bal(value, opts) {
    if (state.settings.hideBalances) return '••••••';
    return A.money(value, opts);
  }

  function totalCash() {
    return round2(sumBy(state.accounts.filter(function (a) { return a.type !== 'credit'; }), function (a) { return a.balance; }));
  }

  function netWorth() {
    return round2(sumBy(state.accounts, function (a) { return a.balance; }));
  }

  function creditAccount() {
    return state.accounts.find(function (a) { return a.type === 'credit'; }) || null;
  }

  function inCurrentMonth(value) {
    const d = new Date(value);
    const now = new Date();
    return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
  }

  function monthTotals() {
    let income = 0;
    let spent = 0;
    const byCategory = {};
    state.transactions.forEach(function (tx) {
      if (!inCurrentMonth(tx.date) || tx.category === 'Transfer') return;
      if (tx.amount > 0) {
        income += tx.amount;
      } else if (tx.amount < 0) {
        const value = -tx.amount;
        spent += value;
        byCategory[tx.category] = round2((byCategory[tx.category] || 0) + value);
      }
    });
    return { income: round2(income), spent: round2(spent), byCategory: byCategory };
  }

  function monthlySeries() {
    const now = new Date();
    const history = state.monthlyHistory.slice(-5);
    const series = history.map(function (point, index) {
      const offset = index - history.length;
      return {
        label: A.fmtDate(A.addMonths(now, offset), { month: 'short' }),
        income: Number(point.income) || 0,
        spending: Number(point.spending) || 0,
        current: false
      };
    });
    const totals = monthTotals();
    series.push({
      label: A.fmtDate(now, { month: 'short' }),
      income: totals.income,
      spending: totals.spent,
      current: true
    });
    return series;
  }

  function addNotification(data) {
    state.notifications.unshift({
      id: A.uid('n'),
      title: data.title,
      body: data.body,
      icon: data.icon || 'bell',
      tone: data.tone || 'green',
      read: false,
      createdAt: new Date().toISOString()
    });
    if (state.notifications.length > 24) state.notifications.length = 24;
  }

  function addTransaction(data) {
    const account = accountById(data.accountId);
    const tx = {
      id: A.uid('t'),
      date: data.date || new Date().toISOString(),
      merchant: data.merchant,
      category: data.category || 'Other',
      accountId: data.accountId,
      amount: round2(data.amount),
      status: data.status || 'posted',
      method: data.method || (account ? account.name : 'Aurelia'),
      note: data.note || '',
      transferId: data.transferId || undefined
    };
    state.transactions.unshift(tx);
    return tx;
  }

  function postTransfer(source, amount, memo) {
    source.balance = round2(source.balance - amount);
  }

  /* ------------------------------------------------------------------ */
  /* UI state + navigation                                               */
  /* ------------------------------------------------------------------ */

  const VIEWS = {
    overview: { title: 'Overview' },
    accounts: { title: 'Accounts' },
    transactions: { title: 'Transactions' },
    transfers: { title: 'Transfers' },
    bills: { title: 'Bill pay' },
    cards: { title: 'Cards' },
    insights: { title: 'Insights' }
  };

  const ui = {
    view: 'overview',
    txFilters: { q: '', account: 'all', category: 'all', type: 'all' },
    txLimit: 10,
    transferTo: 'account:sav',
    transferFrom: 'chk'
  };

  function initialView() {
    const hash = String(window.location.hash || '').replace(/^#\/?/, '');
    return VIEWS[hash] ? hash : 'overview';
  }
  ui.view = initialView();

  function updateNav() {
    $$('[data-view]').forEach(function (button) {
      const active = button.dataset.view === ui.view;
      button.classList.toggle('is-active', active);
      if (button.closest('.app-nav')) {
        if (active) button.setAttribute('aria-current', 'page');
        else button.removeAttribute('aria-current');
      }
    });
  }

  function refresh(options) {
    updateChrome();
    renderView();
    if (options && options.top) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }

  function setView(view, options) {
    const opts = options || {};
    if (!VIEWS[view]) view = 'overview';
    ui.view = view;
    closeSidebar();
    closePopovers();
    updateNav();
    updateChrome();
    renderView();
    if (!opts.keepHash) {
      try {
        window.history.replaceState(null, '', '#' + view);
      } catch (error) { /* ignore */ }
    }
    if (opts.scroll !== false) {
      window.scrollTo({ top: 0, behavior: opts.instant ? 'auto' : 'smooth' });
    }
  }

  function renderView() {
    const root = document.getElementById('appView');
    if (!root) return;
    const renderers = {
      overview: renderOverview,
      accounts: renderAccounts,
      transactions: renderTransactions,
      transfers: renderTransfers,
      bills: renderBills,
      cards: renderCards,
      insights: renderInsights
    };
    const render = renderers[ui.view] || renderOverview;
    root.innerHTML = render();
    A.hydrateIcons(root);
  }

  /* ------------------------------------------------------------------ */
  /* Chrome (sidebar, topbar, notifications)                             */
  /* ------------------------------------------------------------------ */

  const TONE_MAP = {
    green: 'tone-mint', mint: 'tone-mint', lime: 'tone-lime', forest: 'tone-forest',
    amber: 'tone-amber', sky: 'tone-sky', coral: 'tone-coral', sage: 'tone-sage',
    lavender: 'tone-lavender', sand: 'tone-sand', ink: 'tone-ink'
  };

  function notifTone(tone) {
    return TONE_MAP[tone] || 'tone-mint';
  }

  function greeting() {
    const hour = new Date().getHours();
    if (hour < 12) return 'Good morning';
    if (hour < 18) return 'Good afternoon';
    return 'Good evening';
  }

  function renderNotifications() {
    const list = document.getElementById('notifList');
    if (!list) return;
    if (!state.notifications.length) {
      list.innerHTML = '<div class="notif-empty">You\'re all caught up. New alerts will appear here.</div>';
      return;
    }
    list.innerHTML = state.notifications.map(function (n) {
      return (
        '<button type="button" class="notif-item" data-notif="' + esc(n.id) + '">' +
          '<span class="notif-item__icon ' + notifTone(n.tone) + '">' + ic(n.icon || 'bell', 17) + '</span>' +
          '<span>' +
            '<span class="notif-item__top">' +
              '<span class="notif-item__title">' + esc(n.title) + '</span>' +
              (n.read ? '' : '<span class="notif-item__dot" aria-label="Unread"></span>') +
            '</span>' +
            '<span class="notif-item__body">' + esc(n.body) + '</span>' +
            '<span class="notif-item__time">' + esc(A.timeAgo(n.createdAt)) + '</span>' +
          '</span>' +
        '</button>'
      );
    }).join('');
    A.hydrateIcons(list);
  }

  function updateChrome() {
    const name = (state.user && state.user.name) || session.name || 'Member';
    const email = session.email;
    const initials = A.initials(name);

    const bind = function (id, text) {
      const node = document.getElementById(id);
      if (node) node.textContent = text;
    };

    bind('sidebarName', name);
    bind('sidebarEmail', email);
    bind('sidebarAvatar', initials);
    bind('topbarAvatar', initials);
    bind('profileAvatar', initials);
    bind('profileName', name);
    bind('profileEmail', email);

    const dueBills = state.bills.filter(function (b) { return b.status === 'due'; });
    const billNav = document.getElementById('navBillCount');
    if (billNav) {
      billNav.textContent = String(dueBills.length);
      billNav.hidden = dueBills.length === 0;
    }

    const anyFrozen = Object.keys(state.cards).some(function (key) { return state.cards[key] && state.cards[key].frozen; });
    const cardDot = document.getElementById('navCardState');
    if (cardDot) cardDot.hidden = !anyFrozen;

    const goal = state.goals[0];
    if (goal) {
      const pct = clamp(Math.round((goal.saved / goal.target) * 100), 0, 100);
      bind('sidebarGoalTitle', goal.name);
      bind('sidebarGoalCopy', pct >= 100 ? 'Goal reached. Time to celebrate.' : 'You\'re ' + pct + '% of the way there. Keep going.');
      const bar = document.getElementById('sidebarGoalBar');
      if (bar) bar.style.width = pct + '%';
    }

    const meta = VIEWS[ui.view] || VIEWS.overview;
    bind('topbarTitle', meta.title);
    document.title = meta.title + ' — Aurelia';

    const unread = state.notifications.filter(function (n) { return !n.read; }).length;
    const dot = document.getElementById('notifDot');
    if (dot) dot.hidden = unread === 0;
    bind('notifSub', unread ? unread + ' unread notification' + (unread === 1 ? '' : 's') : 'You\'re all caught up');
    const markAll = document.getElementById('markAllRead');
    if (markAll) markAll.disabled = unread === 0;

    const dateNode = document.getElementById('topbarDate');
    if (dateNode && dateNode.lastElementChild) {
      dateNode.lastElementChild.textContent = new Date().toLocaleDateString('en-US', {
        weekday: 'short', month: 'short', day: 'numeric'
      });
    }

    renderNotifications();
    updateNav();
  }

  /* Sidebar */
  function openSidebar() {
    document.body.classList.add('sidebar-open');
  }
  function closeSidebar() {
    document.body.classList.remove('sidebar-open');
  }

  /* Popovers */
  const POPOVERS = [
    { panel: 'notifPanel', button: 'notifButton' },
    { panel: 'profilePanel', button: 'profileButton' }
  ];

  function closePopovers(exceptId) {
    POPOVERS.forEach(function (pair) {
      if (pair.panel === exceptId) return;
      const panel = document.getElementById(pair.panel);
      const button = document.getElementById(pair.button);
      if (panel) panel.hidden = true;
      if (button) button.setAttribute('aria-expanded', 'false');
    });
  }

  function togglePopover(panelId, buttonId) {
    const panel = document.getElementById(panelId);
    const button = document.getElementById(buttonId);
    if (!panel) return;
    const willOpen = panel.hidden;
    closePopovers(panelId);
    panel.hidden = !willOpen;
    if (button) button.setAttribute('aria-expanded', String(willOpen));
    if (willOpen) {
      const first = panel.querySelector('button:not(:disabled), a[href], input');
      if (first) first.focus();
    }
  }

  /* ------------------------------------------------------------------ */
  /* Shared view fragments                                               */
  /* ------------------------------------------------------------------ */

  function pageHead(opts) {
    return (
      '<div class="page-head">' +
        '<div>' +
          '<div class="page-head__eyebrow">' + ic(opts.icon || 'sparkles', 13) + ' ' + esc(opts.eyebrow) + '</div>' +
          '<h1 class="page-title">' + opts.title + '</h1>' +
          '<p class="page-sub">' + opts.sub + '</p>' +
        '</div>' +
        (opts.actions ? '<div class="page-head__actions">' + opts.actions + '</div>' : '') +
      '</div>'
    );
  }

  function txIconHTML(category, size) {
    return '<span class="tx-icon" style="background:' + categoryColor(category) + '22;color:' + categoryColor(category) + '">' +
      ic(categoryIcon(category), size || 17) + '</span>';
  }

  function statusBadge(status) {
    if (status === 'pending') return '<span class="badge badge--warning">Pending</span>';
    if (status === 'scheduled') return '<span class="badge">Scheduled</span>';
    return '<span class="badge badge--success">Posted</span>';
  }

  function txRowHTML(tx, compact) {
    const account = accountById(tx.accountId);
    const positive = tx.amount > 0;
    const when = shortDate(tx.date);
    return (
      '<button type="button" class="tx-row" data-tx="' + esc(tx.id) + '" aria-label="' + esc(tx.merchant + ', ' + A.money(tx.amount, { signed: true }) + ', ' + when) + '">' +
        txIconHTML(tx.category, 17) +
        '<span class="tx-main">' +
          '<strong>' + esc(tx.merchant) + '</strong>' +
          '<small>' + esc(when) + (tx.note ? ' · ' + esc(tx.note) : '') + '</small>' +
        '</span>' +
        '<span class="tx-cell tx-cell--category"><span class="badge">' + esc(tx.category) + '</span></span>' +
        '<span class="tx-cell tx-cell--account">' + esc(account ? account.name : 'Account') + '</span>' +
        '<span class="tx-cell tx-cell--status">' + statusBadge(tx.status) + '</span>' +
        '<span class="tx-amount' + (positive ? ' is-positive' : '') + '">' + A.money(tx.amount, { signed: true }) + '</span>' +
      '</button>'
    );
  }

  function recentTransactions(limit) {
    return state.transactions.slice().sort(function (a, b) {
      return new Date(b.date).getTime() - new Date(a.date).getTime();
    }).slice(0, limit);
  }

  /* ------------------------------------------------------------------ */
  /* Charts                                                              */
  /* ------------------------------------------------------------------ */

  function smoothPath(points) {
    if (!points.length) return '';
    let d = 'M ' + points[0][0].toFixed(2) + ' ' + points[0][1].toFixed(2);
    for (let i = 0; i < points.length - 1; i += 1) {
      const p0 = points[i];
      const p1 = points[i + 1];
      const cx = (p0[0] + p1[0]) / 2;
      d += ' C ' + cx.toFixed(2) + ' ' + p0[1].toFixed(2) + ', ' + cx.toFixed(2) + ' ' + p1[1].toFixed(2) + ', ' + p1[0].toFixed(2) + ' ' + p1[1].toFixed(2);
    }
    return d;
  }

  function cashflowChart(series) {
    const W = 560;
    const H = 190;
    const padX = 10;
    const top = 14;
    const bottom = 10;
    const baseY = H - bottom;

    let maxValue = 1000;
    series.forEach(function (point) { maxValue = Math.max(maxValue, point.income, point.spending); });
    const yMax = maxValue * 1.12;

    const xAt = function (index) {
      return series.length <= 1 ? W / 2 : padX + ((W - padX * 2) * index) / (series.length - 1);
    };
    const yAt = function (value) {
      return top + (baseY - top) * (1 - value / yMax);
    };

    const incomePts = series.map(function (p, i) { return [xAt(i), yAt(p.income)]; });
    const spendPts = series.map(function (p, i) { return [xAt(i), yAt(p.spending)]; });

    const incomeLine = smoothPath(incomePts);
    const spendLine = smoothPath(spendPts);
    const incomeArea = incomeLine +
      ' L ' + incomePts[incomePts.length - 1][0].toFixed(2) + ' ' + baseY +
      ' L ' + incomePts[0][0].toFixed(2) + ' ' + baseY + ' Z';
    const spendArea = spendLine +
      ' L ' + spendPts[spendPts.length - 1][0].toFixed(2) + ' ' + baseY +
      ' L ' + spendPts[0][0].toFixed(2) + ' ' + baseY + ' Z';

    const grid = [0.25, 0.5, 0.75, 1].map(function (f) {
      const y = (top + (baseY - top) * f).toFixed(2);
      return '<line x1="' + padX + '" x2="' + (W - padX) + '" y1="' + y + '" y2="' + y + '" stroke="#e7e4da" stroke-width="1" stroke-dasharray="3 6" />';
    }).join('');

    const dots = function (points, pointData, color) {
      return points.map(function (pt, i) {
        const data = pointData[i];
        return '<circle cx="' + pt[0].toFixed(2) + '" cy="' + pt[1].toFixed(2) + '" r="3.4" fill="#fffdf8" stroke="' + color + '" stroke-width="2.2" vector-effect="non-scaling-stroke">' +
          '<title>' + esc(data.label + ' income: ' + A.money(data.income, { cents: false })) + '</title></circle>';
      }).join('');
    };
    const spendDots = spendPts.map(function (pt, i) {
      const data = series[i];
      return '<circle cx="' + pt[0].toFixed(2) + '" cy="' + pt[1].toFixed(2) + '" r="3.4" fill="#fffdf8" stroke="#ff8a66" stroke-width="2.2" vector-effect="non-scaling-stroke">' +
        '<title>' + esc(data.label + ' spending: ' + A.money(data.spending, { cents: false })) + '</title></circle>';
    }).join('');

    return (
      '<svg viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Income and spending over the last six months">' +
        '<defs>' +
          '<linearGradient id="cfIncomeFill" x1="0" y1="0" x2="0" y2="1">' +
            '<stop offset="0%" stop-color="#3e8a66" stop-opacity="0.24" />' +
            '<stop offset="100%" stop-color="#3e8a66" stop-opacity="0" />' +
          '</linearGradient>' +
          '<linearGradient id="cfSpendFill" x1="0" y1="0" x2="0" y2="1">' +
            '<stop offset="0%" stop-color="#ff8a66" stop-opacity="0.16" />' +
            '<stop offset="100%" stop-color="#ff8a66" stop-opacity="0" />' +
          '</linearGradient>' +
        '</defs>' +
        grid +
        '<path d="' + incomeArea + '" fill="url(#cfIncomeFill)" />' +
        '<path d="' + spendArea + '" fill="url(#cfSpendFill)" />' +
        '<path d="' + incomeLine + '" fill="none" stroke="#123027" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke" />' +
        '<path d="' + spendLine + '" fill="none" stroke="#ff8a66" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke" />' +
        dots(incomePts, series, '#123027') +
        spendDots +
      '</svg>'
    );
  }

  function cashflowPanelHTML() {
    const series = monthlySeries();
    const incomeTotal = round2(sumBy(series, function (p) { return p.income; }));
    const spentTotal = round2(sumBy(series, function (p) { return p.spending; }));
    const saved = round2(incomeTotal - spentTotal);
    const rate = incomeTotal > 0 ? Math.round((saved / incomeTotal) * 100) : 0;
    const labels = series.map(function (p) { return '<span>' + esc(p.label) + '</span>'; }).join('');

    return (
      '<section class="panel cashflow-panel" aria-labelledby="cashflowTitle">' +
        '<div class="panel__head">' +
          '<div>' +
            '<h2 class="panel__title" id="cashflowTitle">Cash flow</h2>' +
            '<p class="panel__sub">Income vs. spending, last six months</p>' +
          '</div>' +
          '<div class="chart-legend" aria-hidden="true">' +
            '<span><i class="chart-legend__income"></i>Income</span>' +
            '<span><i class="chart-legend__spent"></i>Spending</span>' +
          '</div>' +
        '</div>' +
        '<div class="chart-canvas">' + cashflowChart(series) + '</div>' +
        '<div class="chart-month-labels" aria-hidden="true">' + labels + '</div>' +
        '<div class="chart-summary">' +
          '<div class="chart-summary__item"><span>Total income</span><strong>' + A.money(incomeTotal, { cents: false }) + '</strong></div>' +
          '<div class="chart-summary__item"><span>Total spending</span><strong>' + A.money(spentTotal, { cents: false }) + '</strong></div>' +
          '<div class="chart-summary__item"><span>Net saved</span><strong>' + A.money(saved, { cents: false }) + '</strong></div>' +
          '<div class="chart-summary__item chart-summary__item--right"><span>Savings rate</span><strong>' + rate + '%</strong></div>' +
        '</div>' +
      '</section>'
    );
  }

  function spendingBreakdown() {
    const totals = monthTotals();
    const entries = Object.keys(totals.byCategory).map(function (key) {
      return [key, totals.byCategory[key]];
    }).sort(function (a, b) { return b[1] - a[1]; });
    const top = entries.slice(0, 4);
    const rest = round2(sumBy(entries.slice(4), function (entry) { return entry[1]; }));
    if (rest > 0) top.push(['Other', rest]);
    return { entries: top, total: totals.spent };
  }

  function donutGradient(entries, total) {
    if (!total || !entries.length) return 'conic-gradient(#eeece2 0% 100%)';
    let acc = 0;
    const stops = entries.map(function (entry) {
      const from = (acc / total) * 100;
      acc += entry[1];
      const to = (acc / total) * 100;
      return categoryColor(entry[0]) + ' ' + from.toFixed(2) + '% ' + to.toFixed(2) + '%';
    });
    return 'conic-gradient(' + stops.join(', ') + ')';
  }

  function spendingPanelHTML() {
    const data = spendingBreakdown();
    const rows = data.total > 0
      ? data.entries.map(function (entry) {
          const pct = Math.round((entry[1] / data.total) * 100);
          return (
            '<div class="spend-legend__row">' +
              '<span class="spend-legend__dot" style="background:' + categoryColor(entry[0]) + '"></span>' +
              '<span class="spend-legend__name">' + esc(entry[0]) + '</span>' +
              '<span class="spend-legend__pct">' + pct + '%</span>' +
              '<span class="spend-legend__val">' + A.money(entry[1], { cents: false }) + '</span>' +
            '</div>'
          );
        }).join('')
      : '<p class="mini-empty" style="text-align:center">No spending yet this month. Enjoy the calm.</p>';

    return (
      '<section class="panel spending-panel" aria-labelledby="spendingTitle">' +
        '<div class="panel__head">' +
          '<div>' +
            '<h2 class="panel__title" id="spendingTitle">Spending breakdown</h2>' +
            '<p class="panel__sub">This month by category</p>' +
          '</div>' +
          '<button type="button" class="panel__link" data-view="insights">Insights ' + ic('arrow-right', 13) + '</button>' +
        '</div>' +
        '<div class="donut-wrap">' +
          '<div class="spend-donut" style="--donut:' + donutGradient(data.entries, data.total) + '" role="img" aria-label="Spending by category, total ' + esc(A.money(data.total, { cents: false })) + '">' +
            '<div class="spend-donut__center">' +
              '<span>Spent</span>' +
              '<strong>' + A.money(data.total, { cents: false }) + '</strong>' +
            '</div>' +
          '</div>' +
        '</div>' +
        '<div class="spend-legend">' + rows + '</div>' +
      '</section>'
    );
  }

  function accountsMiniHTML() {
    return (
      '<section class="panel" aria-labelledby="miniAccountsTitle">' +
        '<div class="panel__head">' +
          '<div>' +
            '<h2 class="panel__title" id="miniAccountsTitle">Your accounts</h2>' +
            '<p class="panel__sub">Balances at a glance</p>' +
          '</div>' +
          '<button type="button" class="panel__link" data-view="accounts">Manage ' + ic('arrow-right', 13) + '</button>' +
        '</div>' +
        '<div class="account-mini">' +
          state.accounts.map(function (account) {
            return (
              '<button type="button" class="account-mini__row" data-action="account-details" data-id="' + esc(account.id) + '">' +
                '<span class="account-mini__icon tone-' + esc(account.tone) + '">' + ic(account.icon, 17) + '</span>' +
                '<span class="account-mini__text">' +
                  '<span class="account-mini__name">' + esc(account.name) + '</span>' +
                  '<span class="account-mini__sub">' + esc(account.short) + ' · ••' + esc(account.number) + '</span>' +
                '</span>' +
                '<span class="account-mini__amount">' + bal(account.balance) + '</span>' +
                '<span class="account-mini__arrow">' + ic('chevron-right', 14) + '</span>' +
              '</button>'
            );
          }).join('') +
        '</div>' +
      '</section>'
    );
  }

  /* ------------------------------------------------------------------ */
  /* Overview                                                            */
  /* ------------------------------------------------------------------ */

  function renderOverview() {
    const totals = monthTotals();
    const series = monthlySeries();
    const previous = series.length > 1 ? series[series.length - 2] : { income: 0, spending: 0 };
    const incomeChange = previous.income > 0 ? Math.round(((totals.income - previous.income) / previous.income) * 100) : 0;
    const spendChange = previous.spending > 0 ? Math.round(((totals.spent - previous.spending) / previous.spending) * 100) : 0;
    const dueBills = state.bills.filter(function (b) { return b.status === 'due'; });
    const firstName = String((state.user && state.user.name) || 'there').split(' ')[0];
    const eyeIcon = state.settings.hideBalances ? 'eye' : 'eye-off';
    const eyeLabel = state.settings.hideBalances ? 'Show balances' : 'Hide balances';

    const lede = pageHead({
      icon: 'sparkles',
      eyebrow: 'Overview',
      title: greeting() + ', <em>' + esc(firstName) + '.</em>',
      sub: 'Here\'s the full picture of your money today. Every figure below is illustrative demo data.',
      actions:
        '<button type="button" class="btn btn--ghost" data-action="deposit">' + ic('banknote', 16) + ' Deposit a check</button>' +
        '<button type="button" class="btn btn--dark" data-view="transfers">' + ic('arrow-left-right', 16) + ' Transfer money</button>'
    });

    const balanceRow =
      '<div class="balance-grid">' +
        '<section class="balance-card" aria-label="Total balance across all accounts">' +
          '<div class="balance-card__top">' +
            '<span class="balance-card__label">' + ic('wallet', 15) + ' Total balance</span>' +
            '<button type="button" class="balance-card__eye" data-action="toggle-balances" aria-label="' + eyeLabel + '" title="' + eyeLabel + '">' + ic(eyeIcon, 16) + '</button>' +
          '</div>' +
          '<div class="balance-card__amount">' + bal(netWorth()) + '</div>' +
          '<div class="balance-card__meta">' +
            '<span class="balance-card__delta">' + ic('landmark', 12) + ' Across ' + state.accounts.length + ' accounts</span>' +
            '<span>' + (totals.income >= totals.spent ? 'Saving ' : 'Spending ') + A.money(Math.abs(totals.income - totals.spent), { cents: false }) + ' this month</span>' +
          '</div>' +
        '</section>' +

        '<section class="stat-card" aria-label="Income this month">' +
          '<div class="stat-card__top">' +
            '<span class="stat-card__icon tone-mint">' + ic('banknote-arrow-down', 18) + '</span>' +
            '<span class="stat-card__tag">This month</span>' +
          '</div>' +
          '<span class="stat-card__label">Income</span>' +
          '<div class="stat-card__amount">' + bal(totals.income) + '</div>' +
          '<p class="stat-card__foot">' +
            '<strong' + (incomeChange < 0 ? ' style="color: var(--coral)"' : '') + '>' + (incomeChange >= 0 ? '+' : '') + incomeChange + '%</strong> vs ' + A.money(previous.income, { cents: false }) + ' last month' +
          '</p>' +
        '</section>' +

        '<section class="stat-card" aria-label="Spending this month">' +
          '<div class="stat-card__top">' +
            '<span class="stat-card__icon tone-coral">' + ic('banknote-arrow-up', 18) + '</span>' +
            '<span class="stat-card__tag">This month</span>' +
          '</div>' +
          '<span class="stat-card__label">Spending</span>' +
          '<div class="stat-card__amount">' + bal(totals.spent) + '</div>' +
          '<p class="stat-card__foot">' +
            '<strong' + (spendChange > 0 ? ' style="color: var(--coral)"' : '') + '>' + (spendChange >= 0 ? '+' : '') + spendChange + '%</strong> vs ' + A.money(previous.spending, { cents: false }) + ' last month' +
          '</p>' +
        '</section>' +
      '</div>';

    const quickActions =
      '<div class="quick-row">' +
        '<button type="button" class="quick-action" data-view="transfers">' +
          '<span class="quick-action__icon tone-lime">' + ic('send', 17) + '</span>' +
          '<span class="quick-action__text"><span class="quick-action__title">Send money</span><span class="quick-action__sub">To anyone, in seconds</span></span>' +
          '<span class="quick-action__arrow">' + ic('arrow-up-right', 15) + '</span>' +
        '</button>' +
        '<button type="button" class="quick-action" data-view="bills">' +
          '<span class="quick-action__icon tone-sky">' + ic('receipt', 17) + '</span>' +
          '<span class="quick-action__text"><span class="quick-action__title">Pay a bill</span><span class="quick-action__sub">' + (dueBills.length ? dueBills.length + ' due soon' : 'All caught up') + '</span></span>' +
          '<span class="quick-action__arrow">' + ic('arrow-up-right', 15) + '</span>' +
        '</button>' +
        '<button type="button" class="quick-action" data-action="deposit">' +
          '<span class="quick-action__icon tone-amber">' + ic('banknote', 17) + '</span>' +
          '<span class="quick-action__text"><span class="quick-action__title">Deposit a check</span><span class="quick-action__sub">Snap it. Done.</span></span>' +
          '<span class="quick-action__arrow">' + ic('arrow-up-right', 15) + '</span>' +
        '</button>' +
        '<button type="button" class="quick-action" data-view="insights">' +
          '<span class="quick-action__icon tone-coral">' + ic('chart-pie', 17) + '</span>' +
          '<span class="quick-action__text"><span class="quick-action__title">Insights</span><span class="quick-action__sub">See where it goes</span></span>' +
          '<span class="quick-action__arrow">' + ic('arrow-up-right', 15) + '</span>' +
        '</button>' +
      '</div>';

    const recent = recentTransactions(5);
    const recentPanel =
      '<section class="panel" aria-labelledby="recentTitle">' +
        '<div class="panel__head">' +
          '<div>' +
            '<h2 class="panel__title" id="recentTitle">Recent activity</h2>' +
            '<p class="panel__sub">Latest across all accounts</p>' +
          '</div>' +
          '<button type="button" class="panel__link" data-view="transactions">View all ' + ic('arrow-right', 13) + '</button>' +
        '</div>' +
        (recent.length
          ? '<div class="tx-list tx-list--compact">' + recent.map(function (tx) { return txRowHTML(tx, true); }).join('') + '</div>'
          : '<div class="tx-empty">' + ic('receipt-text', 24) + ' No transactions yet.</div>') +
      '</section>';

    const dash =
      '<div class="dash-grid">' +
        '<div class="dash-col">' + cashflowPanelHTML() + recentPanel + '</div>' +
        '<div class="dash-col dash-col--right">' + spendingPanelHTML() + accountsMiniHTML() + '</div>' +
      '</div>';

    return lede + balanceRow + quickActions + dash;
  }

  /* ------------------------------------------------------------------ */
  /* Accounts                                                            */
  /* ------------------------------------------------------------------ */

  function renderAccounts() {
    const credit = creditAccount();
    const cash = totalCash();
    const owed = credit ? Math.max(0, round2(-credit.balance)) : 0;
    const available = credit ? round2(credit.creditLimit + credit.balance) : 0;
    const eyeIcon = state.settings.hideBalances ? 'eye' : 'eye-off';
    const eyeLabel = state.settings.hideBalances ? 'Show balances' : 'Hide balances';

    const lede = pageHead({
      icon: 'landmark',
      eyebrow: 'Accounts',
      title: 'All your money, <em>in one place.</em>',
      sub: 'Checking, savings, and credit — clearly separated and always in view.',
      actions:
        '<button type="button" class="btn btn--ghost" data-action="deposit">' + ic('banknote', 16) + ' Deposit a check</button>' +
        '<button type="button" class="btn btn--dark" data-view="transfers">' + ic('arrow-left-right', 16) + ' Transfer money</button>'
    });

    const summary =
      '<div class="accounts-summary">' +
        '<section class="balance-card" aria-label="Total balance">' +
          '<div class="balance-card__top">' +
            '<span class="balance-card__label">' + ic('wallet', 15) + ' Total balance</span>' +
            '<button type="button" class="balance-card__eye" data-action="toggle-balances" aria-label="' + eyeLabel + '" title="' + eyeLabel + '">' + ic(eyeIcon, 16) + '</button>' +
          '</div>' +
          '<div class="balance-card__amount">' + bal(netWorth()) + '</div>' +
          '<div class="balance-card__meta">' +
            '<span class="balance-card__delta">' + ic('landmark', 12) + ' ' + state.accounts.length + ' accounts</span>' +
            '<span>Updated just now</span>' +
          '</div>' +
        '</section>' +
        '<section class="panel summary-strip" aria-label="Account summary">' +
          '<div class="summary-strip__item">' +
            '<span class="summary-strip__label">Cash available</span>' +
            '<span class="summary-strip__value">' + bal(cash) + '</span>' +
            '<span class="summary-strip__foot">Checking + savings</span>' +
          '</div>' +
          '<div class="summary-strip__item">' +
            '<span class="summary-strip__label">Credit owed</span>' +
            '<span class="summary-strip__value">' + bal(owed) + '</span>' +
            '<span class="summary-strip__foot">' + (credit ? 'Due ' + esc(shortDate(new Date(Date.now() + 18 * 86400000))) : 'No credit accounts') + '</span>' +
          '</div>' +
          '<div class="summary-strip__item">' +
            '<span class="summary-strip__label">Available credit</span>' +
            '<span class="summary-strip__value">' + bal(available) + '</span>' +
            '<span class="summary-strip__foot">' + (credit ? 'Of ' + A.money(credit.creditLimit, { cents: false }) + ' limit' : '—') + '</span>' +
          '</div>' +
        '</section>' +
      '</div>';

    const cards = state.accounts.map(function (account) {
      const isCredit = account.type === 'credit';
      const util = isCredit && account.creditLimit ? Math.round((Math.abs(account.balance) / account.creditLimit) * 100) : 0;
      const meta = isCredit
        ? '<span class="badge">' + util + '% of limit used</span><span>' + bal(account.creditLimit + account.balance) + ' available</span>'
        : '<span class="badge">' + esc(account.apy) + '</span><span>' + esc(account.note) + '</span>';
      const balanceLabel = isCredit ? 'Balance owed' : 'Current balance';
      const balanceValue = isCredit ? bal(Math.abs(account.balance)) : bal(account.balance);
      const primary = isCredit
        ? '<button type="button" class="btn btn--dark btn--sm" data-action="pay-card">Make a payment</button>'
        : '<button type="button" class="btn btn--dark btn--sm" data-action="transfer-from" data-id="' + esc(account.id) + '">Transfer</button>';

      return (
        '<article class="account-card">' +
          '<div class="account-card__top">' +
            '<span class="account-card__icon tone-' + esc(account.tone) + '">' + ic(account.icon, 19) + '</span>' +
            '<span class="account-card__kind">' + esc(account.short) + '</span>' +
          '</div>' +
          '<h2 class="account-card__name">' + esc(account.name) + '</h2>' +
          '<p class="account-card__number">' + (isCredit ? 'Card' : 'Account') + ' •••• ' + esc(account.number) + ' · Opened ' + esc(account.opened) + '</p>' +
          '<span class="account-card__balance-label">' + balanceLabel + '</span>' +
          '<div class="account-card__balance">' + balanceValue + '</div>' +
          '<div class="account-card__meta">' + meta + '</div>' +
          '<div class="account-card__actions">' +
            primary +
            '<button type="button" class="btn btn--ghost btn--sm" data-action="account-details" data-id="' + esc(account.id) + '">Details</button>' +
          '</div>' +
        '</article>'
      );
    }).join('');

    const note =
      '<div class="account-note">' +
        ic('shield-check', 16) +
        '<span><strong>A note on this demo:</strong> these balances, rates, and account numbers are fictional and stored only in this browser. Opening a new account or moving real money isn\'t part of this preview.</span>' +
      '</div>';

    return lede + summary + '<div class="account-grid">' + cards + '</div>' + note;
  }

  /* ------------------------------------------------------------------ */
  /* Transactions                                                        */
  /* ------------------------------------------------------------------ */

  function transactionCategories() {
    const seen = {};
    state.transactions.forEach(function (tx) { if (tx.category) seen[tx.category] = true; });
    return Object.keys(seen).sort();
  }

  function filteredTransactions() {
    const f = ui.txFilters;
    const q = String(f.q || '').trim().toLowerCase();
    return state.transactions.filter(function (tx) {
      if (f.account !== 'all' && tx.accountId !== f.account) return false;
      if (f.category !== 'all' && tx.category !== f.category) return false;
      if (f.type === 'income' && !(tx.amount > 0)) return false;
      if (f.type === 'spending' && !(tx.amount < 0 && tx.category !== 'Transfer')) return false;
      if (f.type === 'transfers' && tx.category !== 'Transfer') return false;
      if (f.type === 'pending' && tx.status !== 'pending') return false;
      if (q) {
        const account = accountById(tx.accountId);
        const haystack = [
          tx.merchant, tx.note, tx.category, tx.method, tx.status,
          account ? account.name : '', A.money(tx.amount, { signed: true }),
          A.money(tx.amount), shortDate(tx.date)
        ].join(' ').toLowerCase();
        if (haystack.indexOf(q) === -1) return false;
      }
      return true;
    }).sort(function (a, b) {
      return new Date(b.date).getTime() - new Date(a.date).getTime();
    });
  }

  function option(value, label, selected) {
    return '<option value="' + esc(value) + '"' + (selected ? ' selected' : '') + '>' + esc(label) + '</option>';
  }

  function txFilterChips() {
    const f = ui.txFilters;
    const chips = [];
    if (String(f.q || '').trim()) chips.push({ key: 'q', label: '“' + String(f.q).trim() + '”' });
    if (f.account !== 'all') {
      const account = accountById(f.account);
      chips.push({ key: 'account', label: account ? account.name : f.account });
    }
    if (f.category !== 'all') chips.push({ key: 'category', label: f.category });
    if (f.type !== 'all') {
      const labels = { income: 'Income', spending: 'Spending', transfers: 'Transfers', pending: 'Pending' };
      chips.push({ key: 'type', label: labels[f.type] || f.type });
    }
    if (!chips.length) return '';
    return (
      '<div class="filter-chip-row" aria-label="Active filters">' +
        chips.map(function (chip) {
          return '<button type="button" class="filter-chip" data-action="clear-filter" data-filter="' + chip.key + '" aria-label="Remove filter ' + esc(chip.label) + '">' +
            esc(chip.label) + ' ' + ic('x', 12) + '</button>';
        }).join('') +
      '</div>'
    );
  }

  function txResultsHTML() {
    const list = filteredTransactions();
    const total = state.transactions.length;
    const shown = list.slice(0, ui.txLimit);
    const remaining = list.length - shown.length;

    const toolbar =
      '<div class="tx-toolbar">' +
        '<span class="tx-toolbar__count">Showing <strong>' + shown.length + '</strong> of <strong>' + list.length + '</strong> transaction' + (list.length === 1 ? '' : 's') + '</span>' +
        '<div class="tx-toolbar__actions">' +
          '<button type="button" class="btn btn--ghost btn--sm" data-action="export-csv"' + (list.length ? '' : ' disabled') + '>' + ic('download', 15) + ' Export CSV</button>' +
        '</div>' +
      '</div>' +
      txFilterChips();

    let body;
    if (shown.length) {
      body =
        '<div class="tx-header" aria-hidden="true">' +
          '<span></span><span>Transaction</span>' +
          '<span class="tx-cell--category">Category</span>' +
          '<span class="tx-cell--account">Account</span>' +
          '<span class="tx-cell--status">Status</span>' +
          '<span>Amount</span>' +
        '</div>' +
        '<div class="tx-list">' + shown.map(function (tx) { return txRowHTML(tx, false); }).join('') + '</div>' +
        (remaining > 0
          ? '<div class="tx-load-more"><button type="button" class="btn btn--ghost btn--sm" data-action="tx-more">Show ' + Math.min(10, remaining) + ' more</button></div>'
          : '');
    } else {
      const anyFilter = String(ui.txFilters.q || '').trim() || ui.txFilters.account !== 'all' || ui.txFilters.category !== 'all' || ui.txFilters.type !== 'all';
      body = (
        '<div class="tx-empty">' + ic('search', 24) +
          '<span>' + (anyFilter ? 'No transactions match those filters.' : 'No transactions yet.') + '</span>' +
          (anyFilter ? '<button type="button" class="btn btn--ghost btn--sm" data-action="clear-tx-filters">Clear filters</button>' : '') +
        '</div>'
      );
    }

    return toolbar + '<section class="panel tx-panel" aria-label="Transactions list">' + body + '</section>';
  }

  function renderTransactions() {
    const f = ui.txFilters;
    const categories = transactionCategories();

    const lede = pageHead({
      icon: 'receipt-text',
      eyebrow: 'Transactions',
      title: 'Every dollar, <em>accounted for.</em>',
      sub: 'Search, filter, and export every payment across your accounts. Select any row for the full detail.'
    });

    const filterPanel =
      '<section class="panel filter-panel" aria-label="Filter transactions">' +
        '<div class="tx-filters">' +
          '<div class="input-wrap">' +
            ic('search', 16) +
            '<input id="txSearch" class="input" type="search" placeholder="Search merchant, note, amount…" aria-label="Search transactions" autocomplete="off" value="' + esc(f.q) + '">' +
          '</div>' +
          '<select id="txAccount" class="select" aria-label="Filter by account">' +
            option('all', 'All accounts', f.account === 'all') +
            state.accounts.map(function (a) { return option(a.id, a.name, f.account === a.id); }).join('') +
          '</select>' +
          '<select id="txCategory" class="select" aria-label="Filter by category">' +
            option('all', 'All categories', f.category === 'all') +
            categories.map(function (c) { return option(c, c, f.category === c); }).join('') +
          '</select>' +
          '<select id="txType" class="select" aria-label="Filter by type">' +
            option('all', 'All types', f.type === 'all') +
            option('income', 'Income', f.type === 'income') +
            option('spending', 'Spending', f.type === 'spending') +
            option('transfers', 'Transfers', f.type === 'transfers') +
            option('pending', 'Pending', f.type === 'pending') +
          '</select>' +
          '<button type="button" class="tx-filters__reset" data-action="clear-tx-filters" aria-label="Reset filters" title="Reset filters">' + ic('rotate-ccw', 16) + '</button>' +
        '</div>' +
      '</section>';

    return lede + filterPanel + '<div id="txResults">' + txResultsHTML() + '</div>';
  }

  function renderTxResults() {
    const region = document.getElementById('txResults');
    if (!region) return;
    region.innerHTML = txResultsHTML();
    A.hydrateIcons(region);
  }

  /* ------------------------------------------------------------------ */
  /* Transfers                                                           */
  /* ------------------------------------------------------------------ */

  function cashAccounts() {
    return state.accounts.filter(function (a) { return a.type !== 'credit'; });
  }

  function transferDestinationOptions(fromId) {
    const options = [];
    state.accounts.forEach(function (account) {
      if (account.id !== fromId && account.type !== 'credit') {
        options.push({
          value: 'account:' + account.id,
          label: account.name + ' · ••' + account.number,
          group: 'accounts'
        });
      }
    });
    state.recipients.forEach(function (recipient) {
      options.push({
        value: 'recipient:' + recipient.id,
        label: recipient.name + ' · ' + recipient.bank,
        group: 'recipients'
      });
    });
    return options;
  }

  function ensureTransferSelection() {
    const cash = cashAccounts();
    if (!cash.some(function (a) { return a.id === ui.transferFrom; })) {
      ui.transferFrom = cash[0] ? cash[0].id : 'chk';
    }
    const options = transferDestinationOptions(ui.transferFrom);
    if (!options.some(function (o) { return o.value === ui.transferTo; })) {
      ui.transferTo = options.length ? options[0].value : '';
    }
  }

  function describeDestination(value) {
    const raw = String(value || '');
    const split = raw.indexOf(':');
    if (split === -1) return null;
    const type = raw.slice(0, split);
    const id = raw.slice(split + 1);
    if (type === 'account') {
      const account = accountById(id);
      return account ? { type: 'account', id: id, name: account.name, account: account } : null;
    }
    if (type === 'recipient') {
      const recipient = recipientById(id);
      return recipient ? { type: 'recipient', id: id, name: recipient.name, recipient: recipient } : null;
    }
    return null;
  }

  function transferDestinationLabel(entry) {
    if (!entry) return 'Unknown';
    if (entry.fromAccount) return entry.fromAccount.name;
    if (entry.toType === 'account') {
      const account = accountById(entry.toId);
      return account ? account.name : 'My account';
    }
    const recipient = recipientById(entry.toId);
    return recipient ? recipient.name : (entry.toName || 'Recipient');
  }

  function recipientsPanelHTML() {
    const rows = state.recipients.map(function (recipient) {
      return (
        '<div class="recipient-row">' +
          '<span class="avatar avatar--' + esc(recipient.tone || 'sand') + '">' + esc(recipient.initials || A.initials(recipient.name)) + '</span>' +
          '<div class="recipient-row__text">' +
            '<span class="recipient-row__name">' + esc(recipient.name) + '</span>' +
            '<span class="recipient-row__meta">' + esc(recipient.bank) + (recipient.note ? ' · ' + esc(recipient.note) : '') + '</span>' +
          '</div>' +
          '<button type="button" class="recipient-row__send" data-action="send-to" data-id="' + esc(recipient.id) + '">Send</button>' +
        '</div>'
      );
    }).join('');

    return (
      '<section class="panel" aria-labelledby="recipientsTitle">' +
        '<div class="panel__head">' +
          '<div>' +
            '<h2 class="panel__title" id="recipientsTitle">Saved recipients</h2>' +
            '<p class="panel__sub">Send in a couple of taps</p>' +
          '</div>' +
          '<span class="chip chip--soft">' + state.recipients.length + '</span>' +
        '</div>' +
        (rows || '<p class="mini-empty">No saved recipients yet. Add one below to send money in a couple of taps.</p>') +
        '<button type="button" class="add-recipient-btn" data-action="add-recipient">' + ic('plus', 15) + ' Add recipient</button>' +
      '</section>'
    );
  }

  function scheduledPanelHTML() {
    const items = state.scheduledTransfers.slice().sort(function (a, b) {
      return new Date(a.nextDate) - new Date(b.nextDate);
    });
    const rows = items.map(function (item) {
      const from = accountById(item.fromId);
      const toLabel = item.toType === 'account'
        ? (accountById(item.toId) ? accountById(item.toId).name : 'Account')
        : (recipientById(item.toId) ? recipientById(item.toId).name : 'Recipient');
      return (
        '<div class="scheduled-row">' +
          '<span class="scheduled-row__icon tone-sky">' + ic('repeat', 15) + '</span>' +
          '<div class="scheduled-row__text">' +
            '<span class="scheduled-row__name">' + esc((from ? from.name : 'Account') + ' → ' + toLabel) + '</span>' +
            '<span class="scheduled-row__meta">' + esc(item.cadence) + ' · Next ' + esc(shortDate(item.nextDate)) + '</span>' +
          '</div>' +
          '<span class="scheduled-row__amount">' + A.money(item.amount) + '</span>' +
          '<button type="button" class="scheduled-row__cancel" data-action="cancel-scheduled" data-id="' + esc(item.id) + '" aria-label="Cancel scheduled transfer to ' + esc(toLabel) + '" title="Cancel">' + ic('x', 14) + '</button>' +
        '</div>'
      );
    }).join('');

    return (
      '<section class="panel" aria-labelledby="scheduledTitle">' +
        '<div class="panel__head">' +
          '<div>' +
            '<h2 class="panel__title" id="scheduledTitle">Scheduled</h2>' +
            '<p class="panel__sub">Recurring and upcoming transfers</p>' +
          '</div>' +
          '<span class="chip chip--soft">' + items.length + '</span>' +
        '</div>' +
        (rows || '<p class="mini-empty">No scheduled transfers right now.</p>') +
      '</section>'
    );
  }

  function recentTransfersHTML() {
    const items = state.transfers.slice(0, 4);
    const rows = items.map(function (item) {
      const from = accountById(item.fromId);
      const toLabel = transferDestinationLabel(item);
      return (
        '<div class="recent-transfer">' +
          '<span class="recent-transfer__icon tone-lime">' + ic(item.toType === 'recipient' ? 'send' : 'arrow-left-right', 14) + '</span>' +
          '<span class="recent-transfer__text"><strong>' + esc(toLabel) + '</strong> · from ' + esc(from ? from.short : 'account') + ' · ' + esc(shortDate(item.date)) + (item.memo ? ' · <em>' + esc(item.memo) + '</em>' : '') + '</span>' +
          '<span class="recent-transfer__amount">' + A.money(item.amount) + '</span>' +
        '</div>'
      );
    }).join('');

    return (
      '<div class="recent-transfers">' +
        '<div class="recent-transfers__title">Recent transfers</div>' +
        (rows || '<p class="mini-empty">No transfers yet. Your first one will show up here.</p>') +
      '</div>'
    );
  }

  function renderTransfers() {
    ensureTransferSelection();
    const from = accountById(ui.transferFrom) || cashAccounts()[0];
    const options = transferDestinationOptions(ui.transferFrom);

    const accountOptions = cashAccounts().map(function (account) {
      return option(account.id, account.name + ' · ' + A.money(account.balance) + ' available', account.id === ui.transferFrom);
    }).join('');

    const accountDests = options.filter(function (o) { return o.group === 'accounts'; }).map(function (o) {
      return option(o.value, o.label, o.value === ui.transferTo);
    }).join('');
    const recipientDests = options.filter(function (o) { return o.group === 'recipients'; }).map(function (o) {
      return option(o.value, o.label, o.value === ui.transferTo);
    }).join('');
    const toOptions = (accountDests ? '<optgroup label="Between my accounts">' + accountDests + '</optgroup>' : '') +
      (recipientDests ? '<optgroup label="Saved recipients">' + recipientDests + '</optgroup>' : '');

    const lede = pageHead({
      icon: 'arrow-left-right',
      eyebrow: 'Transfers',
      title: 'Move money, <em>effortlessly.</em>',
      sub: 'Shift funds between your accounts or send to a saved recipient. Transfers land instantly in this demo.'
    });

    const form =
      '<section class="panel">' +
        '<div class="panel__head">' +
          '<div>' +
            '<h2 class="panel__title">New transfer</h2>' +
            '<p class="panel__sub">Choose where it\'s coming from and where it\'s going.</p>' +
          '</div>' +
          '<span class="chip chip--soft">' + ic('shield-check', 13) + ' Secure</span>' +
        '</div>' +
        '<form class="transfer-form" id="transferForm" novalidate>' +
          '<div class="form-grid">' +
            '<div class="field" id="trFromField">' +
              '<label for="trFrom">From</label>' +
              '<select id="trFrom" class="select">' + accountOptions + '</select>' +
            '</div>' +
            '<div class="field" id="trToField">' +
              '<label for="trTo">To</label>' +
              '<select id="trTo" class="select">' + toOptions + '</select>' +
            '</div>' +
          '</div>' +
          '<div class="field" id="trAmountField">' +
            '<label for="trAmount">Amount <span class="field__hint" id="trAvailable">' + (from ? A.money(from.balance) + ' available' : '') + '</span></label>' +
            '<div class="input-wrap input-wrap--amount">' +
              '<span class="currency-prefix" aria-hidden="true">$</span>' +
              '<input id="trAmount" class="input input--amount" type="text" inputmode="decimal" autocomplete="off" placeholder="0.00" aria-describedby="trAmountError">' +
            '</div>' +
            '<div class="quick-amounts" aria-label="Quick amounts">' +
              '<button type="button" class="quick-amount" data-quick-amount="25">$25</button>' +
              '<button type="button" class="quick-amount" data-quick-amount="50">$50</button>' +
              '<button type="button" class="quick-amount" data-quick-amount="100">$100</button>' +
              '<button type="button" class="quick-amount" data-quick-amount="250">$250</button>' +
              '<button type="button" class="quick-amount" data-quick-amount="500">$500</button>' +
            '</div>' +
            '<span class="field__error" id="trAmountError" role="alert"></span>' +
          '</div>' +
          '<div class="field" id="trMemoField">' +
            '<label for="trMemo">Memo <span class="field__hint">Optional</span></label>' +
            '<input id="trMemo" class="input" type="text" maxlength="60" autocomplete="off" placeholder="What\'s it for?">' +
          '</div>' +
          '<div class="transfer-form__submit">' +
            '<span class="transfer-form__note">' + ic('shield-check', 14) + ' No fee · Arrives instantly</span>' +
            '<button type="submit" class="btn btn--dark">' + ic('arrow-left-right', 16) + ' Review transfer</button>' +
          '</div>' +
        '</form>' +
        recentTransfersHTML() +
      '</section>';

    return (
      lede +
      '<div class="transfer-layout">' +
        form +
        '<div class="side-stack">' + recipientsPanelHTML() + scheduledPanelHTML() + '</div>' +
      '</div>'
    );
  }

  /* ------------------------------------------------------------------ */
  /* Bill pay                                                            */
  /* ------------------------------------------------------------------ */

  function billRowHTML(bill) {
    const isPaid = bill.status === 'paid';
    const relDue = A.relativeDay(bill.dueDate);
    const shortDue = shortDate(bill.dueDate);
    const dueLabel = relDue === shortDue ? relDue : relDue + ' · ' + shortDue;
    const meta = isPaid
      ? '<span>' + esc(bill.category) + '</span><span>Paid ' + esc(shortDate(bill.paidDate || bill.dueDate)) + '</span>'
      : '<span>' + esc(bill.category) + '</span><span>' + esc(dueLabel) + '</span>' +
        '<label class="bill-autopay"><span class="switch switch--sm"><input type="checkbox" data-bill-autopay="' + esc(bill.id) + '"' + (bill.autopay ? ' checked' : '') + ' aria-label="Autopay for ' + esc(bill.name) + '"><span></span></span>Autopay</label>';

    return (
      '<div class="bill-row' + (isPaid ? ' is-paid' : '') + '">' +
        '<span class="bill-row__icon tone-' + esc(bill.tone || 'amber') + '">' + ic(bill.icon || 'receipt', 18) + '</span>' +
        '<div class="bill-row__main">' +
          '<span class="bill-row__name">' + esc(bill.name) + '</span>' +
          '<div class="bill-row__meta">' + meta + '</div>' +
        '</div>' +
        '<div class="bill-row__amount">' +
          '<strong>' + A.money(bill.amount) + '</strong>' +
          '<span>' + (isPaid ? 'Paid' : 'Due ' + esc(shortDate(bill.dueDate))) + '</span>' +
        '</div>' +
        '<button type="button" class="bill-row__pay" data-action="pay-bill" data-id="' + esc(bill.id) + '"' + (isPaid ? ' disabled' : '') + '>' +
          (isPaid ? ic('check', 13) + ' Paid' : 'Pay now') +
        '</button>' +
      '</div>'
    );
  }

  function renderBills() {
    const due = state.bills.filter(function (b) { return b.status === 'due'; }).sort(function (a, b) {
      return new Date(a.dueDate) - new Date(b.dueDate);
    });
    const paid = state.bills.filter(function (b) { return b.status !== 'due'; }).sort(function (a, b) {
      return new Date(b.paidDate || b.dueDate) - new Date(a.paidDate || a.dueDate);
    });
    const dueTotal = round2(sumBy(due, function (b) { return b.amount; }));
    const autopayDue = due.filter(function (b) { return b.autopay; });
    const autopayTotal = round2(sumBy(autopayDue, function (b) { return b.amount; }));
    const paidTotal = round2(sumBy(paid, function (b) { return b.amount; }));
    const allAuto = due.length > 0 && autopayDue.length === due.length;

    const lede = pageHead({
      icon: 'receipt',
      eyebrow: 'Bill pay',
      title: 'Bills, <em>handled.</em>',
      sub: 'See what\'s due, pay in a tap, and let autopay take it from here.',
      actions: '<button type="button" class="btn btn--dark" data-action="add-bill">' + ic('plus', 16) + ' Add a payee</button>'
    });

    const stats =
      '<div class="bills-stats">' +
        '<div class="mini-stat">' +
          '<span class="mini-stat__icon tone-coral">' + ic('receipt', 18) + '</span>' +
          '<div>' +
            '<span class="mini-stat__label">Due this month</span>' +
            '<strong class="mini-stat__value">' + A.money(dueTotal) + '</strong>' +
            '<span class="mini-stat__meta">' + (due.length ? due.length + ' bill' + (due.length === 1 ? '' : 's') + ' · next ' + esc(A.relativeDay(due[0].dueDate).toLowerCase()) : 'Nothing due right now') + '</span>' +
          '</div>' +
        '</div>' +
        '<div class="mini-stat">' +
          '<span class="mini-stat__icon tone-mint">' + ic('refresh-cw', 18) + '</span>' +
          '<div>' +
            '<span class="mini-stat__label">Autopay scheduled</span>' +
            '<strong class="mini-stat__value">' + A.money(autopayTotal) + '</strong>' +
            '<span class="mini-stat__meta">' + autopayDue.length + ' of ' + due.length + ' bills on autopilot</span>' +
          '</div>' +
        '</div>' +
        '<div class="mini-stat">' +
          '<span class="mini-stat__icon tone-sky">' + ic('check-check', 18) + '</span>' +
          '<div>' +
            '<span class="mini-stat__label">Paid so far</span>' +
            '<strong class="mini-stat__value">' + A.money(paidTotal) + '</strong>' +
            '<span class="mini-stat__meta">' + paid.length + ' bill' + (paid.length === 1 ? '' : 's') + ' settled</span>' +
          '</div>' +
        '</div>' +
      '</div>';

    const allBills = due.concat(paid);
    const listPanel =
      '<section class="panel" aria-labelledby="billsTitle">' +
        '<div class="panel__head">' +
          '<div>' +
            '<h2 class="panel__title" id="billsTitle">Upcoming bills</h2>' +
            '<p class="panel__sub">Paid from Everyday Checking · ••4821</p>' +
          '</div>' +
          '<button type="button" class="btn btn--ghost btn--sm" data-action="add-bill">' + ic('plus', 14) + ' Add payee</button>' +
        '</div>' +
        (allBills.length
          ? allBills.map(billRowHTML).join('')
          : '<div class="tx-empty">' + ic('receipt', 24) + '<span>No bills yet. Add a payee to get started.</span></div>') +
      '</section>';

    const autopayRows = autopayDue.map(function (bill) {
      return (
        '<div class="autopay-item">' +
          '<span class="autopay-item__dot"></span>' +
          '<span class="autopay-item__name">' + esc(bill.name) + ' · ' + esc(shortDate(bill.dueDate)) + '</span>' +
          '<strong>' + A.money(bill.amount) + '</strong>' +
        '</div>'
      );
    }).join('');

    const side =
      '<div class="bills-side">' +
        '<section class="panel" aria-labelledby="autopayTitle">' +
          '<div class="panel__head">' +
            '<div>' +
              '<h2 class="panel__title" id="autopayTitle">Autopay</h2>' +
              '<p class="panel__sub">Paid automatically on the due date</p>' +
            '</div>' +
            '<span class="chip chip--soft">' + ic('refresh-cw', 12) + ' ' + autopayDue.length + '</span>' +
          '</div>' +
          (autopayRows
            ? '<div class="autopay-list" style="margin-top:0;padding-top:0;border-top:0">' + autopayRows + '</div>'
            : '<p class="mini-empty" style="padding-top:0">No bills on autopay yet. Flip a switch on any bill to enable it.</p>') +
        '</section>' +
        '<aside class="side-tip" aria-labelledby="tipTitle">' +
          '<span class="side-tip__icon">' + ic('sparkles', 17) + '</span>' +
          '<h2 class="side-tip__title" id="tipTitle">Never miss a due date again.</h2>' +
          '<p class="side-tip__copy">Turn on autopay and each bill is scheduled from Everyday Checking before its due date. You can switch it off whenever you like.</p>' +
          '<button type="button" class="btn btn--dark btn--sm" style="margin-top:15px;position:relative;z-index:1" data-action="enable-autopay"' + (allAuto || !due.length ? ' disabled' : '') + '>' +
            (allAuto ? ic('check', 14) + ' Autopay is on for all' : !due.length ? 'Nothing due right now' : 'Enable autopay for all') +
          '</button>' +
        '</aside>' +
      '</div>';

    return lede + stats + '<div class="bills-layout">' + listPanel + side + '</div>';
  }

  /* ------------------------------------------------------------------ */
  /* Cards                                                               */
  /* ------------------------------------------------------------------ */

  function bankCardHTML(card) {
    const holder = String((state.user && state.user.name) || 'Aurelia Member').toUpperCase();
    const toneClass = card.tone === 'coral' ? ' bank-card--coral' : '';
    return (
      '<div class="bank-card' + toneClass + (card.frozen ? ' is-frozen' : '') + '" role="img" aria-label="' + esc(card.kind + ' card ending in ' + card.last4 + (card.frozen ? ', frozen' : '')) + '">' +
        '<div class="bank-card__top">' +
          '<span class="bank-card__brand">' +
            '<span class="brand__mark" aria-hidden="true">' +
              '<svg viewBox="0 0 36 36"><rect width="36" height="36" rx="11" fill="#D9F27C"/><path d="M9.6 26.2C9.9 17.2 15.2 9.6 26.4 9.6c-.2 8.9-5.55 16.6-16.8 16.6Z" fill="#10231C"/><path d="M10 26c4.8-1.7 10.2-6 13.2-12.4" fill="none" stroke="#D9F27C" stroke-width="1.5" stroke-linecap="round"/></svg>' +
            '</span>' +
            'Aurelia' +
          '</span>' +
          '<span class="bank-card__kind">' + esc(card.kind) + '</span>' +
        '</div>' +
        '<div class="bank-card__middle">' +
          '<span class="bank-card__chip" aria-hidden="true"></span>' +
          '<span class="bank-card__contactless" aria-hidden="true" style="display:inline-flex;transform:rotate(90deg)">' + ic('wifi', 18) + '</span>' +
        '</div>' +
        '<div class="bank-card__number"><span>•••• •••• •••• ' + esc(card.last4) + '</span></div>' +
        '<div class="bank-card__bottom">' +
          '<div><span class="bank-card__label">Card holder</span><span class="bank-card__value">' + esc(holder) + '</span></div>' +
          '<div><span class="bank-card__label">Expires</span><span class="bank-card__value">' + esc(card.expiry) + '</span></div>' +
          '<div class="bank-card__network" aria-hidden="true"><i></i><i></i></div>' +
        '</div>' +
        '<div class="bank-card__frost" aria-hidden="true">' + ic('snowflake', 24) + '<span>Card frozen</span></div>' +
      '</div>'
    );
  }

  function cardControlRow(card, control, title, sub) {
    const disabled = card.frozen;
    return (
      '<div class="control-row' + (disabled ? ' is-disabled' : '') + '">' +
        '<div>' +
          '<span class="control-row__title">' + title + '</span>' +
          '<span class="control-row__sub">' + sub + '</span>' +
        '</div>' +
        '<label class="switch">' +
          '<input type="checkbox" data-card-control="' + control + '" data-card="' + esc(card.id) + '"' + (card[control] ? ' checked' : '') + (disabled ? ' disabled' : '') + ' aria-label="' + esc(title + ' for ' + card.label) + '">' +
          '<span></span>' +
        '</label>' +
      '</div>'
    );
  }

  function cardPanelHTML(card) {
    const account = accountById(card.accountId);
    const isCredit = account && account.type === 'credit';
    const sub = account
      ? (isCredit
          ? 'Linked to ' + account.name + ' · ' + A.money(Math.abs(account.balance)) + ' owed'
          : 'Linked to ' + account.name + ' · ' + A.money(account.balance) + ' available')
      : 'Aurelia card';

    const activity = state.transactions.filter(function (tx) { return tx.accountId === card.accountId; })
      .sort(function (a, b) { return new Date(b.date) - new Date(a.date); })
      .slice(0, 3);

    return (
      '<article class="card-panel" aria-labelledby="cardTitle-' + esc(card.id) + '">' +
        '<div class="card-panel__head">' +
          '<div>' +
            '<h2 class="card-panel__title" id="cardTitle-' + esc(card.id) + '">' + esc(card.label) + '</h2>' +
            '<p class="card-panel__sub">' + esc(sub) + '</p>' +
          '</div>' +
          '<span class="badge ' + (card.frozen ? 'badge--warning' : 'badge--success') + '">' + (card.frozen ? 'Frozen' : 'Active') + '</span>' +
        '</div>' +

        bankCardHTML(card) +

        '<div class="card-panel__actions">' +
          '<button type="button" class="btn btn--ghost btn--sm" data-action="card-details" data-card="' + esc(card.id) + '">' + ic('eye', 15) + ' Card details</button>' +
          '<button type="button" class="btn btn--sm ' + (card.frozen ? 'btn--lime' : 'btn--dark') + '" data-action="toggle-freeze" data-card="' + esc(card.id) + '">' + ic('snowflake', 15) + ' ' + (card.frozen ? 'Unfreeze card' : 'Freeze card') + '</button>' +
        '</div>' +

        (card.frozen
          ? '<div class="frozen-banner">' + ic('snowflake', 14) + ' Frozen — payments and withdrawals are blocked until you unfreeze this card.</div>'
          : '') +

        '<div class="card-controls">' +
          '<div class="card-controls__label">Card controls</div>' +
          cardControlRow(card, 'online', 'Online payments', 'Allow this card for online checkout') +
          cardControlRow(card, 'contactless', 'Contactless payments', 'Tap to pay in stores') +
          cardControlRow(card, 'atm', 'ATM withdrawals', 'Cash withdrawals at ATMs') +
          '<div class="card-limit">' +
            '<div class="card-limit__head">' +
              '<span>Daily spending limit</span>' +
              '<strong id="limitValue-' + esc(card.id) + '">' + A.money(card.dailyLimit, { cents: false }) + ' / day</strong>' +
            '</div>' +
            '<input type="range" min="100" max="5000" step="50" value="' + Number(card.dailyLimit) + '" data-card-limit="' + esc(card.id) + '" aria-label="Daily spending limit for ' + esc(card.label) + '">' +
            '<div class="card-limit__scale"><span>$100</span><span>$5,000</span></div>' +
          '</div>' +
        '</div>' +

        '<div class="card-activity">' +
          '<div class="recent-transfers__title">Recent card activity</div>' +
          (activity.length
            ? '<div class="tx-list tx-list--compact">' + activity.map(function (tx) { return txRowHTML(tx, true); }).join('') + '</div>'
            : '<p class="mini-empty">No activity on this card yet.</p>') +
        '</div>' +
      '</article>'
    );
  }

  function renderCards() {
    const cards = ['debit', 'credit'].map(function (key) { return state.cards[key]; }).filter(Boolean);
    const frozenCount = cards.filter(function (c) { return c.frozen; }).length;

    const lede = pageHead({
      icon: 'credit-card',
      eyebrow: 'Cards',
      title: 'Your cards, <em>in your control.</em>',
      sub: 'Freeze a card instantly, tune its controls, and set a daily limit. Changes apply the moment you make them.',
      actions: '<span class="chip">' + ic('shield-check', 14) + ' Zero-liability protection' + (frozenCount ? ' · ' + frozenCount + ' frozen' : '') + '</span>'
    });

    return lede + '<div class="cards-grid">' + cards.map(cardPanelHTML).join('') + '</div>';
  }

  /* ------------------------------------------------------------------ */
  /* Insights                                                            */
  /* ------------------------------------------------------------------ */

  function changePct(current, previous) {
    if (!previous) return null;
    return Math.round(((current - previous) / previous) * 100);
  }

  function barChartHTML(series) {
    let max = 1;
    series.forEach(function (p) { max = Math.max(max, p.income, p.spending); });
    const groups = series.map(function (p) {
      const incomeH = clamp((p.income / max) * 100, 3, 100);
      const spendH = clamp((p.spending / max) * 100, 3, 100);
      return (
        '<div class="bar-group' + (p.current ? ' is-current' : '') + '">' +
          '<div class="bar-pair">' +
            '<div class="bar bar--income" style="height:' + incomeH.toFixed(1) + '%" title="' + esc(p.label + ' income: ' + A.money(p.income, { cents: false })) + '"></div>' +
            '<div class="bar bar--spent" style="height:' + spendH.toFixed(1) + '%" title="' + esc(p.label + ' spending: ' + A.money(p.spending, { cents: false })) + '"></div>' +
          '</div>' +
          '<span class="bar-group__label">' + esc(p.label) + '</span>' +
        '</div>'
      );
    }).join('');
    return '<div class="bar-chart" role="img" aria-label="Income and spending by month for the last six months">' + groups + '</div>';
  }

  function buildNudges(totals) {
    const nudges = [];
    const entries = Object.keys(totals.byCategory).map(function (key) {
      return [key, totals.byCategory[key]];
    }).sort(function (a, b) { return b[1] - a[1]; });

    if (entries.length) {
      const top = entries[0];
      const share = totals.spent > 0 ? Math.round((top[1] / totals.spent) * 100) : 0;
      nudges.push({
        icon: categoryIcon(top[0]),
        tone: 'lime',
        title: top[0] + ' leads your spending',
        text: A.money(top[1], { cents: false }) + ' this month — about ' + share + '% of everything you\'ve spent.'
      });
    }

    const overBudget = Object.keys(A.BUDGETS || {}).map(function (cat) {
      const budget = A.BUDGETS[cat];
      const spent = totals.byCategory[cat] || 0;
      return { cat: cat, budget: budget, spent: spent, over: spent - budget };
    }).filter(function (b) { return b.over > 0; }).sort(function (a, b) { return b.over - a.over; });

    if (overBudget.length) {
      const worst = overBudget[0];
      nudges.push({
        icon: 'triangle-alert',
        tone: 'coral',
        title: worst.cat + ' is over budget',
        text: 'You\'re ' + A.money(worst.over, { cents: false }) + ' past your ' + A.money(worst.budget, { cents: false }) + ' monthly budget. A small pause could get it back in line.'
      });
    } else if (entries.length) {
      nudges.push({
        icon: 'circle-check',
        tone: 'mint',
        title: 'Every budget is on track',
        text: 'All of your spending categories are within their monthly limits. Keep it up.'
      });
    }

    const now = new Date();
    const horizon = A.addDays(now, 7).getTime();
    const soon = state.bills.filter(function (b) {
      return b.status === 'due' && new Date(b.dueDate).getTime() <= horizon;
    });
    if (soon.length) {
      const soonTotal = round2(sumBy(soon, function (b) { return b.amount; }));
      nudges.push({
        icon: 'calendar-days',
        tone: 'amber',
        title: soon.length + ' bill' + (soon.length === 1 ? '' : 's') + ' due in the next 7 days',
        text: A.money(soonTotal) + ' across ' + soon.map(function (b) { return b.name; }).join(', ') + '.'
      });
    }

    if (totals.income > 0) {
      const rate = Math.round(((totals.income - totals.spent) / totals.income) * 100);
      nudges.push({
        icon: rate >= 20 ? 'trending-up' : 'target',
        tone: rate >= 20 ? 'mint' : 'amber',
        title: 'You\'re saving ' + rate + '% of income',
        text: rate >= 20
          ? 'That\'s a healthy pace — your future self says thanks.'
          : 'A common target is 20% of income. A small automatic transfer can close the gap.'
      });
    }

    return nudges.slice(0, 4);
  }

  function goalsPanelHTML() {
    const cards = state.goals.map(function (goal) {
      const pct = clamp(Math.round((goal.saved / goal.target) * 100), 0, 100);
      const complete = goal.saved >= goal.target;
      const remain = Math.max(0, round2(goal.target - goal.saved));
      const progClass = goal.tone === 'lime' ? ' progress--lime' : goal.tone === 'sky' ? ' progress--sky' : goal.tone === 'coral' ? ' progress--coral' : '';
      return (
        '<article class="goal-card">' +
          '<div class="goal-card__head">' +
            '<span class="goal-card__icon tone-' + esc(goal.tone) + '">' + ic(goal.icon || 'target', 17) + '</span>' +
            '<div style="min-width:0">' +
              '<div class="goal-card__name">' + esc(goal.name) + '</div>' +
              '<span class="goal-card__note">' + esc(goal.note || 'Savings goal') + '</span>' +
            '</div>' +
            '<span class="goal-card__pct">' + pct + '%</span>' +
          '</div>' +
          '<div class="progress' + progClass + ' goal-card__bar"><span style="width:' + pct + '%"></span></div>' +
          '<div class="goal-card__amounts">' +
            '<span><strong>' + A.money(goal.saved, { cents: false }) + '</strong> saved</span>' +
            '<span>of ' + A.money(goal.target, { cents: false }) + '</span>' +
          '</div>' +
          '<div class="goal-card__foot">' +
            '<span class="goal-card__remain">' + (complete ? 'Fully funded — nice!' : A.money(remain, { cents: false }) + ' to go') + '</span>' +
            '<button type="button" class="goal-card__add" data-action="goal-add" data-id="' + esc(goal.id) + '"' + (complete ? ' disabled' : '') + '>' +
              ic(complete ? 'check' : 'plus', 13) + ' ' + (complete ? 'Goal reached' : 'Add money') +
            '</button>' +
          '</div>' +
        '</article>'
      );
    }).join('');

    return (
      '<section class="panel goals-panel" aria-labelledby="goalsTitle">' +
        '<div class="panel__head">' +
          '<div>' +
            '<h2 class="panel__title" id="goalsTitle">Savings goals</h2>' +
            '<p class="panel__sub">Set money aside for what matters. Every contribution moves from checking to savings.</p>' +
          '</div>' +
          '<button type="button" class="panel__link" data-action="add-goal">' + ic('plus', 13) + ' Add goal</button>' +
        '</div>' +
        (cards
          ? '<div class="goals-grid">' + cards + '</div>'
          : '<div class="tx-empty">' + ic('target', 24) + '<span>No goals yet. Add one to start saving with purpose.</span></div>') +
      '</section>'
    );
  }

  function renderInsights() {
    const totals = monthTotals();
    const series = monthlySeries();
    const previous = series.length > 1 ? series[series.length - 2] : { income: 0, spending: 0 };
    const net = round2(totals.income - totals.spent);
    const rate = totals.income > 0 ? Math.round((net / totals.income) * 100) : 0;
    const spendChange = changePct(totals.spent, previous.spending);

    const lede = pageHead({
      icon: 'chart-pie',
      eyebrow: 'Insights',
      title: 'Money, <em>made clear.</em>',
      sub: 'A monthly read on where your money goes — and a few gentle nudges to help it go further.',
      actions: '<button type="button" class="btn btn--ghost" data-action="export-insights">' + ic('download', 16) + ' Export report</button>'
    });

    const stats =
      '<div class="insight-stat-grid">' +
        '<div class="insight-stat">' +
          '<span class="insight-stat__label">' + ic('banknote-arrow-up', 14) + ' Total spent</span>' +
          '<strong class="insight-stat__value">' + A.money(totals.spent) + '</strong>' +
          '<span class="insight-stat__foot">' + (spendChange === null ? 'This month to date' : (spendChange >= 0 ? '+' : '') + spendChange + '% vs. last month') + '</span>' +
        '</div>' +
        '<div class="insight-stat">' +
          '<span class="insight-stat__label">' + ic('banknote-arrow-down', 14) + ' Total income</span>' +
          '<strong class="insight-stat__value">' + A.money(totals.income) + '</strong>' +
          '<span class="insight-stat__foot">' + (previous.income ? 'Last month: ' + A.money(previous.income, { cents: false }) : 'This month to date') + '</span>' +
        '</div>' +
        '<div class="insight-stat">' +
          '<span class="insight-stat__label">' + ic('arrow-left-right', 14) + ' Net cash flow</span>' +
          '<strong class="insight-stat__value">' + A.money(net, { signed: true }) + '</strong>' +
          '<span class="insight-stat__foot' + (net >= 0 ? ' is-good' : '') + '"' + (net < 0 ? ' style="color: var(--danger)"' : '') + '>' + (net >= 0 ? 'Money in exceeds money out' : 'Spending is ahead of income') + '</span>' +
        '</div>' +
        '<div class="insight-stat">' +
          '<span class="insight-stat__label">' + ic('percent', 14) + ' Savings rate</span>' +
          '<strong class="insight-stat__value">' + rate + '%</strong>' +
          '<span class="insight-stat__foot' + (rate >= 20 ? ' is-good' : '') + '">' + (rate >= 20 ? 'Above the 20% benchmark' : 'Aim for 20% of income') + '</span>' +
        '</div>' +
      '</div>';

    const chartPanel =
      '<section class="panel" aria-labelledby="flowTitle">' +
        '<div class="panel__head">' +
          '<div>' +
            '<h2 class="panel__title" id="flowTitle">Income vs. spending</h2>' +
            '<p class="panel__sub">Last six months, side by side</p>' +
          '</div>' +
          '<div class="chart-legend chart-legend--right" aria-hidden="true">' +
            '<span><i class="chart-legend__income"></i>Income</span>' +
            '<span><i class="chart-legend__spent"></i>Spending</span>' +
          '</div>' +
        '</div>' +
        barChartHTML(series) +
      '</section>';

    const budgetKeys = Object.keys(A.BUDGETS || {}).filter(function (cat) {
      return (totals.byCategory[cat] || 0) > 0;
    }).sort(function (a, b) {
      return ((totals.byCategory[b] || 0) / A.BUDGETS[b]) - ((totals.byCategory[a] || 0) / A.BUDGETS[a]);
    });

    const budgetRows = budgetKeys.map(function (cat) {
      const budget = A.BUDGETS[cat];
      const spent = totals.byCategory[cat] || 0;
      const pct = Math.round((spent / budget) * 100);
      const over = spent > budget;
      const progClass = over ? ' progress--coral' : pct >= 85 ? ' progress--sky' : '';
      return (
        '<div class="budget-row">' +
          '<div class="budget-row__top">' +
            '<span class="budget-row__name"><span class="budget-row__dot" style="background:' + categoryColor(cat) + '"></span>' + esc(cat) + '</span>' +
            '<span class="budget-row__amounts"><strong>' + A.money(spent, { cents: false }) + '</strong> / ' + A.money(budget, { cents: false }) + '</span>' +
          '</div>' +
          '<div class="progress' + progClass + '"><span style="width:' + clamp(pct, 0, 100) + '%"></span></div>' +
          '<div class="budget-row__foot">' +
            '<span>' + pct + '% used</span>' +
            '<span' + (over ? ' class="is-over"' : '') + '>' + (over ? 'Over by ' + A.money(spent - budget, { cents: false }) : A.money(budget - spent, { cents: false }) + ' left') + '</span>' +
          '</div>' +
        '</div>'
      );
    }).join('');

    const budgetsPanel =
      '<section class="panel" aria-labelledby="budgetsTitle">' +
        '<div class="panel__head">' +
          '<div>' +
            '<h2 class="panel__title" id="budgetsTitle">Monthly budgets</h2>' +
            '<p class="panel__sub">How this month tracks against your limits</p>' +
          '</div>' +
          '<span class="chip chip--soft">This month</span>' +
        '</div>' +
        (budgetRows
          ? '<div class="budget-list">' + budgetRows + '</div>'
          : '<p class="mini-empty">No spending to track yet this month.</p>') +
      '</section>';

    const nudges = buildNudges(totals);
    const nudgesPanel =
      '<section class="panel" aria-labelledby="nudgesTitle">' +
        '<div class="panel__head">' +
          '<div>' +
            '<h2 class="panel__title" id="nudgesTitle">Smart nudges</h2>' +
            '<p class="panel__sub">Small observations, pulled from this month\'s activity</p>' +
          '</div>' +
          '<span class="chip chip--soft">' + ic('sparkles', 12) + ' For you</span>' +
        '</div>' +
        (nudges.length
          ? '<div class="nudges">' + nudges.map(function (n) {
              return (
                '<div class="nudge">' +
                  '<span class="nudge__icon tone-' + esc(n.tone) + '">' + ic(n.icon, 16) + '</span>' +
                  '<div>' +
                    '<span class="nudge__title">' + esc(n.title) + '</span>' +
                    '<p class="nudge__text">' + esc(n.text) + '</p>' +
                  '</div>' +
                '</div>'
              );
            }).join('') + '</div>'
          : '<p class="mini-empty">No nudges yet — add some activity and check back.</p>') +
      '</section>';

    return (
      lede + stats +
      '<div class="insights-grid">' +
        '<div class="insights-col">' + chartPanel + budgetsPanel + '</div>' +
        '<div class="insights-col insights-col--side">' + nudgesPanel + '</div>' +
      '</div>' +
      goalsPanelHTML()
    );
  }

  /* ------------------------------------------------------------------ */
  /* Modals, clipboard, downloads                                        */
  /* ------------------------------------------------------------------ */

  let activeModal = null;

  function openModal(config) {
    closeModal();
    const root = document.getElementById('modalRoot');
    if (!root) return null;
    const layer = document.createElement('div');
    layer.className = 'modal-layer';
    const iconStyle = config.iconStyle ? ' style="' + esc(config.iconStyle) + '"' : '';
    const iconClass = config.iconStyle ? 'modal-intro-icon' : 'modal-intro-icon tone-' + (config.tone || 'mint');
    layer.innerHTML =
      '<div class="modal ' + (config.wide ? 'modal--wide ' : '') + (config.className || '') + '" role="dialog" aria-modal="true" aria-labelledby="modalTitle">' +
        '<div class="modal__head">' +
          '<div>' +
            (config.icon ? '<span class="' + iconClass + '"' + iconStyle + '>' + ic(config.icon, 21) + '</span>' : '') +
            '<h2 class="modal__title" id="modalTitle">' + config.title + '</h2>' +
            (config.sub ? '<p class="modal__sub">' + config.sub + '</p>' : '') +
          '</div>' +
          '<button type="button" class="modal__close" data-modal-close aria-label="Close dialog">' + ic('x', 18) + '</button>' +
        '</div>' +
        '<div class="modal__body">' + (config.body || '') + '</div>' +
        (config.foot ? '<div class="modal__foot ' + (config.footClass || '') + '">' + config.foot + '</div>' : '') +
      '</div>';
    root.appendChild(layer);

    document.documentElement.classList.add('modal-scroll-lock');
    document.body.classList.add('is-locked', 'modal-scroll-lock');
    activeModal = { layer: layer, previousFocus: document.activeElement };

    layer.querySelectorAll('[data-modal-close]').forEach(function (btn) {
      btn.addEventListener('click', function () { closeModal(); });
    });
    layer.addEventListener('mousedown', function (event) {
      if (event.target === layer) closeModal();
    });

    window.requestAnimationFrame(function () {
      layer.classList.add('is-open');
      const auto = layer.querySelector('[autofocus]');
      const fallback = layer.querySelector('.modal__body input:not([type="hidden"]):not([disabled]), .modal__body select, .modal__body textarea, .modal__foot .btn--dark, .modal__close');
      const target = auto || fallback;
      if (target) {
        try { target.focus({ preventScroll: true }); } catch (error) { target.focus(); }
        if (target.select && target.tagName === 'INPUT' && target.type !== 'checkbox') target.select();
      }
    });

    if (typeof config.onMount === 'function') config.onMount(layer);
    return layer;
  }

  function closeModal() {
    if (!activeModal) return;
    const current = activeModal;
    activeModal = null;
    current.layer.classList.remove('is-open');
    document.documentElement.classList.remove('modal-scroll-lock');
    document.body.classList.remove('is-locked', 'modal-scroll-lock');
    window.setTimeout(function () { current.layer.remove(); }, 240);
    if (current.previousFocus && typeof current.previousFocus.focus === 'function' && document.contains(current.previousFocus)) {
      try { current.previousFocus.focus({ preventScroll: true }); } catch (error) { /* ignore */ }
    }
  }

  function trapFocus(event) {
    if (!activeModal) return;
    const nodes = Array.prototype.slice.call(activeModal.layer.querySelectorAll(
      'button:not([disabled]), [href], input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled])'
    )).filter(function (node) { return node.getClientRects().length > 0; });
    if (!nodes.length) return;
    const first = nodes[0];
    const last = nodes[nodes.length - 1];
    const active = document.activeElement;
    if (event.shiftKey) {
      if (active === first || !activeModal.layer.contains(active)) {
        event.preventDefault();
        last.focus();
      }
    } else if (active === last || !activeModal.layer.contains(active)) {
      event.preventDefault();
      first.focus();
    }
  }

  function fallbackCopy(text) {
    try {
      const area = document.createElement('textarea');
      area.value = text;
      area.setAttribute('readonly', '');
      area.style.position = 'fixed';
      area.style.top = '-1000px';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.select();
      document.execCommand('copy');
      area.remove();
    } catch (error) { /* ignore */ }
  }

  function copyToClipboard(text, label) {
    const done = function () { A.toast((label || 'Copied') + ' copied to clipboard.'); };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done).catch(function () { fallbackCopy(text); done(); });
    } else {
      fallbackCopy(text);
      done();
    }
  }

  function downloadFile(filename, content, mime) {
    const blob = new Blob([content], { type: mime || 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(function () { URL.revokeObjectURL(url); }, 1200);
  }

  function csvCell(value) {
    const text = String(value == null ? '' : value);
    return /[",\n\r]/.test(text) ? '"' + text.replace(/"/g, '""') + '"' : text;
  }

  function setFieldError(field, message) {
    if (!field) return;
    field.classList.add('has-error');
    const error = field.querySelector('.field__error');
    if (error) error.textContent = message;
    const input = field.querySelector('.input, .select, .textarea');
    if (input) {
      input.setAttribute('aria-invalid', 'true');
      try { input.focus({ preventScroll: false }); } catch (e) { input.focus(); }
    }
  }

  function clearFieldError(field) {
    if (!field || !field.classList.contains('has-error')) return;
    field.classList.remove('has-error');
    const error = field.querySelector('.field__error');
    if (error) error.textContent = '';
    const input = field.querySelector('.input, .select, .textarea');
    if (input) input.removeAttribute('aria-invalid');
  }

  function modalSummary(label, amount, rows) {
    return (
      '<div class="modal-summary">' +
        '<span class="modal-summary__label">' + esc(label) + '</span>' +
        '<span class="modal-summary__amount">' + amount + '</span>' +
        '<div class="modal-summary__rows">' +
          rows.map(function (row) {
            return '<div class="modal-summary__row"><span>' + esc(row[0]) + '</span><strong>' + esc(row[1]) + '</strong></div>';
          }).join('') +
        '</div>' +
      '</div>'
    );
  }

  function demoNote(text) {
    return '<p class="modal-note">' + ic('shield-check', 15) + '<span>' + text + '</span></p>';
  }

  /* ------------------------------------------------------------------ */
  /* Transfer flow                                                       */
  /* ------------------------------------------------------------------ */

  function gotoTransferFrom(accountId) {
    ui.transferFrom = accountId;
    const options = transferDestinationOptions(accountId);
    if (!options.some(function (o) { return o.value === ui.transferTo; })) {
      ui.transferTo = options.length ? options[0].value : '';
    }
    setView('transfers');
    const input = document.getElementById('trAmount');
    if (input) input.focus({ preventScroll: true });
  }

  function chooseRecipient(recipientId) {
    const recipient = recipientById(recipientId);
    if (!recipient) return;
    ui.transferTo = 'recipient:' + recipient.id;
    setView('transfers');
    const input = document.getElementById('trAmount');
    if (input) input.focus({ preventScroll: true });
  }

  function openTransferReview(from, amount, destination, memo) {
    const rows = [
      ['From', from.name + ' · ••' + from.number],
      ['To', destination.type === 'account'
        ? destination.name + ' · ••' + destination.account.number
        : destination.name + ' · ' + destination.recipient.bank],
      ['When', 'Today · instantly'],
      ['Fee', '$0.00']
    ];
    if (memo) rows.push(['Memo', memo]);
    const body = modalSummary('You\'re sending', A.money(amount), rows) +
      demoNote('This is a demo transfer. No real money moves and no real recipient is contacted.');

    openModal({
      icon: 'send',
      tone: 'lime',
      title: 'Review your transfer',
      sub: 'Take a quick look before sending. Transfers arrive instantly in this demo.',
      body: body,
      footClass: 'modal__foot--split',
      foot:
        '<button type="button" class="btn btn--ghost" data-modal-close>Back</button>' +
        '<button type="button" class="btn btn--dark" id="confirmTransferBtn">' + ic('send', 15) + ' Send ' + A.money(amount) + '</button>',
      onMount: function (layer) {
        layer.querySelector('#confirmTransferBtn').addEventListener('click', function () {
          executeTransfer(from.id, amount, destination, memo);
        });
      }
    });
  }

  function executeTransfer(fromId, amount, destination, memo) {
    const from = accountById(fromId);
    if (!from) { closeModal(); return; }
    if (from.balance < amount) {
      closeModal();
      A.toast('That\'s more than your available balance. Nothing was sent.', 'error');
      return;
    }

    const transferId = A.uid('tr');
    const date = new Date().toISOString();
    const cleanMemo = String(memo || '').trim();
    from.balance = round2(from.balance - amount);

    addTransaction({
      merchant: 'Transfer to ' + destination.name,
      category: 'Transfer',
      accountId: from.id,
      amount: -amount,
      date: date,
      method: destination.type === 'account' ? 'Internal transfer' : 'Aurelia transfer',
      note: cleanMemo || (destination.type === 'account' ? 'Internal transfer' : 'Sent to ' + destination.name),
      transferId: transferId
    });

    if (destination.type === 'account') {
      const target = accountById(destination.id);
      if (target) {
        target.balance = round2(target.balance + amount);
        addTransaction({
          merchant: 'Transfer from ' + from.name,
          category: 'Transfer',
          accountId: target.id,
          amount: amount,
          date: date,
          method: 'Internal transfer',
          note: cleanMemo || 'Internal transfer',
          transferId: transferId
        });
      }
    }

    state.transfers.unshift({
      id: transferId,
      fromId: from.id,
      toType: destination.type,
      toId: destination.id,
      toName: destination.name,
      amount: amount,
      date: date,
      memo: cleanMemo,
      status: 'Completed'
    });
    if (state.transfers.length > 30) state.transfers.length = 30;

    addNotification({
      title: destination.type === 'account' ? 'Transfer complete' : 'Money sent',
      body: A.money(amount) + ' moved from ' + from.name + ' to ' + destination.name + '.',
      icon: destination.type === 'account' ? 'arrow-left-right' : 'send',
      tone: 'lime'
    });

    saveState();
    closeModal();
    refresh();
    A.toast(destination.type === 'account'
      ? 'Transfer complete — ' + A.money(amount) + ' moved to ' + destination.name + '.'
      : 'Sent — ' + A.money(amount) + ' to ' + destination.name + '.');
  }

  function handleTransferSubmit(event) {
    event.preventDefault();
    const fromField = document.getElementById('trFromField');
    const toField = document.getElementById('trToField');
    const amountField = document.getElementById('trAmountField');
    clearFieldError(fromField);
    clearFieldError(toField);
    clearFieldError(amountField);

    const from = accountById(ui.transferFrom);
    const destination = describeDestination(ui.transferTo);
    const amountInput = document.getElementById('trAmount');
    const memoInput = document.getElementById('trMemo');
    const amount = A.parseAmount(amountInput ? amountInput.value : '');

    if (!from) { setFieldError(fromField, 'Choose an account to transfer from.'); return; }
    if (!destination) { setFieldError(toField, 'Choose where the money should go.'); return; }
    if (destination.type === 'account' && destination.id === from.id) {
      setFieldError(toField, 'Pick a different destination account.');
      return;
    }
    if (!amount) {
      setFieldError(amountField, 'Enter an amount greater than $0, with up to two decimals.');
      return;
    }
    if (amount > from.balance) {
      setFieldError(amountField, 'That\'s more than your ' + A.money(from.balance) + ' available balance.');
      return;
    }
    openTransferReview(from, amount, destination, memoInput ? memoInput.value : '');
  }

  function syncTransferForm() {
    const toSelect = document.getElementById('trTo');
    const available = document.getElementById('trAvailable');
    const from = accountById(ui.transferFrom);
    if (available && from) available.textContent = A.money(from.balance) + ' available';
    if (!toSelect) return;
    ensureTransferSelection();
    const options = transferDestinationOptions(ui.transferFrom);
    const accountDests = options.filter(function (o) { return o.group === 'accounts'; }).map(function (o) {
      return option(o.value, o.label, o.value === ui.transferTo);
    }).join('');
    const recipientDests = options.filter(function (o) { return o.group === 'recipients'; }).map(function (o) {
      return option(o.value, o.label, o.value === ui.transferTo);
    }).join('');
    toSelect.innerHTML =
      (accountDests ? '<optgroup label="Between my accounts">' + accountDests + '</optgroup>' : '') +
      (recipientDests ? '<optgroup label="Saved recipients">' + recipientDests + '</optgroup>' : '');
    toSelect.value = ui.transferTo;
  }

  /* ------------------------------------------------------------------ */
  /* Deposit, account, card payment, recipients, scheduled               */
  /* ------------------------------------------------------------------ */

  function openDepositModal() {
    const accounts = cashAccounts();
    if (!accounts.length) { A.toast('No eligible account for a mobile deposit.', 'error'); return; }
    const defaultId = accounts.some(function (a) { return a.id === 'chk'; }) ? 'chk' : accounts[0].id;
    const options = accounts.map(function (a) { return option(a.id, a.name + ' · ••' + a.number, a.id === defaultId); }).join('');

    const body =
      '<form class="modal-form" id="depositForm" novalidate>' +
        '<div class="field" id="depositAmountField">' +
          '<label for="depositAmount">Check amount</label>' +
          '<div class="input-wrap input-wrap--amount">' +
            '<span class="currency-prefix" aria-hidden="true">$</span>' +
            '<input class="input input--amount" id="depositAmount" type="text" inputmode="decimal" placeholder="0.00" autocomplete="off" aria-describedby="depositAmountError">' +
          '</div>' +
          '<span class="field__error" id="depositAmountError" role="alert"></span>' +
        '</div>' +
        '<div class="field" id="depositAccountField">' +
          '<label for="depositAccount">Deposit to</label>' +
          '<select class="select" id="depositAccount">' + options + '</select>' +
        '</div>' +
        demoNote('In the real world a mobile deposit can take 1–2 business days to clear. Here it lands instantly so you can watch your balance update.') +
      '</form>';

    openModal({
      icon: 'banknote',
      tone: 'amber',
      title: 'Deposit a check',
      sub: 'Skip the camera queue — enter the check amount and we\'ll take it from here.',
      body: body,
      foot:
        '<button type="button" class="btn btn--ghost" data-modal-close>Cancel</button>' +
        '<button type="submit" form="depositForm" class="btn btn--dark">' + ic('banknote', 15) + ' Deposit check</button>',
      onMount: function (layer) {
        layer.querySelector('#depositForm').addEventListener('submit', function (event) {
          event.preventDefault();
          const field = layer.querySelector('#depositAmountField');
          clearFieldError(field);
          const amount = A.parseAmount(layer.querySelector('#depositAmount').value);
          if (!amount) { setFieldError(field, 'Enter an amount greater than $0, with up to two decimals.'); return; }
          if (amount > 10000) { setFieldError(field, 'Mobile deposits are capped at $10,000 per check in this demo.'); return; }
          const account = accountById(layer.querySelector('#depositAccount').value);
          if (!account) return;
          account.balance = round2(account.balance + amount);
          addTransaction({
            merchant: 'Mobile check deposit',
            category: 'Other',
            accountId: account.id,
            amount: amount,
            method: 'Mobile deposit',
            note: 'Deposited to ' + account.name
          });
          addNotification({
            title: 'Check deposited',
            body: A.money(amount) + ' was deposited to ' + account.name + '.',
            icon: 'banknote',
            tone: 'mint'
          });
          saveState();
          closeModal();
          refresh();
          A.toast('Check deposited — ' + A.money(amount) + ' added to ' + account.name + '.');
        });
      }
    });
  }

  function openAccountModal(accountId) {
    const account = accountById(accountId);
    if (!account) return;
    const isCredit = account.type === 'credit';
    const rows = [
      ['Account type', account.short],
      [isCredit ? 'Card number' : 'Account number', '•••• ' + account.number]
    ];
    if (account.routing) rows.push(['Routing number', account.routing]);
    rows.push(['Opened', account.opened]);
    rows.push(['Interest rate', account.apy]);
    if (isCredit) {
      rows.push(['Credit limit', A.money(account.creditLimit)]);
      rows.push(['Available credit', A.money(account.creditLimit + account.balance)]);
    }
    const summary = modalSummary(
      isCredit ? 'Balance owed' : 'Current balance',
      isCredit ? A.money(Math.abs(account.balance)) : A.money(account.balance),
      rows
    );
    const body = summary + demoNote('Illustrative account details for this demo. No real account exists and nothing here is reported anywhere.');

    openModal({
      icon: account.icon || 'wallet',
      tone: account.tone === 'forest' ? 'mint' : account.tone,
      title: account.name,
      sub: (isCredit ? 'Card' : 'Account') + ' •••• ' + account.number + ' · Opened ' + account.opened,
      body: body,
      foot:
        '<button type="button" class="btn btn--ghost" data-modal-close>Close</button>' +
        '<button type="button" class="btn btn--dark" id="accountPrimary">' +
          (isCredit ? ic('credit-card', 15) + ' Make a payment' : ic('arrow-left-right', 15) + ' Transfer money') +
        '</button>',
      onMount: function (layer) {
        layer.querySelector('#accountPrimary').addEventListener('click', function () {
          closeModal();
          if (isCredit) openPayCardModal();
          else gotoTransferFrom(account.id);
        });
      }
    });
  }

  function openPayCardModal() {
    const credit = creditAccount();
    const sources = cashAccounts();
    if (!credit || !sources.length) { A.toast('No credit card or funding account is available.', 'error'); return; }
    const owed = Math.max(0, round2(-credit.balance));
    if (owed <= 0) { A.toast('Your card balance is already paid off.', 'info'); return; }

    const sourceOptions = sources.map(function (a) {
      return option(a.id, a.name + ' · ' + A.money(a.balance) + ' available', a.id === 'chk');
    }).join('');

    const body =
      modalSummary('Balance owed', A.money(owed), [
        ['Card', credit.name + ' · ••' + credit.number],
        ['Available credit', A.money(credit.creditLimit + credit.balance)],
        ['Due date', shortDate(new Date(Date.now() + 18 * 86400000))]
      ]) +
      '<form class="modal-form" id="payCardForm" novalidate style="margin-top:16px">' +
        '<div class="field" id="payCardAmountField">' +
          '<label for="payCardAmount">Payment amount</label>' +
          '<div class="input-wrap input-wrap--amount">' +
            '<span class="currency-prefix" aria-hidden="true">$</span>' +
            '<input class="input input--amount" id="payCardAmount" type="text" inputmode="decimal" placeholder="0.00" autocomplete="off" aria-describedby="payCardAmountError">' +
          '</div>' +
          '<div class="quick-amounts">' +
            '<button type="button" class="quick-amount" data-quick-amount="100" data-quick-target="payCardAmount">$100</button>' +
            '<button type="button" class="quick-amount" data-quick-amount="250" data-quick-target="payCardAmount">$250</button>' +
            '<button type="button" class="quick-amount" data-quick-amount="500" data-quick-target="payCardAmount">$500</button>' +
            '<button type="button" class="quick-amount" data-pay-full="' + owed.toFixed(2) + '">Full balance</button>' +
          '</div>' +
          '<span class="field__error" id="payCardAmountError" role="alert"></span>' +
        '</div>' +
        '<div class="field" id="payCardFromField">' +
          '<label for="payCardFrom">Pay from</label>' +
          '<select class="select" id="payCardFrom">' + sourceOptions + '</select>' +
        '</div>' +
      '</form>';

    openModal({
      icon: 'credit-card',
      tone: 'coral',
      title: 'Make a card payment',
      sub: 'Move money from checking or savings to pay down your ' + esc(credit.name) + '.',
      body: body,
      foot:
        '<button type="button" class="btn btn--ghost" data-modal-close>Cancel</button>' +
        '<button type="submit" form="payCardForm" class="btn btn--dark">' + ic('send', 15) + ' Send payment</button>',
      onMount: function (layer) {
        const fullBtn = layer.querySelector('[data-pay-full]');
        if (fullBtn) {
          fullBtn.addEventListener('click', function () {
            const input = layer.querySelector('#payCardAmount');
            input.value = Number(fullBtn.dataset.payFull).toFixed(2);
            clearFieldError(layer.querySelector('#payCardAmountField'));
            input.focus();
          });
        }
        layer.querySelector('#payCardForm').addEventListener('submit', function (event) {
          event.preventDefault();
          const field = layer.querySelector('#payCardAmountField');
          clearFieldError(field);
          const amount = A.parseAmount(layer.querySelector('#payCardAmount').value);
          const source = accountById(layer.querySelector('#payCardFrom').value);
          const card = creditAccount();
          if (!card) return;
          const currentOwed = Math.max(0, round2(-card.balance));
          if (!amount) { setFieldError(field, 'Enter a payment amount greater than $0.'); return; }
          if (!source) { A.toast('Choose an account to pay from.', 'error'); return; }
          if (amount > currentOwed) { setFieldError(field, 'That\'s more than the ' + A.money(currentOwed) + ' currently owed.'); return; }
          if (amount > source.balance) { setFieldError(field, 'Your ' + source.name + ' balance is only ' + A.money(source.balance) + '.'); return; }

          const transferId = A.uid('pay');
          const date = new Date().toISOString();
          source.balance = round2(source.balance - amount);
          card.balance = round2(card.balance + amount);

          addTransaction({
            merchant: 'Payment to ' + card.name,
            category: 'Transfer',
            accountId: source.id,
            amount: -amount,
            date: date,
            method: 'Aurelia transfer',
            note: 'Card payment',
            transferId: transferId
          });
          addTransaction({
            merchant: 'Payment received — thank you',
            category: 'Transfer',
            accountId: card.id,
            amount: amount,
            date: date,
            method: 'Card payment',
            note: 'From ' + source.name,
            transferId: transferId
          });
          addNotification({
            title: 'Card payment sent',
            body: A.money(amount) + ' from ' + source.name + ' was applied to your ' + card.name + '.',
            icon: 'credit-card',
            tone: 'mint'
          });
          saveState();
          closeModal();
          refresh();
          A.toast('Payment sent — ' + A.money(amount) + ' applied to ' + card.name + '.');
        });
      }
    });
  }

  function openRecipientModal() {
    const body =
      '<form class="modal-form" id="recipientForm" novalidate>' +
        '<div class="field" id="recipientNameField">' +
          '<label for="recipientName">Full name</label>' +
          '<input class="input" id="recipientName" type="text" maxlength="50" autocomplete="off" placeholder="e.g. Priya Nair" aria-describedby="recipientNameError">' +
          '<span class="field__error" id="recipientNameError" role="alert"></span>' +
        '</div>' +
        '<div class="form-grid">' +
          '<div class="field">' +
            '<label for="recipientBank">Bank <span class="field__hint">Optional</span></label>' +
            '<input class="input" id="recipientBank" type="text" maxlength="40" autocomplete="off" placeholder="e.g. First Harbor">' +
          '</div>' +
          '<div class="field">' +
            '<label for="recipientDetail">Email or handle <span class="field__hint">Optional</span></label>' +
            '<input class="input" id="recipientDetail" type="text" maxlength="50" autocomplete="off" placeholder="name@example.com">' +
          '</div>' +
        '</div>' +
        '<div class="field">' +
          '<label for="recipientNote">Note <span class="field__hint">Optional</span></label>' +
          '<input class="input" id="recipientNote" type="text" maxlength="40" autocomplete="off" placeholder="e.g. Splitting rent">' +
        '</div>' +
        demoNote('Recipients you add stay in this browser only. No invitation is sent and no bank is contacted.') +
      '</form>';

    openModal({
      icon: 'user-plus',
      tone: 'sky',
      title: 'Add a recipient',
      sub: 'Save someone once, then send to them in a couple of taps.',
      body: body,
      foot:
        '<button type="button" class="btn btn--ghost" data-modal-close>Cancel</button>' +
        '<button type="submit" form="recipientForm" class="btn btn--dark">' + ic('plus', 15) + ' Add recipient</button>',
      onMount: function (layer) {
        layer.querySelector('#recipientForm').addEventListener('submit', function (event) {
          event.preventDefault();
          const nameField = layer.querySelector('#recipientNameField');
          clearFieldError(nameField);
          const name = layer.querySelector('#recipientName').value.trim();
          if (name.length < 2) { setFieldError(nameField, 'Enter the recipient\'s full name.'); return; }
          const tones = ['peach', 'sky', 'lime', 'lavender', 'sand'];
          const recipient = {
            id: A.uid('r'),
            name: name,
            initials: A.initials(name),
            bank: layer.querySelector('#recipientBank').value.trim() || 'External bank',
            detail: layer.querySelector('#recipientDetail').value.trim() || 'Bank transfer',
            tone: tones[state.recipients.length % tones.length],
            note: layer.querySelector('#recipientNote').value.trim() || 'Added ' + shortDate(new Date())
          };
          state.recipients.push(recipient);
          saveState();
          closeModal();
          refresh();
          A.toast(recipient.name + ' added — ready to send.');
        });
      }
    });
  }

  function openCancelScheduledModal(id) {
    const item = state.scheduledTransfers.find(function (s) { return s.id === id; });
    if (!item) return;
    const from = accountById(item.fromId);
    const toLabel = item.toType === 'account'
      ? (accountById(item.toId) ? accountById(item.toId).name : 'Account')
      : (recipientById(item.toId) ? recipientById(item.toId).name : 'Recipient');
    const summary = modalSummary(A.money(item.amount), item.cadence + ' transfer', [
      ['From', from ? from.name : 'Account'],
      ['To', toLabel],
      ['Next date', shortDate(item.nextDate)],
      ['Memo', item.memo || '—']
    ]);
    openModal({
      icon: 'calendar',
      tone: 'sky',
      title: 'Cancel this scheduled transfer?',
      sub: 'This won\'t affect transfers that have already been sent.',
      body: summary,
      foot:
        '<button type="button" class="btn btn--ghost" data-modal-close>Keep it</button>' +
        '<button type="button" class="btn btn--dark" id="confirmCancelScheduled">Cancel transfer</button>',
      onMount: function (layer) {
        layer.querySelector('#confirmCancelScheduled').addEventListener('click', function () {
          state.scheduledTransfers = state.scheduledTransfers.filter(function (s) { return s.id !== id; });
          saveState();
          closeModal();
          refresh();
          A.toast('Scheduled transfer canceled.');
        });
      }
    });
  }

  /* ------------------------------------------------------------------ */
  /* Bill pay modals                                                     */
  /* ------------------------------------------------------------------ */

  function openPayBillModal(billId) {
    const bill = state.bills.find(function (b) { return b.id === billId; });
    if (!bill || bill.status === 'paid') return;
    const account = accountById(bill.accountId) || cashAccounts()[0];
    if (!account) { A.toast('No checking account available to pay this bill.', 'error'); return; }
    if (account.balance < bill.amount) {
      A.toast('Not enough available in ' + account.name + ' to pay ' + bill.name + '.', 'error');
      return;
    }
    const rows = [
      ['From', account.name + ' · ••' + account.number],
      ['Category', bill.category],
      ['Due date', shortDate(bill.dueDate) + (A.relativeDay(bill.dueDate) === shortDate(bill.dueDate) ? '' : ' (' + A.relativeDay(bill.dueDate).toLowerCase() + ')')],
      ['Autopay after today', bill.autopay ? 'On' : 'Off']
    ];
    const body = modalSummary('Payment amount', A.money(bill.amount), rows) +
      demoNote('The payment posts instantly in this demo and appears in your transactions. No real biller is paid.');

    openModal({
      icon: bill.icon || 'receipt',
      tone: bill.tone || 'amber',
      title: 'Pay ' + esc(bill.name) + '?',
      sub: 'One tap and it\'s handled — no stamps, no late fees.',
      body: body,
      foot:
        '<button type="button" class="btn btn--ghost" data-modal-close>Not yet</button>' +
        '<button type="button" class="btn btn--dark" id="confirmPayBill">' + ic('check', 15) + ' Pay ' + A.money(bill.amount) + '</button>',
      onMount: function (layer) {
        layer.querySelector('#confirmPayBill').addEventListener('click', function () {
          const fresh = state.bills.find(function (b) { return b.id === billId; });
          if (!fresh || fresh.status === 'paid') { closeModal(); return; }
          const acct = accountById(fresh.accountId) || account;
          if (acct.balance < fresh.amount) {
            closeModal();
            A.toast('Not enough available in ' + acct.name + ' to pay this bill.', 'error');
            return;
          }
          acct.balance = round2(acct.balance - fresh.amount);
          addTransaction({
            merchant: fresh.name,
            category: fresh.category,
            accountId: acct.id,
            amount: -fresh.amount,
            method: 'Bill payment',
            note: 'Bill pay · due ' + shortDate(fresh.dueDate) + (fresh.autopay ? ' · autopay' : '')
          });
          fresh.status = 'paid';
          fresh.paidDate = A.isoDate(new Date());
          fresh.paidFrom = acct.id;
          addNotification({
            title: 'Bill paid',
            body: A.money(fresh.amount) + ' paid to ' + fresh.name + ' from ' + acct.name + '.',
            icon: 'receipt',
            tone: 'mint'
          });
          saveState();
          closeModal();
          refresh();
          A.toast('Paid — ' + fresh.name + ' is all settled.');
        });
      }
    });
  }

  function openBillModal() {
    const categories = Object.keys(A.BUDGETS || {}).concat(['Other']);
    const defaultDate = A.isoDate(A.addDays(new Date(), 7));
    const categoryOptions = categories.map(function (cat) {
      return option(cat, cat, cat === 'Utilities');
    }).join('');

    const body =
      '<form class="modal-form" id="billForm" novalidate>' +
        '<div class="field" id="billNameField">' +
          '<label for="billName">Payee name</label>' +
          '<input class="input" id="billName" type="text" maxlength="50" autocomplete="off" placeholder="e.g. Harbor Water District" aria-describedby="billNameError">' +
          '<span class="field__error" id="billNameError" role="alert"></span>' +
        '</div>' +
        '<div class="form-grid">' +
          '<div class="field" id="billAmountField">' +
            '<label for="billAmount">Amount (USD)</label>' +
            '<input class="input" id="billAmount" type="text" inputmode="decimal" autocomplete="off" placeholder="0.00" aria-describedby="billAmountError">' +
            '<span class="field__error" id="billAmountError" role="alert"></span>' +
          '</div>' +
          '<div class="field">' +
            '<label for="billCategory">Category</label>' +
            '<select class="select" id="billCategory">' + categoryOptions + '</select>' +
          '</div>' +
        '</div>' +
        '<div class="field" id="billDateField">' +
          '<label for="billDueDate">Due date</label>' +
          '<input class="input" id="billDueDate" type="date" value="' + defaultDate + '" min="' + A.isoDate(new Date()) + '" aria-describedby="billDateError">' +
          '<span class="field__error" id="billDateError" role="alert"></span>' +
        '</div>' +
        '<label class="check"><input type="checkbox" id="billAutopay"> Set up autopay for this bill</label>' +
        demoNote('New payees live only in this browser. No biller is contacted and no money leaves the demo.') +
      '</form>';

    openModal({
      icon: 'receipt',
      tone: 'coral',
      title: 'Add a payee',
      sub: 'Add a bill once and it\'ll show up in your upcoming list with its due date.',
      body: body,
      foot:
        '<button type="button" class="btn btn--ghost" data-modal-close>Cancel</button>' +
        '<button type="submit" form="billForm" class="btn btn--dark">' + ic('plus', 15) + ' Add bill</button>',
      onMount: function (layer) {
        layer.querySelector('#billForm').addEventListener('submit', function (event) {
          event.preventDefault();
          const nameField = layer.querySelector('#billNameField');
          const amountField = layer.querySelector('#billAmountField');
          const dateField = layer.querySelector('#billDateField');
          clearFieldError(nameField);
          clearFieldError(amountField);
          clearFieldError(dateField);

          const name = layer.querySelector('#billName').value.trim();
          const amount = A.parseAmount(layer.querySelector('#billAmount').value);
          const dueDate = layer.querySelector('#billDueDate').value;
          let ok = true;
          if (name.length < 2) { setFieldError(nameField, 'Enter the payee or bill name.'); ok = false; }
          if (!amount) { setFieldError(amountField, 'Enter an amount greater than $0.'); ok = false; }
          if (!/^\d{4}-\d{2}-\d{2}$/.test(dueDate) || dueDate < A.isoDate(new Date())) {
            setFieldError(dateField, 'Choose today or a later date.');
            ok = false;
          }
          if (!ok) return;

          const category = layer.querySelector('#billCategory').value;
          const tones = ['amber', 'sky', 'coral', 'sage', 'lavender'];
          const bill = {
            id: A.uid('b'),
            name: name,
            category: category,
            amount: amount,
            dueDate: dueDate,
            icon: (A.CATEGORY_ICONS && A.CATEGORY_ICONS[category]) || 'receipt',
            tone: tones[state.bills.length % tones.length],
            autopay: layer.querySelector('#billAutopay').checked,
            accountId: 'chk',
            status: 'due'
          };
          state.bills.push(bill);
          saveState();
          closeModal();
          refresh();
          A.toast(bill.name + ' added to your bills.');
        });
      }
    });
  }

  function enableAllAutopay() {
    const pending = state.bills.filter(function (b) { return b.status === 'due' && !b.autopay; });
    if (!pending.length) { A.toast('Autopay is already on for every upcoming bill.', 'info'); return; }
    pending.forEach(function (bill) { bill.autopay = true; });
    saveState();
    refresh();
    A.toast('Autopay is on for ' + pending.length + ' bill' + (pending.length === 1 ? '' : 's') + '.');
  }

  /* ------------------------------------------------------------------ */
  /* Card modals                                                         */
  /* ------------------------------------------------------------------ */

  function toggleFreeze(cardId) {
    const card = state.cards[cardId];
    if (!card) return;
    card.frozen = !card.frozen;
    addNotification({
      title: card.label + (card.frozen ? ' frozen' : ' unfrozen'),
      body: card.frozen
        ? 'New payments and withdrawals are blocked until you unfreeze it.'
        : 'The card is ready to use again.',
      icon: card.frozen ? 'snowflake' : 'circle-check',
      tone: card.frozen ? 'sky' : 'mint'
    });
    saveState();
    refresh();
    A.toast(card.label + ' is now ' + (card.frozen ? 'frozen' : 'active again') + '.');
  }

  function openCardDetailsModal(cardId) {
    const card = state.cards[cardId];
    if (!card) return;
    const account = accountById(card.accountId);
    const detailRow = function (label, value, copyValue, copyLabel) {
      return (
        '<div class="detail-row">' +
          '<span class="detail-row__label">' + esc(label) + '</span>' +
          '<span class="detail-row__value">' + esc(value) +
            (copyValue !== undefined
              ? '<button type="button" class="copy-btn" data-copy="' + esc(copyValue) + '" data-copy-label="' + esc(copyLabel || label) + '" aria-label="Copy ' + esc(copyLabel || label) + '" title="Copy ' + esc(copyLabel || label) + '">' + ic('copy', 13) + '</button>'
              : '') +
          '</span>' +
        '</div>'
      );
    };
    const digits = card.number.replace(/\s+/g, '');
    const body =
      '<div class="card-details-visual">' + bankCardHTML(card) + '</div>' +
      '<div class="detail-rows">' +
        detailRow('Card number', card.number, digits, 'Card number') +
        detailRow('Expiration', card.expiry, card.expiry, 'Expiration date') +
        detailRow('CVV', card.cvv, card.cvv, 'CVV') +
        detailRow('Daily limit', A.money(card.dailyLimit, { cents: false })) +
        detailRow('Status', card.frozen ? 'Frozen' : 'Active') +
        (account ? detailRow('Linked account', account.name + ' · ••' + account.number) : '') +
      '</div>' +
      demoNote('These card details are fictional demo values and cannot be used for any real purchase.');

    openModal({
      icon: 'credit-card',
      tone: card.tone === 'coral' ? 'coral' : 'lime',
      title: card.label,
      sub: 'Card details — copy a number or freeze the card below.',
      body: body,
      foot:
        '<button type="button" class="btn btn--ghost" data-modal-close>Done</button>' +
        '<button type="button" class="btn btn--dark" id="cardModalFreeze">' + ic('snowflake', 15) + ' ' + (card.frozen ? 'Unfreeze card' : 'Freeze card') + '</button>',
      onMount: function (layer) {
        layer.querySelector('#cardModalFreeze').addEventListener('click', function () {
          closeModal();
          toggleFreeze(cardId);
        });
      }
    });
  }

  /* ------------------------------------------------------------------ */
  /* Goal modals                                                         */
  /* ------------------------------------------------------------------ */

  function openGoalAddModal(goalId) {
    const goal = state.goals.find(function (g) { return g.id === goalId; });
    if (!goal) return;
    if (goal.saved >= goal.target) { A.toast('This goal is already fully funded.', 'info'); return; }
    const checking = accountById('chk') || cashAccounts()[0];
    const savings = accountById('sav') || cashAccounts().find(function (a) { return checking && a.id !== checking.id; });
    if (!checking || !savings) { A.toast('Add checking and savings accounts before funding a goal.', 'error'); return; }
    const remaining = round2(goal.target - goal.saved);
    const pct = Math.round((goal.saved / goal.target) * 100);

    const summary = modalSummary('Saved so far', A.money(goal.saved, { cents: false }), [
      ['Goal', goal.name],
      ['Target', A.money(goal.target, { cents: false })],
      ['Progress', pct + '%'],
      ['Still needed', A.money(remaining, { cents: false })]
    ]);

    const body = summary +
      '<form class="modal-form" id="goalAddForm" novalidate style="margin-top:16px">' +
        '<div class="field" id="goalAmountField">' +
          '<label for="goalAmount">Amount to add</label>' +
          '<div class="input-wrap input-wrap--amount">' +
            '<span class="currency-prefix" aria-hidden="true">$</span>' +
            '<input class="input input--amount" id="goalAmount" type="text" inputmode="decimal" placeholder="0.00" autocomplete="off" aria-describedby="goalAmountError">' +
          '</div>' +
          '<div class="quick-amounts">' +
            '<button type="button" class="quick-amount" data-quick-amount="50" data-quick-target="goalAmount">$50</button>' +
            '<button type="button" class="quick-amount" data-quick-amount="100" data-quick-target="goalAmount">$100</button>' +
            '<button type="button" class="quick-amount" data-quick-amount="250" data-quick-target="goalAmount">$250</button>' +
            '<button type="button" class="quick-amount" data-quick-amount="500" data-quick-target="goalAmount">$500</button>' +
          '</div>' +
          '<span class="field__error" id="goalAmountError" role="alert"></span>' +
        '</div>' +
      '</form>' +
      '<p class="modal-note">' + ic('info', 15) + '<span>Moves from ' + esc(checking.name) + ' (' + esc(A.money(checking.balance)) + ' available) into ' + esc(savings.name) + ' and counts toward this goal.</span></p>';

    openModal({
      icon: goal.icon || 'target',
      tone: goal.tone === 'sand' ? 'amber' : goal.tone,
      title: 'Add to ' + esc(goal.name),
      sub: 'A little closer — every contribution moves you forward.',
      body: body,
      foot:
        '<button type="button" class="btn btn--ghost" data-modal-close>Cancel</button>' +
        '<button type="submit" form="goalAddForm" class="btn btn--dark">' + ic('plus', 15) + ' Add to goal</button>',
      onMount: function (layer) {
        layer.querySelector('#goalAddForm').addEventListener('submit', function (event) {
          event.preventDefault();
          const field = layer.querySelector('#goalAmountField');
          clearFieldError(field);
          const amount = A.parseAmount(layer.querySelector('#goalAmount').value);
          const freshGoal = state.goals.find(function (g) { return g.id === goalId; });
          const from = accountById(checking.id);
          const to = accountById(savings.id);
          if (!freshGoal || !from || !to) return;
          const stillNeeded = round2(freshGoal.target - freshGoal.saved);
          if (!amount) { setFieldError(field, 'Enter an amount greater than $0.'); return; }
          if (amount > stillNeeded) { setFieldError(field, 'That\'s more than the ' + A.money(stillNeeded) + ' left on this goal. Try ' + A.money(stillNeeded) + ' or less.'); return; }
          if (amount > from.balance) { setFieldError(field, 'Your ' + from.name + ' balance is only ' + A.money(from.balance) + '.'); return; }

          const transferId = A.uid('goal');
          const date = new Date().toISOString();
          from.balance = round2(from.balance - amount);
          to.balance = round2(to.balance + amount);
          freshGoal.saved = round2(freshGoal.saved + amount);

          addTransaction({
            merchant: 'Transfer to ' + to.name,
            category: 'Transfer',
            accountId: from.id,
            amount: -amount,
            date: date,
            method: 'Internal transfer',
            note: 'Goal: ' + freshGoal.name,
            transferId: transferId
          });
          addTransaction({
            merchant: 'Transfer from ' + from.name,
            category: 'Transfer',
            accountId: to.id,
            amount: amount,
            date: date,
            method: 'Internal transfer',
            note: 'Goal: ' + freshGoal.name,
            transferId: transferId
          });

          const achieved = freshGoal.saved >= freshGoal.target;
          if (achieved) {
            addNotification({
              title: freshGoal.name + ' is fully funded',
              body: 'You reached your ' + A.money(freshGoal.target, { cents: false }) + ' goal. Time to celebrate.',
              icon: 'target',
              tone: 'lime'
            });
          }

          saveState();
          closeModal();
          refresh();
          const newPct = Math.min(100, Math.round((freshGoal.saved / freshGoal.target) * 100));
          A.toast(achieved
            ? 'Goal reached — ' + freshGoal.name + ' is fully funded!'
            : 'Added ' + A.money(amount) + ' to ' + freshGoal.name + ' — ' + newPct + '% there.');
        });
      }
    });
  }

  function openNewGoalModal() {
    const checking = accountById('chk') || cashAccounts()[0];
    const savings = accountById('sav') || cashAccounts().find(function (a) { return checking && a.id !== checking.id; });
    if (!checking || !savings) { A.toast('Add checking and savings accounts before creating a goal.', 'error'); return; }

    const iconOptions = [
      ['target', 'Target — general savings'],
      ['plane', 'Plane — travel'],
      ['house', 'House — home'],
      ['shield', 'Shield — safety net'],
      ['car', 'Car — a set of wheels'],
      ['gift', 'Gift — something to give'],
      ['heart-pulse', 'Heart — health'],
      ['sparkles', 'Sparkles — something fun']
    ].map(function (pair) { return option(pair[0], pair[1], pair[0] === 'target'); }).join('');

    const body =
      '<form class="modal-form" id="newGoalForm" novalidate>' +
        '<div class="field" id="goalNameField">' +
          '<label for="goalName">Goal name</label>' +
          '<input class="input" id="goalName" type="text" maxlength="40" autocomplete="off" placeholder="e.g. New camera" aria-describedby="goalNameError">' +
          '<span class="field__error" id="goalNameError" role="alert"></span>' +
        '</div>' +
        '<div class="form-grid">' +
          '<div class="field" id="goalTargetField">' +
            '<label for="goalTarget">Target amount (USD)</label>' +
            '<input class="input" id="goalTarget" type="text" inputmode="decimal" autocomplete="off" placeholder="0.00" aria-describedby="goalTargetError">' +
            '<span class="field__error" id="goalTargetError" role="alert"></span>' +
          '</div>' +
          '<div class="field" id="goalStartField">' +
            '<label for="goalStart">Starting amount <span class="field__hint">Optional</span></label>' +
            '<input class="input" id="goalStart" type="text" inputmode="decimal" autocomplete="off" placeholder="0.00" aria-describedby="goalStartError">' +
            '<span class="field__error" id="goalStartError" role="alert"></span>' +
          '</div>' +
        '</div>' +
        '<div class="form-grid">' +
          '<div class="field">' +
            '<label for="goalIcon">Icon</label>' +
            '<select class="select" id="goalIcon">' + iconOptions + '</select>' +
          '</div>' +
          '<div class="field">' +
            '<label for="goalNote">Note <span class="field__hint">Optional</span></label>' +
            '<input class="input" id="goalNote" type="text" maxlength="50" autocomplete="off" placeholder="e.g. Spring 2027 · flights">' +
          '</div>' +
        '</div>' +
        demoNote('Any starting amount moves from ' + esc(checking.name) + ' to ' + esc(savings.name) + '. You can add more to this goal anytime.') +
      '</form>';

    openModal({
      icon: 'target',
      tone: 'lime',
      title: 'Create a savings goal',
      sub: 'Give your savings a name and a number to aim for.',
      body: body,
      foot:
        '<button type="button" class="btn btn--ghost" data-modal-close>Cancel</button>' +
        '<button type="submit" form="newGoalForm" class="btn btn--dark">' + ic('plus', 15) + ' Create goal</button>',
      onMount: function (layer) {
        layer.querySelector('#newGoalForm').addEventListener('submit', function (event) {
          event.preventDefault();
          const nameField = layer.querySelector('#goalNameField');
          const targetField = layer.querySelector('#goalTargetField');
          const startField = layer.querySelector('#goalStartField');
          clearFieldError(nameField);
          clearFieldError(targetField);
          clearFieldError(startField);

          const name = layer.querySelector('#goalName').value.trim();
          const target = A.parseAmount(layer.querySelector('#goalTarget').value);
          const startRaw = layer.querySelector('#goalStart').value.trim();
          const start = startRaw ? A.parseAmount(startRaw) : 0;
          const from = accountById(checking.id);
          const to = accountById(savings.id);
          if (!from || !to) return;

          let ok = true;
          if (name.length < 2) { setFieldError(nameField, 'Give this goal a name.'); ok = false; }
          if (!target) { setFieldError(targetField, 'Enter a target greater than $0.'); ok = false; }
          if (startRaw && !start) { setFieldError(startField, 'Enter a valid amount, or leave this blank.'); ok = false; }
          if (start && target && start > target) { setFieldError(startField, 'The starting amount can\'t be more than the target.'); ok = false; }
          if (start && start > from.balance) { setFieldError(startField, 'Your ' + from.name + ' balance is only ' + A.money(from.balance) + '.'); ok = false; }
          if (!ok) return;

          const tones = A.GOAL_TONES || ['lime', 'sky', 'coral', 'sand'];
          const goal = {
            id: A.uid('g'),
            name: name,
            icon: layer.querySelector('#goalIcon').value || 'target',
            tone: tones[state.goals.length % tones.length],
            saved: 0,
            target: target,
            note: layer.querySelector('#goalNote').value.trim() || 'New savings goal'
          };

          if (start > 0) {
            const transferId = A.uid('goal');
            const date = new Date().toISOString();
            from.balance = round2(from.balance - start);
            to.balance = round2(to.balance + start);
            goal.saved = start;
            addTransaction({
              merchant: 'Transfer to ' + to.name,
              category: 'Transfer',
              accountId: from.id,
              amount: -start,
              date: date,
              method: 'Internal transfer',
              note: 'Goal: ' + goal.name,
              transferId: transferId
            });
            addTransaction({
              merchant: 'Transfer from ' + from.name,
              category: 'Transfer',
              accountId: to.id,
              amount: start,
              date: date,
              method: 'Internal transfer',
              note: 'Goal: ' + goal.name,
              transferId: transferId
            });
          }

          state.goals.push(goal);
          addNotification({
            title: 'New savings goal',
            body: goal.name + ' is set up with a ' + A.money(goal.target, { cents: false }) + ' target.',
            icon: goal.icon,
            tone: 'lime'
          });
          saveState();
          closeModal();
          refresh();
          A.toast('Goal created — ' + goal.name + ' is ready for contributions.');
        });
      }
    });
  }

  /* ------------------------------------------------------------------ */
  /* Notifications, transaction detail, exports, session                 */
  /* ------------------------------------------------------------------ */

  function markNotifRead(id) {
    const notif = state.notifications.find(function (n) { return n.id === id; });
    if (!notif || notif.read) return;
    notif.read = true;
    saveState();
    updateChrome();
  }

  function markAllRead() {
    if (!state.notifications.some(function (n) { return !n.read; })) return;
    state.notifications.forEach(function (n) { n.read = true; });
    saveState();
    updateChrome();
    A.toast('All notifications marked as read.');
  }

  function openTxModal(tx) {
    const account = accountById(tx.accountId);
    const color = categoryColor(tx.category);
    const when = new Date(tx.date).toLocaleString('en-US', {
      month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit'
    });
    const summary = modalSummary(
      (tx.amount > 0 ? 'Money in' : 'Money out') + ' · ' + tx.category,
      A.money(tx.amount, { signed: true }),
      [
        ['Merchant', tx.merchant],
        ['Date', when],
        ['Account', account ? account.name + ' · ••' + account.number : 'Account'],
        ['Status', tx.status.charAt(0).toUpperCase() + tx.status.slice(1)],
        ['Method', tx.method || '—'],
        ['Note', tx.note || '—'],
        ['Reference', tx.id.toUpperCase()]
      ]
    );

    openModal({
      icon: categoryIcon(tx.category),
      iconStyle: 'background:' + color + '22;color:' + color,
      title: esc(tx.merchant),
      sub: esc(shortDate(tx.date) + ' · ' + tx.category + ' · ' + (account ? account.name : 'Account')),
      body: summary + demoNote('This transaction is part of the fictional demo data stored in this browser.'),
      foot:
        '<button type="button" class="btn btn--ghost" data-modal-close>Close</button>' +
        '<button type="button" class="btn btn--dark" data-copy="' + esc(tx.id.toUpperCase()) + '" data-copy-label="Reference">' + ic('copy', 15) + ' Copy reference</button>'
    });
  }

  function exportTransactionsCSV() {
    const list = filteredTransactions();
    if (!list.length) { A.toast('No transactions to export with the current filters.', 'error'); return; }
    const rows = [['Date', 'Merchant', 'Category', 'Account', 'Status', 'Method', 'Amount', 'Note']];
    list.forEach(function (tx) {
      const account = accountById(tx.accountId);
      rows.push([
        new Date(tx.date).toISOString(), tx.merchant, tx.category, account ? account.name : '',
        tx.status, tx.method || '', Number(tx.amount).toFixed(2), tx.note || ''
      ]);
    });
    const csv = rows.map(function (row) { return row.map(csvCell).join(','); }).join('\r\n');
    downloadFile('aurelia-transactions-' + A.isoDate(new Date()) + '.csv', csv, 'text/csv;charset=utf-8');
    A.toast('Exported ' + list.length + ' transaction' + (list.length === 1 ? '' : 's') + ' as CSV.');
  }

  function exportInsightsCSV() {
    const totals = monthTotals();
    const series = monthlySeries();
    const lines = [];
    lines.push(['Aurelia demo insights report', A.isoDate(new Date())].map(csvCell).join(','));
    lines.push('');
    lines.push('Monthly cash flow');
    lines.push(['Month', 'Income', 'Spending', 'Net'].map(csvCell).join(','));
    series.forEach(function (p) {
      lines.push([p.label, p.income.toFixed(2), p.spending.toFixed(2), (p.income - p.spending).toFixed(2)].map(csvCell).join(','));
    });
    lines.push('');
    lines.push('Monthly budgets');
    lines.push(['Category', 'Spent', 'Budget', 'Remaining'].map(csvCell).join(','));
    Object.keys(A.BUDGETS || {}).forEach(function (cat) {
      const spent = totals.byCategory[cat] || 0;
      lines.push([cat, spent.toFixed(2), A.BUDGETS[cat].toFixed(2), (A.BUDGETS[cat] - spent).toFixed(2)].map(csvCell).join(','));
    });
    lines.push('');
    lines.push('Savings goals');
    lines.push(['Goal', 'Saved', 'Target', 'Progress %'].map(csvCell).join(','));
    state.goals.forEach(function (goal) {
      lines.push([goal.name, goal.saved.toFixed(2), goal.target.toFixed(2), Math.round((goal.saved / goal.target) * 100)].map(csvCell).join(','));
    });
    downloadFile('aurelia-insights-' + A.isoDate(new Date()) + '.csv', lines.join('\r\n'), 'text/csv;charset=utf-8');
    A.toast('Insights report exported as CSV.');
  }

  function openLogoutModal() {
    const name = (state.user && state.user.name) || session.name || 'Member';
    const body =
      '<div class="modal-summary">' +
        '<span class="modal-summary__label">Signed in as</span>' +
        '<span class="modal-summary__amount" style="font-size:24px">' + esc(name) + '</span>' +
        '<div class="modal-summary__rows">' +
          '<div class="modal-summary__row"><span>Email</span><strong>' + esc(session.email) + '</strong></div>' +
          '<div class="modal-summary__row"><span>Session</span><strong>This browser only</strong></div>' +
        '</div>' +
      '</div>' +
      demoNote('Your demo data stays saved in this browser, so signing back in picks up right where you left off.');

    openModal({
      icon: 'log-out',
      tone: 'sky',
      title: 'Sign out of Aurelia?',
      sub: 'You can come back anytime — your progress is saved locally.',
      body: body,
      foot:
        '<button type="button" class="btn btn--ghost" data-modal-close>Stay signed in</button>' +
        '<button type="button" class="btn btn--dark" id="confirmLogout">' + ic('log-out', 15) + ' Sign out</button>',
      onMount: function (layer) {
        layer.querySelector('#confirmLogout').addEventListener('click', function () {
          A.clearSession();
          window.location.href = 'login.html';
        });
      }
    });
  }

  function resetDemoData() {
    state = A.createInitialState({ name: session.name || A.DEMO.name, email: session.email });
    fillDefaults();
    ui.txFilters = { q: '', account: 'all', category: 'all', type: 'all' };
    ui.txLimit = 10;
    ui.transferFrom = 'chk';
    ui.transferTo = 'account:sav';
    saveState();
    closeModal();
    closePopovers();
    refresh();
    A.toast('Demo data restored to its original state.');
  }

  function openResetModal() {
    const body =
      modalSummary('Demo workspace', 'Start fresh', [
        ['Accounts', String(state.accounts.length)],
        ['Transactions', String(state.transactions.length)],
        ['Saved goals', String(state.goals.length)],
        ['Recent transfers', String(state.transfers.length)]
      ]) +
      demoNote('This restores the original balances and transactions, and clears anything you\'ve added or changed — transfers, payees, recipients, goals, and card controls. Your sign-in stays active.');
    openModal({
      icon: 'rotate-ccw',
      tone: 'coral',
      title: 'Reset demo data?',
      sub: 'This can\'t be undone, but it\'s a great way to try the demo from the beginning again.',
      body: body,
      foot:
        '<button type="button" class="btn btn--ghost" data-modal-close>Keep my data</button>' +
        '<button type="button" class="btn btn--dark" id="confirmReset">Reset everything</button>',
      onMount: function (layer) {
        layer.querySelector('#confirmReset').addEventListener('click', resetDemoData);
      }
    });
  }

  /* ------------------------------------------------------------------ */
  /* Action router                                                       */
  /* ------------------------------------------------------------------ */

  function syncTxFilterControls() {
    const f = ui.txFilters;
    const search = document.getElementById('txSearch');
    const account = document.getElementById('txAccount');
    const category = document.getElementById('txCategory');
    const type = document.getElementById('txType');
    if (search) search.value = f.q;
    if (account) account.value = f.account;
    if (category) category.value = f.category;
    if (type) type.value = f.type;
  }

  function clearTxFilters() {
    ui.txFilters = { q: '', account: 'all', category: 'all', type: 'all' };
    ui.txLimit = 10;
    syncTxFilterControls();
    renderTxResults();
  }

  function clearTxFilter(key) {
    if (key === 'q') ui.txFilters.q = '';
    else if (key === 'account') ui.txFilters.account = 'all';
    else if (key === 'category') ui.txFilters.category = 'all';
    else if (key === 'type') ui.txFilters.type = 'all';
    ui.txLimit = 10;
    syncTxFilterControls();
    renderTxResults();
  }

  function handleQuickAmount(button) {
    const amount = button.dataset.quickAmount;
    if (amount === undefined) return;
    const targetId = button.dataset.quickTarget || 'trAmount';
    const scope = button.closest('.modal') || document;
    const target = scope.querySelector('#' + targetId) || document.getElementById(targetId);
    if (!target) return;
    target.value = amount;
    const field = target.closest('.field');
    if (field) clearFieldError(field);
    try { target.focus({ preventScroll: true }); } catch (error) { target.focus(); }
    target.dispatchEvent(new Event('input', { bubbles: true }));
  }

  function handleAction(action, button) {
    switch (action) {
      case 'toggle-balances':
        state.settings.hideBalances = !state.settings.hideBalances;
        saveState();
        refresh();
        break;
      case 'deposit':
        closePopovers();
        openDepositModal();
        break;
      case 'account-details':
        openAccountModal(button.dataset.id);
        break;
      case 'pay-card':
        openPayCardModal();
        break;
      case 'transfer-from':
        gotoTransferFrom(button.dataset.id);
        break;
      case 'add-recipient':
        openRecipientModal();
        break;
      case 'send-to':
        chooseRecipient(button.dataset.id);
        break;
      case 'cancel-scheduled':
        openCancelScheduledModal(button.dataset.id);
        break;
      case 'add-bill':
        closePopovers();
        openBillModal();
        break;
      case 'pay-bill':
        openPayBillModal(button.dataset.id);
        break;
      case 'enable-autopay':
        enableAllAutopay();
        break;
      case 'toggle-freeze':
        toggleFreeze(button.dataset.card);
        break;
      case 'card-details':
        openCardDetailsModal(button.dataset.card);
        break;
      case 'goal-add':
        openGoalAddModal(button.dataset.id);
        break;
      case 'add-goal':
        openNewGoalModal();
        break;
      case 'export-csv':
        exportTransactionsCSV();
        break;
      case 'export-insights':
        exportInsightsCSV();
        break;
      case 'clear-tx-filters':
        clearTxFilters();
        break;
      case 'clear-filter':
        clearTxFilter(button.dataset.filter);
        break;
      case 'tx-more':
        ui.txLimit += 10;
        renderTxResults();
        break;
      default:
        break;
    }
  }

  /* ------------------------------------------------------------------ */
  /* Events                                                              */
  /* ------------------------------------------------------------------ */

  document.addEventListener('click', function (event) {
    const target = event.target;
    if (!target || !target.closest) return;

    if (target.closest('[data-sidebar-open]')) { openSidebar(); return; }
    if (target.closest('[data-sidebar-close]')) { closeSidebar(); return; }

    if (target.closest('#notifButton')) { togglePopover('notifPanel', 'notifButton'); return; }
    if (target.closest('#profileButton')) { togglePopover('profilePanel', 'profileButton'); return; }

    const notif = target.closest('[data-notif]');
    if (notif) { markNotifRead(notif.dataset.notif); return; }
    if (target.closest('#markAllRead')) { markAllRead(); return; }

    if (target.closest('[data-logout]')) { closePopovers(); openLogoutModal(); return; }
    if (target.closest('[data-reset-demo]')) { closePopovers(); openResetModal(); return; }

    const copyBtn = target.closest('[data-copy]');
    if (copyBtn) { copyToClipboard(copyBtn.dataset.copy, copyBtn.dataset.copyLabel || 'Copied'); return; }

    const quick = target.closest('[data-quick-amount]');
    if (quick) { handleQuickAmount(quick); return; }

    const txBtn = target.closest('[data-tx]');
    if (txBtn) {
      const tx = state.transactions.find(function (item) { return item.id === txBtn.dataset.tx; });
      if (tx) openTxModal(tx);
      return;
    }

    const viewBtn = target.closest('[data-view]');
    if (viewBtn) {
      if (event.metaKey || event.ctrlKey) return;
      setView(viewBtn.dataset.view);
      return;
    }

    const actionBtn = target.closest('[data-action]');
    if (actionBtn) { handleAction(actionBtn.dataset.action, actionBtn); return; }

    if (!target.closest('.popover')) closePopovers();
  });

  document.addEventListener('change', function (event) {
    const target = event.target;
    if (!target || !target.matches) return;

    if (target.matches('[data-bill-autopay]')) {
      const bill = state.bills.find(function (b) { return b.id === target.dataset.billAutopay; });
      if (bill) {
        bill.autopay = target.checked;
        saveState();
        refresh();
        A.toast(bill.name + ' autopay ' + (target.checked ? 'enabled' : 'disabled') + '.');
      }
      return;
    }

    if (target.matches('[data-card-control]')) {
      const card = state.cards[target.dataset.card];
      const key = target.dataset.cardControl;
      if (card && key) {
        card[key] = target.checked;
        saveState();
        const labels = { online: 'Online payments', contactless: 'Contactless payments', atm: 'ATM withdrawals' };
        A.toast((labels[key] || 'Control') + (target.checked ? ' enabled' : ' disabled') + ' for ' + card.label + '.');
      }
      return;
    }

    if (target.matches('[data-card-limit]')) {
      const card = state.cards[target.dataset.cardLimit];
      if (card) {
        card.dailyLimit = Number(target.value);
        saveState();
        const label = document.getElementById('limitValue-' + card.id);
        if (label) label.textContent = A.money(card.dailyLimit, { cents: false }) + ' / day';
        A.toast(card.label + ' daily limit set to ' + A.money(card.dailyLimit, { cents: false }) + '.');
      }
      return;
    }

    if (target.id === 'trFrom') {
      ui.transferFrom = target.value;
      ensureTransferSelection();
      syncTransferForm();
      return;
    }
    if (target.id === 'trTo') {
      ui.transferTo = target.value;
      return;
    }
    if (target.id === 'txAccount') { ui.txFilters.account = target.value; ui.txLimit = 10; renderTxResults(); return; }
    if (target.id === 'txCategory') { ui.txFilters.category = target.value; ui.txLimit = 10; renderTxResults(); return; }
    if (target.id === 'txType') { ui.txFilters.type = target.value; ui.txLimit = 10; renderTxResults(); return; }
  });

  document.addEventListener('input', function (event) {
    const target = event.target;
    if (!target) return;
    if (target.closest) {
      const field = target.closest('.field.has-error');
      if (field) clearFieldError(field);
    }
    if (target.matches && target.matches('[data-card-limit]')) {
      const label = document.getElementById('limitValue-' + target.dataset.cardLimit);
      if (label) label.textContent = A.money(Number(target.value), { cents: false }) + ' / day';
      return;
    }
    if (target.id === 'txSearch') {
      ui.txFilters.q = target.value;
      ui.txLimit = 10;
      renderTxResults();
    }
  });

  document.addEventListener('submit', function (event) {
    const form = event.target;
    if (!form || !form.id) return;
    if (form.id === 'transferForm') {
      handleTransferSubmit(event);
      return;
    }
    if (form.id === 'globalSearch') {
      event.preventDefault();
      const input = document.getElementById('globalSearchInput');
      const q = input ? input.value.trim() : '';
      ui.txFilters = { q: q, account: 'all', category: 'all', type: 'all' };
      ui.txLimit = 10;
      if (input) { input.value = ''; input.blur(); }
      setView('transactions');
    }
  });

  document.addEventListener('keydown', function (event) {
    if (event.key === 'Escape') {
      if (activeModal) { event.preventDefault(); closeModal(); return; }
      closePopovers();
      closeSidebar();
      return;
    }
    if (activeModal) {
      if (event.key === 'Tab') trapFocus(event);
      return;
    }
    if (event.key === '/') {
      const el = document.activeElement;
      const tag = el && el.tagName ? el.tagName.toLowerCase() : '';
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || (el && el.isContentEditable)) return;
      const search = document.getElementById('globalSearchInput');
      if (search && search.getClientRects().length > 0) {
        event.preventDefault();
        search.focus();
      }
    }
  });

  window.addEventListener('hashchange', function () {
    const hash = String(window.location.hash || '').replace(/^#\/?/, '');
    if (VIEWS[hash] && hash !== ui.view) {
      ui.view = hash;
      closeSidebar();
      closePopovers();
      updateNav();
      updateChrome();
      renderView();
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  });

  window.addEventListener('resize', function () {
    if (window.innerWidth > 1140) closeSidebar();
  });

  /* ------------------------------------------------------------------ */
  /* Init                                                                */
  /* ------------------------------------------------------------------ */

  function init() {
    A.hydrateIcons(document);
    document.querySelectorAll('[data-year]').forEach(function (node) {
      node.textContent = String(new Date().getFullYear());
    });
    updateChrome();
    updateNav();
    renderView();

    const welcome = params.get('welcome');
    if (welcome || params.get('demo') === '1') {
      const first = String((state.user && state.user.name) || session.name || 'there').split(' ')[0];
      window.setTimeout(function () {
        A.toast(
          welcome === 'back'
            ? 'Welcome back, ' + first + ' — picking up right where you left off.'
            : 'Welcome, ' + first + ' — you\'re in the demo workspace. Everything stays in this browser.',
          'info'
        );
      }, 420);
    }
  }

  init();
})();
