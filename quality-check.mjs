import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const html = fs.readFileSync('index.html', 'utf8');
assert.ok(html.includes('src="storage.js"'), 'Storage module must load before the application script');
const java = fs.readFileSync('MainActivity.java', 'utf8');
const scriptStart = html.indexOf('<script>');
const scriptEnd = html.indexOf('</script>', scriptStart);
assert.ok(scriptStart >= 0 && scriptEnd > scriptStart, 'Main application script must exist');
new Function(html.slice(scriptStart + 8, scriptEnd));
console.log('PASS: application JavaScript parses');
const coreSource = fs.readFileSync('app-core.js', 'utf8');
const coreWindow = {};
vm.runInNewContext(coreSource, { window: coreWindow, Intl, Date });
assert.equal(typeof coreWindow.MasirCore.localISO, 'function');
assert.equal(coreWindow.MasirCore.localISO(new Date(2026, 0, 5)), '2026-01-05');
assert.equal(coreWindow.MasirCore.pct(1, 4), 25);
assert.equal(coreWindow.MasirCore.pct(0, 0), 0);
assert.equal(coreWindow.MasirCore.dateDistance('2026-03-01', new Date(Date.UTC(2026, 1, 28))), 1);
assert.equal(coreWindow.MasirCore.dateDistance('2024-02-29', new Date(Date.UTC(2024, 1, 28))), 1);
assert.equal(coreWindow.MasirCore.dateDistance('2026-02-29', new Date(Date.UTC(2026, 1, 28))), null);
assert.equal(coreWindow.MasirCore.dateDistance('2026-02-30', new Date(Date.UTC(2026, 1, 28))), null);
assert.equal(coreWindow.MasirCore.dateDistance('2026-13-01', new Date(Date.UTC(2026, 1, 28))), null);
assert.equal(coreWindow.MasirCore.dateDistance('0000-01-01', new Date(Date.UTC(2026, 1, 28))), null);
assert.equal(coreWindow.MasirCore.fa(123), new Intl.NumberFormat('fa-IR').format(123));
assert.ok(Object.isFrozen(coreWindow.MasirCore), 'application core API must be immutable');
assert.ok(html.includes('src="app-core.js"'), 'application core must load as a separate local asset');
assert.ok(html.includes('safeDate(date.trim())!==date.trim()'), 'goal editing must reject impossible calendar dates');
assert.ok(html.includes('dateDistance(dateString,new Date())'), 'project risk calculations must use validated calendar dates');
assert.ok(html.indexOf('src="storage.js"') < html.indexOf('src="app-core.js"'),
  'storage and application core must load before inline application code');
console.log('PASS: extracted application core utilities preserve behavior and load order');

// Goal forecast: a value that passes the target must read as reached, not as a
// trend moving away from the goal. The math lives in app-core.js so it is testable.
const forecast = coreWindow.MasirCore.goalForecastModel;
assert.equal(typeof forecast, 'function', 'goalForecastModel must be exposed by MasirCore');
const fit = coreWindow.MasirCore.regression([{ day: 0, value: 0 }, { day: 10, value: 20 }]);
assert.equal(fit.slope, 2);
assert.equal(fit.r2, 1);
assert.equal(forecast([
  { date: '2026-01-01', value: 20 },
  { date: '2026-01-10', value: 60 },
  { date: '2026-01-20', value: 120 }
], 100).status, 'reached', 'an increasing goal that passed its target must be reported as reached');
assert.equal(forecast([
  { date: '2026-01-01', value: 100 },
  { date: '2026-01-10', value: 85 },
  { date: '2026-01-20', value: 60 }
], 70).status, 'reached', 'a decreasing goal that passed below its target must be reported as reached');
assert.equal(forecast([
  { date: '2026-01-01', value: 20 },
  { date: '2026-01-10', value: 60 },
  { date: '2026-01-20', value: 100 }
], 100).status, 'reached', 'a goal that exactly reaches its target must be reported as reached');
const inProgress = forecast([
  { date: '2026-01-01', value: 0 },
  { date: '2026-01-10', value: 20 },
  { date: '2026-01-20', value: 40 }
], 100);
assert.equal(inProgress.status, 'projected');
assert.ok(inProgress.slope > 0, 'an in-progress increasing goal must have a positive slope');
assert.ok(inProgress.days && inProgress.days.current > 0, 'an in-progress forecast must produce an arrival estimate');
assert.equal(forecast([
  { date: '2026-01-01', value: 60 },
  { date: '2026-01-10', value: 40 },
  { date: '2026-01-20', value: 20 }
], 100).status, 'no-trend', 'a trend moving away from the target must be reported as no-trend');
const tooFew = forecast([{ date: '2026-01-01', value: 1 }, { date: '2026-01-10', value: 2 }], 10);
assert.equal(tooFew.status, 'insufficient');
assert.equal(tooFew.count, 2);
assert.equal(forecast([
  { date: '2026-01-01', value: 1 },
  { date: '2026-01-03', value: 2 },
  { date: '2026-01-06', value: 3 }
], 10).status, 'short-span', 'forecasts spanning less than 7 days must be rejected');
assert.equal(forecast([
  { date: '2026-01-01', value: 10 },
  { date: '2026-01-05', value: 20 },
  { date: '2026-01-05', value: 25 },
  { date: '2026-01-12', value: 40 },
  { date: 'not-a-date', value: 999 },
  { date: '2026-01-15', value: 'nope' }
], 100).count, 3, 'duplicate dates collapse to one point and invalid logs are ignored');
assert.ok(html.includes('goalForecastModel'), 'the UI must delegate forecast math to the shared core model');
assert.ok(!html.includes('function regression(points){'), 'forecast regression must live in app-core.js, not index.html');
console.log('PASS: goal forecast reports overshoot as reached and preserves status behavior');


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

