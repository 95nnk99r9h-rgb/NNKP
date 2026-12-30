/**
 * Der Workflow, wie er beim Start eines Planlaufs lautete (`PlanRun.workflowStand`)
 * – die Grundlage für zwei Fragen, die der Lauf allein nicht beantworten kann:
 *
 * * Wurde der Workflow seit dem Start geändert (`workflowAenderungen`)? Verglichen
 *   wird der Workflow von damals mit dem von heute, nicht der Lauf mit dem Workflow:
 *   Anpassungen dieses Laufs spielen keine Rolle.
 * * Welche Schritte des Workflows wurden für diesen Lauf entfernt (`entfernteSchritte`)?
 *
 * Festgehalten wird er allein beim Start aus einem Workflow (`workflowStandFesthalten`,
 * im Store und an den Demodaten). Übernimmt ein Lauf die Schritte eines anderen (neuer
 * Index mit denselben Schritten, `laufUebernehmen`), übernimmt er auch dessen Stand.
 * Läufe früherer Fassungen haben keinen, und es wird keiner nachgetragen – für sie
 * meldet `belegteAenderungen` nur, was der Lauf selbst belegt.
 *
 * Funktionen stehen darin beim Namen. Eine Umbenennung ist keine neue Fassung: Wo sie
 * den Workflow umschreibt, schreibt sie den Stand in demselben Schritt genauso um
 * (`standUmbenennen` – aus `funktionAendern`, `standardFunktionAendern` und der
 * Katalogumstellung). E-Mail-Regeln, Anliegen der Versandmail und Hinweise zum Schritt
 * gehören nicht zum Stand – sie ändern nichts daran, welche Schritte ein Lauf durchläuft.
 */
import { ersteSchritte, nachfolger, strukturVon, verfolgen, type Struktur } from './ablauf';
import {
  NACHWEIS_LABEL,
  STEP_TYPE_LABEL,
  type ID,
  type PlanRun,
  type ProcessTemplate,
  type ProcessTemplateStep,
  type RunStep,
  type WorkflowStandSchritt,
} from './types';
import { tageText } from './zaehlweise';

const norm = (t: string) => t.trim().toLowerCase();

/* ------------------------------------------------------------------ */
/* Schritte zweier Listen einander zuordnen                            */
/* ------------------------------------------------------------------ */

type Lage = Pick<ProcessTemplateStep, 'parallel'>;

/**
 * Paare aus zwei Listen, die in beiden in derselben Reihenfolge stehen, mit der
 * größten Summe der Gewichte (0 = passt nicht zusammen). Was übrig bleibt, ist
 * eingefügt, entfernt, geändert oder verschoben – der Listenplatz selbst zählt nicht.
 */
function paareInFolge<A, B>(a: readonly A[], b: readonly B[], gewicht: (x: A, y: B) => number): [number, number][] {
  const w = a.map((x) => b.map((y) => gewicht(x, y)));
  const summe = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      const paar = w[i][j] > 0 ? w[i][j] + summe[i + 1][j + 1] : 0;
      summe[i][j] = Math.max(paar, summe[i + 1][j], summe[i][j + 1]);
    }
  }
  const paare: [number, number][] = [];
  for (let i = 0, j = 0; i < a.length && j < b.length; ) {
    if (w[i][j] > 0 && summe[i][j] === w[i][j] + summe[i + 1][j + 1]) paare.push([i++, j++]);
    else if (summe[i][j] === summe[i + 1][j]) i++;
    else j++;
  }
  return paare;
}

/** Gewicht eines passenden Paars; der Zusatz entscheidet nur zwischen sonst gleich guten Zuordnungen. */
const PASST = 1000;

/**
 * Ohne die Paare, deren Schritt den Zweig gewechselt hat. Zweige zählen nach ihren
 * Schritten, nicht nach ihrer Nummer: Entfällt ein Zweig, rücken die übrigen auf. Bleibt
 * von einem Block nur ein Zweig übrig (oder kam nur ein neuer Zweig daneben hinzu),
 * stehen seine Schritte so da wie die außerhalb – sie selbst hat niemand geändert.
 */
