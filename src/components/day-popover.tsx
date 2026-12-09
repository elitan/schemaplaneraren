import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Home } from 'lucide-react';
import { MAX_SHIFT, fmtHM } from '@/engine/index.js';
import { Button } from '@/components/ui/button';
import type { PopState } from '@/hooks/use-schedule-app';
import { dLong, gFull, type AnyObj } from '@/lib/schedule';

interface DayPopoverProps {
  M: AnyObj;
  pop: PopState | null;
  onClose: () => void;
  onToast: (msg: string) => void;
  onAction: (
    act: 'set' | 'bg' | 'off' | 'unlock',
    payload?: { st?: number; en?: number; g?: number },
  ) => void;
}

export function DayPopover({ M, pop, onClose, onToast, onAction }: DayPopoverProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ left: 8, top: 8 });
  const [stVal, setStVal] = useState(0);
  const [enVal, setEnVal] = useState(0);

  const cur = pop ? M.row[pop.p][pop.d] : -1;
  const TP: number[] = M.sh.TP;
  const st0 = cur >= 0 ? M.sh.st[cur] : TP[0];
  const en0 =
    cur >= 0
      ? M.sh.en[cur]
      : TP.reduce(
          (b: number, t: number) => (Math.abs(t - st0 - 510) < Math.abs(b - st0 - 510) ? t : b),
          TP[TP.length - 1],
        );

  useEffect(() => {
    if (!pop) return;
    setStVal(st0);
    setEnVal(en0);
  }, [pop, st0, en0]);

  useLayoutEffect(() => {
    if (!pop || !ref.current) return;
    const pw = ref.current.offsetWidth || 300;
    const ph = ref.current.offsetHeight || 220;
    const left = Math.min(window.innerWidth - pw - 8, Math.max(8, pop.rect.left));
    let top = pop.rect.bottom + 6;
    if (top + ph > window.innerHeight - 8) top = Math.max(8, pop.rect.top - ph - 6);
    setPos({ left, top });
  }, [pop]);

  useEffect(() => {
    if (!pop) return;
    const onDocClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    };
    document.addEventListener('click', onDocClick);
    return () => document.removeEventListener('click', onDocClick);
  }, [pop, onClose]);

  if (!pop) return null;

  const { p, d } = pop;
  const x = M.staff[p];
  const dy = M.days[d];
  const i = p * M.N + d;
  const curG = cur >= 0 ? M.grp[i] : -1;
  const times = [...new Set([...TP, st0, en0])].sort((a, b) => a - b);
  const own: number[] = M.U[M.unit[p]].groups;
  const other: number[] = M.G.map((_: AnyObj, g: number) => g).filter(
    (g: number) => M.G[g].unit !== M.unit[p],
  );

  const handleSet = () => {
    if (enVal <= stVal || enVal - stVal > MAX_SHIFT) {
      onToast(
        enVal <= stVal
          ? 'Passet måste sluta efter att det börjar.'
          : 'Ett pass kan vara högst 12 timmar.',
      );
      return;
    }
    onAction('set', { st: stVal, en: enVal });
  };

  return (
    <div
      ref={ref}
      id="pop"
      className="pop"
      style={{ left: pos.left, top: pos.top }}
      onClick={(e) => e.stopPropagation()}
    >
      <div className="flex flex-col px-2.5 pt-2 pb-1.5">
        <b className="text-[13.5px] font-semibold">{x.name}</b>
        <span className="text-[12px] text-[var(--muted)]">
          {dLong(dy)}
          {dy.we && !M.wkWork[p * M.WK + dy.w] ? ' · ledig helg' : ''}
        </span>
      </div>

      <div className="mx-0.5 my-1 h-px bg-[var(--line)]" />

      <div className="flex flex-col gap-1.5 px-2.5 py-1.5">
        <span className="flex items-center gap-2 text-[13px]">
          {cur >= 0 ? 'Tid' : 'Lägg ett pass'}
        </span>
        <div className="flex flex-wrap items-center gap-1.5">
          <select
            id="popSt"
            aria-label="Börjar"
            value={stVal}
            onChange={(e) => setStVal(Number(e.target.value))}
            className="h-[30px] rounded-[7px] border border-[var(--line-2)] bg-[var(--surface)] px-1.5 tabular-nums"
          >
            {times.slice(0, -1).map((t) => (
              <option key={t} value={t}>
                {fmtHM(t)}
              </option>
            ))}
          </select>
          –
          <select
            id="popEn"
            aria-label="Slutar"
            value={enVal}
            onChange={(e) => setEnVal(Number(e.target.value))}
            className="h-[30px] rounded-[7px] border border-[var(--line-2)] bg-[var(--surface)] px-1.5 tabular-nums"
          >
            {times.slice(1).map((t) => (
              <option key={t} value={t}>
                {fmtHM(t)}
              </option>
            ))}
          </select>
          <Button variant="primary" size="sm" data-act="set" onClick={handleSet}>
            {cur >= 0 ? 'Ändra' : 'Lägg pass'}
          </Button>
        </div>
      </div>

      {cur >= 0 && (
        <>
          <div className="flex flex-col gap-1.5 px-2.5 py-1.5">
            <span className="flex items-center gap-1.5 text-[13px]">
              <Home className="h-3 w-3" />
              Grupp
            </span>
            <div className="flex flex-wrap gap-1">
              {own.map((g) => (
                <button
                  key={g}
                  type="button"
                  data-act="bg"
                  data-g={g}
                  onClick={() => onAction('bg', { g })}
                  className={`rounded-[7px] border px-2.5 py-1 text-[12px] tabular-nums ${
                    curG === g
                      ? 'border-transparent bg-[var(--accent)] text-white'
                      : 'border-transparent bg-[var(--surface-2)] hover:border-[var(--line-2)]'
                  }`}
                >
                  {M.G[g].name}
                  {g === M.home[p] ? ' (hem)' : ''}
                </button>
              ))}
            </div>
          </div>
          {other.length > 0 && (
            <div className="flex flex-col gap-1.5 px-2.5 py-1.5">
              <span className="text-[12px] text-[var(--muted)]">
                Låna ut till en annan avdelning
              </span>
              <div className="flex flex-wrap gap-1">
                {other.map((g) => (
                  <button
                    key={g}
                    type="button"
                    data-act="bg"
                    data-g={g}
                    onClick={() => onAction('bg', { g })}
                    className={`rounded-[7px] border px-2.5 py-1 text-[12px] ${
                      curG === g
                        ? 'border-transparent bg-[var(--accent)] text-white'
                        : 'border-transparent bg-[var(--surface-2)] hover:border-[var(--line-2)]'
                    }`}
                  >
                    {gFull(M, g)}
                  </button>
                ))}
              </div>
            </div>
          )}
        </>
      )}

      <div className="mx-0.5 my-1 h-px bg-[var(--line)]" />

      <button
        type="button"
        data-act="off"
        onClick={() => onAction('off')}
        className={`flex w-full items-center gap-2.5 rounded-[7px] px-2.5 py-2 text-left text-[13px] hover:bg-[var(--surface-2)] ${
          cur < 0 ? 'font-semibold' : ''
        }`}
      >
        <i className="inline-block h-2.5 w-2.5 rounded-full bg-[var(--surface-3)]" />
        Ledig
        {cur < 0 && <span className="ml-auto text-[12px] text-[var(--muted)]">✓</span>}
      </button>

      {M.lock[i] !== -2 && (
        <>
          <div className="mx-0.5 my-1 h-px bg-[var(--line)]" />
          <button
            type="button"
            data-act="unlock"
            onClick={() => onAction('unlock')}
            className="flex w-full items-center gap-2.5 rounded-[7px] px-2.5 py-2 text-left text-[13px] text-[var(--accent)] hover:bg-[var(--surface-2)]"
          >
            Låt systemet välja igen
          </button>
        </>
      )}
    </div>
  );
}
