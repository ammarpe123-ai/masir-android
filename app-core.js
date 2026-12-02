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
  global.MasirCore = Object.freeze({ localISO, todayISO, fa: formatNumber, pct: percent });
})(window);
