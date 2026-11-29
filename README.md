# Schemaplaneraren

Lägger ett grundschema för vård och omsorg. Du anger hur många som ska arbeta vid olika tider på dagen, och motorn lägger passen. Schemat följer arbetstidslagen, ger alla exakt sina timmar för varje fyraveckorsperiod och samlar ledigheten i sammanhängande block.

**Öppna appen:** https://elitan.github.io/schemaplaneraren/

Appen passar vilken verksamhet som helst. Avdelningar, grupper, arbetsdag, bemanningskurvor, regler och personliga begränsningar ställs in i appen. Inget av verksamheten är inbyggt.

## Data och integritet

- Allt sparas bara i webbläsaren som används (`localStorage`). Inget skickas till någon server, och sidan hämtar inget från andra webbplatser.
- Schemat finns bara i den webbläsaren, på den datorn. Spara en säkerhetskopia till fil under **Inställningar → Säkerhetskopia**, både som backup och för att flytta schemat till en annan dator.
- **Inställningar → Börja om** raderar allt i webbläsaren.

## Kom igång

Första gången visas en välkomstsida med tre val:

1. **Lägg upp er verksamhet.** En kort guide frågar efter:
   - verksamhetens namn
   - avdelningar och deras grupper
   - personal, inklistrad från Excel med namn, tjänstgöringsgrad och grupp
2. **Prova med demodata:** två avdelningar, omvårdnad och demens, med två grupper var och 14 påhittade personer per grupp, alla på heltid. Allt går att ändra, och "Lägg upp er verksamhet" i bannern ersätter demodatan.
3. **Öppna säkerhetskopia** från en fil.

## Så används den

Allt sker i en vy, schemat, som visas per grupp.

1. **Schemat:** varje pass visas med sin tid och en stapel på arbetsdagens tidslinje, så att tidiga pass ligger till vänster och kvällspass till höger.
1. **Personal:** under varje grupp finns "+ Lägg till person" och "Klistra in från Excel".
2. **Klicka på ett namn** för att öppna personens sida.
   - Pil upp och ner, eller knapparna ↑ ↓, byter till personen ovanför eller under. Personen markeras i schemat bakom, och raden centreras.
   - Överst syns timmar, hela perioden, det som är värt att titta på och återhämtning.
   - Under, i en egen yta, ändras namn, tjänstgöringsgrad och hemgrupp. Helglag och kvällar fördelas av systemet, se Modellen.
   - Där sätts också begränsningar: tidigast start, senast slut och längsta pass. Tomt betyder ingen begränsning.
3. **Klicka på en dag** för att se hur den är bemannad, för en grupp eller för alla. Överst visar ett diagram kurvan och hur många som arbetar, och under det ett tidsdiagram med varje persons pass som en stapel på samma tidsaxel. Det som saknas visas i rött.
4. **Klicka på ett pass** för att ändra det.
   - Du kan välja start och slut, sätta ledigt eller flytta passet till en annan grupp.
   - Det du ändrar låses, och resten anpassas med så få flyttar som möjligt.
5. **Uppdatera schemat:** när personal eller inställningar ändras visas en knapp. Schemat läggs aldrig om i smyg.
6. **Ladda ner Excel:** en .xlsx med en flik per vecka, en summering och reglerna.
7. **Inställningar**, se nästa avsnitt.

Ångra finns för allt (knappen i toppen eller Cmd+Z), men bara tills sidan laddas om.

## Inställningar

| Kort | Innehåll |
|---|---|
| Bemanning | En kurva per grupp för vardag och helg. Varje rad säger "från klockan, minst så många personer" och gäller till nästa rad. Kurvan visas som ett diagram. Den kan kopieras mellan vardag och helg och till alla grupper i avdelningen. |
| Arbetsdag och pass | När arbetsdagen börjar och slutar, till exempel 06:45–21:30, och kortaste och längsta pass. |
| Verksamhet | Namn och färg. Namnet visas i toppfältet och i Excel-filen. |
| Grundschema | 4 eller 8 veckor, och heltid i timmar per vecka. |
| Avdelningar och grupper | Avdelningar med grupper, och om personal får lånas mellan grupper: aldrig, vid behov eller fritt. |
| Arbetsdagar och vila | Högst arbetsdagar i rad och per vecka. Vilan följer lagen och går inte att ändra. |
| Säkerhetskopia | Spara till fil och öppna fil. |
| Börja om | Ladda demodata, eller radera allt och börja om. |

Längst ner kan man fälla ut hur varje regel följs.

## Modellen