const storageSource = fs.readFileSync('storage.js', 'utf8');
const storageWindow = {};
vm.runInNewContext(storageSource, { window: storageWindow });
assert.equal(typeof storageWindow.MasirStorage.create, 'function');
const storageApi = storageWindow.MasirStorage.create({
  todayISO: () => '2026-11-29',
  randomUUID: () => 'generated-safe-id'
});
const { normalizeData } = storageApi;
for (const method of ['fresh', 'safeText', 'safeId', 'safeDate', 'safeNumber']) {
  assert.equal(typeof storageApi[method], 'function', 'Missing storage API method: ' + method);
}
assert.equal(Array.isArray(storageApi.fresh().projects), true, 'fresh state must initialize projects as an array');
assert.equal(storageApi.fresh().projects.length, 0, 'fresh projects must start empty');
assert.equal(Array.isArray(storageApi.fresh().focusSessions), true, 'fresh state must initialize focus sessions as an array');
assert.equal(storageApi.fresh().focusSessions.length, 0, 'fresh focus sessions must start empty');
assert.equal(storageApi.fresh().focusActive, null, 'fresh state must initialize inactive focus state');
assert.equal(storageApi.safeDate('2024-02-29'), '2024-02-29', 'leap-day dates must remain valid');
assert.equal(storageApi.safeDate('2026-02-29', 'fallback'), 'fallback', 'non-leap February 29 must be rejected');
assert.equal(storageApi.safeDate('2026-02-30', 'fallback'), 'fallback', 'impossible calendar days must be rejected');
assert.equal(storageApi.safeDate('2026-13-01', 'fallback'), 'fallback', 'out-of-range months must be rejected');
assert.equal(storageApi.safeDate('0000-01-01', 'fallback'), 'fallback', 'year zero must be rejected');
console.log('PASS: isolated storage module exposes the expected normalization API');
const persisted = new Map();
const fakeStorage = {
  getItem(key) { return persisted.has(key) ? persisted.get(key) : null; },
  setItem(key, value) { persisted.set(key, value); }
};
const persistence = storageApi.createPersistence({ storage: fakeStorage, key: 'masir_private_v1' });
assert.equal(persistence.load().recoveryRequired, false);
const sample = { schemaVersion: 7, goals: [] };
assert.equal(persistence.save(sample, false).ok, true);
assert.equal(JSON.parse(fakeStorage.getItem('masir_private_v1')).schemaVersion, 7);
assert.equal(persistence.save(sample, true).blocked, true);
const corruptStorage = { getItem() { return '{broken'; }, setItem() { throw new Error('must not write'); } };
const recoveryPersistence = storageApi.createPersistence({ storage: corruptStorage, key: 'masir_private_v1' });
const recoveryResult = recoveryPersistence.load();
assert.equal(recoveryResult.recoveryRequired, true);
assert.equal(recoveryResult.raw, '{broken');
assert.equal(recoveryPersistence.save(sample, recoveryResult.recoveryRequired).blocked, true);
const unavailableStorage = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('must not write'); } };
const unavailableResult = storageApi.createPersistence({ storage: unavailableStorage, key: 'masir_private_v1' }).load();
assert.equal(unavailableResult.recoveryRequired, true);
assert.equal(unavailableResult.raw, null);
console.log('PASS: persistence adapter handles valid, corrupt, blocked, and unavailable storage');

