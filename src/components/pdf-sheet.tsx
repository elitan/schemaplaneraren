import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet';
import { staffIdx, unitGroups, unitStaffCount, type AnyObj } from '@/lib/schedule';

interface PdfSheetProps {
  M: AnyObj;
  open: boolean;
  week: number;
  printUnit: number;
  printGroup: number;
  printScope: 'all' | 'week';
  onChangeUnit: (ui: number) => void;
  onChangeGroup: (gi: number) => void;
  onChangeScope: (scope: 'all' | 'week') => void;
  onDownload: () => void;
  onClose: () => void;
}

export function PdfSheet({
  M,
  open,
  week,
  printUnit,
  printGroup,
  printScope,
  onChangeUnit,
  onChangeGroup,
  onChangeScope,
  onDownload,
  onClose,
}: PdfSheetProps) {
  if (!open) {
    return <Sheet open={false} onOpenChange={(o) => !o && onClose()} />;
  }

  const u = M.U[printUnit] || M.U[0];
  const allGs = unitGroups(M, printUnit);
  const oneG = printGroup >= 0 ? allGs.find((x) => x.g === printGroup) : null;
  const gs = oneG ? [oneG] : allGs;
  const cnt = gs.reduce((n, x) => n + staffIdx(M, x.g).length, 0);
  const pages = printScope === 'week' ? 1 : M.WK;

  return (
    <Sheet open={open} onOpenChange={(o) => !o && onClose()}>
      <SheetContent id="sheet">
        <div className="flex items-center justify-between gap-3">
          <SheetTitle className="text-[20px] font-semibold">Ladda ner PDF</SheetTitle>
          <Button variant="ghost" id="shClose" onClick={onClose}>
            Stäng
          </Button>
        </div>

        <p className="small muted">
          Skapar en PDF i <b>A4 liggande</b> med en vecka per sida för vald avdelning eller grupp.
        </p>

        <div className="form">
          <div className="frow">
            <label htmlFor="prUnit">Avdelning</label>
            <select
              id="prUnit"
              value={printUnit}
              onChange={(e) => {
                onChangeUnit(Number(e.target.value));
                onChangeGroup(-1);
              }}
            >
              {M.U.map((x: AnyObj, ui: number) => {
                const c = unitStaffCount(M, ui);
                return (
                  <option key={x.id} value={ui}>
                    {x.name} ({c} {c === 1 ? 'person' : 'personer'})
                  </option>
                );
              })}
            </select>
          </div>

          {allGs.length > 1 && (
            <div className="frow">
              <label htmlFor="prGroup">Grupp</label>
              <select
                id="prGroup"
                value={printGroup}
                onChange={(e) => onChangeGroup(Number(e.target.value))}
              >
                <option value={-1}>
                  Alla grupper ({unitStaffCount(M, printUnit)} pers)
                </option>
                {allGs.map(({ G, g }) => {
                  const c = staffIdx(M, g).length;
                  return (
                    <option key={G.id} value={g}>
                      {G.name} ({c} {c === 1 ? 'person' : 'personer'})
                    </option>
                  );
                })}
              </select>
            </div>
          )}

          <div className="frow flex-wrap">
            <label>Veckor</label>
            <div className="seg sm" role="group" aria-label="Veckor">
              <button
                type="button"
                data-prscope="all"
                aria-pressed={printScope === 'all'}
                onClick={() => onChangeScope('all')}
              >
                Alla veckor ({M.WK} sidor)
              </button>
              <button
                type="button"
                data-prscope="week"
                aria-pressed={printScope === 'week'}
                onClick={() => onChangeScope('week')}
              >
                Vecka {week + 1} (1 sida)
              </button>
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-0.5 rounded-[10px] border border-[var(--line)] bg-[var(--surface-2)] px-3.5 py-3 text-[13px]">
          <b className="text-[14px] font-semibold text-[var(--ink)]">
            {oneG ? `${u.name} · ${oneG.G.name}` : u.name}
          </b>
          <span className="text-[var(--muted)]">
            {gs.map((x) => x.G.name).join(', ')} · {cnt} {cnt === 1 ? 'person' : 'personer'}
          </span>
          <span className="text-[var(--muted)]">
            {pages} {pages === 1 ? 'sida' : 'sidor'} · A4 liggande · en vecka per sida
          </span>
        </div>

        <div>
          <Button variant="primary" id="prGo" disabled={!cnt} onClick={onDownload}>
            Ladda ner PDF
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
