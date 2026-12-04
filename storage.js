(function (global) {
  'use strict';
  function create(options) {
    if (!options || typeof options.todayISO !== 'function' || typeof options.randomUUID !== 'function') {
      throw new TypeError('MasirStorage.create requires todayISO and randomUUID functions');
    }
    const todayISO = options.todayISO;
    const crypto = { randomUUID: options.randomUUID };
    function fresh(){return {schemaVersion:7,tasks:{},goals:[],habits:[],projects:[],journals:{},history:{},focusSessions:[],focusActive:null,growthDismissed:[],created:todayISO()}}
    function safeText(value,max,fallback=''){return typeof value==='string'?value.slice(0,max):fallback}
    function safeId(value){return typeof value==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(value)?value:crypto.randomUUID()}
    function safeDate(value,fallback=''){
      if(typeof value!=='string')return fallback;
      const match=/^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
      if(!match)return fallback;
      const year=Number(match[1]),month=Number(match[2]),day=Number(match[3]);
      if(year<1||month<1||month>12)return fallback;
      const leap=year%4===0&&(year%100!==0||year%400===0);
      const days=[31,leap?29:28,31,30,31,30,31,31,30,31,30,31];
      return day>=1&&day<=days[month-1]?value:fallback;
    }
    function safeNumber(value,fallback=0,min=-1000000000,max=1000000000){const n=Number(value);return Number.isFinite(n)?Math.max(min,Math.min(max,n)):fallback}
    function hasNormalizationLoss(raw, normalized) {
      if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return false;
      const isObject = value => value && typeof value === 'object' && !Array.isArray(value);
      const arrays = ['goals','habits','projects','focusSessions'];
      for (const key of arrays) {
        if (raw[key] !== undefined && (!Array.isArray(raw[key]) || normalized[key].length < raw[key].length)) return true;
      }
      if (raw.tasks !== undefined) {
        if (!isObject(raw.tasks)) return true;
        const keptDays = normalized.tasks;
        for (const day of Object.keys(raw.tasks)) {
          if (safeDate(day) !== day || !Array.isArray(raw.tasks[day])) return true;
          if (!Object.prototype.hasOwnProperty.call(keptDays, day) || keptDays[day].length < raw.tasks[day].length) return true;
        }
      }
      if (raw.journals !== undefined) {
        if (!isObject(raw.journals)) return true;
        for (const [day, value] of Object.entries(raw.journals)) {
          if (safeDate(day) !== day || typeof value !== 'string' || !Object.prototype.hasOwnProperty.call(normalized.journals, day)) return true;
        }
        if (Object.keys(raw.journals).length > Object.keys(normalized.journals).length) return true;
      }
      if (raw.growthDismissed !== undefined &&
          (!Array.isArray(raw.growthDismissed) || normalized.growthDismissed.length < raw.growthDismissed.length)) return true;
      if (raw.history !== undefined && (!isObject(raw.history))) return true;
      const nested = [
        ['goals','milestones'],['goals','logs'],['habits','logs'],['projects','milestones']
      ];
      for (const [root, child] of nested) {
        if (!Array.isArray(raw[root])) continue;
        for (const item of raw[root]) {
          if (isObject(item) && item[child] !== undefined && !Array.isArray(item[child])) return true;
        }
        const sourceCount = raw[root].reduce((sum, item) => sum + (isObject(item) && Array.isArray(item[child]) ? item[child].length : 0), 0);
        const keptCount = Array.isArray(normalized[root]) ? normalized[root].reduce((sum, item) => sum + (isObject(item) && Array.isArray(item[child]) ? item[child].length : 0), 0) : 0;
        if (keptCount < sourceCount) return true;
      }
      return false;
    }
    function normalizeData(raw){
     const base=fresh();
     if(!raw||typeof raw!=='object'||Array.isArray(raw))return base;
     const x={...base,...raw};
     x.created=safeDate(raw.created,todayISO());
     x.growthDismissed=Array.isArray(raw.growthDismissed)?[...new Set(raw.growthDismissed.filter(v=>typeof v==='string'&&v.length<=80))].slice(-100):[];
     const taskSource=raw.tasks&&typeof raw.tasks==='object'&&!Array.isArray(raw.tasks)?raw.tasks:{};
     x.tasks=Object.create(null);
     for(const day of Object.keys(taskSource).filter(d=>/^\d{4}-\d{2}-\d{2}$/.test(d)).slice(-1500)){
      const items=taskSource[day];
      if(!Array.isArray(items))continue;
      x.tasks[day]=items.slice(0,100).filter(t=>t&&typeof t==='object'&&!Array.isArray(t)&&typeof t.title==='string').map(t=>({
       ...t,id:safeId(t.id),title:safeText(t.title,90).trim(),time:typeof t.time==='string'&&/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(t.time)?t.time:'',
       area:safeText(t.area,40,'شخصی'),importance:t.importance==='high'?'high':'normal',urgency:t.urgency==='high'?'high':'normal',
       done:!!t.done,remindedAt:safeNumber(t.remindedAt,0,0,Number.MAX_SAFE_INTEGER),created:safeNumber(t.created,Date.now(),0,Number.MAX_SAFE_INTEGER)
      })).filter(t=>t.title);
     }
     x.goals=Array.isArray(raw.goals)?raw.goals.slice(0,300).filter(g=>g&&typeof g==='object'&&!Array.isArray(g)&&typeof g.title==='string'&&Number.isFinite(Number(g.current))&&Number.isFinite(Number(g.target))).map(g=>({
      ...g,id:safeId(g.id),title:safeText(g.title,100).trim(),description:safeText(g.description,500),area:safeText(g.area,50,'شخصی'),
      priority:['high','normal','low'].includes(g.priority)?g.priority:'normal',status:g.status==='paused'?'paused':'active',
      current:safeNumber(g.current),target:safeNumber(g.target,1),unit:safeText(g.unit,30),date:safeDate(g.date),created:safeDate(g.created,todayISO()),
      milestones:Array.isArray(g.milestones)?g.milestones.slice(0,200).filter(m=>m&&typeof m==='object'&&!Array.isArray(m)&&typeof m.title==='string').map(m=>({...m,id:safeId(m.id),title:safeText(m.title,100).trim(),done:!!m.done})).filter(m=>m.title):[],
      logs:Array.isArray(g.logs)?g.logs.slice(-1000).filter(v=>v&&typeof v==='object'&&safeDate(v.date)&&Number.isFinite(Number(v.value))).map(v=>({...v,date:safeDate(v.date),value:safeNumber(v.value)})):[]
     })).filter(g=>g.title):[];
     x.habits=Array.isArray(raw.habits)?raw.habits.slice(0,300).filter(h=>h&&typeof h==='object'&&!Array.isArray(h)&&typeof h.title==='string').map(h=>({
      ...h,id:safeId(h.id),title:safeText(h.title,70).trim(),area:safeText(h.area,40,'شخصی'),
      weeklyTarget:safeNumber(h.weeklyTarget,5,1,7),
      logs:Array.isArray(h.logs)?[...new Set(h.logs.filter(d=>safeDate(d)))].sort().slice(-1500):[]
     })).filter(h=>h.title):[];
     const projectSource=Array.isArray(raw.projects)?raw.projects:[];
     x.projects=projectSource.slice(0,200).filter(p=>p&&typeof p==='object'&&!Array.isArray(p)&&typeof p.title==='string').map(p=>({
      ...p,id:safeId(p.id),title:safeText(p.title,80).trim(),description:safeText(p.description,300),deadline:safeDate(p.deadline),
      created:safeDate(p.created,todayISO()),
      milestones:Array.isArray(p.milestones)?p.milestones.slice(0,200).filter(m=>m&&typeof m==='object'&&!Array.isArray(m)&&typeof m.title==='string').map(m=>({...m,id:safeId(m.id),title:safeText(m.title,100).trim(),due:safeDate(m.due),done:!!m.done})).filter(m=>m.title):[]
     })).filter(p=>p.title);
     const journalSource=raw.journals&&typeof raw.journals==='object'&&!Array.isArray(raw.journals)?raw.journals:{};
     x.journals=Object.create(null);
     for(const day of Object.keys(journalSource).filter(d=>safeDate(d)).slice(-1000)){
      if(typeof journalSource[day]==='string')x.journals[day]=journalSource[day].slice(0,10000);
     }
     x.history=raw.history&&typeof raw.history==='object'&&!Array.isArray(raw.history)?{...raw.history}:Object.create(null);
     x.focusSessions=Array.isArray(raw.focusSessions)?raw.focusSessions.slice(-500).filter(v=>v&&typeof v==='object'&&!Array.isArray(v)&&Number.isFinite(Number(v.durationSeconds))&&Number(v.durationSeconds)>0&&Number.isFinite(Number(v.elapsedSeconds))).map(v=>({
      ...v,id:safeId(v.id),title:safeText(v.title,90,'جلسه تمرکز'),date:safeDate(v.date,todayISO()),
      durationSeconds:safeNumber(v.durationSeconds,1,1,7200),elapsedSeconds:safeNumber(v.elapsedSeconds,0,0,7200),
      completed:!!v.completed,endedAt:safeNumber(v.endedAt,Date.now(),0,Number.MAX_SAFE_INTEGER)
     })): [];
     x.focusActive=null;
     x.schemaVersion=7;
     const quarantineKey='__masirQuarantineV1';
     if(raw[quarantineKey]&&typeof raw[quarantineKey]==='object'&&!Array.isArray(raw[quarantineKey])){
      x[quarantineKey]=raw[quarantineKey];
     }else if(hasNormalizationLoss(raw,x)){
      // Preserve the complete pre-normalization payload. If it cannot fit in
      // localStorage, save() fails and the original active value remains intact.
      x[quarantineKey]={version:1,capturedAt:todayISO(),raw};
     }
     return x;
    }
    function createPersistence(config) {
      if (!config || !config.storage || typeof config.key !== 'string') {
        throw new TypeError('MasirStorage.createPersistence requires storage and key');
      }
      const normalize = typeof config.normalizeData === 'function' ? config.normalizeData : normalizeData;
      const makeFresh = typeof config.fresh === 'function' ? config.fresh : fresh;
      function recoverInterruptedRestore() {
        const rollbackKey = config.rollbackKey || 'masir_restore_rollback_v1';
        try {
          if (config.storage.getItem(resetIntentKey) !== null) {
            const resumedReset = resetData();
            if (!resumedReset.ok) return { ok: false, error: resumedReset.error || new Error('reset-still-pending') };
            return { ok: true, recovered: false, resetCompleted: true };
          }
        } catch (error) { return { ok: false, error }; }
        let stageRaw;
        try { stageRaw = config.storage.getItem(rollbackKey); }
        catch (error) { return { ok: false, error }; }
        if (stageRaw === null) return { ok: true, recovered: false };
        let stage;
        try { stage = JSON.parse(stageRaw); } catch (error) { return { ok: true, recovered: false }; }
        if (!stage || stage.format !== 'masir-restore-transaction-v1' ||
            !Object.prototype.hasOwnProperty.call(stage, 'previousRaw')) {
          return { ok: true, recovered: false };
        }
        try {
          const activeRaw = config.storage.getItem(config.key);
          const snapshotRaw = config.storage.getItem(snapshotKey);
          // Snapshot rotation is the commit marker. If it already contains the
          // previous active value, the restore completed and only cleanup remains.
          if (snapshotRaw !== stage.previousRaw) {
            if (stage.previousRaw === null) config.storage.removeItem(config.key);
            else config.storage.setItem(config.key, stage.previousRaw);
          }
          config.storage.removeItem(rollbackKey);
          return { ok: true, recovered: true };
        } catch (error) {
          return { ok: false, error };
        }
      }
      function load() {
        let raw = null;
        try {
          const recovery = recoverInterruptedRestore();
          if (!recovery.ok) throw recovery.error || new Error('restore-recovery-failed');
          raw = config.storage.getItem(config.key);
          if (raw === null) return { data: normalize({}), recoveryRequired: false, raw: null, error: null,
            interruptedRestoreRecovered: recovery.recovered };
          return { data: normalize(JSON.parse(raw)), recoveryRequired: false, raw: null, error: null,
            interruptedRestoreRecovered: recovery.recovered };
        } catch (error) {
          // A pending, explicitly confirmed reset or restore recovery can fail before
          // the active key is read. Preserve that value for export instead of returning
          // an empty recovery payload and hiding still-readable user data.
          if (raw === null) {
            try { raw = config.storage.getItem(config.key); } catch (readError) {}
          }
          return { data: makeFresh(), recoveryRequired: true, raw, error };
        }
      }
      const snapshotKey = config.snapshotKey || 'masir_pre_import_backup_v1';
      const resetIntentKey = config.resetIntentKey || 'masir_reset_intent_v1';
      function save(data, recoveryRequired) {
        if (recoveryRequired) return { ok: false, blocked: true, error: null };
        try {
          config.storage.setItem(config.key, JSON.stringify(data));
          return { ok: true, blocked: false, error: null };
        } catch (error) {
          return { ok: false, blocked: false, error };
        }
      }
      function parseImport(rawText) {
        try {
          const raw = JSON.parse(rawText);
          if (!raw || typeof raw !== 'object' || Array.isArray(raw) ||
              !raw.tasks || typeof raw.tasks !== 'object' || Array.isArray(raw.tasks) ||
              !Array.isArray(raw.goals)) return { ok: false, data: null, error: new Error('invalid-backup') };
          return { ok: true, data: normalize(raw), error: null };
        } catch (error) { return { ok: false, data: null, error }; }
      }
      function importJSON(rawText, currentData) {
        const parsed = parseImport(rawText);
        if (!parsed.ok) return { ok: false, data: null, error: parsed.error, stage: 'validation' };
        let previousRaw;
        try { previousRaw = config.storage.getItem(config.key); }
        catch (error) { return { ok: false, data: null, error, stage: 'read-current' }; }
        const snapshot = previousRaw === null ? JSON.stringify(currentData ?? makeFresh()) : previousRaw;
        try { config.storage.setItem(snapshotKey, snapshot); }
        catch (error) { return { ok: false, data: null, error, stage: 'snapshot' }; }
        try {
          config.storage.setItem(config.key, JSON.stringify(parsed.data));
          return { ok: true, data: parsed.data, error: null, stage: 'committed', rollbackFailed: false };
        } catch (error) {
          try {
            if (previousRaw === null) {
              if (typeof config.storage.removeItem !== 'function') throw new Error('removeItem-unavailable');
              config.storage.removeItem(config.key);
            } else config.storage.setItem(config.key, previousRaw);
            return { ok: false, data: null, error, stage: 'write', rollbackFailed: false };
          } catch (rollbackError) {
            return { ok: false, data: null, error, rollbackError, stage: 'rollback', rollbackFailed: true };
          }
        }
      }
      function getSnapshot() {
        try { return { ok: true, raw: config.storage.getItem(snapshotKey), error: null }; }
        catch (error) { return { ok: false, raw: null, error }; }
      }
      function restoreSnapshot(currentData) {
        const snapshotResult = getSnapshot();
        if (!snapshotResult.ok) return { ok: false, stage: 'read-snapshot', error: snapshotResult.error };
        if (snapshotResult.raw === null) return { ok: false, stage: 'missing-snapshot', error: null };
        const parsed = parseImport(snapshotResult.raw);
        if (!parsed.ok) return { ok: false, stage: 'invalid-snapshot', error: parsed.error };
        let previousRaw;
        try { previousRaw = config.storage.getItem(config.key); }
        catch (error) { return { ok: false, stage: 'read-current', error }; }
        const rollbackKey = config.rollbackKey || 'masir_restore_rollback_v1';
        const rollbackValue = JSON.stringify({ format: 'masir-restore-transaction-v1', previousRaw });
        try { config.storage.setItem(rollbackKey, rollbackValue); }
        catch (error) { return { ok: false, stage: 'prepare-rollback', error }; }
        try { config.storage.setItem(config.key, JSON.stringify(parsed.data)); }
        catch (error) {
          try {
            if (previousRaw === null) config.storage.removeItem(config.key);
            else config.storage.setItem(config.key, previousRaw);
            return { ok: false, stage: 'write-restored', error, rollbackFailed: false };
          } catch (rollbackError) {
            return { ok: false, stage: 'rollback-current', error, rollbackError, rollbackFailed: true };
          }
        }
        try {
          if (previousRaw === null) config.storage.removeItem(snapshotKey);
          else config.storage.setItem(snapshotKey, previousRaw);
        } catch (error) {
          try {
            if (previousRaw === null) config.storage.removeItem(config.key);
            else config.storage.setItem(config.key, previousRaw);
            return { ok: false, stage: 'rotate-snapshot', error, rollbackFailed: false };
          } catch (rollbackError) {
            return { ok: false, stage: 'rollback-rotation', error, rollbackError, rollbackFailed: true };
          }
        }
        try { config.storage.removeItem(rollbackKey); } catch (cleanupError) {}
        return { ok: true, data: parsed.data, stage: 'restored', rollbackFailed: false };
      }
      function resetData() {
        const rollbackKey = config.rollbackKey || 'masir_restore_rollback_v1';
        try {
          config.storage.setItem(resetIntentKey, 'masir-reset-v1');
          if (config.storage.getItem(resetIntentKey) !== 'masir-reset-v1') throw new Error('reset-intent-verification-failed');
        } catch (error) {
          return { ok: false, stage: 'prepare-reset', key: resetIntentKey, error };
        }
        for (const key of [rollbackKey, snapshotKey, config.key]) {
          try {
            if (typeof config.storage.removeItem !== 'function') throw new Error('removeItem-unavailable');
            config.storage.removeItem(key);
            if (config.storage.getItem(key) !== null) throw new Error('remove-verification-failed:' + key);
          } catch (error) {
            return { ok: false, stage: 'remove', key, error };
          }
        }
        try {
          config.storage.removeItem(resetIntentKey);
          if (config.storage.getItem(resetIntentKey) !== null) throw new Error('reset-intent-cleanup-verification-failed');
        } catch (error) {
          return { ok: false, stage: 'finish-reset', key: resetIntentKey, error };
        }
        return { ok: true, stage: 'reset' };
      }
      function getRecoveryPayload(recoveryRequired, raw) {
        return recoveryRequired && typeof raw === 'string' ? raw : null;
      }
      return Object.freeze({ load, save, parseImport, importJSON, getSnapshot, restoreSnapshot, resetData, getRecoveryPayload });
    }

    return Object.freeze({ fresh, safeText, safeId, safeDate, safeNumber, normalizeData, createPersistence });
  }
  global.MasirStorage = Object.freeze({ create });
})(window);