// Transaction-like import tests: snapshot first, commit second, rollback on failure.
const txMap = new Map([['masir_private_v1', JSON.stringify({schemaVersion:7,tasks:{old:[]},goals:[]})]]);
let failPayloadWrite = false, failSnapshotWrite = false;
const txStorage = {
  getItem(key) { return txMap.has(key) ? txMap.get(key) : null; },
  setItem(key, value) {
    if (key === 'masir_pre_import_backup_v1' && failSnapshotWrite) throw new Error('snapshot denied');
    if (key === 'masir_private_v1' && failPayloadWrite) { failPayloadWrite = false; throw new Error('payload denied'); }
    txMap.set(key, value);
  },
  removeItem(key) { txMap.delete(key); }
};
const tx = storageApi.createPersistence({ storage: txStorage, key: 'masir_private_v1', snapshotKey: 'masir_pre_import_backup_v1' });
const incoming = JSON.stringify({schemaVersion:2,tasks:{new:[]},goals:[{title:'legacy goal',current:1,target:2}]});
const beforeImport = txMap.get('masir_private_v1');
failSnapshotWrite = true;
assert.equal(tx.importJSON(incoming, {}).stage, 'snapshot');
assert.equal(txMap.get('masir_private_v1'), beforeImport, 'failed snapshot must not touch current data');
failSnapshotWrite = false;
const committed = tx.importJSON(incoming, {});
assert.equal(committed.ok, true);
assert.equal(JSON.parse(txMap.get('masir_private_v1')).schemaVersion, 7);
assert.equal(JSON.parse(txMap.get('masir_pre_import_backup_v1')).tasks.old.length, 0);
assert.equal(committed.data.goals[0].title, 'legacy goal');
const committedRaw = txMap.get('masir_private_v1');
failPayloadWrite = true;
const failedCommit = tx.importJSON(JSON.stringify({tasks:{replacement:[]},goals:[]}), {});
assert.equal(failedCommit.ok, false);
assert.equal(failedCommit.rollbackFailed, false);
assert.equal(txMap.get('masir_private_v1'), committedRaw, 'failed payload write must roll back previous raw data');
failPayloadWrite = false;
const invalidImport = tx.importJSON('{broken', {});
assert.equal(invalidImport.stage, 'validation');
const legacyImport = tx.parseImport(incoming);
assert.equal(legacyImport.ok, true);
assert.equal(legacyImport.data.schemaVersion, 7);
const corruptRaw = '{broken original data';
txMap.set('masir_private_v1', corruptRaw);
const recoveryImport = tx.importJSON(incoming, {});
assert.equal(recoveryImport.ok, true);
assert.equal(txMap.get('masir_pre_import_backup_v1'), corruptRaw, 'raw corrupted bytes must be preserved before recovery import');
assert.equal(tx.getRecoveryPayload(true, corruptRaw), corruptRaw);
assert.equal(tx.getRecoveryPayload(true, null), null);
assert.equal(tx.getSnapshot().raw, corruptRaw);
console.log('PASS: import validation, legacy normalization, snapshot guard, commit, rollback, and raw recovery preservation');

