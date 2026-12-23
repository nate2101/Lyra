/* Shared helpers for the Aurelia demo experience. */
(function () {
  'use strict';

  const NS = (window.Aurelia = window.Aurelia || {});
  NS.KEYS = {
    session: 'aurelia.session.v1',
    profile: 'aurelia.profile.v1',
    statePrefix: 'aurelia.state.v1'
  };
  NS.DEMO = {
    name: 'Alex Morgan',
    email: 'alex@aurelia.demo',
    password: 'aurelia123'
  };

  function read(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw === null ? fallback : JSON.parse(raw);
    } catch (error) {
      return fallback;
    }
  }

  function write(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (error) {
      return false;
    }
  }

  function remove(key) {
    try {
      localStorage.removeItem(key);
    } catch (error) {
      /* Storage can be unavailable in locked-down browsers. */
    }
  }

  function stateKey(email) {
    return NS.KEYS.statePrefix + '::' + String(email || '').toLowerCase();
  }

  function readSession() {
    try {
      const fromTab = sessionStorage.getItem(NS.KEYS.session);
      if (fromTab) return JSON.parse(fromTab);
    } catch (error) { /* ignore */ }
    return read(NS.KEYS.session, null);
  }

  function writeSession(session, remember) {
    remove(NS.KEYS.session);
    try {
      sessionStorage.removeItem(NS.KEYS.session);
    } catch (error) { /* ignore */ }
    if (remember === false) {
      try {
        sessionStorage.setItem(NS.KEYS.session, JSON.stringify(session));
        return true;
      } catch (error) {
        return write(NS.KEYS.session, session);
      }
    }
    return write(NS.KEYS.session, session);
  }

  function clearSession() {
    remove(NS.KEYS.session);
    try {
      sessionStorage.removeItem(NS.KEYS.session);
    } catch (error) { /* ignore */ }
  }

  /* Deterministic, non-cryptographic digest used only to avoid keeping a
     plain-text password in this browser-only demo. No real auth is implied. */
  function digest(text) {
    let h1 = 0xdeadbeef;
    let h2 = 0x41c6ce57;
    for (let i = 0; i < text.length; i += 1) {
      const ch = text.charCodeAt(i);
      h1 = Math.imul(h1 ^ ch, 2654435761);
      h2 = Math.imul(h2 ^ ch, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (
      (h2 >>> 0).toString(16).padStart(8, '0') + (h1 >>> 0).toString(16).padStart(8, '0')
    );
  }

  function hashPassword(email, password) {
    return 'demo$' + digest(String(email).trim().toLowerCase() + '::' + password);
  }

  function escapeHTML(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  const currencyWhole = new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0
  });
  const currencyCents = new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });

  function money(value, options) {
    const opts = options || {};
    const n = Number(value) || 0;
    let formatted;
    if (opts.cents === false) {
      formatted = currencyWhole.format(Math.abs(n));
    } else {
      formatted = currencyCents.format(Math.abs(n));
    }
    if (opts.signed) {
      return (n < 0 ? '−' : '+') + formatted;
    }
    return n < 0 ? '−' + formatted : formatted;
  }

  function number(value) {
    return new Intl.NumberFormat('en-US').format(Number(value) || 0);
  }

  function parseAmount(raw) {
    const cleaned = String(raw == null ? '' : raw).replace(/[$,\s]/g, '');
    if (!/^\d+(\.\d{0,2})?$/.test(cleaned)) return null;
    const value = Number(cleaned);
    if (!Number.isFinite(value) || value <= 0) return null;
    return Math.round(value * 100) / 100;
  }

  function pad(n) {
    return String(n).padStart(2, '0');
  }

  function isoDate(date) {
    const d = date instanceof Date ? date : new Date(date);
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }

  function parseISODate(value) {
    if (value instanceof Date) return new Date(value.getTime());
    const raw = String(value || '');
    const dayOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
    if (dayOnly) {
      return new Date(Number(dayOnly[1]), Number(dayOnly[2]) - 1, Number(dayOnly[3]), 12, 0, 0, 0);
    }
    const parsed = new Date(raw);
    if (Number.isNaN(parsed.getTime())) return new Date();
    return new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate(), 12, 0, 0, 0);
  }

  function addDays(date, days) {
    const d = date instanceof Date ? new Date(date.getTime()) : new Date(date);
    d.setDate(d.getDate() + days);
    return d;
  }

  function addMonths(date, months) {
    const d = date instanceof Date ? new Date(date.getTime()) : new Date(date);
    const day = d.getDate();
    d.setDate(1);
    d.setMonth(d.getMonth() + months);
    const lastDay = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
    d.setDate(Math.min(day, lastDay));
    return d;
  }

  function fmtDate(value, options) {
    const opts = options || { month: 'short', day: 'numeric' };
    return parseISODate(value).toLocaleDateString('en-US', opts);
  }

  function relativeDay(value) {
    const target = parseISODate(value);
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12);
    const diff = Math.round((target.getTime() - today.getTime()) / 86400000);
    if (diff === 0) return 'Today';
    if (diff === 1) return 'Tomorrow';
    if (diff === -1) return 'Yesterday';
    if (diff > 1 && diff < 7) return 'In ' + diff + ' days';
    if (diff < -1 && diff > -7) return Math.abs(diff) + ' days ago';
    return target.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  }

  function timeAgo(iso) {
    const then = new Date(iso).getTime();
    if (!Number.isFinite(then)) return '';
    const diff = Math.max(0, Date.now() - then);
    const mins = Math.floor(diff / 60000);
    if (mins < 1) return 'Just now';
    if (mins < 60) return mins + 'm ago';
    const hours = Math.floor(mins / 60);
    if (hours < 24) return hours + 'h ago';
    const days = Math.floor(hours / 24);
    if (days < 7) return days + 'd ago';
    return new Date(then).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  }

  function initials(name) {
    return String(name || '')
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map(function (part) { return part.charAt(0).toUpperCase(); })
      .join('') || 'A';
  }

  function uid(prefix) {
    return (prefix || 'id') + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }

  function icon(name, size, extraClass) {
    return window.AureliaIcons ? window.AureliaIcons.svg(name, size || 20, extraClass) : '';
  }

  function hydrateIcons(root) {
    if (window.AureliaIcons) window.AureliaIcons.hydrate(root || document);
  }

  function toast(message, type) {
    let host = document.getElementById('toastHost');
    if (!host) {
      host = document.createElement('div');
      host.id = 'toastHost';
      host.className = 'toast-host';
      host.setAttribute('aria-live', 'polite');
      host.setAttribute('aria-atomic', 'true');
      document.body.appendChild(host);
    }
    const tone = type === 'error' ? 'error' : type === 'info' ? 'info' : 'success';
    const item = document.createElement('div');
    item.className = 'toast toast--' + tone;
    item.setAttribute('role', 'status');
    const glyph = tone === 'error' ? 'circle-alert' : tone === 'info' ? 'info' : 'circle-check';
    item.innerHTML = '<span class="toast__icon">' + icon(glyph, 18) + '</span><span>' + escapeHTML(message) + '</span>';
    host.appendChild(item);
    requestAnimationFrame(function () { item.classList.add('is-visible'); });
    window.setTimeout(function () {
      item.classList.remove('is-visible');
      window.setTimeout(function () { item.remove(); }, 260);
    }, 3600);
  }

  NS.read = read;
  NS.write = write;
  NS.remove = remove;
  NS.stateKey = stateKey;
  NS.readSession = readSession;
  NS.writeSession = writeSession;
  NS.clearSession = clearSession;
  NS.hashPassword = hashPassword;
  NS.escapeHTML = escapeHTML;
  NS.money = money;
  NS.number = number;
  NS.parseAmount = parseAmount;
  NS.isoDate = isoDate;
  NS.parseISODate = parseISODate;
  NS.addDays = addDays;
  NS.addMonths = addMonths;
  NS.fmtDate = fmtDate;
  NS.relativeDay = relativeDay;
  NS.timeAgo = timeAgo;
  NS.initials = initials;
  NS.uid = uid;
  NS.icon = icon;
  NS.hydrateIcons = hydrateIcons;
  NS.toast = toast;
})();
