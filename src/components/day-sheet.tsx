import { Fragment } from 'react';
import { DOWL, SUB_MIN, fmtDur, fmtShort, hm } from '@/engine/index.js';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet';
import {
  gFull,
  kindClass,
  rangeOf,
  staffIdx,
  subShifts,
  type AnyObj,
} from '@/lib/schedule';

interface CovSeg {
  a: number;
  b: number;
  need: number;
  have?: number;
  sub?: number;
}

function CoverageChart({
  segs,
  d0,
  d1,
  label,
  inner,
}: {
  segs: CovSeg[];
  d0: number;
  d1: number;
  label: string;
  inner?: boolean;
}) {
  if (!segs.length || d1 <= d0) return null;
  const W = inner ? 320 : 420;
  const H = 150;
  const pl = inner ? 0 : 22;
  const pr = inner ? 0 : 8;
  const pt = inner ? 14 : 18;
  const pb = inner ? 2 : 20;
  const has = segs.some((s) => s.have != null);
  const mx = Math.max(2, ...segs.map((s) => Math.max(s.need, (s.have || 0) + (s.sub || 0))));
  const x = (t: number) => pl + ((t - d0) / (d1 - d0)) * (W - pl - pr);
  const y = (n: number) => pt + (1 - n / mx) * (H - pt - pb);
  const step = mx > 12 ? 4 : mx > 6 ? 2 : 1;

  const yTicks: number[] = [];
  for (let n = 0; n <= mx; n += step) yTicks.push(n);
  const xTicks: number[] = [];
  if (!inner) {
    for (let t = Math.ceil(d0 / 120) * 120; t <= d1; t += 120) xTicks.push(t);
  }
  const path = segs
    .map((s, i) => `${i ? 'L' : 'M'}${x(s.a).toFixed(1)} ${y(s.need).toFixed(1)}L${x(s.b).toFixed(1)} ${y(s.need).toFixed(1)}`)
    .join('');

  return (
    <svg className="cchart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label}>
      {yTicks.map((n) => (
        <Fragment key={n}>
          <line x1={pl} x2={W - pr} y1={y(n)} y2={y(n)} className="cg" />
          {inner ? (
            n > 0 && (
              <text x={2} y={y(n) - 2} className="cy" style={{ textAnchor: 'start' }}>
                {n}
              </text>
            )
          ) : (
            <text x={pl - 6} y={y(n) + 3.5} className="cy">
              {n}
            </text>
          )}
        </Fragment>
      ))}
      {xTicks.map((t) => (
        <text key={t} x={x(t)} y={H - 6} className="cx">
          {fmtShort(t)}
        </text>
      ))}
      {has &&
        segs.map((s, i) =>
          s.have ? (
            <rect
              key={`h-${i}`}
              x={x(s.a) + 0.5}
              y={y(s.have)}
              width={Math.max(0, x(s.b) - x(s.a) - 1)}
              height={y(0) - y(s.have)}
              className={`cb${s.have + (s.sub || 0) < s.need ? ' bad' : ''}`}
            />
          ) : null,
        )}
      {segs.map((s, i) => {
        if (!s.sub) return null;
        const h = s.have || 0;
        return (
          <rect
            key={`s-${i}`}
            x={x(s.a) + 0.5}
            y={y(h + s.sub)}
            width={Math.max(0, x(s.b) - x(s.a) - 1)}
            height={y(h) - y(h + s.sub)}
            className="cs"
          />
        );
      })}
      {!has && (
        <path
          d={`${path}L${x(segs[segs.length - 1].b).toFixed(1)} ${y(0).toFixed(1)}L${x(segs[0].a).toFixed(1)} ${y(0).toFixed(1)}Z`}
          className="ca"
        />
      )}
      <path d={path} className="cl" />
    </svg>
  );
}

interface DaySheetProps {
  S: AnyObj;
  M: AnyObj;
  A: AnyObj;
  dayState: { d: number; g: number; lastG: number } | null;
  onClose: () => void;
  onStepDay: (step: number) => void;
  onChangeScope: (g: number) => void;
  onOpenPerson: (p: number) => void;
}