function imSelbenZweig(paare: [number, number][], a: readonly Lage[], b: readonly Lage[]): [number, number][] {
  const zweigIn = (liste: readonly Lage[], stellen: number[]) => {
    const zweige = new Map<ID, Set<number>>();
    for (const k of stellen) {
      const p = liste[k].parallel;
      if (p) zweige.set(p.block, (zweige.get(p.block) ?? new Set<number>()).add(p.zweig));
    }
    return (k: number) => {
      const p = liste[k].parallel;
      return p && zweige.get(p.block)!.size > 1 ? `${p.block}#${p.zweig}` : '';
    };
  };
  const [zweigA, zweigB] = [zweigIn(a, paare.map(([i]) => i)), zweigIn(b, paare.map(([, j]) => j))];
  const zahl = new Map<string, { von: string; nach: string; n: number }>();
  for (const [i, j] of paare) {
    const [von, nach] = [zweigA(i), zweigB(j)];
    const k = `${von}|${nach}`;
    zahl.set(k, { von, nach, n: (zahl.get(k)?.n ?? 0) + 1 });
  }
  const nachVon = new Map<string, string>();
  const belegt = new Set<string>();
  for (const { von, nach } of [...zahl.values()].sort((x, y) => y.n - x.n)) {
    if (nachVon.has(von) || belegt.has(nach)) continue;
    nachVon.set(von, nach);
    belegt.add(nach);
  }
  return paare.filter(([i, j]) => nachVon.get(zweigA(i)) === zweigB(j));
}

/**
 * Kennungen der Schritte, die unverändert aus dem Workflow stammen: gleiche
 * Bezeichnung, Frist, Funktion und Art, an ihrem Platz im Ablauf. Entfernte
 * Schritte kennzeichnen niemanden, ein eingefügter, geänderter oder verschobener
 * nur sich selbst. Der Platz zählt im Standardverlauf; wo ein Schritt außerhalb
 * davon (etwa eine Nachreichung) in der Liste steht, sagt nichts über den Ablauf.
 * Einer, der für den Lauf in den Standardverlauf hineingeholt wurde, ist geändert.
 */
export function unveraenderteSchritte(original: ProcessTemplateStep[], schritte: RunStep[]): Set<ID> {
  const gleich = (o: ProcessTemplateStep, s: RunStep) =>
    o.name === s.name && o.fristTage === s.fristTage && o.roleName === s.roleName && o.typ === s.typ;
  const [wegO, wegS] = [verfolgen(original).schritte, verfolgen(schritte).schritte];
  const paare = paareInFolge(wegO, wegS, (o, s) =>
    gleich(o, s) ? PASST + (o.parallel?.zweig === s.parallel?.zweig ? 1 : 0) : 0,
  );
  const ergebnis = new Set(imSelbenZweig(paare, wegO, wegS).map(([, j]) => wegS[j].id));
  const vergeben = new Set(paare.map(([i]) => wegO[i].id));
  const imWeg = new Set(wegS.map((s) => s.id));
  for (const s of schritte) {
    if (imWeg.has(s.id)) continue;
    const o = original.find((x) => !vergeben.has(x.id) && gleich(x, s));
    if (!o) continue;
    vergeben.add(o.id);
    ergebnis.add(s.id);
  }
  return ergebnis;
}

/**
 * Stellen der Workflow-Schritte, die der Lauf von Beginn an nicht hat. Ein
 * umbenannter Schritt ist nicht entfernt: Zwischen denselben Nachbarn steht an
 * seiner Stelle ein anderer. Auch ein verschobener ist es nicht.
 */
