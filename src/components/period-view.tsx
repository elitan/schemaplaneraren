import { Fragment } from 'react';
import { fmtDur, loPat, wgIndex } from '@/engine/index.js';
import { Button } from '@/components/ui/button';
import { ScheduleLegend } from '@/components/week-table';
import {
  LETTERS,
  awayLabel,
  dLong,
  initials,
  kindClass,
  rangeOf,
  staffIdx,
  typeName,
  type AnyObj,
} from '@/lib/schedule';

interface PeriodViewProps {
  S: AnyObj;
  M: AnyObj;
  A: AnyObj;
  moved: Set<number>;
  activePersonId: string | null;
  onOpenPerson: (p: number) => void;
  onClickCell: (p: number, d: number, el: HTMLElement) => void;
  onAddPerson: (gid: string) => void;
}

export function PeriodView({
  S,
  M,
  A,
  moved,
  activePersonId,
  onOpenPerson,
  onClickCell,
  onAddPerson,
}: PeriodViewProps) {
  const weeks = [...Array(M.WK).keys()];

  return (
    <div className="people">
      <div className="phead">
        <span className="hint text-[12px] text-[var(--muted)]">Klicka på en dag för att ändra</span>
        <div
          className="strip"
          style={{ gridTemplateColumns: `repeat(${M.WK}, minmax(0, 1fr))` }}
        >
          {weeks.map((w) => (
            <div key={w} className="wkl">
              <span>Vecka {w + 1}</span>
              <div className="letters">
                {LETTERS.map((l, idx) => (
                  <span key={idx}>{l}</span>
                ))}
              </div>
            </div>
          ))}
        </div>
        <span className="hint text-right text-[12px] text-[var(--muted)]">Timmar</span>
      </div>

      {M.G.map((G: AnyObj, g: number) => {
        const ps = staffIdx(M, g);
        return (
          <Fragment key={G.id}>
            <div className="px-4 pt-3.5 pb-1 text-[12px] font-semibold text-[var(--muted)]">
              {M.U[G.unit].name} · {G.name} · {ps.length}
            </div>
            {ps.map((p) => {
              const x = M.staff[p];
              const s = A.persons[p];
              const loSet = new Set<number>();
              if (x.lo != null && M.N >= 28) {
                for (let b = 0; b * 4 < M.WK; b++) {
                  const wk = b * 4 + (1 - wgIndex(x)) + 2 * (x.lo % 2);
                  const sa = wk * 7 + 5;
                  loSet.add(sa);
                  loSet.add(sa + 1);
                  loPat(M.loLen)[x.lo >> 1].o.forEach((o: number) =>
                    loSet.add((sa + o + M.N) % M.N),
                  );
                }
              }
              const dev = s.mins - s.target;
              return (
                <div key={x.id} className="prow">
                  <button
                    type="button"
                    className={`who${activePersonId === x.id ? ' cur' : ''}`}
                    data-p={p}
                    onClick={() => onOpenPerson(p)}
                  >
                    <span className="av">{initials(x.name)}</span>
                    <span className="nmw">
                      <b>{x.name}</b>
                      <small>{x.pct} %</small>
                    </span>
                  </button>

                  <div
                    className="strip"
                    style={{ gridTemplateColumns: `repeat(${M.WK}, minmax(0, 1fr))` }}
                  >
                    {weeks.map((w) => (
                      <div key={w} className="wk">
                        {Array.from({ length: 7 }, (_, offset) => {
                          const d = w * 7 + offset;
                          const i = p * M.N + d;
                          const v = M.row[p][d];
                          const dy = M.days[d];
                          const parts = ['c'];
                          if (v >= 0) {
                            parts.push('kc', kindClass(M, v));
                          } else {
                            parts.push('free');
                            if (dy.we) parts.push('we');
                            if (loSet.has(d)) parts.push('lo');
                            const prevF = d > w * 7 && M.row[p][d - 1] < 0;
                            const nextF = d < w * 7 + 6 && M.row[p][d + 1] < 0;
                            if (prevF && nextF) parts.push('off-m');
                            else if (prevF) parts.push('off-r');
                            else if (nextF) parts.push('off-l');
                          }
                          if (A.flags[i] === 2) parts.push('flag');
                          if (moved.has(i)) parts.push('moved');
                          const where = v >= 0 ? awayLabel(M, p, d) : '';
                          if (where) parts.push('awayc');
                          const t = `${dLong(dy)}: ${
                            v >= 0
                              ? `${typeName(M, v)} ${rangeOf(M, v)}${where ? ` i ${where}` : ''}`
                              : loSet.has(d)
                                ? 'ledig (långledighet)'
                                : 'ledig'
                          }`;
                          return (
                            <button
                              key={d}
                              type="button"
                              className={parts.join(' ')}
                              data-p={p}
                              data-d={d}
                              title={t}
                              aria-label={`${x.name}, ${t}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                onClickCell(p, d, e.currentTarget);
                              }}
                            />
                          );
                        })}
                      </div>
                    ))}
                  </div>

                  <span className="text-right text-[13px] whitespace-nowrap text-[var(--ink-2)] tabular-nums">
                    <span className={s.hoursOk ? '' : 'text-[var(--bad)]'}>
                      {s.hoursOk ? `${fmtDur(s.mins)} h` : `${dev > 0 ? '+' : ''}${fmtDur(dev)} h`}
                    </span>
                  </span>
                </div>
              );
            })}
            <div className="px-3 pt-1 pb-2">
              <Button
                variant="accentGhost"
                size="sm"
                data-add={G.id}
                onClick={() => onAddPerson(G.id)}
              >
                + Lägg till person
              </Button>
            </div>
          </Fragment>
        );
      })}

      <div className="px-3 pb-3">
        <ScheduleLegend S={S} M={M} kind="period" hasMoved={moved.size > 0} />
      </div>
    </div>
  );
}
