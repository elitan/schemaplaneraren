import {
  DOW,
  DOWL,
  KINDS,
  LATE,
  QUICK_REST,
  SUB_MIN,
  WG,
  fmtDur,
  fmtH,
  fmtHM,
  fmtShort,
  hm,
  num,
  parseCode,
  wgIndex,
} from '@/engine/index.js';

export const LS_KEY = 'schemaplaneraren-v8';
export const OLD_KEYS = ['schemaplaneraren-v7'];
export const DOWS = ['Mån', 'Tis', 'Ons', 'Tor', 'Fre', 'Lör', 'Sön'];
export const LETTERS = ['M', 'T', 'O', 'T', 'F', 'L', 'S'];
export const PCTS = [100, 95, 90, 85, 80, 75, 70, 65, 60, 55, 50, 45, 40, 35, 30, 25, 20];

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyObj = Record<string, any>;

export function clone<T>(o: T): T {
  return o == null ? o : JSON.parse(JSON.stringify(o));
}

export function initials(n: string): string {
  return (
    String(n)
      .split(/\s+/)
      .filter(Boolean)
      .map((x) => x[0])
      .join('')
      .slice(0, 2)
      .toUpperCase() || '?'
  );
}

export function tint(hex: string, a: number): string {
  const n = Number.parseInt(hex.slice(1), 16);
  const mix = (c: number) => Math.round(c * a + 255 * (1 - a));
  return `rgb(${mix((n >> 16) & 255)},${mix((n >> 8) & 255)},${mix(n & 255)})`;
}

export function pct(x: number): string {
  return `${Math.round(x * 100)} %`;
}

