/**
 * Personen im Funktionen-Import (`pages/projekt/RollenImport.tsx`): Welche Zeile
 * der Datei meint welche Person des Projekts – oder eine andere Zeile?
 *
 * * E-Mail **und** Name stimmen überein, oder der Name trifft eine Person ohne
 *   E-Mail: dieselbe Person.
 * * Nur die E-Mail stimmt (gemeinsames Postfach, neuer Nachname, Tippfehler)
 *   oder nur der Name (neue Adresse, Namensvetter): Das lässt sich nicht sicher
 *   sagen. Die Vorschau zeigt den Fall und lässt wählen (`PersonenFall`) –
 *   sonst überschriebe die Zeile still eine andere Person oder legte still eine
 *   zweite an. Vorgewählt ist bei gleicher E-Mail „dieselbe“, wenn die Namen
 *   einander ähneln (`aehnlichkeit`) – und zwar alle, die im Projekt und in der
 *   Datei für diese Person stehen –, sonst „neue Person“; bei anderer E-Mail
 *   stets „neue Person“. Im Zweifel ist vorgewählt, was nichts überschreibt.
 * * Eine Zeile ohne E-Mail heißt „keine Angabe“, nicht „eine andere Person“:
 *   Es entscheidet der Name, wenn er genau eine Person trifft; trifft er
 *   mehrere, ist die Zeile nicht zuzuordnen (`mehrdeutig`) und ergibt eine neue.
 *
 * Kennung einer Person ist die ihres Kontakts, bei einer neuen eine aus der
 * Datei gebildete – nicht die E-Mail: Zwei Personen dürfen sich eine Adresse
 * teilen. Ein zweiter Import derselben Datei trifft so dieselben Personen, auch
 * wenn ihre Zeilen in anderer Reihenfolge stehen.
 *
 * Wie die Person danach heißt, sagt `nameUebernehmen`: Den Namen einer Person
 * mit Vornamen ändert nur eine Zeile, die Vorname und Name getrennt nennt.
 */
import type { Contact } from './types';

type Name = Pick<Contact, 'vorname' | 'nachname'>;
/** Was eine Zeile über die Person sagt, soweit es sie kennzeichnet. */
export type PersonenAngabe = Name & Pick<Contact, 'email'>;

/** Wahl „Neue Person“ – sonst steht dort die Kennung der gemeinten Person. */
export const NEUE_PERSON = '__neu__';

/** Eine Person, die die Zeile meinen könnte. */
export interface PersonenKandidat {
  kennung: string;
  /** Was übereinstimmt: die E-Mail (bei anderem Namen) oder der Name (bei anderer E-Mail). */
  grund: 'email' | 'name';
  name: string;
  email: string;
  /** false: Die Person steht nur in einer anderen Zeile der Datei. */
  imProjekt: boolean;
  /** Der Name der Person änderte sich (`nameUebernehmen`) – nie bei der eigenen Person. */
  andererName: boolean;
  /** Die eigene Person – ihr Name und ihre E-Mail kommen aus „Angemeldet als“. */
  eigen: boolean;
}

/** Nur Name oder nur E-Mail stimmt überein: Wahl in der Vorschau, für alle Zeilen mit dieser Angabe gemeinsam. */
export interface PersonenFall {
  /** Schlüssel der Wahl: E-Mail und Name, wie die Datei sie nennt. */
  schluessel: string;
  kandidaten: PersonenKandidat[];
  /** Kennung eines Kandidaten oder NEUE_PERSON. */
  gewaehlt: string;
}

export interface PersonenTreffer {
  /** Kennung der Person: die ID des Kontakts, sonst eine laufende der Datei. */
  kennung: string;
  mehrdeutig: boolean;
  fall?: PersonenFall;
}

interface Bekannt {
  kennung: string;
  kontakt?: Contact;
  /** Erste Schreibweise – für die Anzeige. */
  angabe: PersonenAngabe;
  emails: string[];
  namen: Name[];
  /** Dieselben Namen in der Form von `nameNorm`. */
  genannt: Set<string>;
  /** Eine Zeile der Datei meint diese Person schon. */
  vergeben: boolean;
}

const norm = (s: string) => s.trim().replace(/\s+/g, ' ').toLowerCase();
export const vollerName = (p: Name) => `${p.vorname} ${p.nachname}`.trim().replace(/\s+/g, ' ');
const nameNorm = (p: Name) => norm(vollerName(p));

