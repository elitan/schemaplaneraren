import { Download, FileText, Home, Undo2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { TabId } from '@/hooks/use-schedule-app';

interface HeaderProps {
  orgName: string;
  tab: TabId;
  canUndo: boolean;
  excelBusy: boolean;
  onSetTab: (t: TabId) => void;
  onUndo: () => void;
  onOpenPdf: () => void;
  onExportExcel: () => void;
}

export function Header({
  orgName,
  tab,
  canUndo,
  excelBusy,
  onSetTab,
  onUndo,
  onOpenPdf,
  onExportExcel,
}: HeaderProps) {
  const isWelcome = tab === 'welcome';
  return (
    <>
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3.5">
          <span
            className="grid h-10 w-10 shrink-0 place-items-center rounded-[11px] bg-[var(--accent)] text-white"
            aria-hidden="true"
          >
            <Home className="h-5 w-5" strokeWidth={1.8} />
          </span>
          <div className="flex flex-col">
            <h1 id="orgName" className="text-[18px] leading-[1.2] font-semibold tracking-[-0.01em]">
              {orgName || 'Schemaplaneraren'}
            </h1>
            <span id="orgSub" className="text-[12.5px] text-[var(--muted)]">
              {orgName ? 'Schemaplaneraren' : 'Grundschema för vård och omsorg'}
            </span>
          </div>
        </div>

        {!isWelcome && (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="ghost"
              size="icon"
              id="btnUndo"
              disabled={!canUndo}
              onClick={onUndo}
              title="Ångra senaste ändringen"
              aria-label="Ångra"
            >
              <Undo2 className="h-4 w-4" />
            </Button>
            <Button id="btnPdf" onClick={onOpenPdf}>
              <FileText className="h-[15px] w-[15px]" />
              Ladda ner PDF
            </Button>
            <Button id="btnExcel" disabled={excelBusy} onClick={onExportExcel}>
              <Download className="h-[15px] w-[15px]" />
              Ladda ner Excel
            </Button>
          </div>
        )}
      </header>

      {!isWelcome && (
        <nav className="nav" id="mainNav" aria-label="Meny">
          <button
            type="button"
            data-tab="schema"
            aria-current={tab === 'schema' ? 'page' : undefined}
            onClick={() => tab !== 'schema' && onSetTab('schema')}
          >
            Schema
          </button>
          <button
            type="button"
            data-tab="regler"
            aria-current={tab === 'regler' ? 'page' : undefined}
            onClick={() => tab !== 'regler' && onSetTab('regler')}
          >
            Inställningar
          </button>
        </nav>
      )}
    </>
  );
}