function entfernteStellen(original: readonly ProcessTemplateStep[], schritte: readonly RunStep[]): Set<number> {
  const aehnlich = (o: ProcessTemplateStep, s: RunStep) =>
    (norm(o.roleName) === norm(s.roleName) ? 4 : 0) + (o.typ === s.typ ? 2 : 0) + (o.fristTage === s.fristTage ? 1 : 0);
  const anker = paareInFolge(original, schritte, (o, s) => (norm(o.name) === norm(s.name) ? PASST + aehnlich(o, s) : 0));
  const offenO = new Set(original.keys());
  const offenS = new Set(schritte.keys());
  for (const [i, j] of anker) {
    offenO.delete(i);
    offenS.delete(j);
  }
  // Verschoben: derselbe Name steht an anderer Stelle
  for (const i of [...offenO]) {
    const j = [...offenS].find((k) => norm(schritte[k].name) === norm(original[i].name));
    if (j === undefined) continue;
    offenO.delete(i);
    offenS.delete(j);
  }
  // Umbenannt: je Lücke zwischen zwei zugeordneten Schritten gehört der ähnlichste neue zu einem fehlenden
  const grenzen: [number, number][] = [...anker, [original.length, schritte.length]];
  let [vonO, vonS] = [0, 0];
  for (const [bisO, bisS] of grenzen) {
    for (let j = vonS; j < bisS; j++) {
      if (!offenS.has(j)) continue;
      let beste = -1;
      for (let i = vonO; i < bisO; i++) {
        if (offenO.has(i) && (beste < 0 || aehnlich(original[i], schritte[j]) > aehnlich(original[beste], schritte[j]))) beste = i;
      }
      offenO.delete(beste);
    }
    [vonO, vonS] = [bisO + 1, bisS + 1];
  }
  return offenO;
}

/* ------------------------------------------------------------------ */
/* Festhalten                                                          */
/* ------------------------------------------------------------------ */

/** Der Workflow in knapper Form (siehe `WorkflowStandSchritt`) – Vorgaben entfallen, der Speicher ist begrenzt. */
export function workflowStandVon(vorlage: ProcessTemplate, schritte: readonly RunStep[]): WorkflowStandSchritt[] {
  const entfernt = entfernteStellen(vorlage.steps, schritte);
  const { index, bloecke } = strukturVon(vorlage.steps);
  // Ein Ziel, das es nicht gibt, beendet den Ablauf (siehe `nachfolger`)
  const stelle = (ziel: ID | 'ende'): number | 'ende' => (ziel === 'ende' ? ziel : (index.get(ziel) ?? 'ende'));
  return vorlage.steps.map((s, i) => ({
    id: s.id,
    name: s.name,
    roleName: s.roleName,
    fristTage: s.fristTage,
    ...(s.typ === 'entscheidung'
      ? {
          antworten: s.antworten.map((a) => ({
            text: a.text,
            ...(a.ziel ? { ziel: stelle(a.ziel) } : {}),
            ...(a.nacharbeit ? { nacharbeit: true } : {}),
          })),
        }
      : {}),
    ...(s.naechster ? { naechster: stelle(s.naechster) } : {}),
    ...(s.nachweis && s.nachweis !== 'keine' ? { nachweis: s.nachweis } : {}),
    ...(s.parallel ? { parallel: { block: bloecke.get(s.parallel.block)!.start, zweig: s.parallel.zweig } } : {}),
    ...(entfernt.has(i) ? { entfernt: true } : {}),
  }));
}

/**
 * Hält an einem neuen Lauf den Workflow fest, aus dem er startet. Ohne Workflow
 * („Individuelle Kette“) und bei einem Lauf, der den Stand schon mitbringt, bleibt er,
 * wie er ist.
 */
export function workflowStandFesthalten(run: PlanRun, vorlagen: readonly ProcessTemplate[]): PlanRun {
  const vorlage = run.workflowStand ? undefined : vorlagen.find((t) => t.id === run.templateId);
  return vorlage ? { ...run, workflowStand: workflowStandVon(vorlage, run.steps) } : run;
}

/** Bezeichnungen der Schritte, die für diesen Lauf aus dem Workflow entfernt wurden (früher angelegte Läufe: unbekannt, leer). */
export function entfernteSchritte(run: Pick<PlanRun, 'workflowStand'>): string[] {
  return (run.workflowStand ?? []).filter((s) => s.entfernt).map((s) => s.name);
}