const TITEL = new Set(['dr', 'prof', 'dipl', 'ing', 'fh', 'herr', 'frau']);

/** Wörter eines Namens für den Vergleich: ohne Titel, Umlaute und gleich klingende Schreibweisen vereinheitlicht. */
function woerter(text: string): string[] {
  const alle = text
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ph/g, 'f')
    .replace(/th/g, 't')
    .replace(/y/g, 'i')
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
  const ohneTitel = alle.filter((w) => !TITEL.has(w));
  return ohneTitel.length > 0 ? ohneTitel : alle;
}

/** Höchstens ein Zeichen anders, eingefügt oder ausgelassen. */
function einZeichenAnders(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  const [restA, restB] = [a.slice(i), b.slice(i)];
  return restA.slice(1) === restB.slice(1) || restA.slice(1) === restB || restA === restB.slice(1);
}

/** Gleich oder ein Tippfehler; kurze Namen müssen genau stimmen. */
const fastGleich = (a: string, b: string) => a === b || (Math.min(a.length, b.length) >= 5 && einZeichenAnders(a, b));

/** Vornamen: Eine andere Endung ist ein anderer Name („Martin“/„Martina“, „Christian“/„Christiane“), kein Tippfehler. */
const vornameFastGleich = (a: string, b: string) => fastGleich(a, b) && a.slice(-1) === b.slice(-1) && !(a !== b && (a.startsWith(b) || b.startsWith(a)));

/** Wörter eines Namens, wie sie dastehen (klein, ohne Titel) – „Kathrin“ und „Katrin“ sind hier verschieden. */
const genaueWoerter = (text: string) => norm(text).split(/[\s.,()-]+/).filter((w) => w && !TITEL.has(w));
/** Die Teile eines Namens in ihrer Schreibweise, ohne Titel. */
const teileVon = (text: string) => text.trim().split(/\s+/).filter((t) => genaueWoerter(t).length > 0);

/** Gehören zum Nachnamen, wenn der ganze Name in „Name“ steht („Anna von Berg“). */
const NAMENSZUSATZ = new Set(['von', 'van', 'vom', 'zu', 'zum', 'zur', 'de', 'den', 'der', 'di', 'da', 'del', 'la', 'le', 'el', 'al', 'ten', 'ter']);

/**
 * Vor- und Nachname, auch wenn der ganze Name in „Name“ steht: „Dr. Anna von
 * Berg“ und „von Berg, Anna“ sind „Anna“ und „von Berg“. Ein einzelnes Wort ist
 * ein Nachname. Bei mehr Wörtern ist das eine Annahme („Karin Müller
 * Lüdenscheid“, „Planprüfung Süd“) – nur zum Vergleichen, nie für einen Namen,
 * der gespeichert wird (`nameUebernehmen`).
 */
function zerlegen(p: Name): { vor: string; nach: string } {
  if (p.vorname.trim()) return { vor: p.vorname.trim(), nach: p.nachname.trim() };
  const trennen = (teile: string[]) => {
    let beginn = Math.max(0, teile.length - 1);
    while (beginn > 0 && NAMENSZUSATZ.has(teile[beginn - 1].toLowerCase())) beginn--;
    return { vor: teile.slice(0, beginn).join(' '), nach: teile.slice(beginn).join(' ') };
  };
  const [vorKomma, nachKomma] = p.nachname.split(',').map((t) => t.trim());
  // „Anna Alt, Firma X“ ist kein vertauschter Name: Vor dem Komma steht schon ein ganzer
  if (vorKomma && nachKomma && !trennen(teileVon(vorKomma)).vor) return { vor: nachKomma, nach: vorKomma };
  return trennen(teileVon(p.nachname));
}

/** Kürzt der neue Text den bisherigen nur ab („K. Vogel“ statt „Kathrin Vogel“)? */
function nurAbgekuerzt(neu: string, bisher: string): boolean {
  const [n, b] = [genaueWoerter(neu), genaueWoerter(bisher)];
  const kurz = n.filter((w) => !b.includes(w));
  return kurz.length > 0 && kurz.every((w) => w.length === 1 && b.some((x) => x.startsWith(w)));
}

