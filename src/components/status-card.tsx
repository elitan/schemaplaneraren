import { useState } from 'react';
import { AlertCircle, Check, ChevronDown, Loader2 } from 'lucide-react';
import { LATE, SUB_MIN, fmtDur } from '@/engine/index.js';
import { Button } from '@/components/ui/button';
import { dShort, subTotals, type AnyObj } from '@/lib/schedule';

interface StatusCardProps {
  S: AnyObj;
  M: AnyObj;
  A: AnyObj;
  busy: boolean;
  busyKind: 'fresh' | 'adjust' | '';
  busyThreads: number;
  busyDoneCount: number;
  stopRequested: boolean;
  progress: number;
  onStopSolve: () => void;
  onGoFair: () => void;
  onSelectTodo: (item: AnyObj) => void;
}

export function StatusCard({
  S,
  M,
  A,
  busy,
  busyKind,
  busyThreads,
  busyDoneCount,
  stopRequested,
  progress,
  onStopSolve,
  onGoFair,
  onSelectTodo,
}: StatusCardProps) {
  const [todoOpen, setTodoOpen] = useState(false);

  if (busy) {
    const fresh = busyKind !== 'adjust';
    const pctNum = Math.round(Math.min(1, progress) * 100);
    const base =
      busyThreads > 1
        ? `Söker i ${busyThreads} parallella spår och väljer det bästa per avdelning`
        : 'Motorn prövar miljontals kombinationer för att hitta det bästa schemat';
    const note = fresh
      ? busyDoneCount > 0
        ? `${base} · ${busyDoneCount} försök klara.`
        : `${base}.`
      : 'Det tar några sekunder.';
    return (
      <section className="status wait busy" id="status">
        <div className="flex w-full items-center gap-3 px-4 py-3.5 text-left">
          <span className="sicon">
            <Loader2 className="h-4 w-4 animate-spin" />
          </span>
          <span className="flex min-w-0 flex-1 flex-col">
            <b className="text-[15px] font-semibold">
              {fresh ? 'Lägger ett nytt schema' : 'Anpassar schemat'}
            </b>
            <span id="snote" className="text-[13px] text-[var(--muted)]">
              {note}
            </span>
          </span>
          <span
            id="spct"
            className="text-[15px] font-semibold whitespace-nowrap text-[var(--accent)] tabular-nums"
          >
            {pctNum} %
          </span>
          {fresh && (
            <Button size="sm" id="btnStop" disabled={stopRequested} onClick={onStopSolve}>
              {stopRequested ? 'Avslutar…' : 'Använd bästa hittills'}
            </Button>
          )}
        </div>
        <div className="mx-4 mb-3.5 h-1.5 overflow-hidden rounded-full bg-[var(--surface-3)]">
          <div
            id="sbar"
            className="h-full rounded-full bg-[var(--accent)] transition-[width] duration-200 ease-linear"
            style={{ width: `${pctNum}%` }}
          />
        </div>
      </section>
    );
  }

  if (!M.P) {
    return (
      <section className="status wait" id="status">
        <div className="flex w-full items-center gap-3 px-4 py-3.5 text-left">
          <span className="sicon">
            <Loader2 className="h-4 w-4" />
          </span>
          <span className="flex min-w-0 flex-1 flex-col">
            <b className="text-[15px] font-semibold">Ingen personal ännu</b>
            <span className="text-[13px] text-[var(--muted)]">
              Lägg till personal nedan, sedan läggs schemat.
            </span>
          </span>
        </div>
      </section>
    );
  }

  const items: AnyObj[] = A.todo.filter((i: AnyObj) => i.sev !== 'vik');
  const hardN = items.filter((i) => i.sev === 'hard').length;
  const bad = hardN > 0;
  const lawN = A.dailyV + A.weeklyV;
  const title = bad
    ? `${hardN} ${hardN === 1 ? 'sak behöver' : 'saker behöver'} åtgärdas`
    : 'Schemat är klart';
  const st = subTotals(S, M, A);
  const hh = (x: number) => `${fmtDur(x)} h`;
  const sub = [
    lawN ? `${lawN} brister mot arbetstidslagen` : 'Följer arbetstidslagen',
    A.shortWd
      ? `${Math.max(1, Math.round(A.shortWd / 60))} timmar saknas i bemanningen på vardagar`
      : 'Bemanningen täcks alla vardagar',
    st.n ? '' : 'ingen vikarie behövs',
  ]
    .filter(Boolean)
    .join(' · ');

  const fs = A.fairSummary;

  return (
    <section
      className={`status ${bad ? 'bad' : 'ok'}${todoOpen && items.length ? ' open' : ''}`}
      id="status"
    >
      <button
        type="button"
        id="sToggle"
        disabled={!items.length}
        aria-expanded={todoOpen}
        onClick={() => items.length && setTodoOpen((o) => !o)}
        className="flex w-full items-center gap-3 px-4 py-3.5 text-left disabled:cursor-default"
      >
        <span className="sicon">
          {bad ? <AlertCircle className="h-4 w-4" /> : <Check className="h-4 w-4" strokeWidth={2.5} />}
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <b className="text-[15px] font-semibold">{title}</b>
          <span className="text-[13px] text-[var(--muted)]">{sub}</span>
        </span>
        {items.length > 0 && (
          <span className="flex items-center gap-1 text-[13px] whitespace-nowrap text-[var(--muted)]">
            {items.length} att titta på
            <ChevronDown
              className={`h-3.5 w-3.5 transition-transform ${todoOpen ? 'rotate-180' : ''}`}
            />
          </span>
        )}
      </button>

      {(st.n > 0 || (fs && A.totN > 0)) && (
        <div
          className="flex flex-wrap items-baseline gap-x-7 gap-y-1.5 border-t border-[var(--line)] px-4 py-2.5 text-[12.5px] text-[var(--muted)]"
          title={`En vikarie tas in minst ${SUB_MIN / 60} timmar, även när luckan är kortare`}
        >
          {st.n > 0 && (
            <>
              <span className="font-semibold text-[var(--warn)]">Vikarie på {M.WK} veckor</span>
              <span>
                <b className="mr-1 text-[14px] font-semibold text-[var(--ink)] tabular-nums">
                  {hh(st.day)}
                </b>
                vardag före {LATE / 60}
              </span>
              <span>
                <b className="mr-1 text-[14px] font-semibold text-[var(--ink)] tabular-nums">
                  {hh(st.eve)}
                </b>
                vardag efter {LATE / 60}
              </span>
              <span>
                <b className="mr-1 text-[14px] font-semibold text-[var(--ink)] tabular-nums">
                  {hh(st.we)}
                </b>
                helg
              </span>
              <span>
                <b className="mr-1 text-[14px] font-semibold text-[var(--ink)] tabular-nums">
                  {hh(st.day + st.eve + st.we)}
                </b>
                totalt, {st.n} pass
              </span>
            </>
          )}
          {fs && A.totN > 0 && (
            <button
              type="button"
              id="goFair"
              onClick={onGoFair}
              title="Visa hur jämnt schemat är mellan kollegor"
              className="ml-auto inline-flex items-center gap-1.5 rounded-[7px] px-2 py-0.5 font-semibold text-[var(--accent)] hover:bg-[var(--accent-tint)]"
            >
              Rättvisa {fs.score}/100 · {fs.label} →
            </button>
          )}
        </div>
      )}

      {todoOpen && items.length > 0 && (
        <ul className="m-0 flex max-h-[360px] list-none flex-col overflow-y-auto border-t border-[var(--line)] px-2 pt-1 pb-2">
          {items.map((it, k) => (
            <li key={k}>
              <button
                type="button"
                data-k={k}
                onClick={() => onSelectTodo(it)}
                className="flex w-full items-baseline gap-2.5 rounded-[7px] px-2 py-1.5 text-left text-[13px] hover:bg-[var(--surface-2)]"
              >
                <i className={`sev ${it.sev} -translate-y-px`} />
                <span className="shrink-0 font-semibold">
                  {it.p >= 0 ? M.staff[it.p].name : 'Bemanning'}
                </span>
                <span className="min-w-0 flex-1 text-[var(--ink-2)]">{it.text}</span>
                <span className="ml-auto shrink-0 text-[12px] text-[var(--muted)]">
                  {it.d >= 0 ? dShort(M.days[it.d]) : ''}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
