import { ChevronLeft, ChevronRight } from 'lucide-react';
import { defaults } from '@/engine/index.js';
import { Button } from '@/components/ui/button';
import { DayPopover } from '@/components/day-popover';
import { DaySheet } from '@/components/day-sheet';
import { FairnessView } from '@/components/fairness-view';
import { Header } from '@/components/header';
import { PdfSheet } from '@/components/pdf-sheet';
import { PeriodView } from '@/components/period-view';
import { PersonSheet } from '@/components/person-sheet';
import { SettingsView } from '@/components/settings-view';
import { StatusCard } from '@/components/status-card';
import { WeekTable } from '@/components/week-table';
import { WelcomeView } from '@/components/welcome-view';
import { useScheduleApp } from '@/hooks/use-schedule-app';

export function App() {
  const app = useScheduleApp();
  const { S, M, A, tab, mode, week, busy } = app;

  const emptySchema = busy && !S.schedule && M.P > 0;
  const showBanner = tab !== 'welcome' && !busy && (S.stale || S.example);

  const openCellPop = (p: number, d: number, el: HTMLElement) => {
    if (busy) return;
    const r = el.getBoundingClientRect();
    app.setPop({ p, d, rect: { left: r.left, top: r.top, bottom: r.bottom, right: r.right } });
  };

  return (
    <>
      <div
        id="progress"
        hidden={!busy}
        className="fixed top-0 right-0 left-0 z-60 h-[3px]"
      >
        <div
          id="pbar"
          className="h-full bg-[var(--accent)] transition-[width] duration-100 ease-linear"
          style={{ width: `${Math.round(Math.min(1, app.progress) * 100)}%` }}
        />
      </div>

      <div className="app">
        <Header
          orgName={S.settings.orgName}
          tab={tab}
          canUndo={app.canUndo}
          excelBusy={app.excelBusy}
          onSetTab={app.setTab}
          onUndo={app.undo}
          onOpenPdf={app.openPdf}
          onExportExcel={app.exportExcel}
        />

        {showBanner && (
          <div
            id="banner"
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[var(--accent-tint)] px-4 py-3 text-[13.5px]"
          >
            {S.stale ? (
              <>
                <span>
                  <b>Personal eller inställningar har ändrats.</b> Uppdatera schemat så att
                  ändringarna kommer med.
                </span>
                <Button variant="primary" id="bnUpdate" onClick={app.updateSchedule}>
                  Uppdatera schemat
                </Button>
              </>
            ) : (
              <>
                <span>
                  <b>Det här är demodata.</b> Prova fritt. När du vill börja på riktigt lägger du upp
                  er verksamhet, och demodatan försvinner.
                </span>
                <Button
                  variant="primary"
                  id="bnGuide"
                  onClick={() => {
                    app.setWelcome('guide');
                    app.setTab('welcome');
                    app.setSheet(null);
                  }}
                >
                  Lägg upp er verksamhet
                </Button>
              </>
            )}
          </div>
        )}

        {tab === 'schema' && (
          <section id="tab-schema" className={`stack${busy ? ' busy' : ''}`} aria-label="Schema">
            <StatusCard
              S={S}
              M={M}
              A={A}
              busy={busy}
              busyKind={app.busyKind}
              busyThreads={app.busyThreads}
              busyDoneCount={app.busyDoneCount}
              stopRequested={app.stopRequested}
              progress={app.progress}
              onStopSolve={app.stopSolve}
              onGoFair={() => {
                app.setMode('rattvisa');
                app.setPop(null);
              }}
              onSelectTodo={(it) => {
                if (it.p >= 0) app.openPerson(it.p);
                else if (it.d >= 0) {
                  app.setMode('vecka');
                  app.setWeek(M.days[it.d].w);
                }
              }}
            />

            {!emptySchema && (
              <div className={busy ? 'pointer-events-none opacity-40 transition-opacity' : ''}>
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                  <nav className="subnav" id="modeSeg" aria-label="Visning">
                    {(
                      [
                        ['vecka', 'Vecka'],
                        ['period', 'Hela perioden'],
                        ['rattvisa', 'Rättvisa'],
                      ] as const
                    ).map(([m, label]) => (
                      <button
                        key={m}
                        type="button"
                        data-mode={m}
                        aria-current={mode === m ? 'true' : undefined}
                        onClick={() => {
                          app.setMode(m);
                          app.setPop(null);
                        }}
                      >
                        {label}
                      </button>
                    ))}
                  </nav>

                  {mode === 'vecka' && (
                    <div className="flex items-center gap-1" id="stepper">
                      <Button
                        variant="ghost"
                        size="icon"
                        id="wPrev"
                        aria-label="Föregående vecka"
                        disabled={week <= 0}
                        onClick={() => app.setWeek((w) => Math.max(0, w - 1))}
                      >
                        <ChevronLeft className="h-4 w-4" />
                      </Button>
                      <div
                        id="wLabel"
                        className="min-w-[120px] text-center text-[14px] font-semibold"
                      >
                        Vecka {week + 1} av {M.WK}
                      </div>
                      <Button
                        variant="ghost"
                        size="icon"
                        id="wNext"
                        aria-label="Nästa vecka"
                        disabled={week >= M.WK - 1}
                        onClick={() => app.setWeek((w) => Math.min(M.WK - 1, w + 1))}
                      >
                        <ChevronRight className="h-4 w-4" />
                      </Button>
                    </div>
                  )}
                </div>

                <div id="schemaView">
                  {!M.P || mode === 'vecka' ? (
                    <WeekTable
                      S={S}
                      M={M}
                      A={A}
                      week={week}
                      moved={app.moved}
                      activePersonId={app.sheet?.kind === 'person' ? app.sheet.id : null}
                      activeDay={app.sheet?.kind === 'day' ? app.sheet.d : null}
                      onOpenPerson={app.openPerson}
                      onOpenDay={app.openDay}
                      onClickCell={openCellPop}
                      onAddPerson={app.addPerson}
                    />
                  ) : mode === 'period' ? (
                    <PeriodView
                      S={S}
                      M={M}
                      A={A}
                      moved={app.moved}
                      activePersonId={app.sheet?.kind === 'person' ? app.sheet.id : null}
                      onOpenPerson={app.openPerson}
                      onClickCell={openCellPop}
                      onAddPerson={app.addPerson}
                    />
                  ) : (
                    <FairnessView S={S} M={M} A={A} onOpenPerson={app.openPerson} />
                  )}
                </div>
              </div>
            )}
          </section>
        )}

        {tab === 'regler' && (
          <SettingsView
            S={S}
            A={A}
            busy={busy}
            onEdit={app.edit}
            onSolveNew={() => {
              if (!M.P) {
                app.toast('Lägg till personal först.');
                app.setTab('schema');
                return;
              }
              app.setTab('schema');
              void app.solveFresh(true);
            }}
            onSaveBackup={app.saveBackup}
            onOpenBackup={app.openBackup}
            onLoadDemo={() => app.loadState(defaults(), 'Demodata är inlagd')}
            onResetAll={app.resetAll}
            onToast={app.toast}
          />
        )}

        {tab === 'welcome' && (
          <WelcomeView
            S={S}
            welcome={app.welcome}
            onStartGuide={() => {
              app.setWelcome('guide');
              app.setTab('welcome');
            }}
            onLoadDemo={() => app.loadState(defaults())}
            onOpenBackup={app.openBackup}
            onCancelGuide={() => {
              if (S.savedAt || S.schedule) {
                app.setWelcome('');
                app.setTab('schema');
              } else {
                app.setWelcome('start');
              }
            }}
            onCreateFromGuide={(ns, msg) => app.loadState(ns, msg)}
          />
        )}
      </div>

      <DayPopover
        M={M}
        pop={app.pop}
        onClose={() => app.setPop(null)}
        onToast={app.toast}
        onAction={app.applyPopAction}
      />

      <PersonSheet
        S={S}
        M={M}
        A={A}
        personId={app.sheet?.kind === 'person' ? app.sheet.id : null}
        busy={busy}
        onClose={() => app.setSheet(null)}
        onStep={app.stepPerson}
        onClickCell={openCellPop}
        onRename={app.renamePerson}
        onEdit={app.edit}
        onDelete={app.deletePerson}
        onToast={app.toast}
      />

      <DaySheet
        S={S}
        M={M}
        A={A}
        dayState={app.sheet?.kind === 'day' ? app.sheet : null}
        onClose={() => app.setSheet(null)}
        onStepDay={app.stepDay}
        onChangeScope={(g) =>
          app.sheet?.kind === 'day' && app.openDay(app.sheet.d, g)
        }
        onOpenPerson={app.openPerson}
      />

      <PdfSheet
        M={M}
        open={app.sheet?.kind === 'pdf'}
        week={week}
        printUnit={app.printUnit}
        printGroup={app.printGroup}
        printScope={app.printScope}
        onChangeUnit={app.setPrintUnit}
        onChangeGroup={app.setPrintGroup}
        onChangeScope={app.setPrintScope}
        onDownload={() => app.downloadPdf(app.printUnit, app.printScope, app.printGroup)}
        onClose={() => app.setSheet(null)}
      />

      {app.toastState && (
        <div
          id="toast"
          role="status"
          aria-live="polite"
          className="fixed bottom-[calc(20px+env(safe-area-inset-bottom,0px))] left-1/2 z-50 flex max-w-[calc(100%-32px)] -translate-x-1/2 items-center gap-3 rounded-[10px] bg-[var(--accent)] py-2.5 pr-2.5 pl-4 text-[13px] text-white shadow-[var(--shadow-lg)]"
        >
          <span>{app.toastState.text}</span>
          {app.toastState.withUndo && (
            <button
              type="button"
              id="toastUndo"
              onClick={() => {
                app.dismissToast();
                app.undo();
              }}
              className="rounded-md px-2 py-1 font-semibold whitespace-nowrap text-white/90 hover:bg-white/20 hover:text-white"
            >
              Ångra
            </button>
          )}
        </div>
      )}
    </>
  );
}

export default App;
