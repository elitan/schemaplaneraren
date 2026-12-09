import { useState } from 'react';
import { ChevronDown, Minus, Plus, X } from 'lucide-react';
import {
  ACCENTS,
  DAILY_REST,
  DEFAULT_CURVE,
  LEND_LABEL,
  LO_LENS,
  WEEKLY_REST,
  WEEK_OPTIONS,
  fmtDur,
  fmtH,
  fmtHM,
  fmtShort,
  hm,
  num,
  parseTime,
} from '@/engine/index.js';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
  allGroups,
  clone,
  curveSegs,
  dropCodes,
  nextId,
  type AnyObj,
} from '@/lib/schedule';

const RULE_LIMITS: Record<string, [number, number, number]> = {
  maxRow: [3, 7, 1],
  maxWeekDays: [4, 7, 1],
};

function CurveChart({
  pts,
  d0,
  d1,
  label,
  hlIdx,
}: {
  pts: Array<[string, number]>;
  d0: number;
  d1: number;
  label: string;
  hlIdx: number | null;
}) {
  const segs = curveSegs(pts, d0, d1);
  const mx = Math.max(2, ...segs.map((s) => s.need));
  const step = mx > 12 ? 4 : mx > 4 ? 2 : 1;
  const x = (t: number) => ((t - d0) / (d1 - d0)) * 100;
  const y = (n: number) => 100 - (n / mx) * 100;
  const f = (v: number) => v.toFixed(2);

  const yTicks: number[] = [];
  for (let n = 0; n <= mx; n += step) yTicks.push(n);
  const xTicks: number[] = [];
  for (let t = Math.ceil(d0 / 120) * 120; t <= d1; t += 120) xTicks.push(t);

  const path = segs
    .map((s, i) => `${i ? 'L' : 'M'}${f(x(s.a))} ${f(y(s.need))}L${f(x(s.b))} ${f(y(s.need))}`)
    .join('');

  const labels: Array<{ left: number; bottom: number; need: number; key: number }> = [];
  segs.forEach((s, i) => {
    if (!s.need || (i > 0 && segs[i - 1].need === s.need)) return;
    let e = i;
    while (e + 1 < segs.length && segs[e + 1].need === s.need) e++;
    if (segs[e].b - s.a >= (d1 - d0) * 0.06) {
      labels.push({
        key: i,
        left: (x(s.a) + x(segs[e].b)) / 2,
        bottom: 100 - y(s.need),
        need: s.need,
      });
    }
  });

  return (
    <div className="cvchart" role="img" aria-label={label}>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <linearGradient id="cvFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" style={{ stopColor: 'var(--accent)', stopOpacity: 0.18 }} />
            <stop offset="1" style={{ stopColor: 'var(--accent)', stopOpacity: 0.03 }} />
          </linearGradient>
        </defs>
        {yTicks.map((n) => (
          <line
            key={n}
            x1="0"
            x2="100"
            y1={f(y(n))}
            y2={f(y(n))}
            className={n ? 'cg' : 'c0'}
            vectorEffect="non-scaling-stroke"
          />
        ))}
        {segs.map((s, idx) =>
          s.i != null ? (
            <rect
              key={idx}
              x={f(x(s.a))}
              y="0"
              width={f(x(s.b) - x(s.a))}
              height="100"
              className={`cb${hlIdx === s.i ? ' hl' : ''}`}
              data-cvi={s.i}
            />
          ) : null,
        )}
        <path d={`${path}L100 100L0 100Z`} fill="url(#cvFill)" />
        <path d={path} className="cl" vectorEffect="non-scaling-stroke" />
      </svg>
      {yTicks
        .filter((n) => n > 0)
        .map((n) => (
          <span key={`y-${n}`} className="cy" style={{ bottom: `${f(100 - y(n))}%` }}>
            {n}
          </span>
        ))}
      {labels.map((lb) => (
        <span
          key={`v-${lb.key}`}
          className="cv"
          style={{ left: `${f(lb.left)}%`, bottom: `${f(lb.bottom)}%` }}
        >
          {lb.need}
        </span>
      ))}
      {xTicks.map((t) => (
        <span key={`x-${t}`} className="cx" style={{ left: `${f(x(t))}%` }}>
          {fmtShort(t)}
        </span>
      ))}
    </div>
  );
}

interface SettingsViewProps {
  S: AnyObj;
  A: AnyObj;
  busy: boolean;
  onEdit: (fn: (draft: AnyObj) => boolean | void, opts?: { stale?: boolean }) => boolean;
  onSolveNew: () => void;
  onSaveBackup: () => void;
  onOpenBackup: () => void;
  onLoadDemo: () => void;
  onResetAll: () => void;
  onToast: (msg: string, withUndo?: boolean) => void;
}

