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
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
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
  function regression(points) {
    const n = points.length;
    if (n < 2) return null;
    const xs = points.map(p => p.day), ys = points.map(p => p.value);
    const mx = xs.reduce((a, b) => a + b, 0) / n, my = ys.reduce((a, b) => a + b, 0) / n;
    let ssx = 0, ssy = 0, ssxy = 0;
    for (let i = 0; i < n; i++) {
      ssx += (xs[i] - mx) ** 2;
      ssy += (ys[i] - my) ** 2;
      ssxy += (xs[i] - mx) * (ys[i] - my);
    }
    const slope = ssx ? ssxy / ssx : 0, intercept = my - slope * mx;
    const r2 = ssy ? Math.max(0, Math.min(1, (ssxy * ssxy) / (ssx * ssy))) : 1;
    return { slope, intercept, r2 };
  }
  function goalForecastModel(logs, targetValue) {
    const valid = (Array.isArray(logs) ? logs : [])
      .filter(x => x && typeof x.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x.date) && Number.isFinite(Number(x.value)))
      .sort((a, b) => a.date.localeCompare(b.date));
    const unique = [...new Map(valid.map(x => [x.date, { date: x.date, value: Number(x.value) }])).values()];
    if (unique.length < 3) return { status: 'insufficient', count: unique.length };
    const first = new Date(unique[0].date + 'T12:00:00');
    const last = new Date(unique[unique.length - 1].date + 'T12:00:00');
    const spanDays = Math.round((last.getTime() - first.getTime()) / 86400000);
    if (spanDays < 7) return { status: 'short-span', count: unique.length, spanDays };
    const pts = unique.map(x => ({ day: (new Date(x.date + 'T12:00:00').getTime() - first.getTime()) / 86400000, value: x.value }));
    const fit = regression(pts);
    const current = unique[unique.length - 1].value;
    const baseline = unique[0].value;
    const target = Number(targetValue);
    const quality = unique.length >= 6 && spanDays >= 21 && fit.r2 >= .65 ? 'good'
      : unique.length >= 4 && spanDays >= 14 && fit.r2 >= .4 ? 'medium' : 'low';
    const eps = 1e-9;
    // Goal direction is defined by the baseline-to-target span, not the
    // current-to-target gap, so a value that passes the target still counts
    // as reached instead of looking like a trend moving away from the goal.
    const direction = Math.sign(target - baseline);
    const reached = direction > 0 ? current >= target - eps
      : direction < 0 ? current <= target + eps
      : Math.abs(current - target) < eps;
    const model = { status: 'projected', count: unique.length, spanDays, slope: fit.slope, r2: fit.r2,
      quality, direction, reached, remaining: target - current, days: null };
    if (reached) { model.status = 'reached'; return model; }
    const toward = direction !== 0 && fit.slope * direction > 0;
    if (!toward || Math.abs(fit.slope) < eps) { model.status = 'no-trend'; return model; }
    const distance = Math.abs(target - current);
    const daysFor = factor => Math.ceil(distance / Math.abs(fit.slope * factor));
    model.days = { cautious: daysFor(.7), current: daysFor(1), optimistic: daysFor(1.3) };
    return model;
  }
  global.MasirCore = Object.freeze({ localISO, todayISO, fa: formatNumber, pct: percent, dateDistance, regression, goalForecastModel });
})(window);