/**
 * Zieht eine Umbenennung von Funktionen am festgehaltenen Stand nach – für die Läufe,
 * deren Workflow sie gerade ebenso umschreibt (`verweisFuer` liefert je Workflow die
 * Umschreibung, `null` = er bleibt). Ohne Änderung kommt dieselbe Liste zurück.
 */
export function standUmbenennen(
  runs: PlanRun[],
  vorlagen: readonly ProcessTemplate[],
  verweisFuer: (vorlage: ProcessTemplate) => ((name: string) => string) | null,
): PlanRun[] {
  const verweise = new Map(vorlagen.map((t) => [t.id, verweisFuer(t)]));
  let geaendert = false;
  const liste = runs.map((r) => {
    const verweis = r.workflowStand && r.templateId ? verweise.get(r.templateId) : null;
    if (!verweis || !r.workflowStand!.some((s) => verweis(s.roleName) !== s.roleName)) return r;
    geaendert = true;
    return { ...r, workflowStand: r.workflowStand!.map((s) => ({ ...s, roleName: verweis(s.roleName) })) };
  });
  return geaendert ? liste : runs;
}

/** Der festgehaltene Stand in der Form eines Workflows. */
function alsWorkflow(vorlage: ProcessTemplate, stand: WorkflowStandSchritt[]): ProcessTemplate {
  const kennung = (ziel: number | 'ende' | undefined): ID | 'ende' | null =>
    typeof ziel === 'number' ? stand[ziel].id : (ziel ?? null);
  return {
    ...vorlage,
    steps: stand.map((s) => ({
      id: s.id,
      name: s.name,
      typ: s.antworten ? 'entscheidung' : 'aufgabe',
      roleName: s.roleName,
      fristTage: s.fristTage,
      beschreibung: '',
      antworten: (s.antworten ?? []).map((a, i) => ({
        id: `${s.id}-${i}`,
        text: a.text,
        ziel: kennung(a.ziel),
        nacharbeit: a.nacharbeit ?? false,
        mails: [],
      })),
      naechster: kennung(s.naechster),
      nachweis: s.nachweis ?? 'keine',
      mails: [],
      versandAnliegen: null,
      parallel: s.parallel ? { block: `${s.parallel.block}`, zweig: s.parallel.zweig } : null,
    })),
  };
}

/* ------------------------------------------------------------------ */
/* Was sich am Workflow geändert hat                                   */
/* ------------------------------------------------------------------ */

/** Was der Vergleich aus dem Projekt braucht. */
export interface NamenImProjekt {
  /** Der Workflow mit den heutigen Bezeichnungen der Funktionen im Projekt (`vorlageMitProjektnamen`). */
  heute: (vorlage: ProcessTemplate) => ProcessTemplate;
  /** Führt das Projekt im Gewerk des Laufs eine Funktion dieses Namens? */
  gibtEs: (roleName: string) => boolean;
}

/**
 * Art einer Änderung – in dieser Reihenfolge genannt: zuerst, was Termine und Zuständigkeit vorhandener
 * Schritte ändert, dann andere Schritte und Wege, zuletzt Nachweis, Art und bloße Umbenennungen.
 */
const ARTEN = ['frist', 'funktion', 'neu', 'entfallen', 'ablauf', 'antworten', 'nachweis', 'art', 'name'] as const;
type Aenderungen = Record<(typeof ARTEN)[number], string[]>;
const leer = (): Aenderungen => ({
  frist: [], funktion: [], neu: [], entfallen: [], ablauf: [], antworten: [], nachweis: [], art: [], name: [],
});

