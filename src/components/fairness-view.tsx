import { useRef, useState } from 'react';
import { QUICK_REST, fairStatsFor, fmtH } from '@/engine/index.js';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  fairPlainText,
  fairUnitLbl,
  initials,
  personPractice,
  staffIdx,
  type AnyObj,
} from '@/lib/schedule';

export function BalanceBar({ f }: { f: AnyObj | null | undefined }) {
  if (!f) return null;
  const cap = 2.5;
  const mag = Math.min(50, Math.max(4, (Math.abs(f.burden) / cap) * 50));
  const left = f.burden >= 0 ? 50 : 50 - mag;
  return (
    <div className="bbar">
      <span
        className="btrack"
        title={`Avvikelse från kollegornas snitt (${f.burden >= 0 ? '+' : ''}${f.burden.toFixed(1)})`}
      >
        <span
          className={`bfill ${f.cls}`}
          style={{ left: `${left.toFixed(1)}%`, width: `${mag.toFixed(1)}%` }}
        />
      </span>
      <span className={`blab ${f.cls}`}>{f.label}</span>
    </div>
  );
}

export function PracticeSummary({
  S,
  M,
  A,
  p,
  showBar,
  singleCol,
}: {
  S: AnyObj;
  M: AnyObj;
  A: AnyObj;
  p: number;
  showBar?: boolean;
  singleCol?: boolean;
}) {
  const s = A.persons[p];
  const f = s.fair;
  const pr = personPractice(S, M, A, p);
  const cls = f ? f.cls : 'eq';
  const showHi = pr.heavier.length > 0;
  const showLo = pr.lighter.length > 0;

  const headTone =
    cls === 'hi'
      ? 'border-[color-mix(in_srgb,var(--warn)_26%,var(--line))] bg-[color-mix(in_srgb,var(--warn-tint)_60%,var(--surface))]'
      : 'border-[color-mix(in_srgb,var(--ok)_24%,var(--line))] bg-[color-mix(in_srgb,var(--ok-tint)_55%,var(--surface))]';

  return (
    <div className="prac flex flex-col gap-2.5">
      <div className={`flex flex-col gap-1 rounded-[10px] border px-3.5 py-3 ${headTone}`}>
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <span className="text-[14px] leading-snug font-semibold text-[var(--ink)]">
            {pr.headline}
          </span>
          {showBar && <BalanceBar f={f} />}
        </div>
        <div className="text-[12.5px] leading-relaxed text-[var(--ink-2)]">{pr.sub}</div>
      </div>

      {(showHi || showLo) && (
        <div
          className={`grid gap-2.5 ${
            singleCol || !(showHi && showLo) ? 'grid-cols-1' : 'grid-cols-1 md:grid-cols-2'
          }`}
        >
          {showHi && (
            <div className="flex flex-col gap-2 rounded-[10px] border border-[color-mix(in_srgb,var(--warn)_26%,transparent)] bg-[var(--warn-tint)] px-3.5 py-2.5">
              <h4 className="m-0 text-[11.5px] font-bold tracking-wide text-[var(--warn)] uppercase">
                ↑ Lite tyngre än kollegorna
              </h4>
              <ul className="m-0 flex list-none flex-col gap-2 p-0">
                {pr.heavier.map((x, idx) => (
                  <li key={idx}>
                    <b className="block text-[13px] font-semibold text-[var(--ink)]">{x.t}</b>
                    <span className="mt-0.5 block text-[12px] leading-snug text-[var(--ink-2)]">
                      {x.d}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {showLo && (
            <div className="flex flex-col gap-2 rounded-[10px] border border-[color-mix(in_srgb,var(--ok)_26%,transparent)] bg-[var(--ok-tint)] px-3.5 py-2.5">
              <h4 className="m-0 text-[11.5px] font-bold tracking-wide text-[var(--ok)] uppercase">
                ↓ Lättare än kollegorna{showHi ? ' — väger upp' : ''}
              </h4>
              <ul className="m-0 flex list-none flex-col gap-2 p-0">
                {pr.lighter.map((x, idx) => (
                  <li key={idx}>
                    <b className="block text-[13px] font-semibold text-[var(--ink)]">{x.t}</b>
                    <span className="mt-0.5 block text-[12px] leading-snug text-[var(--ink-2)]">
                      {x.d}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {pr.same.length > 0 && (
        <div className="rounded-[9px] border border-[var(--line)] bg-[var(--surface-2)] px-3 py-2 text-[12.5px] leading-relaxed text-[var(--ink-2)]">
          <b className="font-semibold text-[var(--ok)]">✓ Exakt lika som kollegorna:</b>{' '}
          {pr.same.join(' · ')}
        </div>
      )}
    </div>
  );
}

function FairBuckets({
  r,
  st,
  M,
  labeled,
  onOpenPerson,
}: {
  r: AnyObj;
  st: AnyObj;
  M: AnyObj;
  labeled: boolean;
  onOpenPerson: (p: number) => void;
}) {
  const avgS = String(Math.round(st.avg * 10) / 10).replace('.', ',');
  const optLo = Math.floor(st.avg);
  const optHi = Math.ceil(st.avg);

  if (st.buckets.length > 6 && st.hi > st.lo) {
    const mxC = Math.max(...st.buckets.map((b: AnyObj) => b.list.length));
    return (
      <div className="grid w-full grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2.5">
        <span className="text-[11.5px] font-semibold whitespace-nowrap text-[var(--muted)] tabular-nums">
          {st.lo}
          {r.unit || ''}
        </span>
        <div className="frtrack">
          <span
            className="fravg"
            style={{ left: `${(4 + ((st.avg - st.lo) / (st.hi - st.lo)) * 92).toFixed(1)}%` }}
            title={`Snitt ${avgS}${r.unit ? ' ' + r.unit : ''}`}
          />
          {st.buckets.map((b: AnyObj) => {
            const pos = (4 + ((b.v - st.lo) / (st.hi - st.lo)) * 92).toFixed(1);
            const hPct = Math.max(22, Math.round((b.list.length / mxC) * 84));
            const names = b.list.map((x: AnyObj) => M.staff[x.p].name);
            const isOpt = Math.abs(b.v - st.avg) <= Math.max(1, (st.hi - st.lo) * 0.2);
            const tip = `${b.v}${r.unit ? ' ' + r.unit : ''}: ${b.list.length} ${
              b.list.length === 1 ? 'person' : 'personer'
            } (${names.slice(0, 10).join(', ')}${names.length > 10 ? ' …' : ''})`;
            return (
              <button
                key={b.v}
                type="button"
                className={`frbar${isOpt ? ' opt' : ''}`}
                data-p={b.list[0].p}
                style={{ left: `${pos}%`, height: `${hPct}%` }}
                title={tip}
                aria-label={tip}
                onClick={() => onOpenPerson(b.list[0].p)}
              />
            );
          })}
        </div>
        <span className="text-[11.5px] font-semibold whitespace-nowrap text-[var(--muted)] tabular-nums">
          {st.hi}
          {r.unit || ''}
        </span>
      </div>
    );
  }

  return (
    <>
      {st.buckets.map((b: AnyObj) => {
        const isOpt = b.v >= optLo && b.v <= optHi;
        const pctW = Math.round((b.list.length / st.n) * 76);
        const names = b.list.map((x: AnyObj) => M.staff[x.p].name);
        const lbl = labeled ? fairUnitLbl(r, b.v) : `${b.v}${r.unit || ''}`;
        const tip = `${lbl}: ${b.list.length} ${b.list.length === 1 ? 'person' : 'personer'} (${names
          .slice(0, 12)
          .join(', ')}${names.length > 12 ? ' …' : ''})`;
        return (
          <span key={b.v} className={`fbuck${isOpt ? ' opt' : ''}`} title={tip}>
            <b className="font-semibold text-[var(--ink)]">{lbl}</b>
            {b.list.length <= 10 ? (
              <span className="inline-flex items-center gap-[3.5px]">
                {b.list.map((x: AnyObj) => (
                  <button
                    key={x.p}
                    type="button"
                    className="fdot"
                    data-p={x.p}
                    title={`${M.staff[x.p].name}: ${lbl}`}
                    aria-label={M.staff[x.p].name}
                    onClick={() => onOpenPerson(x.p)}
                  />
                ))}
              </span>
            ) : (
              <>
                <span
                  className="inline-block h-[7px] min-w-[6px] rounded-[4px]"
                  style={{
                    width: Math.max(12, pctW),
                    background: isOpt ? 'var(--ok)' : 'var(--accent)',
                  }}
                />
                <span className="text-[12px] text-[var(--muted)]">{b.list.length} pers.</span>
              </>
            )}
          </span>
        );
      })}
    </>
  );
}

interface FairnessViewProps {
  S: AnyObj;
  M: AnyObj;
  A: AnyObj;
  onOpenPerson: (p: number) => void;
}

export function FairnessView({ S, M, A, onOpenPerson }: FairnessViewProps) {
  const [fairCohort, setFairCohort] = useState('all');
  const [fairSort, setFairSort] = useState('name');
  const [fairSortDir, setFairSortDir] = useState(1);
  const [fairMe, setFairMe] = useState(-1);
  const [fairQuery, setFairQuery] = useState('');
  const meCardRef = useRef<HTMLElement>(null);

  const fs = A.fairSummary;
  const cohorts: AnyObj[] = fs.cohorts || [];
  const activeCohort =
    fairCohort !== 'all' && cohorts.some((c) => c.key === fairCohort) ? fairCohort : 'all';
  const curC = activeCohort === 'all' ? null : cohorts.find((c) => c.key === activeCohort);
  const pool: AnyObj[] = curC
    ? curC.idxs.map((p: number) => A.persons[p])
    : A.persons.filter((x: AnyObj) => x.n);

  if (!pool.length) {
    return (
      <Card>
        <p className="muted">Inga pass i schemat ännu.</p>
      </Card>
    );
  }

  const validMe = fairMe >= 0 && fairMe < M.P && A.persons[fairMe].n ? fairMe : -1;
  const mixed = new Set(pool.map((x) => x.pct)).size > 1;
  const statsByRow = new Map<string, AnyObj>();
  A.fair.forEach((r: AnyObj) => statsByRow.set(r.n, fairStatsFor(pool, r, mixed)));
  const rByN = (n: string) => A.fair.find((r: AnyObj) => r.n === n);
  const stByN = (n: string) => statsByRow.get(n);

  const eqChips: string[] = [];
  if (pool.every((x) => x.hoursOk)) {
    const hTxt = mixed ? 'för allas tjänst' : `${fmtH((S.settings.fullTime * pool[0].pct) / 100)} h/v`;
    eqChips.push(`✓ Exakt rätt arbetstid (${hTxt})`);
  }
  const sPass = stByN('1');
  const sWe = stByN('3');
  const sWeEv = stByN('4');
  const sLo = stByN('9');
  const sRun = stByN('8');
  const sFriO = stByN('6');
  const sSing = stByN('10');
  if (sPass && sPass.lo === sPass.hi) eqChips.push(`✓ Alla har ${sPass.lo} pass`);
  if (sWe && sWe.lo === sWe.hi && sWeEv && sWeEv.lo === sWeEv.hi) {
    eqChips.push(`✓ Alla har ${sWe.lo} helgpass (${sWeEv.lo} kvällar)`);
  } else if (sWe && sWe.lo === sWe.hi) {
    eqChips.push(`✓ Alla har ${sWe.lo} helgpass`);
  }
  if (sLo && sLo.lo === sLo.hi) eqChips.push(`✓ Alla får ${sLo.lo} dagar ledigt i rad`);
  if (sRun && sRun.lo === sRun.hi) eqChips.push(`✓ Ingen jobbar mer än ${sRun.lo} dagar i rad`);
  if (sFriO && sFriO.hi === 0) eqChips.push('✓ 0 fredagskvällar före ledig helg');
  if (sSing && sSing.lo === sSing.hi) eqChips.push(`✓ Alla har ${sSing.lo} strödagar`);

  const simpleSpec: Array<[string, string]> = [
    ['9', 'Långledighet (lediga dagar i rad)'],
    ['10', 'Enstaka lediga dagar (strödagar)'],
    ['14', `Korta vilor (under ${QUICK_REST} timmar mellan pass)`],
    ['8', 'Arbetsdagar i rad'],
    ['2', 'Kvällspass'],
    ['5', 'Fredagskvällar'],
    ['18', 'Pass i annan grupp'],
  ];
  if (sWe && sWe.lo !== sWe.hi) simpleSpec.unshift(['3', 'Helgpass']);

  const cats: Array<[string, string]> = [
    ['rest', 'Återhämtning och sammanhängande ledighet'],
    ['load', 'Arbetsbelastning'],
    ['unsoc', 'Obekväm tid och utlåning'],
  ];

  // Table filtering & sorting
  const q = fairQuery.trim().toLowerCase();
  const sortCols: Record<string, { fn: (x: AnyObj) => number | string; str?: boolean }> = {
    name: { fn: (x) => M.staff[x.p].name, str: true },
    burden: { fn: (x) => (x.fair ? x.fair.burden : 0) },
    ev: { fn: (x) => x.ev },
    we: { fn: (x) => x.we },
    singles: { fn: (x) => x.singles },
    quick: { fn: (x) => x.quick },
    maxRun: { fn: (x) => x.maxRun },
    away: { fn: (x) => x.away },
  };
  const curCol = sortCols[fairSort] || sortCols.burden;
  const filtered = q
    ? pool.filter((x) => {
        const st = M.staff[x.p];
        const g = M.G[M.home[x.p]];
        return (
          st.name.toLowerCase().includes(q) ||
          g.name.toLowerCase().includes(q) ||
          M.U[g.unit].name.toLowerCase().includes(q)
        );
      })
    : pool;
  const sorted = [...filtered].sort((x, y) => {
    const av = curCol.fn(x);
    const bv = curCol.fn(y);
    const diff = curCol.str
      ? String(av).localeCompare(String(bv), 'sv')
      : Number(av) - Number(bv);
    return diff * fairSortDir || M.staff[x.p].name.localeCompare(M.staff[y.p].name, 'sv');
  });

  const handleSort = (k: string) => {
    if (fairSort === k) setFairSortDir((d) => -d);
    else {
      setFairSort(k);
      setFairSortDir(k === 'name' ? 1 : -1);
    }
  };

  // Personal comparison tiles
  let meTiles: Array<[string, string, { cls: string; txt: string }]> = [];
  let peerDesc = '';
  if (validMe >= 0) {
    const s = A.persons[validMe];
    const st = M.staff[validMe];
    const f = s.fair;
    const peers = (f && f.peerIdxs ? f.peerIdxs : pool.map((x) => x.p)).map(
      (p: number) => A.persons[p],
    );
    const ePeers = peers.filter((x: AnyObj) => x.canEve);
    const ep = ePeers.length ? ePeers : peers;
    const rng = (list: AnyObj[], fn: (x: AnyObj) => number) => {
      const vs = list.map(fn);
      return {
        lo: Math.min(...vs),
        hi: Math.max(...vs),
        avg: vs.reduce((a, b) => a + b, 0) / vs.length,
      };
    };
    const cmp = (v: number, r: { lo: number; hi: number; avg: number }, goodLow: boolean) => {
      if (r.lo === r.hi) return { cls: 'ok', txt: '✓ Exakt lika för alla' };
      const span = `Kollegor: ${r.lo}–${r.hi}`;
      if (r.hi - r.lo === 1) {
        const best = goodLow ? v === r.lo : v === r.hi;
        return best
          ? { cls: 'ok', txt: `✓ Bland de ${goodLow ? 'lägsta' : 'högsta'} (${span})` }
          : { cls: '', txt: `Inom minsta möjliga skillnad (${span})` };
      }
      if (goodLow) {
        if (v === r.lo) return { cls: 'ok', txt: `✓ Bland de lägsta (${span})` };
        if (v === r.hi && v - r.avg >= 0.4) return { cls: 'warn', txt: `Övre delen (${span})` };
      } else {
        if (v === r.hi) return { cls: 'ok', txt: `✓ Bland de högsta (${span})` };
        if (v === r.lo && r.avg - v >= 0.4) return { cls: 'warn', txt: `Nedre delen (${span})` };
      }
      return { cls: '', txt: `Precis i mitten (${span})` };
    };
    const rWe = rng(peers, (x) => x.we);
    const rWeE = rng(ep, (x) => x.weEve);
    const rEv = rng(ep, (x) => x.ev);
    const rFri = rng(ep, (x) => x.friEve);
    const rLo = rng(peers, (x) => x.maxOff);
    const rSing = rng(peers, (x) => x.singles);
    const rRun = rng(peers, (x) => x.maxRun);
    const rQk = rng(peers, (x) => x.quick);
    const rAw = rng(peers, (x) => x.away);

    const tWe =
      rWe.lo === rWe.hi && (!s.canEve || rWeE.lo === rWeE.hi)
        ? { cls: 'ok', txt: '✓ Exakt lika för alla' }
        : cmp(s.we, rWe, true);
    const tEv = s.canEve ? cmp(s.ev, rEv, true) : { cls: '', txt: 'Du jobbar bara dagtid' };
    const tFri = s.canEve ? cmp(s.friEve, rFri, true) : { cls: '', txt: 'Inga kvällspass' };
    const tRest =
      rLo.lo === rLo.hi && rSing.lo === rSing.hi
        ? { cls: 'ok', txt: '✓ Exakt lika för alla' }
        : cmp(s.singles, rSing, true);
    const tRun = cmp(s.maxRun, rRun, true);
    const tQkAw =
      s.quick === 0 && s.away === 0
        ? { cls: 'ok', txt: '✓ Slapp både kort vila och annan grupp' }
        : s.quick === rQk.hi && rQk.hi > 0
          ? {
              cls: 'warn',
              txt: `Kort vila: ${rQk.lo}–${rQk.hi} · annan grupp: ${rAw.lo}–${rAw.hi}`,
            }
          : {
              cls: '',
              txt: `Kollegor: ${rQk.lo}–${rQk.hi} kort vila, ${rAw.lo}–${rAw.hi} annan grupp`,
            };

    meTiles = [
      ['Helger', `${s.we} helgpass${s.canEve ? ` (${s.weEve} kvällar)` : ''}`, tWe],
      ['Kvällspass', s.canEve ? `${s.ev} kvällar` : 'Inga kvällar', tEv],
      [
        'Fredagskvällar',
        s.canEve ? (s.friEve === 0 ? 'Inga' : `${s.friEve} ${s.friEve === 1 ? 'kväll' : 'kvällar'}`) : 'Inga',
        tFri,
      ],
      ['Ledighet i rad & strödagar', `${s.maxOff} d i rad · ${s.singles} strödagar`, tRest],
      ['Arbetsdagar i rad', `Högst ${s.maxRun} dagar`, tRun],
      [
        'Kort vila & annan grupp',
        `${s.quick === 0 ? '0 korta vilor' : s.quick === 1 ? '1 kort vila' : `${s.quick} korta vilor`} · ${
          s.away === 0 ? 'bara egen grupp' : `${s.away} i annan grupp`
        }`,
        tQkAw,
      ],
    ];
    peerDesc = `Jämfört med ${Math.max(0, peers.length - 1)} kollegor i ${M.U[s.unit].name} (${st.pct} %)`;
  }

  const scopeTitle = curC ? `${curC.label} (${pool.length} pers.)` : `alla ${pool.length}`;
  const tableCols: Array<[string, string]> = [
    ['name', 'Personal'],
    ['burden', 'Helhetsbild'],
    ['ev', 'Kvällar'],
    ['we', 'Helg'],
    ['singles', 'Strödagar'],
    ['quick', 'Kort vila'],
    ['maxRun', 'Max i rad'],
    ['away', 'Annan grupp'],
  ];

  return (
    <div className="stack">
      <Card className="p-5">
        <div className="flex flex-wrap items-center gap-4">
          <div className={`fscore${fs.score < 82 ? ' warn' : ''}`}>
            <b className="text-[21px] leading-none font-bold tracking-tight tabular-nums">
              {fs.score}
            </b>
            <span className="mt-0.5 text-[10px] font-semibold opacity-85">av 100</span>
          </div>
          <div className="flex min-w-[260px] flex-1 flex-col gap-1">
            <h2 className="text-[18px]">
              {fs.label} fördelat mellan {scopeTitle}
            </h2>
            <p className="text-[13.5px] leading-relaxed text-[var(--muted)]">
              Här ser du svart på vitt hur helger, kvällar och ledighet fördelas mellan kollegor.
              När pass inte går jämnt ut ser schemat till att ingen får det tyngre på flera saker
              samtidigt.
            </p>
          </div>
        </div>

        {eqChips.length > 0 && (
          <div className="flex flex-col gap-2 border-t border-[var(--line)] pt-3">
            <span className="text-[11.5px] font-semibold tracking-wider text-[var(--ok)] uppercase">
              Exakt lika för alla
            </span>
            <div className="flex flex-wrap gap-1.5">
              {eqChips.map((c) => (
                <span
                  key={c}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[color-mix(in_srgb,var(--ok)_24%,transparent)] bg-[var(--ok-tint)] px-3 py-1 text-[12.5px] font-medium text-[var(--ok)]"
                >
                  {c}
                </span>
              ))}
            </div>
          </div>
        )}

        {cohorts.length > 1 && (
          <nav className="subnav" aria-label="Jämförelsegrupp">
            <button
              type="button"
              data-fcohort="all"
              aria-current={activeCohort === 'all' ? 'true' : undefined}
              onClick={() => setFairCohort('all')}
            >
              Alla ({A.persons.filter((x: AnyObj) => x.n).length})
            </button>
            {cohorts.map((c) => (
              <button
                key={c.key}
                type="button"
                data-fcohort={c.key}
                aria-current={activeCohort === c.key ? 'true' : undefined}
                onClick={() => setFairCohort(c.key)}
              >
                {c.label} ({c.idxs.length})
              </button>
            ))}
          </nav>
        )}
      </Card>

      <section
        ref={meCardRef}
        id="fairMeCard"
        className="flex flex-col gap-3 rounded-xl border-[1.5px] border-[color-mix(in_srgb,var(--accent)_26%,var(--line))] bg-[var(--surface)] px-5 py-4 shadow-[var(--shadow-sm)]"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-[15.5px]">Jämför dig själv med dina kollegor</h3>
          <div className="flex flex-wrap items-center gap-2">
            <select
              id="fairMe"
              aria-label="Välj ditt namn"
              value={validMe}
              onChange={(e) => setFairMe(Number(e.target.value))}
              className="h-9 min-w-[230px] rounded-lg border border-[var(--line-2)] bg-[var(--surface)] px-2.5 text-[13.5px] font-medium text-[var(--ink)]"
            >
              <option value={-1}>Välj ditt namn…</option>
              {M.G.map((G: AnyObj, g: number) => {
                const ps = staffIdx(M, g).filter((p) => A.persons[p].n);
                if (!ps.length) return null;
                return (
                  <optgroup key={G.id} label={`${M.U[G.unit].name} · ${G.name}`}>
                    {ps.map((p) => (
                      <option key={p} value={p}>
                        {M.staff[p].name} ({M.staff[p].pct} %)
                      </option>
                    ))}
                  </optgroup>
                );
              })}
            </select>
            {validMe >= 0 && (
              <>
                <Button
                  variant="primary"
                  id="fairMeOpen"
                  data-p={validMe}
                  onClick={() => onOpenPerson(validMe)}
                >
                  Öppna schema →
                </Button>
                <Button data-fmeclear="1" onClick={() => setFairMe(-1)}>
                  Rensa
                </Button>
              </>
            )}
          </div>
        </div>

        {validMe < 0 ? (
          <p className="text-[13px] leading-relaxed text-[var(--muted)]">
            Välj ditt namn ovan — eller klicka på <b>Jämför</b> vid din rad längst ner — så ser du
            direkt dina helger, kvällar och ledigheter sida vid sida med kollegor som har samma
            tjänstgöringsgrad.
          </p>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-[var(--line)] bg-[var(--surface-2)] px-3.5 py-3">
              <div className="flex items-center gap-2.5">
                <span className="av">{initials(M.staff[validMe].name)}</span>
                <div>
                  <b className="block text-[14.5px]">
                    {M.staff[validMe].name} · {M.G[M.home[validMe]].name}
                  </b>
                  <small className="text-[12.5px] text-[var(--muted)]">{peerDesc}</small>
                </div>
              </div>
              <BalanceBar f={A.persons[validMe].fair} />
            </div>
            <PracticeSummary S={S} M={M} A={A} p={validMe} />
            <div className="grid grid-cols-1 gap-2.5 md:grid-cols-3">
              {meTiles.map(([lab, val, st2]) => {
                const tileTone =
                  st2.cls === 'ok'
                    ? 'border-[color-mix(in_srgb,var(--ok)_24%,transparent)] bg-[var(--ok-tint)]'
                    : st2.cls === 'warn'
                      ? 'border-[color-mix(in_srgb,var(--warn)_24%,transparent)] bg-[var(--warn-tint)]'
                      : 'border-[var(--line)] bg-[var(--surface-2)]';
                const txtTone =
                  st2.cls === 'ok'
                    ? 'font-medium text-[var(--ok)]'
                    : st2.cls === 'warn'
                      ? 'font-medium text-[var(--warn)]'
                      : 'text-[var(--ink-2)]';
                return (
                  <div
                    key={lab}
                    className={`fme-tile flex flex-col gap-0.5 rounded-[10px] border px-3 py-2.5 ${tileTone}`}
                  >
                    <span className="text-[11.5px] font-semibold text-[var(--muted)]">{lab}</span>
                    <b className="text-[15px] font-semibold text-[var(--ink)] tabular-nums">
                      {val}
                    </b>
                    <small className={`text-[12px] ${txtTone}`}>{st2.txt}</small>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </section>

      <Card className="p-5">
        <div>
          <h3 className="text-[15.5px]">Det viktigaste i schemat — punkt för punkt</h3>
          <p className="text-[13px] text-[var(--muted)]">
            Gröna märken visar att skillnaden inte kan bli mindre. Klicka på en prick för att öppna
            personens schema.
          </p>
        </div>

        <div className="flex flex-col">
          {simpleSpec.map(([num, title]) => {
            const r = rByN(num);
            const st = stByN(num);
            if (!r || !st || !st.n) return null;
            const variant =
              st.opt === 'equal' || st.opt === 'min'
                ? 'ok'
                : st.opt === 'tight'
                  ? 'default'
                  : 'warn';
            const bTxt =
              st.opt === 'equal'
                ? '✓ Lika för alla'
                : st.opt === 'min'
                  ? '✓ Så jämnt det går'
                  : st.optLabel;
            return (
              <div
                key={num}
                className="flex flex-col gap-2 border-b border-[var(--line)] py-3 first:pt-0.5 last:border-b-0 last:pb-0.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <b className="text-[14px] font-semibold text-[var(--ink)]">{title}</b>
                  <Badge variant={variant} title={st.optNote}>
                    {bTxt}
                  </Badge>
                </div>
                <div className="text-[13px] text-[var(--ink-2)]">{fairPlainText(r, st)}</div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <FairBuckets r={r} st={st} M={M} labeled onOpenPerson={onOpenPerson} />
                </div>
              </div>
            );
          })}
        </div>

        <details id="fairDetails" className="border-t border-[var(--line)] pt-3">
          <summary className="inline-flex cursor-pointer items-center gap-1.5 rounded-[7px] px-2 py-1 text-[13px] font-semibold text-[var(--accent)] hover:bg-[var(--accent-tint)]">
            Visa alla {A.fair.length} detaljerade siffror (för chef &amp; fack)
          </summary>
          <div className="mt-3 flex flex-col gap-2.5">
            {cats.map(([cid, ctitle]) => (
              <div key={cid} className="flex flex-col gap-1">
                <div className="border-t border-[var(--line)] pt-2 text-[11px] font-semibold tracking-wider text-[var(--faint)] uppercase first:border-t-0 first:pt-0">
                  {ctitle}
                </div>
                {A.fair
                  .filter((r: AnyObj) => r.cat === cid)
                  .map((r: AnyObj) => {
                    const st = statsByRow.get(r.n)!;
                    const avgS = String(Math.round(st.avg * 10) / 10).replace('.', ',');
                    const variant =
                      st.opt === 'equal' || st.opt === 'min'
                        ? 'ok'
                        : st.opt === 'tight'
                          ? 'default'
                          : 'warn';
                    const bTxt =
                      st.opt === 'equal'
                        ? '✓ Lika för alla'
                        : st.opt === 'min'
                          ? '✓ Så jämnt det går'
                          : st.optLabel;
                    const subTxt =
                      st.opt === 'min'
                        ? `${st.sum}/${st.n} → snitt ${avgS}`
                        : r.n === '12'
                          ? `toppvecka i snitt ${avgS} h`
                          : `snitt ${avgS}${r.unit ? ' ' + r.unit : ''}`;
                    return (
                      <div
                        key={r.n}
                        className="grid grid-cols-1 items-center gap-2 border-b border-[var(--line)] py-2.5 last:border-b-0 md:grid-cols-[minmax(180px,240px)_minmax(0,1fr)_150px] md:gap-3.5"
                      >
                        <div className="flex min-w-0 flex-col">
                          <b className="text-[13px] font-medium">{r.paper}</b>
                          <span className="text-[11.5px] leading-snug text-[var(--muted)]">
                            {r.how}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <FairBuckets
                            r={r}
                            st={st}
                            M={M}
                            labeled={false}
                            onOpenPerson={onOpenPerson}
                          />
                        </div>
                        <div className="flex flex-col items-start gap-0.5 md:items-end md:text-right">
                          <Badge variant={variant} title={st.optNote}>
                            {bTxt}
                          </Badge>
                          <small className="text-[11px] text-[var(--muted)] tabular-nums">
                            {subTxt}
                          </small>
                        </div>
                      </div>
                    );
                  })}
              </div>
            ))}
          </div>
        </details>
      </Card>

      <Card className="p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-[15.5px]">Alla kollegor — så väger helheten ut</h3>
            <p className="text-[13px] text-[var(--muted)]">
              Stapeln visar helheten när kvällar, helger, ledighet och vila vägs ihop. Klicka på ett
              namn för att öppna schemat.
            </p>
          </div>
          <Input
            id="fairSearch"
            type="search"
            value={fairQuery}
            onChange={(e) => setFairQuery(e.target.value)}
            placeholder="Sök namn eller grupp…"
            aria-label="Sök personal"
            className="h-[34px] w-full sm:w-[220px]"
          />
        </div>

        <div className="-mx-5 overflow-x-auto px-5">
          <table className="ftbl">
            <thead>
              <tr>
                {tableCols.map(([k, lab]) => {
                  const on = k === fairSort;
                  return (
                    <th key={k}>
                      <button
                        type="button"
                        data-fsort={k}
                        aria-sort={on ? (fairSortDir > 0 ? 'ascending' : 'descending') : undefined}
                        onClick={() => handleSort(k)}
                        className={`inline-flex items-center gap-1 rounded px-1 py-0.5 hover:bg-[var(--surface-2)] hover:text-[var(--ink)] ${
                          on ? 'text-[var(--accent)]' : ''
                        }`}
                      >
                        {lab}
                        {on ? (fairSortDir > 0 ? ' ↑' : ' ↓') : ''}
                      </button>
                    </th>
                  );
                })}
                <th />
              </tr>
            </thead>
            <tbody id="fairTbody">
              {!sorted.length ? (
                <tr>
                  <td colSpan={9} className="!py-4 !text-center text-[var(--muted)]">
                    Ingen personal matchar ”{fairQuery.trim()}”.
                  </td>
                </tr>
              ) : (
                sorted.map((x) => {
                  const p = x.p;
                  const st = M.staff[p];
                  const sel = p === validMe;
                  const pr = personPractice(S, M, A, p);
                  return (
                    <tr key={st.id} className={sel ? 'fme-row' : undefined}>
                      <td>
                        <button
                          type="button"
                          className="who"
                          data-p={p}
                          onClick={() => onOpenPerson(p)}
                        >
                          <span className="av">{initials(st.name)}</span>
                          <span className="nmw">
                            <b>{st.name}</b>
                            <small>
                              {M.G[M.home[p]].name} · {st.pct} %
                            </small>
                          </span>
                        </button>
                      </td>
                      <td>
                        <BalanceBar f={x.fair} />
                        <div className="mt-0.5 text-[12px] leading-snug text-[var(--muted)]">
                          {pr.shortNote}
                        </div>
                      </td>
                      <td>{x.canEve ? x.ev : '–'}</td>
                      <td>
                        {x.we}
                        {x.canEve ? ` (${x.weEve} kv)` : ''}
                      </td>
                      <td>{x.singles}</td>
                      <td>{x.quick}</td>
                      <td>{x.maxRun} d</td>
                      <td>{x.away}</td>
                      <td>
                        <button
                          type="button"
                          data-fme={p}
                          onClick={() => {
                            setFairMe(p);
                            meCardRef.current?.scrollIntoView({
                              behavior: 'smooth',
                              block: 'nearest',
                            });
                          }}
                          className="rounded-md bg-[var(--accent-tint)] px-2 py-0.5 text-[11.5px] font-medium whitespace-nowrap text-[var(--accent)] hover:brightness-95"
                        >
                          {sel ? 'Vald' : 'Jämför'}
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