// Snapshot restore tests: preserve current state, rotate the snapshot for undo, and rollback on failure.
const restoreMap = new Map([
 ['masir_private_v1', JSON.stringify({schemaVersion:7,tasks:{'2026-12-01':[]},goals:[]})],
 ['masir_pre_import_backup_v1', JSON.stringify({schemaVersion:7,tasks:{'2026-11-30':[]},goals:[]})]
]);
let failRestoreWrite = false, failSnapshotRotation = false;
const restoreStorage = {
 getItem(key) { return restoreMap.has(key) ? restoreMap.get(key) : null; },
 setItem(key, value) {
  if (key === 'masir_private_v1' && failRestoreWrite) { failRestoreWrite = false; throw new Error('restore write denied'); }
  if (key === 'masir_pre_import_backup_v1' && failSnapshotRotation) { failSnapshotRotation = false; throw new Error('snapshot rotation denied'); }
  restoreMap.set(key, value);
 },
 removeItem(key) { restoreMap.delete(key); }
};
const restoreEngine = storageApi.createPersistence({storage:restoreStorage,key:'masir_private_v1',snapshotKey:'masir_pre_import_backup_v1'});
const activeBeforeRestore = restoreMap.get('masir_private_v1');
failRestoreWrite = true;
const failedRestore = restoreEngine.restoreSnapshot({});
assert.equal(failedRestore.ok, false);
assert.equal(failedRestore.rollbackFailed, false);
assert.equal(restoreMap.get('masir_private_v1'), activeBeforeRestore);
assert.ok(restoreMap.has('masir_pre_import_backup_v1'), 'failed restore must retain the original snapshot');
const restoredResult = restoreEngine.restoreSnapshot({});
assert.equal(restoredResult.ok, true);
assert.equal(JSON.parse(restoreMap.get('masir_private_v1')).tasks['2026-11-30'].length, 0);
assert.equal(JSON.parse(restoreMap.get('masir_pre_import_backup_v1')).tasks['2026-12-01'].length, 0, 'previous active data becomes the next undo snapshot');
assert.equal(restoreMap.has('masir_restore_rollback_v1'), false);
const invalidSnapshotMap = new Map([['masir_pre_import_backup_v1','{broken']]);
const invalidSnapshotEngine = storageApi.createPersistence({storage:{
 getItem:key=>invalidSnapshotMap.has(key)?invalidSnapshotMap.get(key):null,
 setItem:(key,value)=>invalidSnapshotMap.set(key,value),
 removeItem:key=>invalidSnapshotMap.delete(key)
},key:'masir_private_v1',snapshotKey:'masir_pre_import_backup_v1'});
assert.equal(invalidSnapshotEngine.restoreSnapshot({}).stage, 'invalid-snapshot');
assert.equal(invalidSnapshotMap.get('masir_pre_import_backup_v1'), '{broken');
failSnapshotRotation = true;
const beforeRotationFailure = restoreMap.get('masir_private_v1');
const rotationFailure = restoreEngine.restoreSnapshot({});
assert.equal(rotationFailure.ok, false);
assert.equal(rotationFailure.rollbackFailed, false);
assert.equal(restoreMap.get('masir_private_v1'), beforeRotationFailure, 'rotation failure must restore active data');
// Startup recovery for a process killed between restore writes.
const interruptedMap = new Map([
 ['masir_private_v1', JSON.stringify({schemaVersion:7,tasks:{restored:[]},goals:[]})],
 ['masir_pre_import_backup_v1', JSON.stringify({schemaVersion:7,tasks:{target:[]},goals:[]})],
 ['masir_restore_rollback_v1', JSON.stringify({format:'masir-restore-transaction-v1',previousRaw:JSON.stringify({schemaVersion:7,tasks:{before:[]},goals:[]})})]
]);
const interruptedEngine = storageApi.createPersistence({storage:{
 getItem:key=>interruptedMap.has(key)?interruptedMap.get(key):null,
 setItem:(key,value)=>interruptedMap.set(key,value),
 removeItem:key=>interruptedMap.delete(key)
},key:'masir_private_v1',snapshotKey:'masir_pre_import_backup_v1'});
const interruptedLoad = interruptedEngine.load();
assert.equal(interruptedLoad.recoveryRequired, false);
assert.equal(interruptedLoad.interruptedRestoreRecovered, true);
assert.ok(JSON.parse(interruptedMap.get('masir_private_v1')).tasks.before);
assert.equal(interruptedMap.has('masir_restore_rollback_v1'), false);
const completedMap = new Map([
 ['masir_private_v1', JSON.stringify({schemaVersion:7,tasks:{restored:[]},goals:[]})],
 ['masir_pre_import_backup_v1', JSON.stringify({schemaVersion:7,tasks:{before:[]},goals:[]})],
 ['masir_restore_rollback_v1', JSON.stringify({format:'masir-restore-transaction-v1',previousRaw:JSON.stringify({schemaVersion:7,tasks:{before:[]},goals:[]})})]
]);
const completedEngine = storageApi.createPersistence({storage:{
 getItem:key=>completedMap.has(key)?completedMap.get(key):null,
 setItem:(key,value)=>completedMap.set(key,value),
 removeItem:key=>completedMap.delete(key)
},key:'masir_private_v1',snapshotKey:'masir_pre_import_backup_v1'});
const completedLoad = completedEngine.load();
assert.equal(completedLoad.interruptedRestoreRecovered, true);
assert.ok(JSON.parse(completedMap.get('masir_private_v1')).tasks.restored);
assert.equal(completedMap.has('masir_restore_rollback_v1'), false);
console.log('PASS: startup recovers an interrupted restore and cleans completed restore staging');
// Fault injection: a failed rollback must leave the recovery journal for next launch.
const faultMap = new Map([
 ['masir_private_v1', JSON.stringify({schemaVersion:7,tasks:{new:[]},goals:[]})],
 ['masir_pre_import_backup_v1', JSON.stringify({schemaVersion:7,tasks:{target:[]},goals:[]})],
 ['masir_restore_rollback_v1', JSON.stringify({format:'masir-restore-transaction-v1',previousRaw:JSON.stringify({schemaVersion:7,tasks:{old:[]},goals:[]})})]
]);
let denyRestore = true;
const faultStorage = {
 getItem:key=>faultMap.has(key)?faultMap.get(key):null,
 setItem(key,value) {
  if(key==='masir_private_v1' && denyRestore) throw new Error('simulated quota exceeded');
  faultMap.set(key,value);
 },
 removeItem:key=>faultMap.delete(key)
};
const faultEngine = storageApi.createPersistence({storage:faultStorage,key:'masir_private_v1',snapshotKey:'masir_pre_import_backup_v1'});
const failedRecovery = faultEngine.load();
assert.equal(failedRecovery.recoveryRequired,true);
assert.equal(faultMap.has('masir_restore_rollback_v1'),true,'failed recovery must retain its journal');
denyRestore = false;
const retryRecovery = faultEngine.load();
assert.equal(retryRecovery.recoveryRequired,false);
assert.equal(retryRecovery.interruptedRestoreRecovered,true);
assert.ok(JSON.parse(faultMap.get('masir_private_v1')).tasks.old);
assert.equal(faultMap.has('masir_restore_rollback_v1'),false);
const malformedJournalMap = new Map([
 ['masir_private_v1', JSON.stringify({schemaVersion:7,tasks:{untouched:[]},goals:[]})],
 ['masir_restore_rollback_v1','{invalid journal']
]);
const malformedJournalEngine = storageApi.createPersistence({storage:{
 getItem:key=>malformedJournalMap.has(key)?malformedJournalMap.get(key):null,
 setItem:(key,value)=>malformedJournalMap.set(key,value),
 removeItem:key=>malformedJournalMap.delete(key)
},key:'masir_private_v1'});
const malformedJournalLoad = malformedJournalEngine.load();
assert.equal(malformedJournalLoad.recoveryRequired,false);
assert.ok(JSON.parse(malformedJournalMap.get('masir_private_v1')).tasks.untouched);
assert.equal(malformedJournalMap.get('masir_restore_rollback_v1'),'{invalid journal');
console.log('PASS: recovery journal survives quota failure and retries safely; malformed journal does not overwrite active data');
console.log('PASS: snapshot restore validation, rollback, snapshot rotation, and invalid snapshot preservation');
const restored = normalizeData({
  schemaVersion: 2,
  tasks: { '2026-11-29': [{ id: '"><img src=x onerror=alert(1)>', title: '<script>alert(1)</script>', time: '99:99', area: '<b>area</b>' }] },
  goals: [{ id: 'bad id', title: 'goal', current: 2, target: 10, logs: [{ date: '2026-11-29', value: 3 }] }],
  habits: [{ title: 'habit', weeklyTarget: 99, logs: ['2026-11-29', 'not-a-date'] }],
  projects: [{ title: 'project', milestones: [{ title: 'step', done: true }] }],
  journals: { '2026-11-29': 'valid note', invalid: 'must be dropped' },
  history: { '2026-11-28': [{ action: 'completed', id: 'task-1' }] }
});
assert.equal(restored.schemaVersion, 7);
assert.equal(restored.tasks['2026-11-29'][0].id, 'generated-safe-id');
assert.equal(restored.tasks['2026-11-29'][0].time, '');
assert.equal(restored.habits[0].weeklyTarget, 7);
assert.equal(JSON.stringify(Object.keys(restored.journals)), JSON.stringify(['2026-11-29']));
assert.equal(restored.goals[0].logs.length, 1);
assert.equal(restored.projects[0].milestones[0].title, 'step');
assert.equal(JSON.stringify(restored.history), JSON.stringify({ '2026-11-28': [{ action: 'completed', id: 'task-1' }] }), 'history records must survive normalization');
const reminderState = normalizeData({ tasks: { '2026-11-29': [{ id: 'reminder-1', title: 'Reminder', remindedAt: 1732867200000 }] } });
assert.equal(reminderState.tasks['2026-11-29'][0].remindedAt, 1732867200000, 'reminder delivery state must survive reload normalization');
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
const buildLoader = new Function('storagePersistence', 'alert',
  'let storageRecoveryRequired=false,recoveryRawData=null;' +
  loadSource +
  '; return {load, get blocked(){return storageRecoveryRequired}, get raw(){return recoveryRawData}};');