/**
 * Was am Workflow anders ist als beim Start dieses Laufs, je Änderung ein kurzer Text
 * („neu „Vorprüfung““, „Frist „Freigabe“ 2 → 3 Arbeitstage“) – leer, wenn der Lauf der
 * heutigen Fassung folgt, beendet ist oder es seinen Workflow nicht mehr gibt.
 *
 * Es zählt, was den Ablauf eines Planlaufs bestimmt: die Schritte mit Bezeichnung,
 * Funktion, Frist, Art, Nachweis und Antworten und wohin es nach ihnen weitergeht. Eine
 * andere Reihenfolge der Liste zählt nur, wenn sie diesen Weg ändert.
 */
export function workflowAenderungen(run: PlanRun, vorlage: ProcessTemplate | undefined, namen: NamenImProjekt): string[] {
  if (!vorlage || run.status !== 'laufend' || vorlage.steps.length === 0) return [];
  const a = run.workflowStand
    ? aenderungenSeitStart(alsWorkflow(vorlage, run.workflowStand), vorlage, namen)
    : belegteAenderungen(run, namen.heute(vorlage), namen);
  return ARTEN.flatMap((art) => a[art]);
}

type Benannt = Pick<ProcessTemplateStep, 'name' | 'roleName'>;

/** „„Prüfung der Nachreichung“ (Planprüfer)“ – die Funktion nur, wenn mehrere Schritte so heißen. */
const inListe =
  (steps: readonly Benannt[]) =>
  (s: Benannt): string =>
    `„${s.name}“${s.roleName && steps.filter((x) => norm(x.name) === norm(s.name)).length > 1 ? ` (${s.roleName})` : ''}`;

const fristText = (name: string, alt: number, neu: number) => `Frist ${name} ${alt} → ${tageText(neu)}`;
const artText = (name: string, alt: ProcessTemplateStep['typ'], neu: ProcessTemplateStep['typ']) =>
  `Art ${name}: ${STEP_TYPE_LABEL[alt]} → ${STEP_TYPE_LABEL[neu]}`;
const funktionText = (name: string, alt: string, neu: string) => `Funktion ${name}: ${alt || 'keine'} → ${neu || 'keine'}`;

/**
 * Paare (damals, heute): über die Kennung des Schritts – sie bleibt beim Bearbeiten –, sonst über
 * die Bezeichnung: Wer einen Schritt entfernt und gleichnamig wieder anlegt, hat ihn nicht geändert.
 */
function schrittPaare(damals: ProcessTemplateStep[], heute: ProcessTemplateStep[]): Map<number, number> {
  const paare = new Map<number, number>();
  const frei = new Set(heute.keys());
  const zuordnen = (passt: (a: ProcessTemplateStep, b: ProcessTemplateStep) => boolean) => {
    damals.forEach((a, i) => {
      if (paare.has(i)) return;
      const j = [...frei].find((k) => passt(a, heute[k]));
      if (j === undefined) return;
      paare.set(i, j);
      frei.delete(j);
    });
  };
  zuordnen((a, b) => a.id === b.id);
  zuordnen((a, b) => norm(a.name) === norm(b.name) && norm(a.roleName) === norm(b.roleName));
  zuordnen((a, b) => norm(a.name) === norm(b.name));
  return paare;
}

/**
 * Wohin ein Übergang führt, als Kennungen: der nächste Schritt, beim Betreten eines Blocks die
 * ersten Schritte aller Zweige, am Ende eines Zweigs der Anschluss des Blocks – leer am Ende.
 */
function wegNach(steps: ProcessTemplateStep[], st: Struktur, i: number, ziel: ID | 'ende' | null): ID[] {
  const betreten = (k: number): ID[] => {
    const lage = st.lage[k];
    return lage && lage.block !== st.lage[i]?.block ? lage.block.zweige.map((z) => steps[z[0]].id) : [steps[k].id];
  };
  const f = nachfolger(steps, i, ziel, st);
  if (f.art === 'ende') return [];
  if (f.art !== 'zweigende') return betreten(f.index);
  const anschluss = st.lage[i]!.block.ende;
  return anschluss < steps.length ? betreten(anschluss) : [];
}