export function newId(): string {
  return 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

export function nextId(prefix: string, list: string[]): string {
  let i = 1;
  while (list.includes(prefix + i)) i++;
  return prefix + i;
}

export function fileSafe(t: string): string {
  return t.replace(/[\\/:*?"<>|]+/g, '').trim() || 'Schemaplaneraren';
}

export function orgTitle(S: AnyObj): string {
  return S.settings.orgName || 'Schemaplaneraren';
}

export function dLong(dy: AnyObj): string {
  return `${DOWL[dy.dow]}, vecka ${dy.w + 1}`;
}

export function dShort(dy: AnyObj): string {
  return `${DOW[dy.dow]} v${dy.w + 1}`;
}

export function rangeOf(M: AnyObj, v: number): string {
  const x = M.sh.V[v];
  return `${fmtShort(x.st)}–${fmtShort(x.en)}`;
}

export function kindClass(M: AnyObj, v: number): string {
  return 'k' + M.sh.kind[v];
}

export function typeName(M: AnyObj, v: number): string {
  return KINDS[M.sh.kind[v]].name;
}

export function timelinePct(S: AnyObj, M: AnyObj, v: number): { left: number; width: number } {
  const st = S.settings;
  const d0 = hm(st.day.start);
  const d1 = hm(st.day.end);
  const x = M.sh.V[v];
  const f = (t: number) => Math.max(0, Math.min(100, ((t - d0) / (d1 - d0)) * 100));
  return { left: f(x.st), width: Math.max(3, f(x.en) - f(x.st)) };
}

export function gFull(M: AnyObj, g: number): string {
  const G = M.G[g];
  return `${M.U[G.unit].name} ${G.name}`;
}

export function awayLabel(M: AnyObj, p: number, d: number): string {
  const g = M.grp[p * M.N + d];
  if (g < 0 || g === M.home[p]) return '';
  return M.G[g].unit === M.unit[p] ? M.G[g].name : gFull(M, g);
}

export function staffIdx(M: AnyObj, g: number): number[] {
  return M.staff.map((_: AnyObj, p: number) => p).filter((p: number) => M.home[p] === g);
}

export function personOrder(M: AnyObj): number[] {
  return M.G.flatMap((_: AnyObj, g: number) => staffIdx(M, g));
}

export function allGroups(S: AnyObj): Array<{ id: string; name: string; unit: AnyObj }> {
  const out: Array<{ id: string; name: string; unit: AnyObj }> = [];
  S.settings.units.forEach((u: AnyObj) =>
    u.groups.forEach((g: AnyObj) => out.push({ id: g.id, name: g.name, unit: u })),
  );
  return out;
}

export function unitGroups(M: AnyObj, ui: number): Array<{ G: AnyObj; g: number }> {
  return M.G.map((G: AnyObj, g: number) => ({ G, g })).filter(
    (x: { G: AnyObj; g: number }) => x.G.unit === ui,
  );
}

export function unitStaffCount(M: AnyObj, ui: number): number {
  return M.staff.reduce((n: number, _: AnyObj, p: number) => n + (M.unit[p] === ui ? 1 : 0), 0);
}

export function curveHas(S: AnyObj, gid: string): boolean {
  const c = S.settings.curves[gid];
  return !!c && ['weekday', 'weekend'].some((w) => c[w].some((x: [string, number]) => x[1] > 0));
}

export function curveSegs(pts: Array<[string, number]>, d0: number, d1: number) {
  const segs: Array<{ a: number; b: number; need: number; i?: number }> = [];
  const ms = pts.map(([t, n]) => [hm(t), n] as [number, number]);
  if (!ms.length || ms[0][0] > d0) segs.push({ a: d0, b: ms.length ? ms[0][0] : d1, need: 0 });
  ms.forEach(([t, n], i) =>
    segs.push({ a: t, b: i + 1 < ms.length ? ms[i + 1][0] : d1, need: n, i }),
  );
  return segs;
}

export function subShifts(
  S: AnyObj,
  segs: Array<{ a: number; b: number; need: number; have: number }>,
  d0: number,
  d1: number,
) {
  const def = segs.map((x) => Math.max(0, x.need - x.have));
  const mx = S.settings.shift.max;
  const out: Array<{ a: number; b: number; gap: number }> = [];
  for (let guard = 0; guard < 200; guard++) {
    const i = def.findIndex((x) => x > 0);
    if (i < 0) break;
    let j = i;
    while (j + 1 < segs.length && def[j + 1] > 0 && segs[j + 1].b - segs[i].a <= mx) j++;
    let a = segs[i].a;
    let b = segs[j].b;
    const gap = b - a;
    if (gap < SUB_MIN) {
      b = Math.min(d1, a + SUB_MIN);
      a = Math.max(d0, b - SUB_MIN);
    }
    segs.forEach((x, k) => {
      if (def[k] > 0 && ((k >= i && k <= j) || (x.a >= a && x.b <= b))) def[k]--;
    });
    out.push({ a, b, gap });
  }
  return out.sort((x, y) => x.a - y.a || x.b - y.b);
}

export function subTotals(S: AnyObj, M: AnyObj, A: AnyObj) {
  if (A.sub) return A.sub;
  const d0 = hm(S.settings.day.start);
  const d1 = hm(S.settings.day.end);
  const t = { n: 0, day: 0, eve: 0, we: 0 };
  for (let d = 0; d < M.N; d++) {
    for (let gi = 0; gi < M.nG; gi++) {
      if (!A.gapH[gi][d]) continue;
      const b = (d * M.nG + gi) * M.K;
      const segs = [];
      for (let k = 0; k < M.K; k++) {
        segs.push({ a: M.sh.TP[k], b: M.sh.TP[k + 1], need: M.need[b + k], have: M.cnt[b + k] });
      }
      subShifts(S, segs, d0, d1).forEach((x) => {
        t.n++;
        if (M.days[d].we) t.we += x.b - x.a;
        else {
          const e = Math.max(0, x.b - Math.max(x.a, LATE));
          t.eve += e;
          t.day += x.b - x.a - e;
        }
      });
    }
  }
  A.sub = t;
  return t;
}

export function parsePaste(
  text: string,
  groups: Array<{ id: string; name: string; unit: { name: string } }>,
) {
  const rows: Array<{ name: string; pct: number; gid: string | null; note: string }> = [];
  String(text || '')
    .split(/\r?\n/)
    .forEach((line, li) => {
      if (!line.trim()) return;
      let cols = line.split('\t');
      if (cols.length === 1 && line.includes(';')) cols = line.split(';');
      cols = cols.map((c) => c.trim()).filter(Boolean);
      if (!cols.length) return;
      if (li === 0 && cols.some((c) => /^(namn|name|förnamn|efternamn|personal)$/i.test(c))) return;
      let p: number | null = null;
      let gid: string | null = null;
      const nameParts: string[] = [];
      cols.forEach((c) => {
        const low = c.toLowerCase();
        if (low === 'heltid') {
          if (p === null) p = 100;
          return;
        }
        if (/^[\d\s.,% ]+$/.test(c)) {
          let v = num(c, Number.NaN);
          if (Number.isFinite(v)) {
            if (v > 0 && v <= 1 && !c.includes('%')) v *= 100;
            if (v >= 5 && v <= 100 && p === null) {
              p = Math.round(v);
              return;
            }
          }
          return;
        }
        const gm = groups.find((g) => g.name.toLowerCase() === low);
        if (gm) {
          gid = gm.id;
          return;
        }
        if (groups.some((g) => g.unit.name.toLowerCase() === low)) return;
        nameParts.push(c);
      });
      const name = nameParts.join(' ').replace(/\s+/g, ' ').trim().slice(0, 60);
      if (!name) return;
      rows.push({
        name,
        pct: p === null ? 100 : p,
        gid,
        note: p === null ? 'Tjänstgöringsgrad saknas, blir 100 %' : '',
      });
    });
  return rows;
}

export function newPerson(S: AnyObj, gid: string, name: string, p: number) {
  const n = [0, 1].map(
    (k) => S.staff.filter((x: AnyObj) => x.group === gid && wgIndex(x) === k).length,
  );
  return {
    id: newId(),
    name,
    group: gid,
    pct: p,
    wg: WG[n[0] <= n[1] ? 0 : 1],
    earliest: null,
    latest: null,
    maxLen: null,
  };
}

export function dropCodes(S: AnyObj, gids: string[]) {
  [S.locks, S.schedule].forEach((map: AnyObj) => {
    if (!map) return;
    Object.values(map).forEach((row: AnyObj) => {
      Object.keys(row).forEach((k) => {
        const c = parseCode(row[k]);
        if (c && c.g && gids.includes(c.g)) delete row[k];
      });
    });
  });
}

export function fairUnitLbl(r: AnyObj, v: number): string {
  if (r.n === '8' || r.n === '9') return v === 1 ? '1 dag' : `${v} dagar`;
  if (r.n === '10') return `${v} st`;
  if (r.n === '14' || r.n === '18') return v === 1 ? '1 gång' : `${v} ggr`;
  if (r.n === '2' || r.n === '4' || r.n === '5') return v === 1 ? '1 kväll' : `${v} kvällar`;
  if (r.n === '1' || r.n === '3') return v === 1 ? '1 pass' : `${v} pass`;
  return `${v}${r.unit ? ' ' + r.unit : ''}`;
}

export function fairPlainText(r: AnyObj, st: AnyObj): string {
  if (!st || !st.n) return '';
  const n = st.n;
  if (st.lo === st.hi) {
    if (r.n === '9') return `Alla ${n} får ${st.lo} dagar sammanhängande ledighet.`;
    if (r.n === '8') return `Alla ${n} jobbar högst ${st.lo} dagar i rad.`;
    if (r.n === '10') return `Alla ${n} har exakt ${st.lo} enstaka lediga dagar.`;
    if (r.n === '14')
      return st.lo === 0
        ? `Alla ${n} slipper helt korta vilor under ${QUICK_REST} timmar.`
        : `Alla ${n} har ${st.lo} kort vila.`;
    if (r.n === '18')
      return st.lo === 0
        ? `Alla ${n} jobbar bara i sin egen grupp.`
        : `Alla ${n} hjälper till i annan grupp ${st.lo} ${st.lo === 1 ? 'gång' : 'gånger'}.`;
    return `Alla ${n} har exakt ${fairUnitLbl(r, st.lo)}.`;
  }
  if (st.buckets.length === 2) {
    const [b0, b1] = st.buckets;
    if (r.n === '14' && b0.v === 0)
      return `${b0.list.length} av ${n} slipper helt. ${b1.list.length} får det ${b1.v === 1 ? 'bara 1 gång' : `${b1.v} gånger`}.${st.opt === 'min' ? ' Går inte att dela jämnare.' : ''}`;
    if (r.n === '18' && b0.v === 0)
      return `${b0.list.length} av ${n} jobbar bara i sin egen grupp. ${b1.list.length} hjälper till ${b1.v === 1 ? '1 gång' : `${b1.v} gånger`}.${st.opt === 'min' ? ' Går inte att dela jämnare.' : ''}`;
    const tail =
      st.opt === 'min' ? ` Med totalt ${st.sum} på ${n} personer går det inte att dela jämnare.` : '';
    return `${b0.list.length} av ${n} har ${fairUnitLbl(r, b0.v)}, ${b1.list.length} har ${fairUnitLbl(r, b1.v)}.${tail}`;
  }
  const oLo = Math.floor(st.avg);
  const oHi = Math.ceil(st.avg);
  const coreN = st.buckets
    .filter((b: AnyObj) => b.v >= oLo && b.v <= oHi)
    .reduce((a: number, b: AnyObj) => a + b.list.length, 0);
  const u =
    r.n === '2' || r.n === '4' || r.n === '5'
      ? ' kvällar'
      : r.n === '8' || r.n === '9'
        ? ' dagar'
        : r.unit
          ? ' ' + r.unit
          : '';
  return `De flesta (${coreN} av ${n}) ligger på ${oLo === oHi ? oLo : `${oLo}–${oHi}`}${u}. Alla ligger mellan ${st.lo} och ${st.hi}.`;
}

export function personPractice(S: AnyObj, M: AnyObj, A: AnyObj, p: number) {
  const s = A.persons[p];
  const st = M.staff[p];
  const f = s.fair;
  const peers = (f && f.peerIdxs ? f.peerIdxs : A.persons.filter((y: AnyObj) => y.n).map((y: AnyObj) => y.p)).map(
    (q: number) => A.persons[q],
  );
  const ePeers = peers.filter((y: AnyObj) => y.canEve);
  const ep = ePeers.length ? ePeers : peers;
  const wkH = (x: AnyObj) => (x.wkRestN ? x.wkRestSum / x.wkRestN / 60 : 0);
  const rng = (list: AnyObj[], fn: (x: AnyObj) => number) => {
    const vs = list.map(fn);
    return {
      lo: Math.min(...vs),
      hi: Math.max(...vs),
      avg: vs.reduce((u, v) => u + v, 0) / vs.length,
    };
  };
  const modeOf = (list: AnyObj[], fn: (x: AnyObj) => number) => {
    const c = new Map<number, number>();
    list.forEach((x) => {
      const v = fn(x);
      c.set(v, (c.get(v) || 0) + 1);
    });
    let best = fn(list[0]);
    let bn = -1;
    for (const [v, n] of c) {
      if (n > bn || (n === bn && v < best)) {
        best = v;
        bn = n;
      }
    }
    return best;
  };
  const rWe = rng(peers, (x) => x.we);
  const rWeE = rng(ep, (x) => x.weEve);
  const rEv = rng(ep, (x) => x.ev);
  const rFri = rng(ep, (x) => x.friEve);
  const rMon = rng(peers, (x) => x.monDay);
  const rLo = rng(peers, (x) => x.maxOff);
  const rSing = rng(peers, (x) => x.singles);
  const rRun = rng(peers, (x) => x.maxRun);
  const rQk = rng(peers, (x) => x.quick);
  const rAw = rng(peers, (x) => x.away);
  const rPk = rng(peers, (x) => Math.round(x.maxWeek / 60));
  const rWk = rng(peers, wkH);
  const tFri = modeOf(ep, (x) => x.friEve);
  const tQk = modeOf(peers, (x) => x.quick);
  const tSing = modeOf(peers, (x) => x.singles);
  const tAw = modeOf(peers, (x) => x.away);
  const tEv = modeOf(ep, (x) => x.ev);
  const tMon = modeOf(peers, (x) => x.monDay);
  const tWeE = modeOf(ep, (x) => x.weEve);
  const tRun = modeOf(peers, (x) => x.maxRun);

  const heavier: Array<{ w: number; t: string; s: string; d: string }> = [];
  const lighter: Array<{ w: number; t: string; s: string; d: string }> = [];
  const same: string[] = [];
  const gName = M.G[M.home[p]].name;

  if (s.canEve && s.friEve > tFri) {
    const d = s.friEve - tFri;
    heavier.push({
      w: 10,
      t: d === 1 ? '1 extra fredagskväll' : `${d} extra fredagskvällar`,
      s: d === 1 ? '1 extra fre-kväll' : `${d} extra fre-kvällar`,
      d: `Du har ${s.friEve} på ${M.WK} veckor — de flesta kollegor har ${tFri}.`,
    });
  }
  if (s.quick > tQk) {
    const d = s.quick - tQk;
    heavier.push({
      w: 9,
      t: d === 1 ? '1 kort vila (kväll → morgon)' : `${d} korta vilor (kväll → morgon)`,
      s: d === 1 ? '1 kort vila' : `${d} korta vilor`,
      d: `Vila under ${QUICK_REST} timmar ${s.quick === 1 ? '1 gång' : `${s.quick} gånger`} — de flesta har ${tQk === 0 ? 'inga alls' : tQk}.`,
    });
  }
  if (s.singles > tSing) {
    const d = s.singles - tSing;
    heavier.push({
      w: 8,
      t: d === 1 ? '1 extra strödag' : `${d} extra strödagar`,
      s: d === 1 ? '1 extra strödag' : `${d} extra strödagar`,
      d: `Du har ${s.singles} ensamma lediga dagar istället för ${tSing} som de flesta kollegor.`,
    });
  }
  if (s.away > tAw) {
    const d = s.away - tAw;
    heavier.push({
      w: 7,
      t: d === 1 ? '1 pass i annan grupp' : `${d} pass i annan grupp`,
      s: d === 1 ? '1 pass i annan grupp' : `${d} i annan grupp`,
      d: `Hjälper till ${s.away === 1 ? '1 gång' : `${s.away} gånger`} utanför ${gName} — de flesta jobbar bara i sin egen grupp.`,
    });
  }
  if (s.canEve && s.weEve > tWeE) {
    const d = s.weEve - tWeE;
    heavier.push({
      w: 8,
      t: d === 1 ? '1 extra helgkväll' : `${d} extra helgkvällar`,
      s: d === 1 ? '1 extra helgkväll' : `${d} extra helgkvällar`,
      d: `Du har ${s.weEve} helgkvällar — de flesta har ${tWeE}.`,
    });
  }
  if (s.canEve && s.ev > tEv) {
    const d = s.ev - tEv;
    heavier.push({
      w: 6,
      t: d === 1 ? '1 extra kvällspass' : `${d} extra kvällspass`,
      s: d === 1 ? '1 extra kväll' : `${d} extra kvällar`,
      d: `Du har ${s.ev} kvällar mot kollegornas vanligaste ${tEv} (alla ligger på ${rEv.lo}–${rEv.hi}).`,
    });
  }
  if (s.monDay > tMon) {
    const d = s.monDay - tMon;
    heavier.push({
      w: 5,
      t: d === 1 ? '1 extra måndagsmorgon' : `${d} extra måndagsmorgnar`,
      s: d === 1 ? '1 extra måndagsmorgon' : `${d} extra mån-morgnar`,
      d: `Du börjar tidigt ${s.monDay} måndagar mot kollegornas vanligaste ${tMon}.`,
    });
  }
  if (s.maxRun > tRun) {
    heavier.push({
      w: 7,
      t: `Upp till ${s.maxRun} dagar i rad`,
      s: `${s.maxRun} dagar i rad`,
      d: `De flesta kollegor jobbar högst ${tRun} dagar i rad.`,
    });
  }
  const pkH = Math.round(s.maxWeek / 60);
  const pkAvg = Math.round(rPk.avg);
  if (rPk.hi - rPk.lo >= 2 && pkH >= pkAvg + 2) {
    const loWhy =
      st.lo != null && M.loLen === 3 && st.lo >> 1 === 0
        ? ' (beror på att din långledighet ligger fre–sön)'
        : '';
    heavier.push({
      w: 4,
      t: `En tyngre vecka (${pkH} h)`,
      s: `en vecka på ${pkH} h`,
      d: `Snittet är ${fmtH((S.settings.fullTime * st.pct) / 100)} h/v för alla, men din tyngsta enskilda vecka blir ${pkH} h${loWhy}.`,
    });
  }
  const wkMine = Math.round(wkH(s));
  const wkAvg = Math.round(rWk.avg);
  if (s.wkRestN && wkAvg - wkMine >= 3) {
    heavier.push({
      w: 3,
      t: `Ca ${wkAvg - wkMine} h kortare ledig helg`,
      s: `-${wkAvg - wkMine} h helgvila`,
      d: `Dina lediga helger ger i snitt ${wkMine} h sammanhängande vila mot snittet ${wkAvg} h.`,
    });
  }
  if (rQk.hi > 0 && s.quick < rQk.hi && s.quick <= tQk) {
    const nW = peers.filter((y: AnyObj) => y.quick > s.quick).length;
    lighter.push({
      w: 9,
      t: s.quick === 0 ? 'Slipper korta vilor helt' : `Bara ${s.quick} kort vila`,
      s: s.quick === 0 ? '0 korta vilor' : `bara ${s.quick} kort vila`,
      d:
        s.quick === 0
          ? `0 gånger under ${QUICK_REST} timmar (${nW} kollegor har det).`
          : `Färre än kollegor som har ${rQk.hi}.`,
    });
  }
  if (rAw.hi > 0 && s.away < rAw.hi && s.away <= tAw) {
    const nW = peers.filter((y: AnyObj) => y.away > s.away).length;
    lighter.push({
      w: 7,
      t: s.away === 0 ? 'Bara pass i din egen grupp' : `Bara ${s.away} i annan grupp`,
      s: s.away === 0 ? 'bara egen grupp' : `bara ${s.away} i annan grupp`,
      d:
        s.away === 0
          ? `Alla dina ${s.n} pass ligger i ${gName} (${nW} kollegor hjälper till i annan grupp).`
          : `Färre utlåningar än kollegor med ${rAw.hi}.`,
    });
  }
  if (s.canEve && rFri.hi > rFri.lo && s.friEve === rFri.lo) {
    const nM = ep.filter((y: AnyObj) => y.friEve > s.friEve).length;
    lighter.push({
      w: 8,
      t: s.friEve === 0 ? 'Inga fredagskvällar alls' : `Bara ${s.friEve} fredagskväll`,
      s: s.friEve === 0 ? '0 fre-kvällar' : `bara ${s.friEve} fre-kväll`,
      d: `${nM} kollegor har ${rFri.hi} fredagskvällar på ${M.WK} veckor.`,
    });
  }
  if (rSing.hi > rSing.lo && s.singles === rSing.lo) {
    const nM = peers.filter((y: AnyObj) => y.singles > s.singles).length;
    lighter.push({
      w: 7,
      t: `Färre strödagar (${s.singles} st)`,
      s: `bara ${s.singles} strödagar`,
      d: `${nM} kollegor har ${rSing.hi} ensamma lediga dagar.`,
    });
  }
  if (s.canEve && s.ev < tEv) {
    const d = tEv - s.ev;
    lighter.push({
      w: 8,
      t: d === 1 ? `1 färre kvällspass (${s.ev} st)` : `${d} färre kvällspass (${s.ev} st)`,
      s: `${d} färre kväll${d === 1 ? '' : 'ar'}`,
      d: `De flesta kollegor har ${tEv} kvällar.`,
    });
  }
  if (rPk.hi - rPk.lo >= 2 && pkAvg - pkH >= 2) {
    lighter.push({
      w: 6,
      t: `Ingen tung toppvecka (högst ${pkH} h)`,
      s: `max ${pkH} h/vecka`,
      d: `Ingen enskild vecka över ${pkH} h — många kollegor har en vecka på ${rPk.hi} h.`,
    });
  }
  if (s.wkRestN && wkMine - wkAvg >= 3) {
    lighter.push({
      w: 6,
      t: `Ca ${wkMine - wkAvg} h längre ledig helg`,
      s: `+${wkMine - wkAvg} h helgvila`,
      d: `Dina lediga helger ger i snitt ${wkMine} h sammanhängande vila mot snittet ${wkAvg} h.`,
    });
  }
  if (rMon.hi > rMon.lo && s.monDay === rMon.lo) {
    const nM = peers.filter((y: AnyObj) => y.monDay > s.monDay).length;
    lighter.push({
      w: 4,
      t: s.monDay === 0 ? 'Inga måndagsmorgnar' : `Bara ${s.monDay} måndagsmorgon`,
      s: `bara ${s.monDay} mån-morgon`,
      d: `${nM} kollegor har ${rMon.hi} måndagsmorgnar.`,
    });
  }
  heavier.sort((u, v) => v.w - u.w);
  lighter.sort((u, v) => v.w - u.w);

  if (s.hoursOk)
    same.push(`${fmtDur(s.mins)} h (${fmtH((S.settings.fullTime * st.pct) / 100)} h/v)`);
  if (peers.every((y: AnyObj) => y.n === s.n)) same.push(`${s.n} pass`);
  if (rWe.lo === rWe.hi && (!s.canEve || rWeE.lo === rWeE.hi))
    same.push(`${s.we} helgpass${s.canEve ? ` (${s.weEve} kvällar)` : ''}`);
  if (rLo.lo === rLo.hi) same.push(`${s.maxOff} dagar långledighet`);
  if (rRun.lo === rRun.hi) same.push(`högst ${s.maxRun} dagar i rad`);

  const lc = (x: string) => x[0].toLowerCase() + x.slice(1);
  let headline = 'Ligger mitt bland kollegorna';
  let sub =
    'Små skillnader i enskilda pass tar ut varandra — i praktiken har du ett helt genomsnittligt schema.';
  if (peers.length <= 1) {
    headline = 'Ensam med den här tjänstgöringsgraden';
    sub = `Inga andra i ${M.U[s.unit].name} har ${st.pct} % att jämföra direkt med.`;
  } else if (f && f.cls === 'hi') {
    const hTxt = heavier.slice(0, 2).map((x) => lc(x.t)).join(' och ');
    const lTxt = lighter.slice(0, 2).map((x) => lc(x.t)).join(' och ');
    headline = hTxt ? `I praktiken: ${hTxt}` : 'Något tyngre än snittet på några smådetaljer';
    sub =
      (lTxt ? `Väger upp: ${lTxt}. ` : '') +
      (same.length ? 'Arbetstid, antal pass och helger är exakt lika.' : '');
  } else if (f && f.cls === 'lo') {
    const lTxt = lighter.slice(0, 2).map((x) => lc(x.t)).join(' och ');
    const hTxt = heavier.slice(0, 1).map((x) => lc(x.t)).join('');
    headline = lTxt ? `I praktiken: ${lTxt}` : 'Lite mjukare schema än snittet den här perioden';
    sub =
      (hTxt ? `Enda som är lite tyngre: ${hTxt}. ` : '') +
      'Samma arbetstid och antal pass som kollegorna, men lite mjukare vilor eller veckor.';
  } else if (heavier.length && lighter.length) {
    sub = `${heavier[0].t} vägs upp av ${lc(lighter[0].t)}.`;
  }

  let shortNote = 'Mitt bland kollegorna — små skillnader tar ut varandra';
  if (f && f.cls === 'hi') {
    const hs = heavier.slice(0, 2).map((x) => x.s).join(' och ');
    const ls = lighter.slice(0, 2).map((x) => x.s).join(' och ');
    shortNote = hs
      ? ls
        ? `${hs[0].toUpperCase() + hs.slice(1)} · vägs upp av ${ls}`
        : hs[0].toUpperCase() + hs.slice(1)
      : f.note;
  } else if (f && f.cls === 'lo') {
    const ls = lighter.slice(0, 2).map((x) => x.s).join(' och ');
    const hs = heavier.slice(0, 1).map((x) => x.s).join('');
    shortNote = ls
      ? hs
        ? `${ls[0].toUpperCase() + ls.slice(1)} · men ${hs}`
        : ls[0].toUpperCase() + ls.slice(1)
      : f.note;
  } else if (heavier.length && lighter.length) {
    shortNote = `${heavier[0].s[0].toUpperCase() + heavier[0].s.slice(1)} vägs upp av ${lighter[0].s}`;
  }

  return {
    heavier: heavier.slice(0, 4),
    lighter: lighter.slice(0, 4),
    same,
    headline,
    sub,
    shortNote,
  };
}

export function cellText(M: AnyObj, p: number, d: number): string {
  const v = M.row[p][d];
  if (v < 0) return '';
  const g = awayLabel(M, p, d);
  return `${fmtHM(M.sh.V[v].st)}–${fmtHM(M.sh.V[v].en)}${g ? ' i ' + g : ''}`;
}

const hNum = (min: number) => Math.round((min / 60) * 100) / 100;

export function buildWorkbookSheets(S: AnyObj, M: AnyObj, A: AnyObj) {
  const sheets = [];
  for (let w = 0; w < M.WK; w++) {
    const aoa: unknown[][] = [
      [`${orgTitle(S)} · grundschema vecka ${w + 1} av ${M.WK}`],
      [],
      ['Namn', 'Grupp', 'Tjänstgöring', ...DOWL, 'Timmar'],
    ];
    M.G.forEach((_: AnyObj, g: number) => {
      const ps = staffIdx(M, g);
      if (!ps.length) return;
      ps.forEach((p) => {
        const x = M.staff[p];
        const row: unknown[] = [x.name, gFull(M, g), x.pct / 100];
        for (let d = w * 7; d < w * 7 + 7; d++) row.push(cellText(M, p, d));
        row.push(hNum(A.persons[p].weeks[w] || 0));
        aoa.push(row);
      });
      aoa.push([]);
    });
    sheets.push({
      name: `Vecka ${w + 1}`,
      aoa,
      cols: [24, 16, 12, ...Array(7).fill(15), 9],
      pctCols: new Set([2]),
    });
  }
  const sum: unknown[][] = [
    ['Summering och rättvisa för hela perioden'],
    [],
    [
      'Namn',
      'Grupp',
      'Tjänstgöring',
      'Timmar',
      'Ska ha',
      'Pass',
      'Kvällar',
      'Helgpass',
      'Helgkvällar',
      'Fredagskvällar',
      'Måndagsmorgnar',
      'Timmar efter 19',
      'Lediga dagar',
      'Ledighet i block',
      'Ledighetsblock (2+ d)',
      'Längsta ledighet',
      'Ensamma lediga',
      'Helgvila snitt (h)',
      'Max i rad',
      'Tyngsta vecka (h)',
      'Pass i annan grupp',
      'Sammanlagd balans',
    ],
  ];
  M.G.forEach((_: AnyObj, g: number) =>
    staffIdx(M, g).forEach((p) => {
      const x = M.staff[p];
      const s = A.persons[p];
      sum.push([
        x.name,
        gFull(M, g),
        x.pct / 100,
        hNum(s.mins),
        hNum(s.target),
        s.n,
        s.ev,
        s.we,
        s.weEve,
        s.friEve,
        s.monDay,
        Math.round(s.late / 60),
        s.free,
        Math.round(s.blockPct * 100) / 100,
        s.restBlocks,
        s.maxOff,
        s.singles,
        s.wkRestN ? Math.round(s.wkRestSum / s.wkRestN / 60) : 0,
        s.maxRun,
        Math.round(s.maxWeek / 60),
        s.away,
        s.fair ? s.fair.label : '–',
      ]);
    }),
  );
  sheets.push({
    name: 'Summering',
    aoa: sum,
    cols: [24, 16, 12, 9, 9, 7, 8, 9, 11, 14, 15, 15, 12, 15, 18, 15, 14, 16, 10, 16, 16, 18],
    pctCols: new Set([2, 13]),
  });
  const rr: unknown[][] = [['Regler och lag'], [], ['Krav', 'Resultat']];
  A.law.concat(A.rules, A.rec).forEach((r: AnyObj) => rr.push([r.paper, r.val]));
  rr.push([], [
    'Rättvisa mellan personer',
    A.fairSummary
      ? `${A.fairSummary.score}/100 (${A.fairSummary.label}) · ${A.fairSummary.optN} av ${A.fairSummary.keyN} nyckelmått på minsta möjliga skillnad`
      : '',
  ]);
  A.fair.forEach((r: AnyObj) => rr.push([r.paper, r.val]));
  const t = subTotals(S, M, A);
  rr.push([], [
    `Vikarietimmar på ${M.WK} veckor (minst ${SUB_MIN / 60} h per pass)`,
    `Vardag före ${LATE / 60}: ${fmtDur(t.day)} h · vardag efter ${LATE / 60}: ${fmtDur(t.eve)} h · helg: ${fmtDur(t.we)} h · ${t.n} pass`,
  ]);
  sheets.push({ name: 'Regler', aoa: rr, cols: [60, 60], pctCols: new Set<number>() });
  return sheets;
}

export function buildCSV(M: AnyObj, A: AnyObj): string {
  const q = (v: unknown) => {
    const s = String(v ?? '');
    return /[";\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  const lines = [
    [
      'Namn',
      'Grupp',
      'Tjänstgöring',
      ...M.days.map((dy: AnyObj) => `V${dy.w + 1} ${DOW[dy.dow]}`),
      'Timmar',
    ]
      .map(q)
      .join(';'),
  ];
  M.G.forEach((_: AnyObj, g: number) =>
    staffIdx(M, g).forEach((p) => {
      const x = M.staff[p];
      const r: unknown[] = [x.name, gFull(M, g), `${x.pct} %`];
      for (let d = 0; d < M.N; d++) r.push(cellText(M, p, d));
      r.push(String(hNum(A.persons[p].mins)).replace('.', ','));
      lines.push(r.map(q).join(';'));
    }),
  );
  return lines.join('\r\n');
}

export function buildPdfSpec(
  S: AnyObj,
  M: AnyObj,
  A: AnyObj,
  ui: number,
  scope: 'all' | 'week',
  gi: number,
  currentWeek: number,
) {
  const st = S.settings;
  const u = M.U[ui];
  if (!u) return null;
  const allGs = unitGroups(M, ui);
  const oneG = gi >= 0 ? allGs.find((x) => x.g === gi) : null;
  const gs = oneG ? [oneG] : allGs;
  const weeks =
    scope === 'week'
      ? [Math.max(0, Math.min(currentWeek, M.WK - 1))]
      : [...Array(M.WK).keys()];
  return {
    orgTitle: orgTitle(S),
    unitName: oneG ? `${u.name} · ${oneG.G.name}` : u.name,
    accent: st.accent,
    dayStart: st.day.start,
    dayEnd: st.day.end,
    totalWeeks: M.WK,
    dayNames: DOWL,
    kindNames: KINDS.map((k: AnyObj) => k.name),
    pages: weeks.map((w) => {
      const days = M.days.filter((d: AnyObj) => d.w === w);
      return {
        weekNum: w + 1,
        groups: gs.map(({ G, g }) => ({
          name: G.name,
          rows: staffIdx(M, g).map((p) => {
            const x = M.staff[p];
            const s = A.persons[p];
            return {
              name: x.name,
              pct: x.pct,
              hours: `${fmtDur(s.weeks[w] || 0)} h`,
              cells: days.map((dy: AnyObj) => {
                const v = M.row[p][dy.d];
                return v >= 0
                  ? { kind: M.sh.kind[v], range: rangeOf(M, v), away: awayLabel(M, p, dy.d) }
                  : null;
              }),
            };
          }),
        })),
      };
    }),
  };
}

export function saveFile(filename: string, data: Blob | BlobPart) {
  const blob = data instanceof Blob ? data : new Blob([data]);
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    URL.revokeObjectURL(a.href);
    a.remove();
  }, 3000);
}