const corruptLoader = buildLoader({
  load: () => ({ data: {fresh: true}, recoveryRequired: true, raw: '{broken-json}' })
}, () => {});
assert.deepEqual(corruptLoader.load(), {fresh: true});
assert.equal(corruptLoader.blocked, true);
assert.equal(corruptLoader.raw, '{broken-json}');
const validLoader = buildLoader({
  load: () => ({ data: {tasks: {}, goals: []}, recoveryRequired: false, raw: null })
}, () => {});
assert.deepEqual(validLoader.load(), {tasks: {}, goals: []});
assert.equal(validLoader.blocked, false);
console.log('PASS: corrupt local data is preserved and writes can be blocked');

const saveStart = html.indexOf('function save()');
const saveEnd = html.indexOf('\nfunction showPage(', saveStart);
assert.ok(saveStart >= 0 && saveEnd > saveStart, 'Guarded save function must exist');
const saveSource = html.slice(saveStart, saveEnd);
const buildSaver = new Function('storagePersistence', 'render', 'syncNativeReminders', 'alert',
  'let storageRecoveryRequired=false; const state={safe:true};' +
  saveSource +
  '; return {save, block(){storageRecoveryRequired=true}};');
let renderCount = 0, saveCalls = [];
const saver = buildSaver({
  save: (data, blocked) => { saveCalls.push({data, blocked}); return {ok: !blocked, blocked, error: null}; }
}, () => renderCount++, () => {}, () => {});
assert.equal(saver.save(), true);
assert.deepEqual(saveCalls[0], {data: {safe:true}, blocked: false});
assert.equal(renderCount, 1);
saver.block();
assert.equal(saver.save(), false);
assert.equal(saveCalls[1].blocked, true);
console.log('PASS: writes are blocked after storage corruption');

assert.ok(html.includes("masir_pre_import_backup_v1"), 'Import must preserve a pre-import snapshot');
assert.ok(html.includes('storagePersistence.importJSON(rawText,state)'), 'Import must use the storage engine transaction');
assert.ok(storageSource.includes('stage: \'snapshot\''), 'Import must abort when its safety snapshot cannot be stored');
assert.ok(html.includes('getRecoveryPayload(storageRecoveryRequired,recoveryRawData)'), 'Raw corrupted data must have a dedicated export path');
assert.ok(html.includes('clearData.onclick=()=>{if(!confirm('), 'Destructive reset must require explicit confirmation');
assert.ok(html.includes('storagePersistence.resetData()'), 'Destructive reset must use the guarded storage operation');
console.log('PASS: restore requires a pre-import snapshot and raw recovery export is available');