export function SettingsView({
  S,
  A,
  busy,
  onEdit,
  onSolveNew,
  onSaveBackup,
  onOpenBackup,
  onLoadDemo,
  onResetAll,
  onToast,
}: SettingsViewProps) {
  const st = S.settings;
  const gs = allGroups(S);
  const [cvGState, setCvGState] = useState<string>(gs[0]?.id || '');
  const [cvW, setCvW] = useState<'weekday' | 'weekend'>('weekday');
  const [hlIdx, setHlIdx] = useState<number | null>(null);
  const [resetArm, setResetArm] = useState(false);

  const cvG = gs.some((g) => g.id === cvGState) ? cvGState : gs[0]?.id || '';
  const curG = gs.find((g) => g.id === cvG) || gs[0];
  const pts: Array<[string, number]> = (st.curves[cvG] && st.curves[cvG][cvW]) || [];
  const d0 = hm(st.day.start);
  const d1 = hm(st.day.end);
  const other = cvW === 'weekday' ? 'helg' : 'vardag';
  const many = st.units.length > 1;
  const R = st.rules;
  const lawN = A.dailyV + A.weeklyV;
  const hrs = (m: number) => fmtH(Math.round(m / 15) / 4);
  const staffIn = (gid: string) => S.staff.filter((x: AnyObj) => x.group === gid).length;
  const allIds = () => [
    ...st.units.map((u: AnyObj) => u.id),
    ...st.units.flatMap((u: AnyObj) => u.groups.map((g: AnyObj) => g.id)),
  ];

  const colMap: Record<string, string> = { ok: 'ok', warn: 'vik', bad: 'hard' };
  const renderRuleList = (list: AnyObj[]) =>
    list.map((x) => (
      <div
        key={x.n}
        className="grid grid-cols-[30px_1fr] gap-x-2.5 gap-y-0.5 border-b border-[var(--line)] py-2.5 last:border-b-0"
      >
        <span className="text-[12.5px] text-[var(--faint)] tabular-nums">{x.n}</span>
        <span className="text-[13px] font-medium">{x.paper}</span>
        <span className="col-start-2 flex items-baseline gap-1.5 text-[12.5px] text-[var(--ink-2)]">
          <i className={`sev ${colMap[x.st]}`} />
          {x.val}
        </span>
        <span className="col-start-2 text-[12px] text-[var(--muted)]">{x.how}</span>
      </div>
    ));

  return (
    <div id="tab-regler" className="stack">
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
        {/* Left column */}
        <div className="stack">
          <Card>
            <h2 className="text-[15px]">Bemanning</h2>

            {gs.length > 1 && (
              <nav
                className="-mx-4 flex flex-wrap gap-x-6 border-b border-[var(--line)] px-1.5"
                aria-label="Grupp"
              >
                {st.units.map((u: AnyObj) => (
                  <div key={u.id} className="flex flex-col gap-0.5">
                    {many && (
                      <span className="px-2.5 text-[11px] font-semibold tracking-wider text-[var(--faint)] uppercase">
                        {u.name}
                      </span>
                    )}
                    <div className="flex">
                      {u.groups.map((g: AnyObj) => (
                        <button
                          key={g.id}
                          type="button"
                          data-cvg={g.id}
                          aria-current={g.id === cvG ? 'true' : undefined}
                          aria-label={many ? `${u.name} ${g.name}` : undefined}
                          onClick={() => setCvGState(g.id)}
                          className={`relative h-9 px-2.5 text-[13.5px] font-medium whitespace-nowrap ${
                            g.id === cvG
                              ? 'text-[var(--ink)] after:absolute after:right-2.5 after:-bottom-px after:left-2.5 after:h-0.5 after:rounded after:bg-[var(--accent)]'
                              : 'text-[var(--muted)] hover:text-[var(--ink)]'
                          }`}
                        >
                          {g.name}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </nav>
            )}

            <nav className="-mt-1 -ml-2.5 flex gap-1" aria-label="Dagar">
              {(
                [
                  ['weekday', 'Vardag', 'mån–fre'],
                  ['weekend', 'Helg', 'lör–sön'],
                ] as const
              ).map(([k, l, sub]) => (
                <button
                  key={k}
                  type="button"
                  data-cvw={k}
                  aria-current={k === cvW ? 'true' : undefined}
                  onClick={() => setCvW(k)}
                  className={`relative inline-flex h-8 items-baseline gap-1.5 px-2.5 text-[13px] font-medium ${
                    k === cvW
                      ? 'text-[var(--ink)] after:absolute after:right-2.5 after:bottom-0 after:left-2.5 after:h-0.5 after:rounded after:bg-[var(--accent)]'
                      : 'text-[var(--muted)] hover:text-[var(--ink)]'
                  }`}
                >
                  {l}
                  <span className="text-[12px] font-normal text-[var(--faint)]">{sub}</span>
                </button>
              ))}
            </nav>

            {curG && (
              <CurveChart
                pts={pts}
                d0={d0}
                d1={d1}
                label={`Bemanningskurva ${curG.unit.name} ${curG.name}, ${
                  cvW === 'weekday' ? 'vardag' : 'helg'
                }`}
                hlIdx={hlIdx}
              />
            )}

            <div>
              <div className="grid grid-cols-[1fr_auto_28px] items-center gap-2 border-b border-[var(--line)] px-1 pb-2 text-[11px] font-semibold tracking-wider text-[var(--faint)] uppercase">
                <span>Tid</span>
                <span className="text-center">Minst antal</span>
                <span />
              </div>

              {pts.length === 0 ? (
                <div className="border-b border-[var(--line)] px-1 py-3.5 text-[13px] text-[var(--muted)]">
                  Ingen bemanning. Lägg till en tid.
                </div>
              ) : (
                pts.map(([t, n], i) => (
                  <div
                    key={`${cvG}-${cvW}-${i}-${t}`}
                    data-cvi={i}
                    onMouseEnter={() => setHlIdx(i)}
                    onMouseLeave={() => setHlIdx(null)}
                    className={`group grid min-h-[46px] grid-cols-[1fr_auto_28px] items-center gap-2 border-b border-[var(--line)] px-1 transition-colors ${
                      hlIdx === i ? 'bg-[var(--surface-2)]' : ''
                    }`}
                  >
                    <span className="flex items-center gap-1.5 text-[13.5px] text-[var(--faint)] tabular-nums">
                      <input
                        data-cvt={i}
                        defaultValue={t}
                        aria-label="Från klockan"
                        onBlur={(e) => {
                          const tm = parseTime(e.target.value);
                          const m0 = tm ? hm(tm) : Number.NaN;
                          if (!tm || m0 < d0 || m0 >= d1) {
                            onToast(`Skriv en tid mellan ${st.day.start} och ${st.day.end}.`);
                            e.target.value = t;
                            return;
                          }
                          if (pts.some((x, j) => j !== i && hm(x[0]) === m0)) {
                            onToast(`${tm} finns redan i kurvan.`);
                            e.target.value = t;
                            return;
                          }
                          if (tm !== t) {
                            onEdit((draft) => {
                              draft.settings.curves[cvG][cvW][i][0] = tm;
                            });
                          }
                        }}
                        className="h-[30px] w-[56px] rounded-[7px] bg-[var(--surface-2)] text-center font-medium text-[var(--ink)] tabular-nums hover:bg-[var(--surface-3)]"
                      />
                      – {i + 1 < pts.length ? pts[i + 1][0] : st.day.end}
                    </span>

                    <span className="inline-flex items-center gap-0.5">
                      <button
                        type="button"
                        data-cvd={`${i}:-1`}
                        aria-label={`En färre från ${t}`}
                        disabled={n <= 0}
                        onClick={() => {
                          const v = Math.max(0, n - 1);
                          if (v !== n) {
                            onEdit((draft) => {
                              draft.settings.curves[cvG][cvW][i][1] = v;
                            });
                          }
                        }}
                        className="grid h-7 w-7 place-items-center rounded-[7px] text-[var(--muted)] hover:bg-[var(--surface-3)] hover:text-[var(--ink)] disabled:opacity-30"
                      >
                        <Minus className="h-3 w-3" />
                      </button>
                      <input
                        data-cvn={i}
                        key={`${cvG}-${cvW}-${i}-${n}`}
                        defaultValue={n}
                        inputMode="numeric"
                        aria-label={`Minst antal personer från ${t}`}
                        onBlur={(e) => {
                          const v = Math.round(num(e.target.value, Number.NaN));
                          if (!Number.isFinite(v) || v < 0 || v > 30) {
                            onToast('Skriv ett antal mellan 0 och 30.');
                            e.target.value = String(n);
                            return;
                          }
                          if (v !== n) {
                            onEdit((draft) => {
                              draft.settings.curves[cvG][cvW][i][1] = v;
                            });
                          }
                        }}
                        className="h-[30px] w-[34px] rounded-[7px] bg-transparent text-center text-[15px] font-semibold text-[var(--ink)] tabular-nums hover:bg-[var(--surface-3)] focus:bg-[var(--surface-3)]"
                      />
                      <button
                        type="button"
                        data-cvd={`${i}:1`}
                        aria-label={`En fler från ${t}`}
                        disabled={n >= 30}
                        onClick={() => {
                          const v = Math.min(30, n + 1);
                          if (v !== n) {
                            onEdit((draft) => {
                              draft.settings.curves[cvG][cvW][i][1] = v;
                            });
                          }
                        }}
                        className="grid h-7 w-7 place-items-center rounded-[7px] text-[var(--muted)] hover:bg-[var(--surface-3)] hover:text-[var(--ink)] disabled:opacity-30"
                      >
                        <Plus className="h-3 w-3" />
                      </button>
                    </span>

                    <button
                      type="button"
                      data-cvrm={i}
                      title="Ta bort tiden"
                      aria-label={`Ta bort ${t}`}
                      onClick={() =>
                        onEdit((draft) => {
                          draft.settings.curves[cvG][cvW].splice(i, 1);
                        })
                      }
                      className="grid h-7 w-7 place-items-center rounded-[7px] text-[var(--faint)] opacity-60 hover:bg-[var(--bad-tint)] hover:text-[var(--bad)] group-hover:opacity-100"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                ))
              )}
            </div>

            <div className="-mx-2 -mt-1 flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                id="cvAdd"
                onClick={() => {
                  const segs = curveSegs(pts, d0, d1);
                  const lg = segs.reduce((a, x) => (x.b - x.a > a.b - a.a ? x : a), segs[0]);
                  const m0 = Math.round((lg.a + lg.b) / 60) * 30;
                  if (pts.some((x) => hm(x[0]) === m0) || lg.b - lg.a < 60) {
                    onToast('Det finns ingen plats för en ny tid. Ändra en befintlig.');
                    return;
                  }
                  onEdit((draft) => {
                    draft.settings.curves[cvG][cvW].push([fmtHM(m0), lg.need]);
                  });
                }}
                className="inline-flex h-[30px] items-center gap-1.5 rounded-[7px] px-2 text-[12.5px] font-medium text-[var(--accent)] hover:bg-[var(--surface-2)]"
              >
                <Plus className="h-3 w-3" />
                Lägg till tid
              </button>
              <span className="flex flex-wrap">
                <button
                  type="button"
                  id="cvCopyW"
                  onClick={() => {
                    const to = cvW === 'weekday' ? 'weekend' : 'weekday';
                    onEdit((draft) => {
                      draft.settings.curves[cvG][to] = clone(draft.settings.curves[cvG][cvW]);
                    });
                    onToast(`Kurvan är kopierad till ${other}`, true);
                  }}
                  className="h-[30px] rounded-[7px] px-2 text-[12.5px] font-medium text-[var(--muted)] hover:bg-[var(--surface-2)] hover:text-[var(--ink)]"
                >
                  Kopiera till {other}
                </button>
                {curG && curG.unit.groups.length > 1 && (
                  <button
                    type="button"
                    id="cvCopyU"
                    title={`Samma kurva för ${cvW === 'weekday' ? 'vardag' : 'helg'} i alla grupper i ${curG.unit.name}`}
                    onClick={() => {
                      onEdit((draft) => {
                        const u = draft.settings.units.find((x: AnyObj) =>
                          x.groups.some((g: AnyObj) => g.id === cvG),
                        );
                        u?.groups.forEach((g: AnyObj) => {
                          if (g.id !== cvG)
                            draft.settings.curves[g.id][cvW] = clone(
                              draft.settings.curves[cvG][cvW],
                            );
                        });
                      });
                      onToast(`Kurvan gäller nu alla grupper i ${curG.unit.name}`, true);
                    }}
                    className="h-[30px] rounded-[7px] px-2 text-[12.5px] font-medium text-[var(--muted)] hover:bg-[var(--surface-2)] hover:text-[var(--ink)]"
                  >
                    Kopiera till hela {curG.unit.name}
                  </button>
                )}
              </span>
            </div>

            <p className="text-[12px] text-[var(--muted)]">
              Varje tid gäller fram till nästa. Motorn väljer passens start och slut så att kurvan
              täcks, och lägger personal utöver kurvan helst på dagen.
            </p>
          </Card>

          <Card>
            <h2 className="text-[15px]">Arbetsdag och pass</h2>
            <div className="form">
              <div className="frow">
                <label htmlFor="st-d0">Arbetsdagen börjar</label>
                <input
                  id="st-d0"
                  key={`d0-${st.day.start}`}
                  className="time"
                  defaultValue={st.day.start}
                  onBlur={(e) => {
                    const tm = parseTime(e.target.value);
                    if (!tm || tm === '24:00') {
                      onToast('Skriv tiden som till exempel 06:45.');
                      e.target.value = st.day.start;
                      return;
                    }
                    if (hm(tm) < 300) {
                      onToast('Arbetsdagen kan börja tidigast 05:00. Nattpass finns inte.');
                      e.target.value = st.day.start;
                      return;
                    }
                    if (hm(st.day.end) - hm(tm) < 180) {
                      onToast('Arbetsdagen måste vara minst tre timmar.');
                      e.target.value = st.day.start;
                      return;
                    }
                    if (tm !== st.day.start) {
                      onEdit((draft) => {
                        draft.settings.day.start = tm;
                      });
                    }
                  }}
                />
              </div>
              <div className="frow">
                <label htmlFor="st-d1">Arbetsdagen slutar</label>
                <input
                  id="st-d1"
                  key={`d1-${st.day.end}`}
                  className="time"
                  defaultValue={st.day.end}
                  onBlur={(e) => {
                    const tm = parseTime(e.target.value);
                    if (!tm) {
                      onToast('Skriv tiden som till exempel 06:45.');
                      e.target.value = st.day.end;
                      return;
                    }
                    if (hm(tm) - hm(st.day.start) < 180) {
                      onToast('Arbetsdagen måste vara minst tre timmar.');
                      e.target.value = st.day.end;
                      return;
                    }
                    if (tm !== st.day.end) {
                      onEdit((draft) => {
                        draft.settings.day.end = tm;
                      });
                    }
                  }}
                />
              </div>
              <div className="frow">
                <label htmlFor="st-smin">Kortaste pass, timmar</label>
                <input
                  id="st-smin"
                  key={`smin-${st.shift.min}`}
                  className="time"
                  defaultValue={hrs(st.shift.min)}
                  onBlur={(e) => {
                    const v = num(e.target.value, Number.NaN);
                    if (!Number.isFinite(v) || v < 2 || v > 12) {
                      onToast('Skriv antal timmar mellan 2 och 12, till exempel 9,5.');
                      e.target.value = hrs(st.shift.min);
                      return;
                    }
                    const mins = Math.round(v * 4) * 15;
                    if (mins > st.shift.max) {
                      onToast('Kortaste pass kan inte vara längre än längsta pass.');
                      e.target.value = hrs(st.shift.min);
                      return;
                    }
                    if (mins !== st.shift.min) {
                      onEdit((draft) => {
                        draft.settings.shift.min = mins;
                      });
                    }
                  }}
                />
              </div>
              <div className="frow">
                <label htmlFor="st-smax">Längsta pass, timmar</label>
                <input
                  id="st-smax"
                  key={`smax-${st.shift.max}`}
                  className="time"
                  defaultValue={hrs(st.shift.max)}
                  onBlur={(e) => {
                    const v = num(e.target.value, Number.NaN);
                    if (!Number.isFinite(v) || v < 2 || v > 12) {
                      onToast('Skriv antal timmar mellan 2 och 12, till exempel 9,5.');
                      e.target.value = hrs(st.shift.max);
                      return;
                    }
                    const mins = Math.round(v * 4) * 15;
                    if (mins < st.shift.min) {
                      onToast('Kortaste pass kan inte vara längre än längsta pass.');
                      e.target.value = hrs(st.shift.max);
                      return;
                    }
                    if (mins !== st.shift.max) {
                      onEdit((draft) => {
                        draft.settings.shift.max = mins;
                      });
                    }
                  }}
                />
              </div>
            </div>
            <p className="text-[12px] text-[var(--muted)]">
              Motorn väljer varje pass start och slut inom arbetsdagen, på hela och halva timmar och
              kurvans egna tider. Passets längd räknas med rast: pass över 5 timmar har 30 minuters
              rast och pass över 10 timmar en timme.
            </p>
          </Card>
        </div>

        {/* Right column */}
        <div className="stack">
          <Card>
            <h2 className="text-[15px]">Verksamhet</h2>
            <div className="form">
              <div className="frow">
                <label htmlFor="st-org">Namn</label>
                <input
                  id="st-org"
                  key={`org-${st.orgName}`}
                  className="finput wide"
                  defaultValue={st.orgName}
                  placeholder="Till exempel Solgårdens äldreboende"
                  autoComplete="off"
                  onBlur={(e) => {
                    const v = e.target.value.replace(/\s+/g, ' ').trim().slice(0, 60);
                    if (v === st.orgName) return;
                    onEdit(
                      (draft) => {
                        draft.settings.orgName = v;
                      },
                      { stale: false },
                    );
                  }}
                />
              </div>
              <div className="frow">
                <span>Färg</span>
                <span className="flex flex-wrap gap-2">
                  {ACCENTS.map(([c, n]) => (
                    <button
                      key={c}
                      type="button"
                      className={`swatch${st.accent === c ? ' on' : ''}`}
                      data-accent={c}
                      style={{ '--c': c } as React.CSSProperties}
                      title={n}
                      aria-label={n}
                      aria-pressed={st.accent === c}
                      onClick={() =>
                        onEdit(
                          (draft) => {
                            draft.settings.accent = c;
                          },
                          { stale: false },
                        )
                      }
                    />
                  ))}
                </span>
              </div>
            </div>
            <p className="text-[12px] text-[var(--muted)]">
              Namnet visas i toppfältet och i Excel-filen.
            </p>
          </Card>

          <Card>
            <h2 className="text-[15px]">Grundschema</h2>
            <div className="form">
              <div className="frow">
                <span>Längd</span>
                <div className="seg sm">
                  {WEEK_OPTIONS.map((w: number) => (
                    <button
                      key={w}
                      type="button"
                      data-weeks={w}
                      aria-pressed={st.weeks === w}
                      onClick={() => {
                        if (w === st.weeks) return;
                        onEdit((draft) => {
                          draft.settings.weeks = w;
                        });
                        onToast(
                          `Grundschemat är ${w} veckor. Uppdatera schemat för att lägga om det.`,
                        );
                      }}
                    >
                      {w} veckor
                    </button>
                  ))}
                </div>
              </div>
              <div className="frow">
                <span>Långledighet</span>
                <div className="seg sm">
                  {LO_LENS.map((n: number) => (
                    <button
                      key={n}
                      type="button"
                      data-longoff={n}
                      aria-pressed={(st.longOff || 4) === n}
                      onClick={() => {
                        if (n === (st.longOff || 4)) return;
                        if (
                          onEdit((draft) => {
                            draft.settings.longOff = n;
                          })
                        ) {
                          onToast(
                            `Långledigheten är ${n} dagar. Uppdatera schemat för att lägga om det.`,
                          );
                        }
                      }}
                    >
                      {n} dagar
                    </button>
                  ))}
                </div>
              </div>
              <div className="frow">
                <label htmlFor="st-fullTime">Heltid, timmar per vecka</label>
                <input
                  id="st-fullTime"
                  key={`ft-${st.fullTime}`}
                  type="text"
                  inputMode="decimal"
                  defaultValue={String(st.fullTime).replace('.', ',')}
                  className="w-[76px] text-right"
                  onBlur={(e) => {
                    const v = num(e.target.value, Number.NaN);
                    if (!Number.isFinite(v) || v < 20 || v > 45) {
                      onToast('Heltid ska vara mellan 20 och 45 timmar per vecka.');
                      e.target.value = String(st.fullTime).replace('.', ',');
                      return;
                    }
                    const next = Math.round(v * 4) / 4;
                    if (next !== st.fullTime) {
                      onEdit((draft) => {
                        draft.settings.fullTime = next;
                      });
                    }
                  }}
                />
              </div>
            </div>
            <p className="text-[12px] text-[var(--muted)]">
              Grundschemat upprepas. Timmarna ska stämma för varje fyraveckorsperiod: heltid{' '}
              {fmtH(st.fullTime)} h × 4 = {fmtDur(st.fullTime * 240)} h. Alla arbetar varannan helg,
              udda eller jämna veckor.
            </p>
          </Card>

          <Card>
            <h2 className="text-[15px]">Avdelningar och grupper</h2>
            {st.units.map((u: AnyObj, ui: number) => (
              <div key={u.id} className="overflow-hidden rounded-[10px] border border-[var(--line)]">
                <div className="frow flex-wrap">
                  <input
                    key={`un-${u.id}-${u.name}`}
                    className="finput !w-auto min-w-0 flex-1 font-semibold"
                    data-un={ui}
                    defaultValue={u.name}
                    aria-label="Avdelningens namn"
                    onBlur={(e) => {
                      const v = e.target.value.replace(/\s+/g, ' ').trim().slice(0, 30);
                      if (!v) {
                        e.target.value = u.name;
                        return;
                      }
                      if (v !== u.name) {
                        onEdit(
                          (draft) => {
                            draft.settings.units[ui].name = v;
                          },
                          { stale: false },
                        );
                      }
                    }}
                  />
                  {st.units.length > 1 && (
                    <Button
                      variant="ghost"
                      size="sm"
                      data-unrm={ui}
                      onClick={() => {
                        const ids = u.groups.map((g: AnyObj) => g.id);
                        if (S.staff.some((x: AnyObj) => ids.includes(x.group))) {
                          onToast(`Flytta eller ta bort personalen i ${u.name} först.`);
                          return;
                        }
                        onEdit((draft) => {
                          draft.settings.units.splice(ui, 1);
                          ids.forEach((gid: string) => delete draft.settings.curves[gid]);
                          dropCodes(draft, ids);
                        });
                        onToast(`${u.name} är borttagen`, true);
                      }}
                    >
                      Ta bort avdelningen
                    </Button>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-1.5 px-3 pb-2.5">
                  {u.groups.map((g: AnyObj, gi: number) => (
                    <span
                      key={g.id}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--surface-2)] py-1 pr-1 pl-1.5"
                    >
                      <input
                        key={`gn-${g.id}-${g.name}`}
                        data-gn={`${ui}.${gi}`}
                        defaultValue={g.name}
                        aria-label="Gruppens namn"
                        onBlur={(e) => {
                          const v = e.target.value.replace(/\s+/g, ' ').trim().slice(0, 20);
                          if (!v) {
                            e.target.value = g.name;
                            return;
                          }
                          if (v !== g.name) {
                            onEdit(
                              (draft) => {
                                draft.settings.units[ui].groups[gi].name = v;
                              },
                              { stale: false },
                            );
                          }
                        }}
                        className="w-[72px] rounded-md bg-[var(--surface)] px-1.5 py-1 font-medium"
                      />
                      <span className="small muted">{staffIn(g.id)} pers.</span>
                      {u.groups.length > 1 && (
                        <button
                          type="button"
                          data-grm={`${ui}.${gi}`}
                          title={`Ta bort ${g.name}`}
                          aria-label={`Ta bort ${g.name}`}
                          onClick={() => {
                            const to = u.groups.find((x: AnyObj) => x.id !== g.id);
                            const n = staffIn(g.id);
                            onEdit((draft) => {
                              draft.staff.forEach((x: AnyObj) => {
                                if (x.group === g.id) x.group = to.id;
                              });
                              draft.settings.units[ui].groups.splice(gi, 1);
                              delete draft.settings.curves[g.id];
                              dropCodes(draft, [g.id]);
                            });
                            onToast(
                              `${g.name} är borttagen${n ? `. ${n} personer flyttades till ${to.name}` : ''}`,
                              true,
                            );
                          }}
                          className="grid h-[22px] w-[22px] place-items-center rounded-md text-[var(--muted)] hover:bg-[var(--surface-3)] hover:text-[var(--bad)]"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      )}
                    </span>
                  ))}
                  <Button
                    variant="ghost"
                    size="sm"
                    data-gadd={ui}
                    onClick={() => {
                      const gid = nextId('g', allIds());
                      onEdit((draft) => {
                        const unit = draft.settings.units[ui];
                        unit.groups.push({ id: gid, name: `Grupp ${unit.groups.length + 1}` });
                        draft.settings.curves[gid] = clone(
                          draft.settings.curves[unit.groups[0].id] || DEFAULT_CURVE,
                        );
                      });
                    }}
                  >
                    + Grupp
                  </Button>
                </div>
              </div>
            ))}
            <div>
              <Button
                variant="ghost"
                size="sm"
                id="uadd"
                onClick={() => {
                  const ids = allIds();
                  const uid = nextId('u', ids);
                  const gid = nextId('g', ids);
                  onEdit((draft) => {
                    draft.settings.units.push({
                      id: uid,
                      name: 'Ny avdelning',
                      groups: [{ id: gid, name: 'Grupp 1' }],
                    });
                    draft.settings.curves[gid] = clone(DEFAULT_CURVE);
                  });
                }}
              >
                + Lägg till avdelning
              </Button>
            </div>
            <div className="form">
              <div className="frow flex-wrap">
                <span>Låna personal mellan grupper</span>
                <div className="seg sm">
                  {Object.entries(LEND_LABEL).map(([val, lab]) => (
                    <button
                      key={val}
                      type="button"
                      data-lend={val}
                      aria-pressed={R.lend === val}
                      onClick={() => {
                        if (val === R.lend) return;
                        onEdit((draft) => {
                          draft.settings.rules.lend = val;
                        });
                      }}
                    >
                      {lab as string}
                    </button>
                  ))}
                </div>
              </div>
            </div>
            <p className="text-[12px] text-[var(--muted)]">
              Personalen har en hemgrupp.{' '}
              {
                (
                  {
                    aldrig: 'Ingen lånas till en annan grupp.',
                    behov:
                      'Motorn lånar ut personal till en annan grupp i samma avdelning bara när bemanningen kräver det.',
                    fritt: 'Motorn får lägga personal i alla grupper i avdelningen.',
                  } as Record<string, string>
                )[R.lend]
              }{' '}
              Mellan avdelningar flyttar bara du, i dagmenyn.
            </p>
          </Card>

          <Card>
            <h2 className="text-[15px]">Arbetsdagar och vila</h2>
            <div className="form">
              {(
                [
                  ['maxRow', 'Högst arbetsdagar i rad'],
                  ['maxWeekDays', 'Högst arbetsdagar per vecka'],
                ] as const
              ).map(([k, label]) => (
                <div key={k} className="frow">
                  <label htmlFor={`st-${k}`}>{label}</label>
                  <input
                    id={`st-${k}`}
                    key={`${k}-${R[k]}`}
                    className="time"
                    data-rule={k}
                    defaultValue={fmtH(R[k])}
                    onBlur={(e) => {
                      const [lo, hi, step] = RULE_LIMITS[k];
                      const raw = num(e.target.value, Number.NaN);
                      const v = Math.round(raw / step) * step;
                      if (!Number.isFinite(raw) || v < lo || v > hi) {
                        onToast(`Skriv ett tal mellan ${fmtH(lo)} och ${fmtH(hi)}.`);
                        e.target.value = fmtH(R[k]);
                        return;
                      }
                      if (v !== R[k]) {
                        onEdit((draft) => {
                          draft.settings.rules[k] = v;
                        });
                      }
                    }}
                  />
                </div>
              ))}
            </div>
            <p className="text-[12px] text-[var(--muted)]">
              Fler än fem dagar i en vecka undviks men är tillåtet upp till gränsen. Dygnsvila{' '}
              {DAILY_REST} timmar och veckovila {WEEKLY_REST} timmar följer arbetstidslagen och går
              inte att ändra.
            </p>
          </Card>

          <Card>
            <h2 className="text-[15px]">Lägg om hela schemat</h2>
            <p className="text-[12px] text-[var(--muted)]">
              Lägger ett nytt schema från början. Dagar du har ändrat eller låst står kvar. Det går
              att ångra.
            </p>
            <div>
              <Button id="btnNew" disabled={busy} onClick={onSolveNew}>
                Lägg om schemat
              </Button>
            </div>
          </Card>

          <Card>
            <h2 className="text-[15px]">Säkerhetskopia</h2>
            <p className="text-[12px] text-[var(--muted)]">
              Allt sparas bara i den här webbläsaren. Spara en säkerhetskopia till fil med jämna
              mellanrum, och för att flytta schemat till en annan dator eller webbläsare.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button id="bkSave" onClick={onSaveBackup}>
                Spara till fil
              </Button>
              <Button variant="ghost" id="bkOpen" onClick={onOpenBackup}>
                Öppna fil
              </Button>
            </div>
          </Card>

          <Card>
            <h2 className="text-[15px]">Börja om</h2>
            <p className="text-[12px] text-[var(--muted)]">
              Raderar allt i den här webbläsaren: personal, inställningar och schema. Spara en
              säkerhetskopia först om du vill kunna gå tillbaka.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button variant="ghost" id="rsDemo" onClick={onLoadDemo}>
                Prova med demodata
              </Button>
              <Button
                variant={resetArm ? 'destructiveArmed' : 'destructive'}
                id="rsAll"
                onClick={() => {
                  if (!resetArm) {
                    setResetArm(true);
                    return;
                  }
                  setResetArm(false);
                  onResetAll();
                }}
              >
                {resetArm ? 'Klicka igen för att radera allt' : 'Radera allt och börja om'}
              </Button>
            </div>
          </Card>
        </div>
      </div>

      <details className="rounded-xl border border-[var(--line)] bg-[var(--surface)] shadow-[var(--shadow-sm)]">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3.5 text-[14px] font-semibold">
          Visa hur reglerna följs
          <span className="inline-flex items-center gap-1.5 text-[13px] font-normal text-[var(--muted)]">
            {lawN ? `${lawN} brister mot arbetstidslagen` : 'Arbetstidslagen följs'}
            <ChevronDown className="h-3.5 w-3.5" />
          </span>
        </summary>
        <div className="grid grid-cols-1 gap-4 px-4 pb-4 lg:grid-cols-2">
          <Card className="shadow-none">
            <h2 className="text-[15px]">Arbetstidslagen</h2>
            <div>{renderRuleList(A.law)}</div>
            <p className="text-[12px] text-[var(--muted)]">
              Lagen går alltid före bemanningen. Systemet lämnar hellre en lucka i kurvan än bryter
              mot vilan.
            </p>
          </Card>
          <Card className="shadow-none">
            <h2 className="text-[15px]">Återhämtning</h2>
            <div>{renderRuleList(A.rec)}</div>
          </Card>
          <Card className="shadow-none">
            <h2 className="text-[15px]">Era regler</h2>
            <div>{renderRuleList(A.rules)}</div>
          </Card>
          <Card className="shadow-none">
            <h2 className="text-[15px]">Rättvisa</h2>
            <div>{renderRuleList(A.fair)}</div>
            <p className="text-[12px] text-[var(--muted)]">
              Lägsta och högsta värde per person, och hur många som har det vanligaste värdet. Olika
              tjänstgöringsgrad ger naturligt olika antal pass.
            </p>
          </Card>
        </div>
      </details>
    </div>
  );
}
