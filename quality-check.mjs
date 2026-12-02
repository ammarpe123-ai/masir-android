import fs from 'node:fs';
import assert from 'node:assert/strict';

const html = fs.readFileSync('index.html', 'utf8');
const java = fs.readFileSync('MainActivity.java', 'utf8');
const scriptStart = html.indexOf('<script>');
const scriptEnd = html.indexOf('</script>', scriptStart);
assert.ok(scriptStart >= 0 && scriptEnd > scriptStart, 'Main application script must exist');
new Function(html.slice(scriptStart + 8, scriptEnd));
console.log('PASS: application JavaScript parses');

for (const directive of ["Content-Security-Policy", "connect-src 'none'", "frame-src 'none'", "object-src 'none'"]) {
  assert.ok(html.includes(directive), 'Missing CSP directive: ' + directive);
}
console.log('PASS: restrictive content security policy is present');

assert.ok(!java.includes('addJavascriptInterface') && !java.includes('@JavascriptInterface'));
assert.ok(java.includes('WebViewCompat.addWebMessageListener'));
assert.ok(java.includes('WEB_MESSAGE_LISTENER'));
assert.ok(java.includes('Collections.singleton("https://appassets.androidplatform.net")'));
assert.ok(java.includes('!isMainFrame'));
assert.ok(java.includes('appassets.androidplatform.net'));
console.log('PASS: native bridge is restricted to the trusted main-frame origin');

const normalizerStart = html.indexOf('function fresh()');
const normalizerEnd = html.indexOf('\nfunction load()', normalizerStart);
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
const escapeEnd = html.indexOf('\n', escapeStart);
const escapeSource = html.slice(escapeStart, escapeEnd < 0 ? html.length : escapeEnd);
const escapeHtml = new Function(escapeSource + '; return esc;')();
assert.equal(escapeHtml('<img src=x onerror=alert(1)>'), '&lt;img src=x onerror=alert(1)&gt;');
console.log('PASS: user-controlled HTML text is escaped');

const loadStart = html.indexOf('function load()');
const loadEnd = html.indexOf('\nfunction save()', loadStart);
assert.ok(loadStart >= 0 && loadEnd > loadStart, 'Safe storage loader must exist');
const loadSource = html.slice(loadStart, loadEnd);
const buildLoader = new Function('localStorage', 'normalizeData', 'fresh', 'alert',
  'const KEY=\'masir_private_v1\'; let storageRecoveryRequired=false,recoveryRawData=null;' +
  loadSource +
  '; return {load, get blocked(){return storageRecoveryRequired}, get raw(){return recoveryRawData}};');
const corruptLoader = buildLoader({getItem: () => '{broken-json}'},
  value => value, () => ({fresh: true}), () => {});
assert.deepEqual(corruptLoader.load(), {fresh: true});
assert.equal(corruptLoader.blocked, true);
assert.equal(corruptLoader.raw, '{broken-json}');
const validLoader = buildLoader({getItem: () => '{"tasks":{},"goals":[]}'},
  value => value, () => ({fresh: true}), () => {});
assert.deepEqual(validLoader.load(), {tasks: {}, goals: []});
assert.equal(validLoader.blocked, false);
console.log('PASS: corrupt local data is preserved and writes can be blocked');

const saveStart = html.indexOf('function save()');
const saveEnd = html.indexOf('\nfunction fa(', saveStart);
assert.ok(saveStart >= 0 && saveEnd > saveStart, 'Guarded save function must exist');
const saveSource = html.slice(saveStart, saveEnd);
const buildSaver = new Function('localStorage', 'render', 'syncNativeReminders', 'alert',
  'const KEY=\'masir_private_v1\'; let storageRecoveryRequired=false; const state={safe:true};' +
  saveSource +
  '; return {save, block(){storageRecoveryRequired=true}};');
let savedValue = null, renderCount = 0;
const saver = buildSaver({setItem: (key, value) => { savedValue = {key, value}; }},
  () => renderCount++, () => {}, () => {});
assert.equal(saver.save(), true);
assert.equal(savedValue.key, 'masir_private_v1');
assert.deepEqual(JSON.parse(savedValue.value), {safe: true});
assert.equal(renderCount, 1);
savedValue = null;
saver.block();
assert.equal(saver.save(), false);
assert.equal(savedValue, null);
console.log('PASS: writes are blocked after storage corruption');

assert.ok(html.includes("masir_pre_import_backup_v1"), 'Import must preserve a pre-import snapshot');
assert.ok(html.includes('catch(backupError)'), 'Import must abort if its safety snapshot cannot be stored');
assert.ok(html.includes('masir-recovery-raw-'), 'Raw corrupted data must have a dedicated export path');
assert.ok(html.includes('storageRecoveryRequired=false;recoveryRawData=null;try{localStorage.removeItem(KEY)'), 'Destructive reset must be explicit');
console.log('PASS: restore requires a pre-import snapshot and raw recovery export is available');

assert.ok(html.includes('id="exportPreImportBackup"'), 'Previous backup must be user-exportable');
assert.ok(html.includes("document.getElementById('exportPreImportBackup').onclick"), 'Previous backup export action must be wired');
assert.ok(html.includes("localStorage.removeItem('masir_pre_import_backup_v1')"), 'Explicit full reset must remove the internal snapshot');
console.log('PASS: previous restore snapshot can be exported and is removed by explicit full reset');