assert.ok(html.includes('id="exportPreImportBackup"'), 'Previous backup must be user-exportable');
assert.ok(html.includes("document.getElementById('exportPreImportBackup').onclick"), 'Previous backup export action must be wired');
assert.ok(html.includes("document.getElementById('restorePreImportBackup').onclick"), 'Previous backup restore action must be wired');
assert.ok(storageSource.includes('for (const key of [rollbackKey, snapshotKey, config.key])'), 'Reset must remove rollback journal, snapshot, then active data');
assert.ok(storageSource.includes('resetIntentKey'), 'Reset intent must guard startup from replaying a stale rollback journal');
console.log('PASS: previous restore snapshot can be exported, restored, and removed only by explicit full reset');
assert.ok(storageSource.includes('function resetData()'), 'Storage engine must expose a guarded reset operation');
function makeResetHarness(failKey) {
  const map = new Map([
    ['masir_private_v1', JSON.stringify({schemaVersion:7,tasks:{'2026-12-02':[{id:'keep',title:'keep'}]},goals:[]})],
    ['masir_pre_import_backup_v1', JSON.stringify({schemaVersion:7,tasks:{snapshot:[]},goals:[]})],
    ['masir_restore_rollback_v1', JSON.stringify({format:'masir-restore-transaction-v1',previousRaw:JSON.stringify({schemaVersion:7,tasks:{'2026-12-01':[{id:'resurrect',title:'resurrect'}]},goals:[]})})]
  ]);
  let activeFailKey = failKey;
  const store = {
    getItem(key) { return map.has(key) ? map.get(key) : null; },
    setItem(key,value) { map.set(key,value); },
    removeItem(key) {
      if (key === activeFailKey) throw new Error('simulated remove failure');
      map.delete(key);
    }
  };
  const makeEngine = () => storageApi.createPersistence({
    storage:store,key:'masir_private_v1',snapshotKey:'masir_pre_import_backup_v1'
  });
  return { map, engine:makeEngine(), makeEngine, setFailure(key) { activeFailKey = key; }, store };
}
for (const failedKey of ['masir_restore_rollback_v1','masir_pre_import_backup_v1','masir_private_v1','masir_reset_intent_v1']) {
  const h = makeResetHarness(failedKey);
  const originalActiveRaw = h.map.get('masir_private_v1');
  const result = h.engine.resetData();
  assert.equal(result.ok,false,'reset must report failed deletion: '+failedKey);
  assert.equal(result.key,failedKey);
  assert.equal(h.map.get('masir_reset_intent_v1'),'masir-reset-v1','reset intent must remain until every deletion is verified');

  // Simulate a real process restart: construct a new engine instance over the
  // same persistent storage, rather than reusing the original engine object.
  const restartedEngine = h.makeEngine();
  const afterRestart = restartedEngine.load();
  assert.equal(afterRestart.recoveryRequired,true,'failed reset retry must block writes until cleanup can finish');
  assert.equal(afterRestart.interruptedRestoreRecovered,undefined);
  assert.equal(afterRestart.data.tasks['2026-12-01'],undefined,'pending reset must suppress replay of stale rollback data');

  if (failedKey !== 'masir_reset_intent_v1') {
    assert.equal(afterRestart.raw,originalActiveRaw,'startup recovery failure must preserve the still-readable active value');
    assert.equal(restartedEngine.getRecoveryPayload(afterRestart.recoveryRequired,afterRestart.raw),originalActiveRaw,
      'raw recovery export must expose the preserved active value');
    assert.ok(JSON.parse(h.map.get('masir_private_v1')).tasks['2026-12-02'],
      'failed reset must not overwrite active data with rollback data');
  }

  // Once the simulated storage fault is removed, another fresh engine instance
  // must finish the already-authorized reset without replaying the old journal.
  h.setFailure(null);
  const retryAfterRestart = h.makeEngine().load();
  assert.equal(retryAfterRestart.recoveryRequired,false,'a fresh process must complete the pending reset after storage recovers');
  for (const key of ['masir_restore_rollback_v1','masir_pre_import_backup_v1','masir_private_v1','masir_reset_intent_v1']) {
    assert.equal(h.map.has(key),false,'completed startup reset must remove '+key);
  }
  assert.equal(Object.keys(retryAfterRestart.data.tasks).length,0);
}
{
  const h = makeResetHarness(null);
  const result = h.engine.resetData();
  assert.equal(result.ok,true);
  for (const key of ['masir_restore_rollback_v1','masir_pre_import_backup_v1','masir_private_v1','masir_reset_intent_v1']) {
    assert.equal(h.map.has(key),false,'successful reset must remove '+key);
  }
  assert.equal(h.makeEngine().load().recoveryRequired,false);
  assert.equal(Object.keys(h.makeEngine().load().data.tasks).length,0);
}
console.log('PASS: reset failure recovery survives fresh engine instances, preserves exportable active data, and never replays a stale restore journal');