- **Bemanningskurva i stället för passtyper.** Det spelar ingen roll om den som arbetar kl. 12 har ett tidigt eller sent pass, bara att de är tillräckligt många. Motorn väljer varje pass start och slut inom arbetsdagen, på hela och halva timmar och kurvans egna tider, med längd mellan kortaste och längsta pass. Personal utöver kurvan sprids jämnt över veckans dagar.
- **Timmar:** exakt för varje fyraveckorsperiod. Heltid 37 h i veckan blir 148 h på fyra veckor. Med 8 veckors grundschema stämmer båda perioderna var för sig.
- **Rast:** pass över 5 timmar har 30 minuter och pass över 10 timmar en timme. Rasten räknas inte som arbetstid.
- **Avdelningar och grupper**
  - Varje person har en hemgrupp, och kurvan gäller per grupp.
  - Med utlåning "vid behov" lägger motorn passen i hemgruppen och lånar ut personen till en annan grupp i samma avdelning bara när bemanningen kräver det. "Aldrig" stänger av det, och "fritt" låter motorn lägga personal i alla grupper i avdelningen.
  - Mellan avdelningar flyttar bara chefen, i dagmenyn.
- **Helger:** alla arbetar varannan helg, udda eller jämna veckor, och båda dagarna. Systemet delar varje grupp i två lika stora helglag, så att alla arbetar lika många helger och helgerna bemannas lika. Den som har en låst ledig lördag eller söndag hamnar i laget som är ledigt den helgen.
- **Kvällar:** ett pass som slutar efter 19 är ett kvällspass. Alla får lika stor andel kvällar som snittet i avdelningen. Det finns inga önskemål om dag eller kväll, eftersom de gör fördelningen ojämn och schemat svårare att lägga.
- **Först eller sist på dagen:** ett pass börjar när arbetsdagen börjar eller slutar när den slutar, så att resten av dagen är fri. Pass mitt på dagen delar dagen i två och undviks. Timmar efter 19 visas under Inställningar och på personens sida, till exempel för ob, men styr inte var passen läggs.
- **Återhämtning mellan passen**
  - Minst 14 timmars vila mellan två pass, där lagen kräver 11. En arbetsperiod går därför från morgon mot kväll och inte tillbaka.
  - Fler än tre kvällar i rad undviks, och ingen vecka ska gå över 48 timmar.
  - Så få arbetsdagar som timmarna tillåter. Med heltid och längsta pass 9 timmar blir det 17 dagar på fyra veckor för de flesta.
  - Ensamma lediga dagar undviks, och ingen ska ha fler av dem än de andra.
  - Före en ledig helg slipper man helst fredagskvällen.
- **Långledighet:** fyra dagar som standard, eller tre dagar (fredag–söndag eller lördag–måndag) om ni väljer det under Inställningar, Grundschema. Tre dagar passar ihop med kortare pass, eftersom kortare dagar ger fler arbetsdagar. Med fyra dagar gäller: varje fyraveckorsperiod förlängs en av personens lediga helger till fyra dagar, torsdag–söndag eller lördag–tisdag, så att alla får lika lång ledighet och ingen bara tre dagar. Systemet fördelar platserna jämnt i varje grupp och helglag, på samma sätt som helglagen, så att frånvaron sprids lika över torsdag, fredag, måndag och tisdag. Fredag–måndag används inte, eftersom fredag och måndag då blir lediga dubbelt så ofta. Dagarna är reserverade och motorn lägger inga pass där, men chefen kan låsa ett. Block längre än fyra dagar undviks. Personens sida visar när långledigheten ligger.
- **Personliga begränsningar:** tidigast start, senast slut och längsta pass, för den som till exempel inte kan jobba kväll. De följs alltid, utom där chefen själv låst ett pass.
- **Rättvisa:** fliken **Rättvisa** (bredvid Vecka och Hela perioden) visar ett samlat rättvisetal (0–100), hur många mått som ligger på minsta matematiskt möjliga skillnad (*Lika för alla* / *Så jämnt det går*), interaktiva fördelningsstaplar för återhämtning, arbetsbelastning och obekväm tid samt en sorterbar tabell med **sammanlagd balans** per person och automatisk förklaring av hur ett tyngre mått kompenseras av lättare på andra. Samma balans och jämförelse mot kollegor (med samma tjänstgöringsgrad och avdelning) visas på personens sida, under Inställningar och i Excel-filen.
- **Sammanhängande ledighet i periodvyn:** i vyn **Hela perioden** binds sammanhängande lediga dagar ihop visuellt och långledigheten markeras i grönt.
- **Vikarier:** statusrutan visar totalt antal vikarietimmar uppdelat på vardag före 19, vardag efter 19 och helg (minst 4 timmar per vikariepass). Dagvyn ritar vikariepassen direkt i tidsdiagrammet.
- **Grundschemat** upprepas.

