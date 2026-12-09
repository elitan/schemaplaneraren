import { useCallback, useEffect, useRef, useState } from 'react';
import {
  analyze,
  buildModel,
  codeOf,
  computeAll,
  defaults,
  extract,
  normalize,
  solveUnit,
  warmStart,
} from '@/engine/index.js';
import { buildSchedulePdfBytes } from '@/export/pdf.js';
import { buildXlsxBytes } from '@/export/xlsx.js';
import {
  LS_KEY,
  OLD_KEYS,
  buildCSV,
  buildPdfSpec,
  buildWorkbookSheets,
  clone,
  fileSafe,
  gFull,
  newPerson,
  orgTitle,
  personOrder,
  saveFile,
  tint,
  unitGroups,
  unitStaffCount,
  type AnyObj,
} from '@/lib/schedule';
import { SolverPool } from '@/lib/solver-client';

export type TabId = 'schema' | 'regler' | 'welcome';
export type SchemaMode = 'vecka' | 'period' | 'rattvisa';
export type WelcomeMode = '' | 'start' | 'guide';

export type SheetState =
  | null
  | { kind: 'person'; id: string }
  | { kind: 'day'; d: number; g: number; lastG: number }
  | { kind: 'pdf' };

export interface PopState {
  p: number;
  d: number;
  rect: { left: number; top: number; bottom: number; right: number };
}

export interface ToastState {
  text: string;
  withUndo: boolean;
}

const yieldNow = () =>
  document.hidden
    ? new Promise<void>((r) => {
        const c = new MessageChannel();
        c.port1.onmessage = () => r();
        c.port2.postMessage(0);
      })
    : new Promise<void>((r) => setTimeout(r, 0));

function loadInitial(): { state: AnyObj; welcome: WelcomeMode } {
  let o: AnyObj | null = null;
  for (const k of [LS_KEY, ...OLD_KEYS]) {
    try {
      const t = localStorage.getItem(k);
      if (t) {
        o = JSON.parse(t);
        break;
      }
    } catch {
      o = null;
    }
  }
  if (!o) return { state: defaults(), welcome: 'start' };
  return { state: normalize(o), welcome: '' };
}

function computeModelAndAnalysis(S: AnyObj) {
  const M = buildModel(S);
  if (S.schedule && Object.keys(S.schedule).length) {
    warmStart(S.schedule);
  }
  computeAll();
  const A = analyze();
  return { M, A };
}

