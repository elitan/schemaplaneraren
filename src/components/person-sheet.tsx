import { Fragment, useEffect, useRef, useState } from 'react';
import {
  QUICK_REST,
  fairStatsFor,
  fmtDur,
  fmtShort,
  h1,
  hm,
  loPat,
  num,
  parseTime,
  wgIndex,
} from '@/engine/index.js';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet';
import { PracticeSummary } from '@/components/fairness-view';
import {
  LETTERS,
  PCTS,
  awayLabel,
  dLong,
  dShort,
  gFull,
  initials,
  kindClass,
  pct,
  personOrder,
  rangeOf,
  timelinePct,
  type AnyObj,
} from '@/lib/schedule';

interface PersonSheetProps {
  S: AnyObj;
  M: AnyObj;
  A: AnyObj;
  personId: string | null;
  busy: boolean;
  onClose: () => void;
  onStep: (step: number) => void;
  onClickCell: (p: number, d: number, el: HTMLElement) => void;
  onRename: (id: string, name: string) => void;
  onEdit: (fn: (draft: AnyObj) => boolean | void) => boolean;
  onDelete: (id: string) => void;
  onToast: (msg: string) => void;
}

export function PersonSheet({
  S,
  M,
  A,
  personId,
  busy,
  onClose,
  onStep,
  onClickCell,
  onRename,
  onEdit,
  onDelete,
  onToast,
}: PersonSheetProps) {
  const p = personId ? M.staff.findIndex((x: AnyObj) => x.id === personId) : -1;
  const open = p >= 0;
  const x = open ? M.staff[p] : null;
  const [nameInput, setNameInput] = useState('');
  const [earliestInput, setEarliestInput] = useState('');
  const [latestInput, setLatestInput] = useState('');
  const [maxLenInput, setMaxLenInput] = useState('');
  const [delArm, setDelArm] = useState(false);
  const zoneRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!x) return;
    setNameInput(x.name || '');
    setEarliestInput(x.earliest || '');
    setLatestInput(x.latest || '');
    setMaxLenInput(x.maxLen ? String(x.maxLen / 60).replace('.', ',') : '');
    setDelArm(false);
  }, [x?.id, x?.name, x?.earliest, x?.latest, x?.maxLen]);

  if (!open || !x) {
    return <Sheet open={false} onOpenChange={(o) => !o && onClose()} />;
  }

  const s = A.persons[p];
  const hg = M.home[p];
  const dev = s.mins - s.target;
  const same = S.staff.filter((y: AnyObj) => y.group === x.group);
  const teams = [0, 1].map((k) => same.filter((y: AnyObj) => wgIndex(y) === k).length);
  const wk = wgIndex(x);
  const order = personOrder(M);
  const oi = order.indexOf(p);

  // Group issues by text
  const grouped = new Map<string, { sev: string; text: string; d: number; days: string[] }>();
  s.issues.forEach((i: AnyObj) => {
    const g = grouped.get(i.text) || { sev: i.sev, text: i.text, d: i.d, days: [] as string[] };
    if (i.d >= 0 && i.w === undefined) g.days.push(dShort(M.days[i.d]));
    grouped.set(i.text, g);
  });
  const issues = [...grouped.values()]
    .sort((a, b) => (a.sev === 'hard' ? 0 : 1) - (b.sev === 'hard' ? 0 : 1) || a.d - b.d)
    .map((g) => ({ sev: g.sev, text: g.text, when: g.days.join(', ') }));
  if (!M.av[p].length) {
    issues.unshift({
      sev: 'hard',
      text: 'Inga pass passar personens begränsningar. Ändra tiderna nedan.',
      when: '',
    });
  }

  const rec: Array<[string, string]> = [
    ['Pass i hemgruppen', s.n ? `${s.n - s.away} av ${s.n}` : '–'],
    ['Ledighet i block om minst två dagar', pct(s.blockPct)],
    ['Längsta arbetsperiod', `${s.maxRun} dagar`],
    [
      'Långledighet',
      x.lo != null && M.N >= 28
        ? `${loPat(M.loLen)[x.lo >> 1].name} vecka ${Array.from(
            { length: M.NB },
            (_, b) => b * 4 + (1 - wgIndex(x)) + 2 * (x.lo % 2) + 1,
          ).join(' och ')}`
        : '–',
    ],
    ['Längsta ledighet', `${s.maxOff} dagar i rad`],
    ['Pass först eller sist på dagen', s.n ? `${s.edgeN} av ${s.n}` : '–'],
    ['Ensamma lediga dagar', `${s.singles}`],
    [
      `Vila under ${QUICK_REST} timmar mellan två pass`,
      `${s.quick} ${s.quick === 1 ? 'gång' : 'gånger'}`,
    ],
    ['Flest kvällar i rad', `${s.eveRun}`],
    ['Timmar efter 19', `${fmtDur(s.late)} h`],
    [`Veckor med fler än ${M.maxWD} arbetsdagar`, `${s.sixWeeks}`],
    ['Kortaste vila mellan två pass', s.minGap < 1e9 ? `${h1(s.minGap)} h` : '–'],
    ['Kortaste veckovila', s.minWeek < 1e9 ? `${Math.floor(s.minWeek / 60)} h` : '–'],
    ['Kortaste lediga helg, vila i timmar', s.wkRestMin < 1e9 ? `${Math.floor(s.wkRestMin / 60)} h` : '–'],
    [
      'Vila runt ledigheten utöver de lediga dygnen, snitt',
      s.edges ? `${h1(s.edgeRest / (s.edges / 2))} h` : '–',
    ],
  ];

  const peers = s.fair
    ? s.fair.peerIdxs.map((q: number) => A.persons[q])
    : A.persons.filter((y: AnyObj) => y.n);
  const peerTitle = s.fair ? s.fair.peerTitle : 'Jämfört med andra';
  const pctOptions = [...new Set([...PCTS, x.pct])].sort((a, b) => b - a);

  const commitName = (raw: string) => {
    const v = raw.replace(/\s+/g, ' ').trim().slice(0, 60);
    if (!v) {
      setNameInput(x.name);
      onToast('Namnet kan inte vara tomt.');
      return;
    }
    setNameInput(v);
    onRename(x.id, v);
  };

  const commitTime = (k: 'earliest' | 'latest', raw: string) => {
    const trimmed = raw.trim();
    const t = trimmed ? parseTime(trimmed) : null;
    if (trimmed && !t) {
      onToast('Skriv tiden som till exempel 07:00, eller lämna tomt.');
      if (k === 'earliest') setEarliestInput(x.earliest || '');
      else setLatestInput(x.latest || '');
      return;
    }
    const e0 = k === 'earliest' ? t : x.earliest;
    const l0 = k === 'latest' ? t : x.latest;
    if (e0 && l0 && hm(l0) <= hm(e0)) {
      onToast('Senast slut måste vara efter tidigast start.');
      if (k === 'earliest') setEarliestInput(x.earliest || '');
      else setLatestInput(x.latest || '');
      return;
    }
    onEdit((draft) => {
      const target = draft.staff.find((st: AnyObj) => st.id === x.id);
      if (target) target[k] = t;
    });
  };

  const commitMaxLen = (raw: string) => {
    const trimmed = raw.trim();
    const v = trimmed ? num(trimmed, Number.NaN) : null;
    if (trimmed && (!Number.isFinite(v) || v! < 1 || v! > 12)) {
      onToast('Skriv antal timmar, till exempel 6, eller lämna tomt.');
      setMaxLenInput(x.maxLen ? String(x.maxLen / 60).replace('.', ',') : '');
      return;
    }
    onEdit((draft) => {
      const target = draft.staff.find((st: AnyObj) => st.id === x.id);
      if (target) target.maxLen = v ? Math.round(v * 4) * 15 : null;
    });
  };

  return (
    <Sheet open={open} onOpenChange={(o) => !o && onClose()}>
      <SheetContent id="sheet">
        <div className="flex items-center justify-between gap-3">
          <span className="small muted">{gFull(M, hg)}</span>
          <span className="flex gap-0.5">
            <Button
              variant="ghost"
              size="icon"
              data-pstep="-1"
              disabled={oi <= 0}
              title="Föregående person (pil upp)"
              aria-label="Föregående person"
              onClick={() => onStep(-1)}
            >
              ↑
            </Button>
            <Button
              variant="ghost"
              size="icon"
              data-pstep="1"
              disabled={oi < 0 || oi >= order.length - 1}
              title="Nästa person (pil ner)"
              aria-label="Nästa person"
              onClick={() => onStep(1)}
            >
              ↓
            </Button>
            <Button
              variant="ghost"
              id="shEdit"
              onClick={() => zoneRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
            >
              Ändra
            </Button>
            <Button variant="ghost" id="shClose" onClick={onClose}>
              Stäng
            </Button>
          </span>
        </div>

        <div className="flex items-center gap-3.5">
          <span
            id="shAv"
            className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-[var(--surface-3)] text-[15px] font-semibold text-[var(--ink-2)]"
          >
            {initials(x.name)}
          </span>
          <div>
            <SheetTitle id="shName" className="text-[20px] font-semibold">
              {x.name}
            </SheetTitle>
            <span className="small muted">
              {x.pct} % · arbetshelg {wk ? 'jämna' : 'udda'} veckor
            </span>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
          <div className="col-span-2 flex min-w-0 flex-col gap-0.5 rounded-[10px] bg-[var(--surface-2)] px-3 py-2.5 sm:col-span-1">
            <b
              className={`text-[17px] font-semibold tracking-tight whitespace-nowrap tabular-nums ${
                s.hoursOk ? '' : 'text-[var(--bad)]'
              }`}
            >
              {fmtDur(s.mins)} h
            </b>
            <span className="text-[11.5px] text-[var(--muted)]">
              {s.hoursOk
                ? M.NB > 1
                  ? 'exakt rätt timmar varje fyraveckorsperiod'
                  : 'exakt rätt timmar'
                : `av ${fmtDur(s.target)} h (${dev > 0 ? '+' : ''}${fmtDur(dev)})`}
            </span>
          </div>
          <div className="flex min-w-0 flex-col gap-0.5 rounded-[10px] bg-[var(--surface-2)] px-3 py-2.5">
            <b className="text-[17px] font-semibold tabular-nums">{s.n}</b>
            <span className="text-[11.5px] text-[var(--muted)]">pass</span>
          </div>
          <div className="flex min-w-0 flex-col gap-0.5 rounded-[10px] bg-[var(--surface-2)] px-3 py-2.5">
            <b className="text-[17px] font-semibold tabular-nums">{s.ev}</b>
            <span className="text-[11.5px] text-[var(--muted)]">kvällar</span>
          </div>
          <div className="flex min-w-0 flex-col gap-0.5 rounded-[10px] bg-[var(--surface-2)] px-3 py-2.5">
            <b className="text-[17px] font-semibold tabular-nums">{s.we}</b>
            <span className="text-[11.5px] text-[var(--muted)]">helgpass</span>
          </div>
          <div className="flex min-w-0 flex-col gap-0.5 rounded-[10px] bg-[var(--surface-2)] px-3 py-2.5">
            <b className="text-[17px] font-semibold tabular-nums">{s.maxOff} d</b>
            <span className="text-[11.5px] text-[var(--muted)]">längst ledig i sträck</span>
          </div>
        </div>

        <div className="flex flex-col gap-2.5">
          <h3 className="text-[12px] font-semibold text-[var(--muted)]">Hela perioden</h3>
          <div className="cal">
            <span />
            {LETTERS.map((l, idx) => (
              <span key={idx} className="text-center text-[10.5px] text-[var(--faint)]">
                {l}
              </span>
            ))}
            {Array.from({ length: M.WK }, (_, w) => (
              <Fragment key={w}>
                <span className="self-center text-[11px] text-[var(--muted)]">V{w + 1}</span>
                {Array.from({ length: 7 }, (_, off) => {
                  const d = w * 7 + off;
                  const i = p * M.N + d;
                  const v = M.row[p][d];
                  const dy = M.days[d];
                  const sv = v >= 0 ? M.sh.V[v] : null;
                  const aw = v >= 0 ? awayLabel(M, p, d) : '';
                  const tl = v >= 0 ? timelinePct(S, M, v) : null;
                  const cls = [
                    'cc',
                    v >= 0 ? `sh ${kindClass(M, v)}` : dy.we ? 'we' : '',
                    A.flags[i] === 2 ? 'flag' : '',
                  ]
                    .filter(Boolean)
                    .join(' ');
                  return (
                    <button
                      key={d}
                      type="button"
                      className={cls}
                      data-p={p}
                      data-d={d}
                      aria-label={`${dLong(dy)}${sv ? ', ' + rangeOf(M, v) : ', ledig'}${
                        aw ? ', i ' + aw : ''
                      }`}
                      onClick={(e) => {
                        if (busy) return;
                        e.stopPropagation();
                        onClickCell(p, d, e.currentTarget);
                      }}
                    >
                      {sv && (
                        <>
                          <span className="max-w-full truncate text-[10.5px] leading-[1.2] font-semibold tabular-nums">
                            {fmtShort(sv.st)}–
                          </span>
                          <span className="max-w-full truncate text-[10.5px] leading-[1.2] font-semibold tabular-nums">
                            {fmtShort(sv.en)}
                          </span>
                        </>
                      )}
                      {aw && (
                        <span className="max-w-full truncate text-[9.5px] font-medium opacity-85">
                          {aw}
                        </span>
                      )}
                      {sv && tl && (
                        <span className="tl" aria-hidden="true">
                          <i
                            style={{
                              left: `${tl.left.toFixed(1)}%`,
                              width: `${tl.width.toFixed(1)}%`,
                            }}
                          />
                        </span>
                      )}
                    </button>
                  );
                })}
              </Fragment>
            ))}
          </div>
          <p className="small muted">
            {s.weeks.map((h: number, w: number) => `V${w + 1} ${fmtDur(h)} h`).join(' · ')}
          </p>
        </div>

        <div className="flex flex-col gap-2.5">
          <h3 className="text-[12px] font-semibold text-[var(--muted)]">Att titta på</h3>
          {issues.length ? (
            <ul className="m-0 flex list-none flex-col p-0">
              {issues.map((it, idx) => (
                <li
                  key={idx}
                  className="flex items-baseline gap-2.5 border-b border-[var(--line)] py-1.5 text-[13px] last:border-b-0"
                >
                  <i className={`sev ${it.sev}`} />
                  <span>{it.text}</span>
                  <span className="ml-auto text-[12px] whitespace-nowrap text-[var(--muted)]">
                    {it.when}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="small muted">Inget att anmärka.</p>
          )}
        </div>

        {s.n > 0 && (
          <div className="flex flex-col gap-2.5">
            <h3 className="text-[12px] font-semibold text-[var(--muted)]">{peerTitle}</h3>
            <PracticeSummary S={S} M={M} A={A} p={p} showBar singleCol />
            <details className="border-t border-[var(--line)] pt-2">
              <summary className="inline-flex cursor-pointer items-center gap-1.5 rounded-[7px] px-2 py-1 text-[13px] font-semibold text-[var(--accent)] hover:bg-[var(--accent-tint)]">
                Visa alla {A.fair.length} siffror mot kollegor
              </summary>
              <ul className="m-0 mt-2 flex list-none flex-col p-0">
                {A.fair.map((r: AnyObj) => {
                  if (r.eve && !s.canEve) {
                    return (
                      <li
                        key={r.n}
                        className="flex items-baseline gap-2.5 border-b border-[var(--line)] py-1.5 text-[13px] last:border-b-0"
                      >
                        <span>{r.paper}</span>
                        <span className="ml-auto text-[var(--muted)]">– · arbetar inte kväll</span>
                      </li>
                    );
                  }
                  const st2 = fairStatsFor(peers, r);
                  const v = r.f(s);
                  const avgS = String(Math.round(st2.avg * 10) / 10).replace('.', ',');
                  const optTag =
                    st2.opt === 'equal'
                      ? 'lika för alla'
                      : st2.opt === 'min'
                        ? `så jämnt det går (${st2.lo}–${st2.hi})`
                        : `snitt ${avgS}, alla ${st2.lo}–${st2.hi}`;
                  return (
                    <li
                      key={r.n}
                      className="flex items-baseline gap-2.5 border-b border-[var(--line)] py-1.5 text-[13px] last:border-b-0"
                    >
                      <span>{r.paper}</span>
                      <span className="ml-auto font-medium whitespace-nowrap tabular-nums">
                        {v}
                        {r.unit || ''}
                        <span className="font-normal text-[var(--muted)]"> · {optTag}</span>
                      </span>
                    </li>
                  );
                })}
              </ul>
            </details>
          </div>
        )}

        <div className="flex flex-col gap-2.5">
          <h3 className="text-[12px] font-semibold text-[var(--muted)]">Återhämtning</h3>
          <ul className="m-0 flex list-none flex-col p-0">
            {rec.map(([label, val]) => (
              <li
                key={label}
                className="flex items-baseline gap-2.5 border-b border-[var(--line)] py-1.5 text-[13px] last:border-b-0"
              >
                <span>{label}</span>
                <span className="ml-auto font-medium whitespace-nowrap tabular-nums">{val}</span>
              </li>
            ))}
          </ul>
        </div>

        <section
          ref={zoneRef}
          id="shZone"
          aria-label="Ändra uppgifter och begränsningar"
          className="mt-1.5 flex scroll-mt-3 flex-col gap-4 rounded-[14px] border border-[var(--line)] bg-[var(--surface-2)] px-4 pt-4 pb-5"
        >
          <div>
            <h3 className="text-[15px] font-semibold text-[var(--ink)]">
              Ändra uppgifter och begränsningar
            </h3>
            <p className="text-[12px] text-[var(--muted)]">
              Ändringar sparas direkt, och schemat läggs om när du klickar Uppdatera schemat.
            </p>
          </div>

          <div className="flex flex-col gap-2">
            <h4 className="m-0 text-[12px] font-semibold text-[var(--muted)]">Uppgifter</h4>
            <div className="form">
              <div className="frow">
                <label htmlFor="pf-name">Namn</label>
                <input
                  id="pf-name"
                  className="finput"
                  value={nameInput}
                  onChange={(e) => setNameInput(e.target.value)}
                  onBlur={(e) => commitName(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && commitName(e.currentTarget.value)}
                  autoComplete="off"
                />
              </div>
              <div className="frow">
                <label htmlFor="pf-pct">Tjänstgöringsgrad</label>
                <select
                  id="pf-pct"
                  value={x.pct}
                  onChange={(e) => {
                    const val = Math.max(5, Math.min(100, Math.round(num(e.target.value, x.pct))));
                    onEdit((draft) => {
                      const target = draft.staff.find((st: AnyObj) => st.id === x.id);
                      if (target) target.pct = val;
                    });
                  }}
                >
                  {pctOptions.map((v) => (
                    <option key={v} value={v}>
                      {v} %
                    </option>
                  ))}
                </select>
              </div>
              <div className="frow">
                <label htmlFor="pf-group">Hemgrupp</label>
                <select
                  id="pf-group"
                  value={x.group}
                  onChange={(e) => {
                    const val = e.target.value;
                    onEdit((draft) => {
                      const target = draft.staff.find((st: AnyObj) => st.id === x.id);
                      if (target) target.group = val;
                    });
                  }}
                >
                  {S.settings.units.map((u: AnyObj) => (
                    <optgroup key={u.id} label={u.name}>
                      {u.groups.map((g: AnyObj) => (
                        <option key={g.id} value={g.id}>
                          {u.name} {g.name}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </div>
            </div>
            <p className="text-[12px] text-[var(--muted)]">
              Helgerna fördelas av systemet: i {M.G[hg].name} arbetar {teams[0]} udda och{' '}
              {teams[1]} jämna veckors helger, så att alla arbetar lika många. Behöver {x.name} en
              viss helg ledig, klicka på lördagen eller söndagen i schemat och välj Ledig. Då hamnar{' '}
              {x.name} i laget som är ledigt den helgen.
            </p>
          </div>

          <div className="flex flex-col gap-2">
            <h4 className="m-0 text-[12px] font-semibold text-[var(--muted)]">Begränsningar</h4>
            <div className="form">
              <div className="frow">
                <label htmlFor="pf-earliest">Börjar tidigast</label>
                <input
                  id="pf-earliest"
                  className="time"
                  value={earliestInput}
                  placeholder="–"
                  onChange={(e) => setEarliestInput(e.target.value)}
                  onBlur={(e) => commitTime('earliest', e.target.value)}
                />
              </div>
              <div className="frow">
                <label htmlFor="pf-latest">Slutar senast</label>
                <input
                  id="pf-latest"
                  className="time"
                  value={latestInput}
                  placeholder="–"
                  onChange={(e) => setLatestInput(e.target.value)}
                  onBlur={(e) => commitTime('latest', e.target.value)}
                />
              </div>
              <div className="frow">
                <label htmlFor="pf-maxLen">Längsta pass, timmar</label>
                <input
                  id="pf-maxLen"
                  className="time"
                  value={maxLenInput}
                  placeholder="–"
                  onChange={(e) => setMaxLenInput(e.target.value)}
                  onBlur={(e) => commitMaxLen(e.target.value)}
                />
              </div>
            </div>
            <p className="text-[12px] text-[var(--muted)]">
              Tomt betyder ingen begränsning.{' '}
              {M.rules.lend === 'aldrig'
                ? 'Under Inställningar är utlåning mellan grupper avstängd, så personen jobbar bara i hemgruppen.'
                : `Motorn lägger passen i hemgruppen och lånar ut personen till en annan grupp i ${M.U[M.unit[p]].name} ${
                    M.rules.lend === 'fritt'
                      ? 'när det ger ett bättre schema'
                      : 'bara när bemanningen kräver det'
                  }.`}
            </p>
          </div>

          <div>
            <Button
              variant={delArm ? 'destructiveArmed' : 'destructive'}
              data-del={x.id}
              onClick={() => {
                if (!delArm) {
                  setDelArm(true);
                  return;
                }
                setDelArm(false);
                onDelete(x.id);
              }}
            >
              {delArm ? `Klicka igen för att ta bort ${x.name}` : `Ta bort ${x.name}`}
            </Button>
          </div>
        </section>
      </SheetContent>
    </Sheet>
  );
}