## Arbetstidslagen

| Krav | Värde | Hur det kontrolleras |
|---|---|---|
| Dygnsvila (13 §) | 11 h | Mellan alla pass, även när grundschemat börjar om. |
| Vilan omfattar 00–05 (13 §) | Inga nattpass | Arbetsdagen ligger mellan 05 och 24. |
| Veckovila (14 §) | 36 h | Inom varje kalendervecka, måndag 00 till söndag 24. |
| Rast (15 §) | Efter högst 5 h | 30 minuter på pass över 5 timmar, en timme över 10 timmar. |

Vilan går inte att ändra. Den går före bemanningen: systemet lämnar hellre en lucka i kurvan än bryter mot den.

## Motorn

Motorn söker ett schema med lägsta möjliga straffpoäng, i tre steg:

1. En snabb första fördelning.
2. Simulerad glödgning med sökdrag som flyttar passets start eller slut (med fokus på dagens kanter), lägger till eller tar bort ett pass, flyttar ett pass till en annan dag, byter tider mellan två av personens egna pass, byter dag eller 2–3-dagarsblock (som hela arbetshelger fre–sön) med en kollega och lånar ut till en annan grupp. Varje drag räknar bara om de personer och dagar det berör.
3. Finslipning av start- och sluttider (inklusive att flytta pass mitt på dagen till dagens kanter och rättvända närliggande pass), så att alla får exakt sina timmar.

Reglerna är namngivna funktioner (`lawDailyRest`, `lawWeeklyRest`, `hours`, `weekends`, `workDays`, `restAroundOff`, `evenWeeks`, `fairness`, `other`). Vikterna ligger i prioritetsnivåer i `W`:

1. **Vila enligt arbetstidslagen.** Ett brott kostar mer än både ett tomt pass och de timmar passet ger. Inför slutfasen gäller full vikt, så inget brott finns kvar i det färdiga schemat.
2. **Bemanningskurvan,** per person och timme som saknas. Luckor på vardagar väger tyngre än på helger, som går till vikarie. Personal utöver kurvan kostar i kvadrat upp till fem personer, så att den sprids jämnt över dagarna. Mitt på dagen möts morgon- och kvällspassen, och överskottet där får inte väga tyngre än exakta timmar.
3. **Exakta timmar.**
4. **Helgrytmen.** En arbetshelg är både lördag och söndag för alla, och det väger tyngre än att spara in en arbetsdag.
5. **Återhämtning:** arbetsdagar i rad och per vecka, ledighet i block, en långledighet om tre eller fyra dagar per fyraveckorsperiod, vila runt ledigheten, jämna veckor, 14 timmars vila mellan passen och högst tre kvällar i rad.
6. **Rättvisa och övrigt:** lika andel kvällar för alla på vardagar och helger, lika många fredagskvällar och måndagsmorgnar (med extra straff för avvikelser över 1 och för fredagskväll före kort ledig helg), lika få arbetsdagar, pass först eller sist på dagen och hemgruppen.

"Lägg om schemat" söker i upp till 4 parallella Web Workers (byggda direkt ur `<script id="engine">` utan byggsteg) och väljer det bästa resultatet, med skalfaktor för större scheman (t.ex. 8 veckor) och knappen **Använd bästa hittills** för att avsluta i förtid. Ändringar av enskilda pass tar cirka 2 sekunder. Om Web Workers inte är tillgängliga faller motorn tillbaka på huvudtråden i små steg.

## Filer

- `index.html`: hela appen, med motorn i `<script id="engine">`.
- `lib/xlsx.full.min.js`: SheetJS 0.18.5 (Apache 2.0) för Excel-filen. Den laddas först när någon laddar ner Excel. Utan den blir det en CSV-fil.
- `tests/`: testsviten för motorn och klicktestet för gränssnittet.
- `.github/workflows/pages.yml`: kör testerna och publicerar appen på GitHub Pages vid varje push till `main`.

## Tester

```
node tests/run.js            # alla scenarier med 2 slumptal, några minuter
node tests/run.js --quick    # snabbkontroll av hårda regler, under en minut
node tests/run.js --gated    # bara scenarier med kvalitetsgränser
node tests/run.js --only=helg --seeds=6
node tests/fair.js           # rättvisemätning (15 miljoner steg, 3 upplägg)
node tests/ui.js             # klicktest av gränssnittet i Chrome utan fönster, cirka en minut
node tests/sweep.js --only=standard --seeds=4 '{}' '{"away":120}'   # jämför vikter
```

`tests/ui.js` letar efter Chrome. Ange en annan Chromium-webbläsare med `CHROME=/sökväg/till/webbläsaren`. Den behöver Node 22 eller senare.