export function useScheduleApp() {
  const initRef = useRef<{
    S: AnyObj;
    M: AnyObj;
    A: AnyObj;
    welcome: WelcomeMode;
  } | null>(null);

  if (!initRef.current) {
    const loaded = loadInitial();
    const { M, A } = computeModelAndAnalysis(loaded.state);
    if (loaded.state.schedule && Object.keys(loaded.state.schedule).length) {
      loaded.state.schedule = extract();
    }
    initRef.current = { S: loaded.state, M, A, welcome: loaded.welcome };
  }

  const [S, setS] = useState<AnyObj>(initRef.current.S);
  const [M, setM] = useState<AnyObj>(initRef.current.M);
  const [A, setA] = useState<AnyObj>(initRef.current.A);
  const [welcome, setWelcome] = useState<WelcomeMode>(initRef.current.welcome);
  const [tab, setTabState] = useState<TabId>(initRef.current.welcome ? 'welcome' : 'schema');
  const [mode, setMode] = useState<SchemaMode>('vecka');
  const [week, setWeek] = useState(0);
  const [busy, setBusy] = useState(false);
  const [busyKind, setBusyKind] = useState<'fresh' | 'adjust' | ''>('');
  const [busyThreads, setBusyThreads] = useState(1);
  const [busyDoneCount, setBusyDoneCount] = useState(0);
  const [stopRequested, setStopRequested] = useState(false);
  const [progress, setProgress] = useState(0);
  const [moved, setMoved] = useState<Set<number>>(() => new Set());
  const [histLen, setHistLen] = useState(0);
  const [sheet, setSheet] = useState<SheetState>(null);
  const [pop, setPop] = useState<PopState | null>(null);
  const [toastState, setToastState] = useState<ToastState | null>(null);
  const [printUnit, setPrintUnit] = useState(0);
  const [printGroup, setPrintGroup] = useState(-1);
  const [printScope, setPrintScope] = useState<'all' | 'week'>('all');
  const [excelBusy, setExcelBusy] = useState(false);

  const sRef = useRef(S);
  sRef.current = S;
  const mRef = useRef(M);
  mRef.current = M;
  const aRef = useRef(A);
  aRef.current = A;
  const busyRef = useRef(busy);
  busyRef.current = busy;
  const histRef = useRef<string[]>([]);
  const runIdRef = useRef(0);
  const poolRef = useRef(new SolverPool());
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const toast = useCallback((text: string, withUndo = false) => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToastState({ text, withUndo: withUndo && histRef.current.length > 0 });
    toastTimerRef.current = setTimeout(() => setToastState(null), 5500);
  }, []);

  const dismissToast = useCallback(() => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToastState(null);
  }, []);

  const store = useCallback(
    (state: AnyObj) => {
      try {
        localStorage.setItem(LS_KEY, JSON.stringify(state));
      } catch {
        toast('Webbläsaren kunde inte spara. Spara en säkerhetskopia till fil under Inställningar.');
      }
    },
    [toast],
  );

  const persist = useCallback(
    (state: AnyObj) => {
      state.savedAt = new Date().toISOString();
      store(state);
    },
    [store],
  );

  const snapshot = useCallback(() => {
    const cur = sRef.current;
    histRef.current.push(
      JSON.stringify({
        locks: cur.locks,
        schedule: cur.schedule,
        staff: cur.staff,
        settings: cur.settings,
        stale: cur.stale,
        example: cur.example,
      }),
    );
    if (histRef.current.length > 30) histRef.current.shift();
    setHistLen(histRef.current.length);
  }, []);

  const commitState = useCallback((nextS: AnyObj, extractSchedule = true) => {
    const nextM = buildModel(nextS);
    if (nextS.schedule && Object.keys(nextS.schedule).length) {
      warmStart(nextS.schedule);
    }
    computeAll();
    if (extractSchedule && nextS.schedule && Object.keys(nextS.schedule).length) {
      nextS.schedule = extract();
    }
    const nextA = analyze();
    sRef.current = nextS;
    mRef.current = nextM;
    aRef.current = nextA;
    setS({ ...nextS });
    setM(nextM);
    setA(nextA);
    setWeek((w) => Math.max(0, Math.min(w, nextM.WK - 1)));
    return { nextM, nextA };
  }, []);

  // Apply profile accent and title whenever settings change
  useEffect(() => {
    const st = S.settings;
    const rs = document.documentElement.style;
    rs.setProperty('--accent', st.accent);
    rs.setProperty('--accent-tint', tint(st.accent, 0.12));
    document.title = st.orgName ? `${st.orgName} · Schemaplaneraren` : 'Schemaplaneraren';
  }, [S.settings.accent, S.settings.orgName]);

  const stopSolve = useCallback(() => {
    if (!busyRef.current || poolRef.current.stopReq) return;
    setStopRequested(true);
    poolRef.current.requestStop();
  }, []);

  const solveFresh = useCallback(
    async (record: boolean, overrideState?: AnyObj) => {
      if (busyRef.current) return;
      if (record) snapshot();
      const id = ++runIdRef.current;
      const curS = clone(overrideState || sRef.current);
      const hw = (typeof navigator !== 'undefined' && navigator.hardwareConcurrency) || 2;
      const maxW = Math.min(8, Math.max(1, hw));
      const nextM = buildModel(curS);
      mRef.current = nextM;
      setM(nextM);
      const unitIdxs = nextM.U.map((_: AnyObj, ui: number) => ui).filter((ui: number) =>
        nextM.staff.some((_: AnyObj, p: number) => nextM.unit[p] === ui),
      );
      const baseSeed = (Math.random() * 1e9) | 0;
      const deep = !!record;
      const iters = deep
        ? Math.max(1200000, curS.settings.iterations || 1000000)
        : curS.settings.iterations || 1000000;
      const budgetMs = deep ? 12000 : 3500;
      const maxTracksPerUnit = deep ? 32 : 8;
      const pool = poolRef.current;
      pool.stopReq = false;
      const useW = pool.canUseWorkers() && unitIdxs.length > 0;

      busyRef.current = true;
      setBusy(true);
      setBusyKind('fresh');
      setBusyThreads(useW ? Math.min(maxW, unitIdxs.length * maxTracksPerUnit) : 1);
      setBusyDoneCount(0);
      setStopRequested(false);
      setProgress(0);

      try {
        const merged: Record<string, Record<string, string>> = {};
        let bestMap = null;
        if (useW) {
          try {
            bestMap = await pool.runUnitBudget(unitIdxs, {
              S: curS,
              iters,
              baseSeed,
              maxWorkers: maxW,
              budgetMs,
              maxTracksPerUnit,
              isStale: () => id !== runIdRef.current,
              onProgress: (f) => setProgress(f),
              onDoneCount: (cnt) => setBusyDoneCount(cnt),
            });
          } catch {
            if (id !== runIdRef.current) return;
            bestMap = null;
          }
          if (id !== runIdRef.current) return;
        }
        if (bestMap) {
          bestMap.forEach((r) => Object.assign(merged, r.rows));
        } else {
          for (let ji = 0; ji < unitIdxs.length && !pool.stopReq; ji++) {
            const ui = unitIdxs[ji];
            const r = solveUnit(curS, ui, {
              kind: 'fresh',
              iters,
              seed: (baseSeed + ui * 131) >>> 0,
              shouldStop: () => pool.stopReq,
              onProgress: (f: number) => setProgress((ji + f) / unitIdxs.length),
            });
            Object.assign(merged, r.rows);
            await yieldNow();
            if (id !== runIdRef.current) return;
          }
        }
        curS.schedule = merged;
        curS.stale = false;
        commitState(curS, true);
        setMoved(new Set());
        if (record || !curS.example) persist(curS);
        else store(curS);
      } catch (e) {
        console.error(e);
        toast('Något gick fel när schemat lades. Försök igen.');
      } finally {
        if (id === runIdRef.current) {
          pool.kill();
          busyRef.current = false;
          setBusy(false);
          setBusyKind('');
          setStopRequested(false);
        }
      }
      if (id === runIdRef.current && record) toast('Schemat är omlagt', true);
    },
    [commitState, persist, snapshot, store, toast],
  );

  // Trigger initial solve if loaded with staff but no schedule
  const didInitSolveRef = useRef(false);
  useEffect(() => {
    if (didInitSolveRef.current) return;
    didInitSolveRef.current = true;
    if (!welcome && (!S.schedule || !Object.keys(S.schedule).length) && S.staff.length) {
      void solveFresh(false);
    }
  }, [S.schedule, S.staff.length, solveFresh, welcome]);

  const adjust = useCallback(
    async (
      nextSInput: AnyObj,
      prev: AnyObj | null,
      skipKeys: number[] | null,
      msg: string,
      targetUnits: number[] | null,
    ) => {
      if (busyRef.current) return;
      if (!prev || !Object.keys(prev).length) {
        await solveFresh(false, nextSInput);
        return;
      }
      const id = ++runIdRef.current;
      const hw = (typeof navigator !== 'undefined' && navigator.hardwareConcurrency) || 2;
      const maxW = Math.min(2, Math.max(1, hw));
      const curS: AnyObj = normalize(clone(nextSInput));
      const nextM = buildModel(curS);
      mRef.current = nextM;
      setM(nextM);
      const allUnits = nextM.U.map((_: AnyObj, ui: number) => ui).filter((ui: number) =>
        nextM.staff.some((_: AnyObj, p: number) => nextM.unit[p] === ui),
      );
      const units =
        targetUnits && targetUnits.length
          ? allUnits.filter((ui: number) => targetUnits.includes(ui))
          : allUnits;
      const baseSeed = (Math.random() * 1e9) | 0;
      const iters = 90000;
      const jobs: Array<{
        kind: 'adjust';
        S: AnyObj;
        prev: AnyObj;
        ui: number;
        iters: number;
        seed: number;
      }> = [];
      units.forEach((ui: number) => {
        for (let k = 0; k < maxW; k++) {
          jobs.push({
            kind: 'adjust',
            S: curS,
            prev,
            ui,
            iters,
            seed: (baseSeed + ui * 131 + k * 7919) >>> 0,
          });
        }
      });
      const pool = poolRef.current;
      pool.stopReq = false;
      const useW = pool.canUseWorkers() && jobs.length > 0;

      busyRef.current = true;
      setBusy(true);
      setBusyKind('adjust');
      setBusyThreads(useW ? Math.min(maxW, jobs.length) : 1);
      setProgress(0);

      let movedCount = 0;
      try {
        const merged: Record<string, Record<string, string>> = {};
        const touchedSet = new Set(units);
        nextM.staff.forEach((x: AnyObj, p: number) => {
          if (!touchedSet.has(nextM.unit[p]) && prev && prev[x.id]) {
            merged[x.id] = clone(prev[x.id]);
          }
        });
        let bestMap = null;
        if (useW) {
          try {
            bestMap = await pool.runUnitJobs(
              jobs,
              maxW,
              () => id !== runIdRef.current,
              (f) => setProgress(f),
            );
          } catch {
            if (id !== runIdRef.current) return;
            bestMap = null;
          }
          if (id !== runIdRef.current) return;
        }
        if (bestMap) {
          bestMap.forEach((r) => Object.assign(merged, r.rows));
        } else {
          for (let ji = 0; ji < units.length; ji++) {
            const ui = units[ji];
            const r = solveUnit(curS, ui, {
              kind: 'adjust',
              prev,
              iters,
              seed: (baseSeed + ui * 131) >>> 0,
              onProgress: (f: number) => setProgress((ji + f) / units.length),
            });
            Object.assign(merged, r.rows);
            await yieldNow();
            if (id !== runIdRef.current) return;
          }
        }
        curS.schedule = merged;
        const { nextM: finalM } = commitState(curS, true);
        const nextMoved = new Set<number>();
        finalM.staff.forEach((x: AnyObj, p: number) => {
          for (let d = 0; d < finalM.N; d++) {
            const a = (prev[x.id] || {})[d] || '';
            const b = (curS.schedule[x.id] || {})[d] || '';
            if (a !== b) nextMoved.add(p * finalM.N + d);
          }
        });
        if (skipKeys) skipKeys.forEach((k) => nextMoved.delete(k));
        movedCount = nextMoved.size;
        setMoved(nextMoved);
        persist(curS);
      } catch (e) {
        console.error(e);
        toast('Något gick fel. Ändringen är sparad, men schemat kunde inte anpassas.');
      } finally {
        if (id === runIdRef.current) {
          pool.kill();
          busyRef.current = false;
          setBusy(false);
          setBusyKind('');
        }
      }
      if (id === runIdRef.current) {
        toast(
          msg +
            (movedCount
              ? ` · ${movedCount} ${movedCount === 1 ? 'annan ruta' : 'andra rutor'} justerades`
              : ''),
          true,
        );
      }
    },
    [commitState, persist, solveFresh, toast],
  );

  const edit = useCallback(
    (fn: (draft: AnyObj) => boolean | void, opts?: { stale?: boolean }) => {
      if (busyRef.current) return false;
      snapshot();
      const draft = clone(sRef.current);
      const r = fn(draft);
      if (r === false) {
        histRef.current.pop();
        setHistLen(histRef.current.length);
        return false;
      }
      draft.example = false;
      const norm = normalize(draft);
      if (!opts || opts.stale !== false) norm.stale = true;
      persist(norm);
      commitState(norm, true);
      return true;
    },
    [commitState, persist, snapshot],
  );

  const undo = useCallback(() => {
    if (busyRef.current || !histRef.current.length) return;
    const prev = JSON.parse(histRef.current.pop()!);
    setHistLen(histRef.current.length);
    const nextS = normalize(Object.assign(clone(sRef.current), prev));
    setMoved(new Set());
    setPop(null);
    persist(nextS);
    commitState(nextS, true);
    toast('Ångrat');
  }, [commitState, persist, toast]);

  const updateSchedule = useCallback(() => {
    if (busyRef.current) return;
    snapshot();
    const draft = clone(sRef.current);
    const prev = clone(draft.schedule);
    draft.stale = false;
    void adjust(draft, prev, null, 'Schemat är uppdaterat', null);
  }, [adjust, snapshot]);

  const loadState = useCallback(
    (ns: AnyObj, msg?: string) => {
      runIdRef.current++;
      poolRef.current.kill();
      busyRef.current = false;
      setBusy(false);
      setBusyKind('');
      histRef.current = [];
      setHistLen(0);
      setMoved(new Set());
      setPop(null);
      setSheet(null);
      setWelcome('');
      setTabState('schema');
      setWeek(0);
      const nextS = clone(ns);
      if (!nextS.example) persist(nextS);
      else {
        nextS.savedAt = null;
        store(nextS);
      }
      if (nextS.schedule && Object.keys(nextS.schedule).length) {
        commitState(nextS, true);
      } else {
        commitState(nextS, false);
        if (nextS.staff.length) void solveFresh(false, nextS);
      }
      if (msg) toast(msg);
    },
    [commitState, persist, solveFresh, store, toast],
  );

  const resetAll = useCallback(() => {
    runIdRef.current++;
    poolRef.current.kill();
    busyRef.current = false;
    setBusy(false);
    setBusyKind('');
    try {
      [LS_KEY, ...OLD_KEYS].forEach((k) => localStorage.removeItem(k));
    } catch {
      // ignore
    }
    const nextS = defaults();
    histRef.current = [];
    setHistLen(0);
    setMoved(new Set());
    setPop(null);
    setSheet(null);
    setWelcome('start');
    setTabState('welcome');
    commitState(nextS, false);
    window.scrollTo({ top: 0 });
  }, [commitState]);

  const setTab = useCallback((t: TabId) => {
    setTabState(t);
    setPop(null);
    window.scrollTo({ top: 0 });
  }, []);

  const openPerson = useCallback((p: number) => {
    const x = mRef.current.staff[p];
    if (!x) return;
    setPop(null);
    setSheet({ kind: 'person', id: x.id });
  }, []);

  const openDay = useCallback((d: number, g: number) => {
    setPop(null);
    setSheet((prev) => {
      const prevG = prev && prev.kind === 'day' ? prev.lastG : 0;
      return { kind: 'day', d, g, lastG: g >= 0 ? g : prevG };
    });
  }, []);

  const stepPerson = useCallback(
    (step: number) => {
      setSheet((cur) => {
        if (!cur || cur.kind !== 'person') return cur;
        const L = personOrder(mRef.current);
        const i = L.indexOf(mRef.current.staff.findIndex((x: AnyObj) => x.id === cur.id));
        const q = i < 0 ? undefined : L[i + step];
        if (q === undefined) return cur;
        return { kind: 'person', id: mRef.current.staff[q].id };
      });
    },
    [],
  );

  const stepDay = useCallback((step: number) => {
    setSheet((cur) => {
      if (!cur || cur.kind !== 'day') return cur;
      const nd = cur.d + step;
      if (nd < 0 || nd >= mRef.current.N) return cur;
      const nextW = mRef.current.days[nd].w;
      setWeek(nextW);
      return { ...cur, d: nd };
    });
  }, []);

  const openPdf = useCallback(() => {
    if (busyRef.current || !mRef.current || !mRef.current.P) {
      toast('Lägg in personal och skapa ett schema först.');
      return;
    }
    const curM = mRef.current;
    setPrintUnit((pu) => {
      const validU =
        pu >= 0 && pu < curM.U.length
          ? pu
          : Math.max(
              0,
              curM.U.findIndex((_: AnyObj, ui: number) => unitStaffCount(curM, ui) > 0),
            );
      setPrintGroup((pg) =>
        pg >= 0 && unitGroups(curM, validU).some((x) => x.g === pg) ? pg : -1,
      );
      return validU;
    });
    setPop(null);
    setSheet({ kind: 'pdf' });
  }, [toast]);

  const applyPopAction = useCallback(
    (act: 'set' | 'bg' | 'off' | 'unlock', payload?: { st?: number; en?: number; g?: number }) => {
      if (!pop || busyRef.current) return;
      const { p, d } = pop;
      const curM = mRef.current;
      const x = curM.staff[p];
      const key = String(d);
      const keys = [p * curM.N + d];
      const g0 = curM.grp[p * curM.N + d];
      const curG = g0 >= 0 ? g0 : curM.home[p];
      const affected = new Set<number>([curM.unit[p]]);
      if (g0 >= 0) affected.add(curM.G[g0].unit);
      if (act === 'bg' && payload?.g !== undefined) affected.add(curM.G[payload.g].unit);

      setPop(null);
      snapshot();
      const draft = clone(sRef.current);
      const prev = clone(draft.schedule);
      draft.locks[x.id] = draft.locks[x.id] || {};
      draft.schedule = draft.schedule || {};
      draft.schedule[x.id] = draft.schedule[x.id] || {};
      const L = draft.locks[x.id];
      const R = draft.schedule[x.id];
      let skip: number[] | null = keys;

      if (act === 'set' && payload?.st !== undefined && payload?.en !== undefined) {
        const c = codeOf(payload.st, payload.en) + '@' + curM.G[curG].id;
        L[key] = c;
        R[key] = c;
      } else if (act === 'bg' && payload?.g !== undefined) {
        const cur = curM.row[p][d];
        if (cur < 0) return;
        const c = curM.sh.V[cur].code + '@' + curM.G[payload.g].id;
        L[key] = c;
        R[key] = c;
      } else if (act === 'off') {
        L[key] = '-';
        delete R[key];
      } else if (act === 'unlock') {
        delete L[key];
        skip = null;
      }
      draft.example = false;
      const msg =
        act === 'unlock'
          ? 'Systemet väljer igen'
          : act === 'bg' && payload?.g !== undefined
            ? `${x.name} är i ${gFull(curM, payload.g)} den dagen`
            : 'Ändringen är sparad';
      void adjust(draft, prev, skip, msg, [...affected]);
    },
    [adjust, pop, snapshot],
  );

  const addPerson = useCallback(
    (gid: string) => {
      const x = newPerson(sRef.current, gid, 'Ny person', 100);
      if (!edit((draft) => {
        draft.staff.push(x);
      })) {
        return;
      }
      setSheet({ kind: 'person', id: x.id });
    },
    [edit],
  );

  const renamePerson = useCallback(
    (id: string, name: string) => {
      const draft = clone(sRef.current);
      const x = draft.staff.find((s: AnyObj) => s.id === id);
      if (!x || x.name === name) return;
      snapshot();
      x.name = name;
      draft.example = false;
      persist(draft);
      commitState(draft, true);
    },
    [commitState, persist, snapshot],
  );

  const deletePerson = useCallback(
    (id: string) => {
      const x = sRef.current.staff.find((y: AnyObj) => y.id === id);
      setSheet(null);
      edit((draft) => {
        draft.staff = draft.staff.filter((y: AnyObj) => y.id !== id);
        delete draft.locks[id];
        if (draft.schedule) delete draft.schedule[id];
      });
      toast(`${x ? x.name : 'Personen'} är borttagen`, true);
    },
    [edit, toast],
  );

  const saveBackup = useCallback(() => {
    const o = fileSafe(orgTitle(sRef.current));
    const fn = `${o} säkerhetskopia ${new Date().toISOString().slice(0, 10)}.json`;
    saveFile(
      fn,
      new Blob(
        [JSON.stringify({ app: 'schemaplaneraren', savedAt: new Date().toISOString(), state: sRef.current })],
        { type: 'application/json' },
      ),
    );
    toast('Säkerhetskopian laddas ner. Spara den på ett säkert ställe.');
  }, [toast]);

  const openBackup = useCallback(() => {
    const inp = document.createElement('input');
    inp.type = 'file';
    inp.accept = '.json,application/json';
    inp.onchange = async () => {
      const f = inp.files && inp.files[0];
      if (!f) return;
      try {
        const o = JSON.parse(await f.text());
        const st = o && o.state ? o.state : o;
        if (!st || typeof st !== 'object' || !st.settings || !Array.isArray(st.staff)) {
          throw new Error('format');
        }
        loadState(normalize(st), 'Säkerhetskopian är öppnad');
      } catch {
        toast('Filen kunde inte läsas. Välj en säkerhetskopia från Schemaplaneraren.');
      }
    };
    inp.click();
  }, [loadState, toast]);

  const exportExcel = useCallback(async () => {
    if (busyRef.current || !mRef.current || !mRef.current.P) {
      toast('Lägg in personal och skapa ett schema först.');
      return;
    }
    setExcelBusy(true);
    try {
      const fn = `${fileSafe(orgTitle(sRef.current))} grundschema ${mRef.current.WK} veckor`;
      try {
        const out = await buildXlsxBytes(buildWorkbookSheets(sRef.current, mRef.current, aRef.current));
        saveFile(
          fn + '.xlsx',
          new Blob([out], {
            type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          }),
        );
      } catch {
        saveFile(
          fn + '.csv',
          new Blob(['\ufeff' + buildCSV(mRef.current, aRef.current)], {
            type: 'text/csv;charset=utf-8',
          }),
        );
      }
      toast('Filen laddas ner. Öppna den i Excel för att skriva ut.');
    } catch (e) {
      console.error(e);
      toast('Filen kunde inte skapas. Försök igen.');
    } finally {
      setExcelBusy(false);
    }
  }, [toast]);

  const downloadPdf = useCallback(
    (ui: number, scope: 'all' | 'week', gi: number) => {
      if (busyRef.current || !mRef.current || !mRef.current.P) return;
      const spec = buildPdfSpec(sRef.current, mRef.current, aRef.current, ui, scope, gi, week);
      if (!spec) return;
      try {
        const bytes = buildSchedulePdfBytes(spec);
        const wkSuffix = scope === 'week' ? ` vecka ${week + 1}` : ` ${mRef.current.WK} veckor`;
        const fn = `${fileSafe(orgTitle(sRef.current))} – ${fileSafe(spec.unitName)} – grundschema${wkSuffix}.pdf`;
        saveFile(fn, new Blob([bytes], { type: 'application/pdf' }));
        toast('PDF-filen laddas ner.');
      } catch (e) {
        console.error(e);
        toast('PDF-filen kunde inte skapas. Försök igen.');
      }
    },
    [toast, week],
  );

  // Global keyboard shortcuts (Escape, ArrowUp/Down in PersonSheet, ArrowLeft/Right in DaySheet, Cmd/Ctrl+Z)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (document.activeElement?.tagName || '').toUpperCase();
      const inField = tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA';
      if (e.key === 'Escape') {
        if (pop) setPop(null);
        else if (sheet) setSheet(null);
        return;
      }
      if (
        (e.key === 'ArrowUp' || e.key === 'ArrowDown') &&
        !e.metaKey &&
        !e.ctrlKey &&
        !e.altKey &&
        !e.shiftKey &&
        sheet?.kind === 'person' &&
        !pop &&
        !inField
      ) {
        e.preventDefault();
        stepPerson(e.key === 'ArrowUp' ? -1 : 1);
      }
      if (
        (e.key === 'ArrowLeft' || e.key === 'ArrowRight') &&
        !e.metaKey &&
        !e.ctrlKey &&
        !e.altKey &&
        !e.shiftKey &&
        sheet?.kind === 'day' &&
        !pop &&
        !inField
      ) {
        e.preventDefault();
        stepDay(e.key === 'ArrowLeft' ? -1 : 1);
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' && !inField) {
        e.preventDefault();
        undo();
      }
    };
    const onResize = () => setPop(null);
    window.addEventListener('keydown', onKey);
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', onResize);
    };
  }, [pop, sheet, stepDay, stepPerson, undo]);

  return {
    S,
    M,
    A,
    welcome,
    setWelcome,
    tab,
    setTab,
    mode,
    setMode,
    week,
    setWeek,
    busy,
    busyKind,
    busyThreads,
    busyDoneCount,
    stopRequested,
    progress,
    moved,
    canUndo: histLen > 0 && !busy,
    sheet,
    setSheet,
    pop,
    setPop,
    toastState,
    toast,
    dismissToast,
    printUnit,
    setPrintUnit,
    printGroup,
    setPrintGroup,
    printScope,
    setPrintScope,
    excelBusy,
    stopSolve,
    solveFresh,
    edit,
    undo,
    updateSchedule,
    loadState,
    resetAll,
    openPerson,
    openDay,
    stepPerson,
    stepDay,
    openPdf,
    applyPopAction,
    addPerson,
    renamePerson,
    deletePerson,
    saveBackup,
    openBackup,
    exportExcel,
    downloadPdf,
  };
}