function aenderungenSeitStart(damals: ProcessTemplate, heute: ProcessTemplate, namen: NamenImProjekt): Aenderungen {
  const ergebnis = leer();
  const [alt, neu] = [damals.steps, heute.steps];
  // Gleich ist eine Funktion auch, wenn sie nur unter dem heutigen Namen des Projekts dieselbe ist
  const [altP, neuP] = [namen.heute(damals).steps, namen.heute(heute).steps];
  const [nameAlt, nameNeu] = [inListe(altP), inListe(neuP)];
  const paare = schrittPaare(alt, neu);
  const vergeben = new Set(paare.values());
  neuP.forEach((s, j) => !vergeben.has(j) && ergebnis.neu.push(`neu ${nameNeu(s)}`));
  altP.forEach((s, i) => !paare.has(i) && ergebnis.entfallen.push(`entfallen ${nameAlt(s)}`));

  const [stAlt, stNeu] = [strukturVon(alt), strukturVon(neu)];
  const heutige = new Map([...paare].map(([i, j]) => [alt[i].id, neu[j].id]));
  const bekannt = new Set(heutige.values());
  /** Ein anderer Weg zwischen Schritten, die es damals wie heute gibt – sonst sagen es schon „neu“ und „entfallen“. */
  const andererWeg = (a: ID[], b: ID[]): boolean => {
    if (a.some((id) => !heutige.has(id)) || b.some((id) => !bekannt.has(id))) return false;
    return a.length !== b.length || a.some((id) => !b.includes(heutige.get(id)!));
  };
  const wegeAnders: string[] = [];
  for (const [i, j] of paare) {
    const [a, b, name] = [alt[i], neu[j], nameNeu(neuP[j])];
    if (norm(a.name) !== norm(b.name)) ergebnis.name.push(`${nameAlt(altP[i])} heißt jetzt „${b.name}“`);
    if (norm(a.roleName) !== norm(b.roleName) && norm(altP[i].roleName) !== norm(neuP[j].roleName)) {
      ergebnis.funktion.push(funktionText(name, altP[i].roleName, neuP[j].roleName));
    }
    if (a.fristTage !== b.fristTage) ergebnis.frist.push(fristText(name, a.fristTage, b.fristTage));
    if (a.typ !== b.typ) ergebnis.art.push(artText(name, a.typ, b.typ));
    const [nachweisAlt, nachweisNeu] = [a.nachweis ?? 'keine', b.nachweis ?? 'keine'];
    if (nachweisAlt !== nachweisNeu) {
      ergebnis.nachweis.push(`Nachweis ${name}: ${NACHWEIS_LABEL[nachweisAlt]} → ${NACHWEIS_LABEL[nachweisNeu]}`);
    }
    const entscheidungen = [a, b].map((s) => s.typ === 'entscheidung' && s.antworten.length > 0);
    if (entscheidungen[0] && entscheidungen[1]) {
      const form = (s: ProcessTemplateStep) => JSON.stringify(s.antworten.map((x) => [norm(x.text), Boolean(x.nacharbeit)]));
      if (form(a) !== form(b)) ergebnis.antworten.push(`Antworten ${name}`);
      const anders = a.antworten.some((x) => {
        const y = b.antworten.find((z) => norm(z.text) === norm(x.text));
        return y && andererWeg(wegNach(alt, stAlt, i, x.ziel), wegNach(neu, stNeu, j, y.ziel));
      });
      if (anders) wegeAnders.push(name);
    } else if (!entscheidungen[0] && !entscheidungen[1]) {
      if (andererWeg(wegNach(alt, stAlt, i, a.naechster), wegNach(neu, stNeu, j, b.naechster))) wegeAnders.push(name);
    }
  }
  if (andererWeg([...ersteSchritte(alt, stAlt)], [...ersteSchritte(neu, stNeu)])) ergebnis.ablauf.push('Ablauf ab Beginn');
  else if (wegeAnders.length > 0) ergebnis.ablauf.push(ablaufText(wegeAnders));
  return ergebnis;
}