**`tests/fair.js`** mäter hur lika schemat är mellan personerna: lägsta och högsta värde per person för arbetsdagar, kvällspass, helgkvällar, fredagskvällar, måndagsmorgnar, längsta arbetsperiod, längsta ledighet, tyngsta vecka med mera. Kör `node tests/fair.js` (tre upplägg, två slumptal, ungefär en minut). Den avslutas med felkod 1 om skillnaderna i demot blir större än gränserna i filen. Samma mått visas i appen under Inställningar, "Visa hur reglerna följs", kortet Rättvisa.

**`tests/run.js`** laddar motorn direkt ur `index.html` och kör scenarier i fem grupper:

- **Demodatan:** standard, blandade tjänstgöringsgrader, mest deltid, under- och överbemanning, helglag i obalans som jämnas ut, låst ledig helgdag som styr helglaget, 8 veckor och 35 och 40 timmars heltid.
- **Andra strukturer:** en avdelning med tre grupper, bara en avdelning, en grupp utan personal och en enda person.
- **Egen arbetsdag och regler:** annan arbetsdag med egen kurva, korta och långa pass, ingen och fri utlåning, och andra gränser för arbetsdagar.
- **Begränsningar och låsningar:** personliga begränsningar, manuellt lån till annan avdelning, många låsningar och ett inlåst vilobrott.
- **Robusthet:** skräpdata, gammal sparad data med passtyper och sex slumpade konfigurationer.

Hårda regler kontrolleras med en egen, oberoende räkning:

- dygnsvila 11 h och veckovila 36 h
- pass utanför arbetsdagen eller med fel längd
- bemanningen, räknad kvart för kvart och jämförd med motorns siffra
- ledig helg enligt helgrytmen
- låsningar och dubbelbokning
- personliga begränsningar
- att ingen flyttas till en annan grupp eller avdelning utan tillstånd

**Kvalitetsgränser** larmar om en ändring gör schemat sämre. I standardfallet (demot med 8,5 h pass och tre dagars långledighet) gäller, utöver ett eget scenario för fyra dagars långledighet och 9 h pass:

- alla får exakta timmar
- alla har sin långledighet, och ingen ett block längre än fyra dagar i demot (fem dagar vid fyradagars långledighet)
- högst åtta timmars lucka i kurvan på vardagar (appen söker parallellt i 4 spår och brukar nå 0 timmar)
- alla har lika många helgpass, högst ett skiljer
- kvällsandelen skiljer högst 20 procentenheter mellan personer
- vid samma tid i samma grupp skiljer det högst 4 personer mellan två vardagar (appen brukar hamna på 2–3)
- inga arbetsperioder om 7 dagar i rad i demot
- högst 170 helgtimmar till vikarie (demots helgkurva kräver cirka 145 timmar mer än personalen kan täcka med varannan helg)
- högst 6 % utanför hemgruppen
- högst 38 pass mitt på dagen av cirka 1000 (appen brukar ha 5–10)
- högst 35 gånger med kortare vila än 14 timmar mellan två pass (appen brukar ha 5–10)
- ingen har fler än 4 ensamma lediga dagar eller fler än 5 kvällar i rad (appen brukar ge högst 4)
- ingen har fler än 1 arbetsdag utöver det minsta som timmarna ryms i
- ingen vecka över 52 timmar (appen brukar hålla alla ≤ 48 timmar)

Scenariot med 8 veckor är dubbelt så stort och söker dubbelt så länge i testet.

Testsviten avslutas med felkod om en hård regel bryts eller en gräns inte nås.

**`tests/ui.js`** startar Chrome utan fönster och gör det en användare gör:

- öppnar välkomstsidan och provar demodata
- ändrar ett pass och ångrar
- öppnar en person och ändrar tjänstgöringsgrad
- uppdaterar schemat
- öppnar dagvyn med diagrammet
- lägger till en tid i bemanningskurvan, ångrar och byter till helgkurvan
- sätter verksamhetens namn och ändrar arbetsdag och passlängd
- raderar allt och lägger upp en ny verksamhet med guiden

Testet larmar vid fel i konsolen. Det behöver inga extra paket.

## Kända begränsningar

- Schemat finns bara i en webbläsare åt gången. Flera chefer som delar ett schema behöver skicka säkerhetskopian mellan sig.
- Räcker inte personalens timmar till kurvan blir det luckor, och appen säger var. Har personalen fler timmar än kurvan kräver läggs de extra på dagen.
- Sparad data från versionen med passtyper behåller personal och grupper, men schemat och låsningarna läggs om, och kurvan börjar som standardkurvan.
- Lokala kollektivavtal kan ha fler regler än de som går att ställa in här.