/**
 * Wie nahe sich zwei Namen sind – für die Vorwahl bei gleicher E-Mail:
 *
 * * 2: derselbe Name, anders geschrieben – Tippfehler („Kathrin“/„Katrin“),
 *   fehlender oder abgekürzter Vorname, Titel, Doppelname, vertauschte Felder.
 * * 1: gleicher Vorname, anderer Nachname – oft ein neuer Nachname.
 * * 0: ein anderer Name. Auch bei gleichem Nachnamen: In einem Familienbetrieb
 *   mit gemeinsamem Postfach sind Anna und Bernd Meier zwei Personen.
 */
export function aehnlichkeit(a: Name, b: Name): 0 | 1 | 2 {
  const [wa, wb] = [woerter(vollerName(a)), woerter(vollerName(b))];
  if (wa.length === 0 || wb.length === 0) return 2;
  const [kurz, lang] = wa.length <= wb.length ? [wa, wb] : [wb, wa];
  const passt = (x: string, y: string) => x === y || (x.length === 1 && y.startsWith(x)) || (y.length === 1 && x.startsWith(y));
  // Ein Anfangsbuchstabe allein genügt nicht – mindestens ein Wort muss ganz stimmen
  if (kurz.every((x) => lang.some((y) => passt(x, y))) && kurz.some((x) => x.length > 1 && lang.includes(x))) return 2;
  const [ta, tb] = [a, b].map((p) => {
    const { vor, nach } = zerlegen(p);
    return { vor: woerter(vor).join(' '), nach: woerter(nach).join(' ') };
  });
  if (fastGleich(ta.nach, tb.nach) && (!ta.vor || !tb.vor || vornameFastGleich(ta.vor, tb.vor))) return 2;
  // Ohne eigenen Vornamen auf beiden Seiten steht dort vielleicht keiner: „Planprüfung Süd“ und „Planprüfung Nord“
  const vornameBelegt = Boolean(a.vorname.trim() || b.vorname.trim());
  return vornameBelegt && ta.vor && tb.vor && vornameFastGleich(ta.vor, tb.vor) ? 1 : 0;
}

/**
 * Der Name einer Person, nachdem eine Zeile der Datei für sie übernommen ist.
 * Nennt die Zeile Vorname und Name für sich, gilt ihre Aufteilung – außer sie
 * kürzt nur ab („K. | Vogel“) oder vertauscht die Felder („Vogel | Kathrin“).
 * Ohne Vornamen ändert sie den Namen einer Person mit Vornamen **nie**: Wo in
 * „Markus Becker“ oder „Anna von Berg“ der Nachname beginnt, steht nicht in der
 * Datei, und geraten wird nicht – die Vorschau sagt es (`nenntAnderenNamen`).
 * Hat auch die Person keinen Vornamen („Planprüfung“), gilt der neue Text
 * ungeteilt – außer er lässt nur Bekanntes weg („Planprüfung“ bei „Planprüfung Süd“).
 */
export function nameUebernehmen(bisher: Name, zeile: Name): Name {
  const alt = { vorname: bisher.vorname.trim(), nachname: bisher.nachname.trim() };
  const neu = { vorname: zeile.vorname.trim(), nachname: zeile.nachname.trim() };
  if (!nameNorm(alt)) return neu;
  if (!neu.vorname && (alt.vorname || !nenntAnderenNamen(neu, alt))) return alt;
  if (nameNorm(alt) === nameNorm(neu)) return neu;
  if (nurAbgekuerzt(vollerName(neu), vollerName(alt))) return alt;
  if (!neu.vorname) return neu;
  if (norm(neu.vorname) === norm(alt.nachname) && norm(neu.nachname) === norm(alt.vorname)) return alt;
  return { vorname: nurAbgekuerzt(neu.vorname, alt.vorname) ? alt.vorname : neu.vorname, nachname: neu.nachname || alt.nachname };
}

/**
 * Nennt eine Zeile ohne Vornamen etwas anderes als den Namen der Person? Lässt
 * sie nur Bekanntes weg („Becker“, „Becker, Marcus“ bei Marcus Becker), nicht –
 * eine andere Schreibweise („Müller-Lüdenscheid“ bei Müller Lüdenscheid) schon.
 */
export function nenntAnderenNamen(zeile: Name, person: Name): boolean {
  if (zeile.vorname.trim()) return false;
  const teile = (p: Name) => norm(vollerName(p)).split(/[\s,]+/).filter(Boolean);
  const rest = teile(person);
  return !teile(zeile).every((t) => {
    const genau = rest.indexOf(t);
    const i = genau >= 0 ? genau : rest.findIndex((x) => x.split('-').includes(t));
    if (i >= 0) rest.splice(i, 1);
    return i >= 0;
  });
}