// Characterization coverage for every persisted collection in schema 7.
// These assertions intentionally document current normalization behavior before extraction.
const collectionFixture = {
  schemaVersion: 1,
  created: '2026-01-02',
  growthDismissed: ['one', 'one', 'two', 7],
  tasks: {
    '2026-01-02': [
      { id: 'task_1', futureTaskFlag: 'keep-task', title: '  task title  ', time: '23:59', area: 'work', importance: 'high', urgency: 'high', done: true, created: 1234 },
      { id: 'task_2', title: 'invalid time', time: '24:00', created: 1235 }
    ],
    invalid: [{ id: 'ignored', title: 'invalid date task' }]
  },
  goals: [{
    id: 'goal_1', futureGoalFlag: 'keep-goal', title: 'goal title', description: 'description', area: 'study',
    priority: 'low', status: 'paused', current: 4, target: 10, unit: 'pages',
    date: '2026-02-01', created: '2026-01-01',
    milestones: [{ id: 'milestone_1', futureMilestoneFlag: 17, title: 'first', done: true }],
    logs: [{ date: '2026-01-02', value: 4 }]
  }],
  habits: [{
    id: 'habit_1', futureHabitFlag: true, title: 'reading', area: 'study', weeklyTarget: 3,
    logs: ['2026-01-02', '2026-01-02', 'invalid']
  }],
  projects: [{
    id: 'project_1', futureProjectFlag: 'keep-project', title: 'project title', description: 'project description',
    deadline: '2026-03-01', created: '2026-01-01',
    milestones: [{ id: 'project_step_1', futureStepFlag: 'keep-step', title: 'ship', due: '2026-02-01', done: false }]
  }],
  journals: { '2026-01-02': 'private note', invalid: 'drop me' },
  history: { legacy: [{ date: '2026-01-02', value: 99 }] },
  focusSessions: [{
    id: 'focus_1', futureFocusFlag: 'keep-focus', title: 'deep work', date: '2026-01-02',
    durationSeconds: 1500, elapsedSeconds: 1200, completed: false, endedAt: 4567
  }],
  focusActive: { title: 'must not persist' },
  unknownFutureField: 'must be preserved'
};
const collections = normalizeData(collectionFixture);
assert.equal(collections.created, '2026-01-02');
assert.equal(JSON.stringify(collections.growthDismissed), JSON.stringify(['one', 'two']));
assert.equal(collections.tasks['2026-01-02'].length, 2);
assert.equal(collections.tasks['2026-01-02'][0].title, 'task title');
assert.equal(collections.tasks['2026-01-02'][0].time, '23:59');
assert.equal(collections.tasks['2026-01-02'][0].done, true);
assert.equal(collections.tasks['2026-01-02'][1].time, '');
assert.equal(collections.tasks.invalid, undefined);
assert.equal(collections.goals[0].status, 'paused');
assert.equal(collections.goals[0].priority, 'low');
assert.equal(collections.goals[0].milestones[0].done, true);
assert.equal(JSON.stringify(collections.goals[0].logs), JSON.stringify([{ date: '2026-01-02', value: 4 }]));
assert.equal(collections.habits[0].weeklyTarget, 3);
assert.equal(JSON.stringify(collections.habits[0].logs), JSON.stringify(['2026-01-02']));
assert.equal(collections.projects[0].milestones[0].due, '2026-02-01');
assert.equal(collections.journals['2026-01-02'], 'private note');
assert.equal(collections.journals.invalid, undefined);
assert.equal(JSON.stringify(collections.history), JSON.stringify({ legacy: [{ date: '2026-01-02', value: 99 }] }), 'history records must survive normalization');
assert.equal(collections.focusSessions[0].elapsedSeconds, 1200);
assert.equal(collections.focusSessions[0].completed, false);
assert.equal(collections.focusActive, null);
assert.equal(collections.unknownFutureField, 'must be preserved');
assert.equal(collections.tasks['2026-01-02'][0].futureTaskFlag, 'keep-task');
assert.equal(collections.goals[0].futureGoalFlag, 'keep-goal');
assert.equal(collections.goals[0].milestones[0].futureMilestoneFlag, 17);
assert.equal(collections.habits[0].futureHabitFlag, true);
assert.equal(collections.projects[0].futureProjectFlag, 'keep-project');
assert.equal(collections.projects[0].milestones[0].futureStepFlag, 'keep-step');
assert.equal(collections.focusSessions[0].futureFocusFlag, 'keep-focus');
console.log('PASS: schema 7 collections and legacy normalization behavior are characterized');

