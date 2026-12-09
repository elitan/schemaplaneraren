import { useState } from 'react';
import { blank, normalize } from '@/engine/index.js';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import type { WelcomeMode } from '@/hooks/use-schedule-app';
import { newPerson, parsePaste, type AnyObj } from '@/lib/schedule';

interface WelcomeViewProps {
  S: AnyObj;
  welcome: WelcomeMode;
  onStartGuide: () => void;
  onLoadDemo: () => void;
  onOpenBackup: () => void;
  onCancelGuide: () => void;
  onCreateFromGuide: (ns: AnyObj, msg: string) => void;
}

export function WelcomeView({
  S,
  welcome,
  onStartGuide,
  onLoadDemo,
  onOpenBackup,
  onCancelGuide,
  onCreateFromGuide,
}: WelcomeViewProps) {
  const [name, setName] = useState(() => (S.example ? '' : S.settings.orgName || ''));
  const [units, setUnits] = useState([{ name: 'Avdelning 1', groups: 'Grupp A, Grupp B' }]);
  const [staff, setStaff] = useState('');

  if (welcome !== 'guide') {
    return (
      <section id="tab-welcome" className="mx-auto flex w-full max-w-[760px] flex-col gap-4">
        <Card className="gap-3.5 p-6">
          <h2 className="text-[22px] tracking-tight">Välkommen till Schemaplaneraren</h2>
          <p className="text-[15px] text-[var(--ink-2)]">
            Schemaplaneraren lägger ett grundschema för vård och omsorg. Schemat följer
            arbetstidslagen, ger alla exakt sina timmar och samlar ledigheten i sammanhängande
            block.
          </p>
          <ul className="m-0 flex list-disc flex-col gap-1 pl-4.5 text-[var(--ink-2)]">
            <li>Allt sparas bara i den här webbläsaren. Inget skickas till någon server.</li>
            <li>
              Spara en säkerhetskopia till fil under Inställningar, så kan du flytta schemat till en
              annan dator.
            </li>
            <li>Avdelningar, grupper, arbetsdag och bemanning ställer du in själv.</li>
          </ul>
          <div className="flex flex-wrap gap-2 pt-1">
            <Button variant="primary" id="wGuide" onClick={onStartGuide}>
              Lägg upp er verksamhet
            </Button>
            <Button id="wDemo" onClick={onLoadDemo}>
              Prova med demodata
            </Button>
            <Button variant="ghost" id="wOpen" onClick={onOpenBackup}>
              Öppna säkerhetskopia
            </Button>
          </div>
        </Card>
      </section>
    );
  }

  const buildGuideUnits = () => {
    let gn = 0;
    return units
      .map((u, i) => ({
        id: 'u' + (i + 1),
        name: u.name.replace(/\s+/g, ' ').trim().slice(0, 30) || 'Avdelning ' + (i + 1),
        groups: u.groups
          .split(/[,;]/)
          .map((x) => x.replace(/\s+/g, ' ').trim().slice(0, 20))
          .filter(Boolean)
          .filter((x, k, a) => a.indexOf(x) === k)
          .slice(0, 8)
          .map((x) => ({ id: 'g' + ++gn, name: x })),
      }))
      .map((u) => (u.groups.length ? u : { ...u, groups: [{ id: 'g' + ++gn, name: 'Grupp 1' }] }))
      .slice(0, 8);
  };

  const gUnits = buildGuideUnits();
  const gGroups = gUnits.flatMap((u) => u.groups.map((g) => ({ id: g.id, name: g.name, unit: u })));
  const parsed = parsePaste(staff, gGroups);
  const staffInfo = !parsed.length
    ? 'Ingen personal ännu.'
    : `${parsed.length} ${parsed.length === 1 ? 'person' : 'personer'}: ${gGroups
        .map((g) => `${g.name} ${parsed.filter((r) => (r.gid || gGroups[0].id) === g.id).length}`)
        .join(', ')}.`;

  const handleCreate = () => {
    const ns: AnyObj = blank(name.replace(/\s+/g, ' ').trim().slice(0, 60), gUnits);
    parsed.forEach((r) => ns.staff.push(newPerson(ns, r.gid || gGroups[0].id, r.name, r.pct)));
    onCreateFromGuide(
      normalize(ns),
      ns.staff.length
        ? 'Verksamheten är upplagd. Schemat läggs nu.'
        : 'Verksamheten är upplagd. Lägg till personal i varje grupp.',
    );
  };

  const stepBadge = (n: number) => (
    <span className="mr-2 inline-grid h-[22px] w-[22px] place-items-center rounded-full bg-[var(--accent-tint)] align-[1px] text-[12px] text-[var(--accent)]">
      {n}
    </span>
  );

  return (
    <section id="tab-welcome" className="mx-auto flex w-full max-w-[760px] flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-[20px] tracking-tight">Lägg upp er verksamhet</h2>
        <Button variant="ghost" id="gCancel" onClick={onCancelGuide}>
          Avbryt
        </Button>
      </div>

      <div className="stack">
        <Card>
          <h2 className="text-[15px]">
            {stepBadge(1)}Verksamhetens namn
          </h2>
          <div className="form">
            <div className="frow">
              <label htmlFor="gName">Namn</label>
              <input
                id="gName"
                className="finput wide"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Till exempel Solgårdens äldreboende"
                autoComplete="off"
                autoFocus
              />
            </div>
          </div>
        </Card>

        <Card>
          <h2 className="text-[15px]">
            {stepBadge(2)}Avdelningar och grupper
          </h2>
          <p className="text-[12px] text-[var(--muted)]">
            En rad per avdelning. Skriv avdelningens grupper med kommatecken emellan. Personalen har
            en hemgrupp, och bemanningen anges per grupp.
          </p>
          {units.map((u, i) => (
            <div
              key={i}
              className="grid grid-cols-1 items-center gap-2 sm:grid-cols-[minmax(120px,1fr)_minmax(160px,2fr)_auto]"
            >
              <input
                data-gu={i}
                data-f="name"
                value={u.name}
                placeholder="Avdelning"
                aria-label={`Avdelning ${i + 1}`}
                onChange={(e) =>
                  setUnits((prev) =>
                    prev.map((row, idx) => (idx === i ? { ...row, name: e.target.value } : row)),
                  )
                }
                className="min-w-0 rounded-md bg-[var(--surface-2)] px-2.5 py-2"
              />
              <input
                data-gu={i}
                data-f="groups"
                value={u.groups}
                placeholder="Grupp A, Grupp B"
                aria-label={`Grupper i avdelning ${i + 1}`}
                onChange={(e) =>
                  setUnits((prev) =>
                    prev.map((row, idx) => (idx === i ? { ...row, groups: e.target.value } : row)),
                  )
                }
                className="min-w-0 rounded-md bg-[var(--surface-2)] px-2.5 py-2"
              />
              {units.length > 1 ? (
                <Button
                  variant="ghost"
                  size="sm"
                  data-gurm={i}
                  onClick={() => setUnits((prev) => prev.filter((_, idx) => idx !== i))}
                >
                  Ta bort
                </Button>
              ) : (
                <span />
              )}
            </div>
          ))}
          <div>
            <Button
              variant="ghost"
              size="sm"
              id="guAdd"
              onClick={() =>
                setUnits((prev) => [
                  ...prev,
                  { name: `Avdelning ${prev.length + 1}`, groups: 'Grupp 1' },
                ])
              }
            >
              + Lägg till avdelning
            </Button>
          </div>
        </Card>

        <Card>
          <h2 className="text-[15px]">
            {stepBadge(3)}Arbetsdag och bemanning
          </h2>
          <p className="text-[12px] text-[var(--muted)]">
            Schemat börjar med arbetsdagen 06:45–21:30 och en bemanningskurva för vardag och helg i
            varje grupp. Båda ändrar du under Inställningar, där kurvan visas som ett diagram.
          </p>
        </Card>

        <Card>
          <h2 className="text-[15px]">
            {stepBadge(4)}Personal
          </h2>
          <p className="text-[12px] text-[var(--muted)]">
            Kopiera från Excel och klistra in: namn, tjänstgöringsgrad och grupp, en person per rad.
            Utan grupp hamnar personen i den första gruppen. Du kan också lägga till personal
            senare.
          </p>
          <textarea
            id="gStaff"
            value={staff}
            onChange={(e) => setStaff(e.target.value)}
            placeholder={'Anna Larsson\t100\tGrupp A\nBertil Karlsson\t75\tGrupp B'}
            aria-label="Personal"
            className="min-h-[160px] w-full resize-y rounded-[10px] border border-[var(--line-2)] bg-[var(--surface-2)] p-2.5 font-[var(--mono)] text-[12.5px]"
          />
          <p id="gStaffInfo" className="small muted">
            {staffInfo}
          </p>
        </Card>

        <div className="flex flex-wrap gap-2">
          <Button variant="primary" id="gCreate" onClick={handleCreate}>
            Skapa schema
          </Button>
        </div>
      </div>
    </section>
  );
}