/** Steht in der Zeile mehr oder anderes als der Name der Person? Mit Vornamen zählen Titel dabei nicht. */
const abweichend = (zeile: Name, person: Name) =>
  zeile.vorname.trim()
    ? genaueWoerter(vollerName(zeile)).some((w) => !genaueWoerter(vollerName(person)).includes(w))
    : nenntAnderenNamen(zeile, person);

/** Name und E-Mail einer Person nach dem Import: ihre bisherigen und alle Zeilen, die sie meinen – spätere gelten. */
export function personNachImport(kontakt: Contact | undefined, zeilen: readonly PersonenAngabe[]): PersonenAngabe {
  const start: PersonenAngabe = kontakt ?? zeilen[0];
  const stand = zeilen.reduce<PersonenAngabe>(
    (p, z) => ({ ...nameUebernehmen(p, z), email: z.email.trim() || p.email }),
    { vorname: start.vorname, nachname: start.nachname, email: start.email },
  );
  if (!kontakt?.eigen) return stand;
  // Die eigene Person heißt wie unter „Angemeldet als“ – eine Datei ändert das nicht
  return { vorname: kontakt.vorname, nachname: kontakt.nachname, email: kontakt.email.trim() ? kontakt.email : stand.email };
}

/**
 * Ordnet jede Zeile einer Person zu (siehe Kopf der Datei). `wahl`: Schlüssel
 * eines Falls → Kennung der gemeinten Person oder NEUE_PERSON; ohne Eintrag
 * gilt die Vorwahl.
 */