const ablaufText = (schritte: string[]): string => {
  const weitere = schritte.length - 1;
  return `Ablauf nach ${schritte[0]}${weitere > 0 ? ` und ${weitere} ${weitere === 1 ? 'weiteren Schritt' : 'weiteren Schritten'}` : ''}`;
};

/**
 * Für einen Lauf ohne festgehaltenen Stand (in einer früheren Fassung angelegt): nur, was er
 * selbst belegt – lieber kein Hinweis als ein falscher. Belegt ist es durch die nicht als
 * Abweichung gekennzeichneten Schritte: Sie stammen unverändert aus dem Workflow, und gibt es
 * auch nur einen, hatte der Lauf beim Start so viele Schritte wie der Workflow (sonst waren bis
 * dahin alle gekennzeichnet).
 *
 * * Ein solcher Schritt fehlt im Workflow, hat dort eine andere Frist oder Art, steht nur auf einer Seite
 *   in einem Block oder hat eine andere Funktion – diese nur, wenn das Projekt beide führt, sonst kann es
 *   eine Umbenennung sein.
 * * Ein Schritt des Workflows fehlt im Lauf: Er ist neu, wenn dafür kein gekennzeichneter Schritt
 *   infrage kommt, der im Lauf nur umbenannt wurde.
 *
 * `heute` nennt die Funktionen mit ihren heutigen Bezeichnungen im Projekt.
 */
function belegteAenderungen(run: PlanRun, heute: ProcessTemplate, namen: NamenImProjekt): Aenderungen {
  const ergebnis = leer();
  const reihe = [...run.steps.filter((s) => !s.abweichung), ...run.steps.filter((s) => s.abweichung)];
  if (reihe.length === 0 || reihe[0].abweichung) return ergebnis;
  const name = inListe(heute.steps);
  const frei = new Set(heute.steps);
  const paare = new Map<RunStep, ProcessTemplateStep>();
  const zuordnen = (passt: (s: RunStep, t: ProcessTemplateStep) => boolean) => {
    for (const s of reihe) {
      if (paare.has(s)) continue;
      const t = [...frei].find((x) => norm(x.name) === norm(s.name) && passt(s, x));
      if (!t) continue;
      paare.set(s, t);
      frei.delete(t);
    }
  };
  const gleicheFunktion = (s: Benannt, t: Benannt) => norm(s.roleName) === norm(t.roleName);
  zuordnen((s, t) => gleicheFunktion(s, t) && s.fristTage === t.fristTage && s.typ === t.typ);
  zuordnen(gleicheFunktion);
  zuordnen(() => true);

  const bloecke: string[] = [];
  let umbenannt = 0;
  for (const s of reihe) {
    const t = paare.get(s);
    if (!t) {
      if (s.abweichung) umbenannt++;
      else ergebnis.entfallen.push(`entfallen ${inListe(run.steps)(s)}`);
      continue;
    }
    if (s.abweichung) continue;
    if (!gleicheFunktion(s, t) && namen.gibtEs(s.roleName) && namen.gibtEs(t.roleName)) {
      ergebnis.funktion.push(funktionText(name(t), s.roleName, t.roleName));
    }
    if (s.fristTage !== t.fristTage) ergebnis.frist.push(fristText(name(t), s.fristTage, t.fristTage));
    if (s.typ !== t.typ) ergebnis.art.push(artText(name(t), s.typ, t.typ));
    if (Boolean(s.parallel) !== Boolean(t.parallel)) bloecke.push(name(t));
  }
  const fehlend = heute.steps.filter((t) => frei.has(t));
  if (umbenannt === 0) ergebnis.neu.push(...fehlend.map((t) => `neu ${name(t)}`));
  else if (fehlend.length > umbenannt) {
    const n = fehlend.length - umbenannt;
    ergebnis.neu.push(n === 1 ? 'ein neuer Schritt' : `${n} neue Schritte`);
  }
  if (bloecke.length > 0) ergebnis.ablauf.push(ablaufText(bloecke));
  return ergebnis;
}
