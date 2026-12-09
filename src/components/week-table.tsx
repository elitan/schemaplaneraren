import { Fragment } from 'react';
import { DOWL, KINDS, fmtDur } from '@/engine/index.js';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  DOWS,
  awayLabel,
  curveHas,
  dLong,
  initials,
  kindClass,
  rangeOf,
  staffIdx,
  timelinePct,
  typeName,
  type AnyObj,
} from '@/lib/schedule';

interface WeekTableProps {
  S: AnyObj;
  M: AnyObj;
  A: AnyObj;
  week: number;
  moved: Set<number>;
  activePersonId: string | null;
  activeDay: number | null;
  onOpenPerson: (p: number) => void;
  onOpenDay: (d: number, g: number) => void;
  onClickCell: (p: number, d: number, el: HTMLElement) => void;
  onAddPerson: (gid: string) => void;
}

export function ScheduleLegend({
  S,
  M,
  kind,
  hasMoved,
}: {
  S: AnyObj;
  M: AnyObj;
  kind?: 'period';
  hasMoved: boolean;
}) {
  return (
    <div className="legend">
      {KINDS.map((t: AnyObj, k: number) => (
        <span key={k}>
          <i className={`kc k${k}`} />
          {t.name} <span className="muted">{t.hint}</span>
        </span>
      ))}
      {kind === 'period' ? (
        <span>
          <i className="c free lo" style={{ width: 12, height: 12, borderRadius: 4 }} />
          Långledighet ({M.loLen} dagar)
        </span>
      ) : (
        <span>
          <span className="tl">
            <i style={{ left: '8%', width: '52%' }} />
          </span>
          Stapeln visar var i arbetsdagen {S.settings.day.start}–{S.settings.day.end} passet ligger
        </span>
      )}
      <span>
        <i
          style={{
            background: 'currentColor',
            opacity: 0.4,
            width: 6,
            height: 6,
            borderRadius: '50%',
          }}
        />
        Ändrat av dig
      </span>
      <span>
        <span className="awaytag">CD</span>I en annan grupp
      </span>
      {hasMoved && (
        <span>
          <i style={{ boxShadow: '0 0 0 2px var(--accent)' }} />
          Justerat av systemet
        </span>
      )}
    </div>
  );
}

export function WeekTable({
  S,
  M,
  A,
  week,
  moved,
  activePersonId,
  activeDay,
  onOpenPerson,
  onOpenDay,
  onClickCell,
  onAddPerson,
}: WeekTableProps) {
  const days: AnyObj[] = M.days.filter((d: AnyObj) => d.w === week);
  const cols = days.length + 2;

  return (
    <>
      <div className="tw">
        <table className="wt">
          <thead>
            <tr>
              <th className="nmc">Personal</th>
              {days.map((dy) => (
                <th key={dy.d} className={dy.we ? 'we' : undefined}>
                  <button
                    type="button"
                    className={`dayh${activeDay === dy.d ? ' cur' : ''}`}
                    data-day={dy.d}
                    data-g="-1"
                    title={`Se hur ${DOWL[dy.dow].toLowerCase()} är bemannad i alla grupper`}
                    onClick={() => onOpenDay(dy.d, -1)}
                  >
                    {DOWS[dy.dow]}
                  </button>
                </th>
              ))}
              <th className="hc">Timmar</th>
            </tr>
          </thead>
          <tbody>
            {M.G.map((G: AnyObj, g: number) => {
              const ps = staffIdx(M, g);
              return (
                <Fragment key={G.id}>
                  <tr className="gh">
                    <th colSpan={cols}>
                      {M.U[G.unit].name} · {G.name}{' '}
                      <span>
                        · {ps.length} {ps.length === 1 ? 'person' : 'personer'}
                      </span>
                    </th>
                  </tr>
                  {!ps.length && (
                    <tr>
                      <td colSpan={cols} className="!p-4 !text-left text-[var(--muted)]">
                        Ingen personal i {G.name} ännu.
                      </td>
                    </tr>
                  )}
                  {ps.map((p) => {
                    const x = M.staff[p];
                    const s = A.persons[p];
                    return (
                      <tr key={x.id}>
                        <th className="nmc">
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
                        </th>
                        {days.map((dy) => {
                          const i = p * M.N + dy.d;
                          const v = M.row[p][dy.d];
                          const where = v >= 0 ? awayLabel(M, p, dy.d) : '';
                          const cls = [
                            'cell',
                            v >= 0 ? `sh ${kindClass(M, v)}` : 'off',
                            M.lock[i] !== -2 ? 'lockd' : '',
                            A.flags[i] === 2 ? 'flag' : '',
                            moved.has(i) ? 'moved' : '',
                          ]
                            .filter(Boolean)
                            .join(' ');
                          const title = `${x.name}, ${dLong(dy)}: ${
                            v >= 0
                              ? `${typeName(M, v)} ${rangeOf(M, v)}${where ? ` i ${where}` : ''}`
                              : 'ledig'
                          }`;
                          const tl = v >= 0 ? timelinePct(S, M, v) : null;
                          return (
                            <td key={dy.d} className={dy.we ? 'we' : undefined}>
                              <button
                                type="button"
                                className={cls}
                                data-p={p}
                                data-d={dy.d}
                                title={title}
                                aria-label={title}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onClickCell(p, dy.d, e.currentTarget);
                                }}
                              >
                                {v >= 0 && tl && (
                                  <>
                                    <span className="tl" aria-hidden="true">
                                      <i
                                        style={{
                                          left: `${tl.left.toFixed(1)}%`,
                                          width: `${tl.width.toFixed(1)}%`,
                                        }}
                                      />
                                    </span>
                                    {rangeOf(M, v)}
                                    {where && <small className="away">i {where}</small>}
                                  </>
                                )}
                              </button>
                            </td>
                          );
                        })}
                        <td className="hc">{fmtDur(s.weeks[week] || 0)} h</td>
                      </tr>
                    );
                  })}
                  {(ps.length > 0 || curveHas(S, G.id)) && (
                    <tr className="cov">
                      <th className="nmc">Bemanning {G.name}</th>
                      {days.map((dy) => {
                        const miss = A.missG[g][dy.d];
                        const vik = dy.we;
                        return (
                          <td key={dy.d} className={dy.we ? 'we' : undefined}>
                            <button
                              type="button"
                              className="covb"
                              data-day={dy.d}
                              data-g={g}
                              title={`Se hur ${DOWL[dy.dow].toLowerCase()} är bemannad i ${G.name}`}
                              onClick={() => onOpenDay(dy.d, g)}
                            >
                              {miss ? (
                                <Badge variant={vik ? 'warn' : 'bad'}>
                                  {vik ? 'vikarie' : `${miss} saknas`}
                                </Badge>
                              ) : (
                                <span className="okc">✓</span>
                              )}
                            </button>
                          </td>
                        );
                      })}
                      <td />
                    </tr>
                  )}
                  <tr className="addrow">
                    <td colSpan={cols}>
                      <Button
                        variant="accentGhost"
                        size="sm"
                        data-add={G.id}
                        onClick={() => onAddPerson(G.id)}
                      >
                        + Lägg till person
                      </Button>
                    </td>
                  </tr>
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
      <ScheduleLegend S={S} M={M} hasMoved={moved.size > 0} />
    </>
  );
}
