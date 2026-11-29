import fs from 'node:fs';
import assert from 'node:assert/strict';

const html = fs.readFileSync('index.html', 'utf8');
const java = fs.readFileSync('MainActivity.java', 'utf8');
const scriptMatch = html.match(/<script>([\\s\\S]*?)<\\/script>/);
assert.ok(scriptMatch, 'Main application script must exist');
new Function(scriptMatch[1]);
console.log('PASS: application JavaScript parses');

assert.match(html, /Content-Security-Policy/);
assert.match(html, /connect-src 'none'/);
assert.match(html, /frame-src 'none'/);
assert.match(html, /object-src 'none'/);
console.log('PASS: restrictive content security policy is present');

assert.doesNotMatch(java, /addJavascriptInterface|@JavascriptInterface/);
assert.match(java, /WebViewCompat\\.addWebMessageListener/);
assert.match(java, /WEB_MESSAGE_LISTENER/);
assert.match(java, /Collections\\.singleton\\("https:\\/\\/appassets\\.androidplatform\\.net"\\)/);
assert.match(java, /!isMainFrame/);
assert.match(java, /appassets\\.androidplatform\\.net/);
console.log('PASS: native bridge is restricted to the trusted main-frame origin');

const normalizerStart = html.indexOf('function fresh()');
const normalizerEnd = html.indexOf('\\nfunction load()', normalizerStart);
assert.ok(normalizerStart >= 0 && normalizerEnd > normalizerStart);
const normalizerSource = html.slice(normalizerStart, normalizerEnd);
const buildNormalizer = new Function('crypto', 'todayISO', normalizerSource + '; return normalizeData;');
const normalizeData = buildNormalizer({ randomUUID: () => 'generated-safe-id' }, () => '2026-11-29');
const restored = normalizeData({
  schemaVersion: 2,
  tasks: { '2026-11-29': [{ id: '"><img src=x onerror=alert(1)>', title: '<script>alert(1)</script>', time: '99:99', area: '<b>area</b>' }] },
  goals: [{ id: 'bad id', title: 'goal', current: 2, target: 10, logs: [{ date: '2026-11-29', value: 3 }] }],
  habits: [{ title: 'habit', weeklyTarget: 99, logs: ['2026-11-29', 'not-a-date'] }],
  projects: [{ title: 'project', milestones: [{ title: 'step', done: true }] }],
  journals: { '2026-11-29': 'valid note', invalid: 'must be dropped' }
});
assert.equal(restored.schemaVersion, 7);
assert.equal(restored.tasks['2026-11-29'][0].id, 'generated-safe-id');
assert.equal(restored.tasks['2026-11-29'][0].time, '');
assert.equal(restored.habits[0].weeklyTarget, 7);
assert.deepEqual(Object.keys(restored.journals), ['2026-11-29']);
assert.equal(restored.goals[0].logs.length, 1);
assert.equal(restored.projects[0].milestones[0].title, 'step');
console.log('PASS: imported data is normalized, bounded, and legacy schema remains supported');

const escapeStart = html.indexOf('function esc(s)');
assert.ok(escapeStart >= 0);
const escapeEnd = html.indexOf('\\n', escapeStart);
const escapeSource = html.slice(escapeStart, escapeEnd < 0 ? html.length : escapeEnd);
const escapeHtml = new Function(escapeSource + '; return esc;')();
assert.equal(escapeHtml('<img src=x onerror=alert(1)>'), '&lt;img src=x onerror=alert(1)&gt;');
console.log('PASS: user-controlled HTML text is escaped');
