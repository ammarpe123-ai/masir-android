(function (global) {
  'use strict';
  function localISO(date = new Date()) {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  }
  function todayISO() {
    return localISO();
  }
  function formatNumber(value) {
    return new Intl.NumberFormat('fa-IR').format(value);
  }
  function percent(part, whole) {
    return whole ? Math.round(part / whole * 100) : 0;
  }
  function dateDistance(value, referenceDate = new Date()) {
    if (typeof value !== 'string' || !(referenceDate instanceof Date) || !Number.isFinite(referenceDate.getTime())) return null;
    const match = /^(\\d{4})-(\\d{2})-(\\d{2})$/.exec(value);
    if (!match) return null;
    const year = Number(match[1]), month = Number(match[2]), day = Number(match[3]);
    if (year < 1 || month < 1 || month > 12) return null;
    const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
    const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    if (day < 1 || day > days[month - 1]) return null;
    const target = new Date(0);
    target.setUTCHours(0, 0, 0, 0);
    target.setUTCFullYear(year, month - 1, day);
    const today = new Date(0);
    today.setUTCHours(0, 0, 0, 0);
    today.setUTCFullYear(referenceDate.getUTCFullYear(), referenceDate.getUTCMonth(), referenceDate.getUTCDate());
    return Math.round((target.getTime() - today.getTime()) / 86400000);
  }
  global.MasirCore = Object.freeze({ localISO, todayISO, fa: formatNumber, pct: percent, dateDistance });
})(window);