export function DaySheet({
  S,
  M,
  A,
  dayState,
  onClose,
  onStepDay,
  onChangeScope,
  onOpenPerson,
}: DaySheetProps) {
  const open = !!dayState && dayState.d < M.N && dayState.g < M.G.length;
  if (!open || !dayState) {
    return <Sheet open={false} onOpenChange={(o) => !o && onClose()} />;
  }

  const { d, g, lastG } = dayState;
  const dy = M.days[d];
  const all = g < 0;
  const vik = dy.we;
  const d0 = hm(S.settings.day.start);
  const d1 = hm(S.settings.day.end);
  const scopeG = g >= 0 ? g : lastG ?? 0;

  const f = (t: number) => Math.max(0, Math.min(100, ((t - d0) / (d1 - d0)) * 100));
  const ticks: number[] = [];
  for (let t = Math.ceil(d0 / 60) * 60; t <= d1; t += d1 - d0 > 600 ? 120 : 60) ticks.push(t);

  const groupIdxs = all ? M.G.map((_: AnyObj, gi: number) => gi) : [g];

  return (
    <Sheet open={open} onOpenChange={(o) => !o && onClose()}>
      <SheetContent id="sheet">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              size="icon"
              data-dstep="-1"
              aria-label="Föregående dag"
              disabled={d <= 0}
              onClick={() => onStepDay(-1)}
              className="text-[20px] leading-none"
            >
              ‹
            </Button>
            <SheetTitle className="text-[19px] font-semibold">
              {DOWL[dy.dow]} <span className="muted font-normal">vecka {dy.w + 1}</span>
            </SheetTitle>
            <Button
              variant="ghost"
              size="icon"
              data-dstep="1"
              aria-label="Nästa dag"
              disabled={d >= M.N - 1}
              onClick={() => onStepDay(1)}
              className="text-[20px] leading-none"
            >
              ›
            </Button>
          </div>
          <Button variant="ghost" id="shClose" onClick={onClose}>
            Stäng
          </Button>
        </div>

        <nav className="subnav" aria-label="Visa">
          <button
            type="button"
            data-dscope={scopeG}
            aria-current={!all ? 'true' : undefined}
            onClick={() => onChangeScope(scopeG)}
          >
            {gFull(M, scopeG)}
          </button>
          <button
            type="button"
            data-dscope="-1"
            aria-current={all ? 'true' : undefined}
            onClick={() => onChangeScope(-1)}
          >
            Alla avdelningar och grupper
          </button>
        </nav>

        {groupIdxs.map((gi: number) => {
          const G = M.G[gi];
          const b = (d * M.nG + gi) * M.K;
          const gapH = A.gapH[gi][d];
          const segs: CovSeg[] = [];
          for (let k = 0; k < M.K; k++) {
            segs.push({ a: M.sh.TP[k], b: M.sh.TP[k + 1], need: M.need[b + k], have: M.cnt[b + k] });
          }
          const ws: number[] = [];
          for (let q = 0; q < M.P; q++) {
            if (M.row[q][d] >= 0 && M.grp[q * M.N + d] === gi) ws.push(q);
          }
          ws.sort(
            (x, y) =>
              M.sh.st[M.row[x][d]] - M.sh.st[M.row[y][d]] ||
              M.sh.en[M.row[x][d]] - M.sh.en[M.row[y][d]],
          );
          const subs = subShifts(
            S,
            segs as Array<{ a: number; b: number; need: number; have: number }>,
            d0,
            d1,
          );
          const subH = subs.reduce((acc, x) => acc + x.b - x.a, 0);
          segs.forEach((x) => {
            x.sub = subs.filter((u) => u.a <= x.a && u.b >= x.b).length;
          });
          const home = staffIdx(M, gi);
          const out = home.filter((q) => {
            const gg = M.grp[q * M.N + d];
            return gg >= 0 && gg !== gi;
          });
          const free = home.filter((q) => M.row[q][d] < 0);

          return (
            <div
              key={G.id}
              className="dgroup flex flex-col gap-2.5 border-t border-[var(--line)] pt-4 first:border-t-0 first:pt-1"
            >
              <div className="flex items-baseline justify-between gap-3">
                <h3 className="text-[15px] text-[var(--ink)]">
                  {M.U[G.unit].name} {G.name}
                </h3>
                <span
                  className={`text-[12.5px] font-semibold ${
                    gapH ? (vik ? 'text-[var(--warn)]' : 'text-[var(--bad)]') : 'text-[var(--ok)]'
                  }`}
                >
                  {gapH
                    ? `${subs.length} ${subs.length === 1 ? 'vikarie behövs' : 'vikarier behövs'}, ${fmtDur(subH)} h`
                    : `${ws.length} i tjänst, kurvan täcks`}
                </span>
              </div>

              {subs.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {subs.map((x, idx) => (
                    <Badge key={idx} variant={vik ? 'warn' : 'bad'}>
                      Vikarie{subs.length > 1 ? ` ${idx + 1}` : ''} {fmtShort(x.a)}–{fmtShort(x.b)}{' '}
                      · {fmtDur(x.b - x.a)} h
                    </Badge>
                  ))}
                </div>
              )}

              {ws.length > 0 || subs.length > 0 ? (
                <div className="gantt">
                  <div className="gticks">
                    {ticks.map((t) => (
                      <span key={t} style={{ left: `${f(t).toFixed(2)}%` }}>
                        <b>{fmtShort(t)}</b>
                      </span>
                    ))}
                  </div>
                  <div className="ghead">
                    <span className="pb-1 text-[11px] text-[var(--muted)]">Antal i tjänst</span>
                    <CoverageChart
                      segs={segs}
                      d0={d0}
                      d1={d1}
                      label={`Bemanning ${G.name}`}
                      inner
                    />
                  </div>
                  {ws.map((q) => {
                    const v = M.row[q][d];
                    const sh = M.sh.V[v];
                    const inn = M.home[q] !== gi;
                    return (
                      <div key={q} className="grow">
                        <span className="flex min-w-0 items-center gap-1.5 pr-2">
                          <button
                            type="button"
                            className="dname truncate text-left text-[12.5px] font-medium hover:underline"
                            data-p={q}
                            onClick={() => onOpenPerson(q)}
                          >
                            {M.staff[q].name}
                          </button>
                          {inn && (
                            <span
                              className="awaytag"
                              title={`Lånad från ${gFull(M, M.home[q])}`}
                            >
                              {M.G[M.home[q]].name}
                            </span>
                          )}
                        </span>
                        <span className="gtrack">
                          <span
                            className={`gbar${inn ? ' in' : ''} ${kindClass(M, v)}`}
                            style={{
                              left: `${f(sh.st).toFixed(2)}%`,
                              width: `${(f(sh.en) - f(sh.st)).toFixed(2)}%`,
                            }}
                            title={`${M.staff[q].name} ${rangeOf(M, v)}`}
                          >
                            {rangeOf(M, v)}
                          </span>
                        </span>
                      </div>
                    );
                  })}
                  {subs.map((x, idx) => {
                    const t = `${fmtShort(x.a)}–${fmtShort(x.b)}`;
                    const ext = x.b - x.a > x.gap;
                    return (
                      <div key={`sub-${idx}`} className="grow sub">
                        <span className="flex items-center pr-2 text-[12.5px] font-semibold text-[var(--warn)]">
                          Vikarie{subs.length > 1 ? ` ${idx + 1}` : ''}
                        </span>
                        <span className="gtrack">
                          <span
                            className="gbar sub"
                            style={{
                              left: `${f(x.a).toFixed(2)}%`,
                              width: `${(f(x.b) - f(x.a)).toFixed(2)}%`,
                            }}
                            title={`Vikarie ${t}, ${fmtDur(x.b - x.a)} h${
                              ext
                                ? `. Luckan är ${fmtDur(x.gap)} h, men en vikarie tas in minst ${
                                    SUB_MIN / 60
                                  } timmar`
                                : ''
                            }`}
                          >
                            {t}
                          </span>
                        </span>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <>
                  <CoverageChart segs={segs} d0={d0} d1={d1} label={`Bemanning ${G.name}`} />
                  <p className="small muted">Ingen arbetar här den här dagen.</p>
                </>
              )}

              <p className="small muted">
                Överst: linjen är bemanningskurvan och staplarna hur många som arbetar. Under: varje
                persons pass under dagen.
                {subs.length > 0 &&
                  ` Streckat är det en vikarie behöver ta, både i staplarna och som pass. En vikarie tas in minst ${
                    SUB_MIN / 60
                  } timmar, även när luckan är kortare.`}
              </p>

              {out.length > 0 && (
                <p className="small">
                  <b>Utlånade:</b>{' '}
                  {out.map((q, idx) => (
                    <Fragment key={q}>
                      {idx > 0 && ', '}
                      <button
                        type="button"
                        className="dname font-medium hover:underline"
                        data-p={q}
                        onClick={() => onOpenPerson(q)}
                      >
                        {M.staff[q].name}
                      </button>{' '}
                      till {gFull(M, M.grp[q * M.N + d])}
                    </Fragment>
                  ))}
                </p>
              )}

              <p className="small">
                <b>Lediga i {G.name}:</b>{' '}
                {free.length ? (
                  free.map((q, idx) => (
                    <Fragment key={q}>
                      {idx > 0 && ', '}
                      <button
                        type="button"
                        className="dname font-medium hover:underline"
                        data-p={q}
                        onClick={() => onOpenPerson(q)}
                      >
                        {M.staff[q].name}
                      </button>
                      {dy.we && !M.wkWork[q * M.WK + dy.w] && (
                        <span className="small muted"> (ledig helg)</span>
                      )}
                    </Fragment>
                  ))
                ) : (
                  <span className="muted">ingen</span>
                )}
              </p>
            </div>
          );
        })}

        <p className="small muted">
          Klicka på ett namn för att se personen. Pass ändras genom att klicka på dem i schemat.
        </p>
      </SheetContent>
    </Sheet>
  );
}