const bounded = normalizeData({
  tasks: { '2026-01-02': Array.from({ length: 105 }, (_, i) => ({ id: 't' + i, title: 'task ' + i })) },
  goals: Array.from({ length: 305 }, (_, i) => ({ id: 'g' + i, title: 'goal ' + i, current: 0, target: 1 })),
  habits: Array.from({ length: 305 }, (_, i) => ({ id: 'h' + i, title: 'habit ' + i })),
  projects: Array.from({ length: 205 }, (_, i) => ({ id: 'p' + i, title: 'project ' + i })),
  journals: Object.fromEntries(Array.from({ length: 1002 }, (_, i) => [
    '2024-' + String(Math.floor(i / 28) + 1).padStart(2, '0') + '-' + String((i % 28) + 1).padStart(2, '0'),
    'note'
  ]))
});
assert.equal(bounded.tasks['2026-01-02'].length, 100);
assert.equal(bounded.goals.length, 300);
assert.equal(bounded.habits.length, 300);
assert.equal(bounded.projects.length, 200);
assert.ok(Object.keys(bounded.journals).length <= 1000);
console.log('PASS: collection size limits are enforced');

const normalizedAgain = normalizeData(collections);
assert.equal(JSON.stringify(normalizedAgain), JSON.stringify(collections),
  'schema 7 normalization must be idempotent for already-normalized legacy data');
const emptyState = storageApi.fresh();
assert.equal(emptyState.schemaVersion, 7);
for (const key of ['tasks','goals','habits','projects','journals','history','growthDismissed','focusSessions']) {
  assert.ok(emptyState[key] !== undefined, 'fresh schema 7 state must initialize ' + key);
}
assert.equal(emptyState.focusActive, null);
console.log('PASS: schema 7 normalization is idempotent and fresh state satisfies the root data contract');

const lossyRaw = {
  schemaVersion: 7,
  tasks: {
    '2026-01-02': Array.from({ length: 101 }, (_, i) => ({ id: 'overflow_' + i, title: 'task ' + i })),
    'bad-day': [{ id: 'bad_date_task', title: 'must remain recoverable' }],
    '2026-02-30': [{ id: 'impossible_day', title: 'calendar-invalid day' }]
  },
  goals: Array.from({ length: 301 }, (_, i) => ({ id: 'goal_' + i, title: 'goal ' + i, current: 0, target: 1 })),
  habits: [{ id: 'bad_habit', title: 42 }],
  projects: [],
  journals: { 'not-a-date': 'preserve this journal', '2026-02-30': 'invalid calendar date', '2026-01-02': 42 },
  focusSessions: [{ id: 'bad_focus', durationSeconds: -1, elapsedSeconds: 0 }]
};
const lossyNormalized = normalizeData(lossyRaw);
assert.ok(lossyNormalized.__masirQuarantineV1, 'lossy normalization must attach a raw recovery payload');
assert.equal(lossyNormalized.tasks['2026-02-30'], undefined, 'impossible calendar task keys must not enter active data');
assert.equal(lossyNormalized.journals['2026-02-30'], undefined, 'impossible calendar journal keys must not enter active data');
assert.equal(lossyNormalized.__masirQuarantineV1.version, 1);
assert.equal(JSON.stringify(lossyNormalized.__masirQuarantineV1.raw), JSON.stringify(lossyRaw),
  'quarantine must preserve the complete original payload without alteration');
const quarantineRoundTrip = normalizeData(lossyNormalized);
assert.equal(JSON.stringify(quarantineRoundTrip.__masirQuarantineV1), JSON.stringify(lossyNormalized.__masirQuarantineV1),
  'quarantine payload must survive repeated normalization without nesting or mutation');
const cleanNormalized = normalizeData({
  schemaVersion: 7, tasks: {}, goals: [], habits: [], projects: [],
  journals: {}, history: {}, focusSessions: [], growthDismissed: []
});
assert.equal(cleanNormalized.__masirQuarantineV1, undefined,
  'clean schema 7 data must not receive an unnecessary raw duplicate');
console.log('PASS: invalid and over-limit data is preserved in a stable raw quarantine payload');

const reminderScheduler = fs.readFileSync('ReminderScheduler.java', 'utf8');
assert.ok(reminderScheduler.includes('!incomingIds.add(id)'), 'duplicate reminder IDs must be rejected before changing alarms');
assert.ok(reminderScheduler.includes('if (!scheduleOne(app, alarms, reminder))'), 'new reminder alarms must be staged with checked failures');
assert.ok(reminderScheduler.includes('restorePrevious(app, alarms, previous, incomingIds)'), 'failed synchronization must restore the previous alarm set');
assert.ok(reminderScheduler.indexOf('for (Reminder reminder : future)') < reminderScheduler.indexOf('for (Reminder old : previous)'), 'old alarms must not be cancelled before replacement alarms are staged');
assert.ok(reminderScheduler.includes('.commit()'), 'reminder metadata must be persisted synchronously before sync reports completion');
console.log('PASS: native reminder synchronization stages replacements and preserves the prior schedule on failure');