export function personenErkennen(
  kontakte: readonly Contact[],
  zeilen: readonly PersonenAngabe[],
  wahl: Readonly<Record<string, string>>,
): PersonenTreffer[] {
  const bekannte: Bekannt[] = kontakte.map((c) => ({
    kennung: c.id,
    kontakt: c,
    angabe: c,
    emails: c.email.trim() ? [norm(c.email)] : [],
    namen: [c],
    genannt: new Set([nameNorm(c)]),
    vergeben: false,
  }));
  const heisst = (b: Bekannt, name: string) => b.genannt.has(name);
  const schluesselVon = (z: PersonenAngabe) => `${norm(z.email)}|${nameNorm(z)}`;
  const ergebnis = new Map<string, PersonenTreffer>();

  const zuordnen = (b: Bekannt, z: PersonenAngabe, fall?: PersonenFall) => {
    b.vergeben = true;
    if (norm(z.email) && !b.emails.includes(norm(z.email))) b.emails.push(norm(z.email));
    if (!heisst(b, nameNorm(z))) b.namen.push(z);
    b.genannt.add(nameNorm(z));
    ergebnis.set(schluesselVon(z), { kennung: b.kennung, mehrdeutig: false, fall });
  };
  const anlegen = (z: PersonenAngabe): Bekannt => {
    const neu: Bekannt = { kennung: `datei:${schluesselVon(z)}`, angabe: z, emails: [], namen: [], genannt: new Set(), vergeben: true };
    bekannte.push(neu);
    return neu;
  };

  // Jede Verbindung aus E-Mail und Name einmal; zuerst die mit E-Mail: Eine Zeile ohne muss auch die Personen
  // gleichen Namens kennen, die weiter unten stehen – sonst hinge das Ergebnis von der Reihenfolge ab
  const verschiedene = [...new Map(zeilen.map((z) => [schluesselVon(z), z])).values()];
  const mitEmail = verschiedene.filter((z) => norm(z.email));

  // 1. E-Mail und Name stimmen; 2. der Name trifft eine Person ohne E-Mail – die Zeile liefert sie nach
  for (const z of mitEmail) {
    const b = bekannte.find((x) => x.emails[0] === norm(z.email) && heisst(x, nameNorm(z)));
    if (b) zuordnen(b, z);
  }
  for (const z of mitEmail) {
    if (ergebnis.has(schluesselVon(z))) continue;
    const b = bekannte.find((x) => x.emails.length === 0 && heisst(x, nameNorm(z)));
    if (b) zuordnen(b, z);
  }

  // 3. Nur E-Mail oder nur Name stimmt – volle Namen zuerst: „Meier“ allein kann dann jede Person dieses Namens meinen.
  // Die Reihenfolge der Zeilen bestimmt nicht, wer eine Person des Projekts bekommt
  const abgekuerzt = (z: PersonenAngabe) => (woerter(zerlegen(z).vor).some((w) => w.length > 1) ? 0 : 1);
  const offen = mitEmail
    .filter((z) => !ergebnis.has(schluesselVon(z)))
    .sort((a, b) => abgekuerzt(a) - abgekuerzt(b) || schluesselVon(a).localeCompare(schluesselVon(b), 'de'));
  for (const z of offen) {
    const schluessel = schluesselVon(z);
    const name = nameNorm(z);
    const moegliche = bekannte
      .map((b) => ({ b, grund: b.emails.includes(norm(z.email)) ? ('email' as const) : heisst(b, name) ? ('name' as const) : null }))
      .filter((k): k is { b: Bekannt; grund: 'email' | 'name' } => k.grund !== null);
    if (moegliche.length === 0) {
      zuordnen(anlegen(z), z);
      continue;
    }
    // Vorwahl: bei gleicher E-Mail die ähnlichste Person. Jeder Name, der sie schon meint, muss passen, nicht nur der
    // ähnlichste – über „Meier“ kämen sonst Anna und Bernd Meier zusammen. Eine, die die Datei schon nennt, nur bei
    // demselben, anders geschriebenen Namen; passt ein anderer Name der Datei ebenso gut zu ihr, bekommt sie keiner
    const punkte = moegliche.map(({ b, grund }) => {
      if (grund !== 'email') return 0;
      const p = Math.min(...b.namen.map((n) => aehnlichkeit(n, z)));
      if (p === 0 || (b.vergeben && p < 2)) return 0;
      const strittig = verschiedene.some(
        (y) =>
          (norm(y.email) ? norm(y.email) === norm(z.email) : heisst(b, nameNorm(y))) &&
          aehnlichkeit(y, z) < 2 &&
          aehnlichkeit(b.angabe, y) >= p,
      );
      return strittig ? 0 : p;
    });
    const beste = Math.max(...punkte);
    const vorwahl = beste > 0 && punkte.filter((p) => p === beste).length === 1 ? moegliche[punkte.indexOf(beste)].b : undefined;
    const gewuenscht = wahl[schluessel];
    const gewaehlt =
      gewuenscht === NEUE_PERSON ? undefined : (moegliche.find((k) => k.b.kennung === gewuenscht)?.b ?? vorwahl);
    const aendert = (b: Bekannt) => !b.kontakt?.eigen && nameNorm(nameUebernehmen(b.angabe, z)) !== nameNorm(b.angabe);
    // Fehlt nur der Vorname, ändert sich nichts und es gibt nichts zu wählen – „K. Vogel“ dagegen könnte ein anderer sein
    const unauffaellig =
      moegliche.length === 1 &&
      gewuenscht === undefined &&
      vorwahl !== undefined &&
      !aendert(vorwahl) &&
      !abweichend(z, vorwahl.angabe);
    const fall: PersonenFall | undefined = unauffaellig
      ? undefined
      : {
          schluessel,
          kandidaten: moegliche.map(({ b, grund }) => ({
            kennung: b.kennung,
            grund,
            name: vollerName(b.angabe),
            email: b.angabe.email.trim(),
            imProjekt: Boolean(b.kontakt),
            andererName: aendert(b),
            eigen: Boolean(b.kontakt?.eigen),
          })),
          gewaehlt: gewaehlt?.kennung ?? NEUE_PERSON,
        };
    zuordnen(gewaehlt ?? anlegen(z), z, fall);
  }

  // 4. Zeilen ohne E-Mail: allein über den Namen
  for (const z of verschiedene.filter((x) => !norm(x.email))) {
    const mitName = bekannte.filter((b) => heisst(b, nameNorm(z)));
    const ohneEmail = mitName.find((b) => b.emails.length === 0);
    // Dieselbe Person doppelt geführt (gleicher Name, gleiche E-Mail) zählt einmal
    const personen = new Set(mitName.map((b) => b.emails[0]));
    const treffer = ohneEmail ?? (personen.size === 1 ? mitName[0] : undefined);
    zuordnen(treffer ?? anlegen(z), z);
    if (!treffer && personen.size > 1) ergebnis.set(schluesselVon(z), { ...ergebnis.get(schluesselVon(z))!, mehrdeutig: true });
  }

  return zeilen.map((z) => ergebnis.get(schluesselVon(z))!);
}

