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
 *   einander ähneln (`aehnlichkeit`), sonst „neue Person“; bei anderer E-Mail
 *   stets „neue Person“.
 * * Eine Zeile ohne E-Mail heißt „keine Angabe“, nicht „eine andere Person“:
 *   Es entscheidet der Name, wenn er genau eine Person trifft; trifft er
 *   mehrere, ist die Zeile nicht zuzuordnen (`mehrdeutig`) und ergibt eine neue.
 *
 * Kennung einer Person ist die ihres Kontakts, bei einer neuen eine aus der
 * Datei gebildete – nicht die E-Mail: Zwei Personen dürfen sich eine Adresse
 * teilen. Ein zweiter Import derselben Datei trifft so dieselben Personen, auch
 * wenn ihre Zeilen in anderer Reihenfolge stehen.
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
  /** Eine Zeile der Datei meint diese Person schon. */
  vergeben: boolean;
}

const norm = (s: string) => s.trim().replace(/\s+/g, ' ').toLowerCase();
export const vollerName = (p: Name) => `${p.vorname} ${p.nachname}`.trim().replace(/\s+/g, ' ');
const nameNorm = (p: Name) => norm(vollerName(p));

const TITEL = new Set(['dr', 'prof', 'dipl', 'ing', 'herr', 'frau']);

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

/** Vor- und Nachname als Wörter – steht der ganze Name in „Name“, gilt sein letztes Wort als Nachname. */
function teile(p: Name): { vor: string; nach: string } {
  const vor = woerter(p.vorname);
  const nach = woerter(p.nachname);
  if (p.vorname.trim() || nach.length < 2) return { vor: vor.join(' '), nach: nach.join(' ') };
  return { vor: nach.slice(0, -1).join(' '), nach: nach[nach.length - 1] };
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
  const [ta, tb] = [teile(a), teile(b)];
  if (fastGleich(ta.nach, tb.nach) && (!ta.vor || !tb.vor || vornameFastGleich(ta.vor, tb.vor))) return 2;
  return ta.vor && tb.vor && vornameFastGleich(ta.vor, tb.vor) ? 1 : 0;
}

/**
 * Der Name einer Person, nachdem eine Zeile der Datei für sie übernommen ist.
 * Ohne Vornamen in der Zeile bleibt der vorhandene – auch wenn „Name“ den vollen
 * Namen trägt: Sonst hieße „Sabine | Ortmann“ danach „Sabine | Sabine Ortmann“,
 * und der nächste Import derselben Datei fände sie unter diesem Namen nicht.
 */
export function nameUebernehmen(bisher: Name, zeile: Name): Name {
  const vorname = zeile.vorname.trim();
  const nachname = zeile.nachname.trim();
  if (vorname) return { vorname, nachname: nachname || bisher.nachname };
  if (!nachname || nameNorm(zeile) === nameNorm(bisher)) return { vorname: bisher.vorname, nachname: bisher.nachname };
  const davor = norm(bisher.vorname);
  if (davor && norm(nachname).startsWith(`${davor} `)) {
    // Der volle Name in „Name“ mit neuem Nachnamen: nur diesen übernehmen
    return { vorname: bisher.vorname, nachname: nachname.split(/\s+/).slice(davor.split(' ').length).join(' ') };
  }
  const [alt, neu] = [woerter(vollerName(bisher)), woerter(nachname)];
  // „Dr. Sabine Ortmann“ in „Name“: Vor- und Nachname stehen schon da
  if (alt.length > 1 && alt.every((w) => neu.includes(w))) return { vorname: bisher.vorname, nachname: bisher.nachname };
  return { vorname: bisher.vorname, nachname };
}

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
    vergeben: false,
  }));
  const heisst = (b: Bekannt, name: string) => b.namen.some((n) => nameNorm(n) === name);
  const schluesselVon = (z: PersonenAngabe) => `${norm(z.email)}|${nameNorm(z)}`;
  const ergebnis = new Map<string, PersonenTreffer>();

  const zuordnen = (b: Bekannt, z: PersonenAngabe, fall?: PersonenFall) => {
    b.vergeben = true;
    if (norm(z.email) && !b.emails.includes(norm(z.email))) b.emails.push(norm(z.email));
    if (!heisst(b, nameNorm(z))) b.namen.push(z);
    ergebnis.set(schluesselVon(z), { kennung: b.kennung, mehrdeutig: false, fall });
  };
  const anlegen = (z: PersonenAngabe): Bekannt => {
    const neu: Bekannt = { kennung: `datei:${schluesselVon(z)}`, angabe: z, emails: [], namen: [], vergeben: true };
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

  // 3. Nur E-Mail oder nur Name stimmt – die ähnlichsten und die ausführlichsten Namen zuerst, damit weder die
  // Reihenfolge der Zeilen noch eine Wahl bestimmt, wer eine Person des Projekts bekommt
  const rang = (z: PersonenAngabe) =>
    Math.max(0, ...kontakte.filter((c) => norm(c.email) === norm(z.email)).map((c) => aehnlichkeit(c, z)));
  const offen = mitEmail
    .filter((z) => !ergebnis.has(schluesselVon(z)))
    .map((z) => ({ z, rang: rang(z), woerter: woerter(vollerName(z)).length }))
    .sort((a, b) => b.rang - a.rang || b.woerter - a.woerter || schluesselVon(a.z).localeCompare(schluesselVon(b.z), 'de'));
  for (const { z } of offen) {
    const schluessel = schluesselVon(z);
    const moegliche = bekannte
      .map((b) => ({ b, grund: b.emails.includes(norm(z.email)) ? ('email' as const) : heisst(b, nameNorm(z)) ? ('name' as const) : null }))
      .filter((k): k is { b: Bekannt; grund: 'email' | 'name' } => k.grund !== null);
    if (moegliche.length === 0) {
      zuordnen(anlegen(z), z);
      continue;
    }
    // Vorwahl: bei gleicher E-Mail die ähnlichste Person. Eine, die die Datei schon an anderer Stelle nennt, nur bei
    // demselben, anders geschriebenen Namen – zwei Namen in einer Datei sind sonst zwei Personen
    const punkte = moegliche.map(({ b, grund }) => {
      if (grund !== 'email') return 0;
      const p = Math.max(...b.namen.map((n) => aehnlichkeit(n, z)));
      return b.vergeben && p < 2 ? 0 : p;
    });
    const beste = Math.max(...punkte);
    const vorwahl = beste > 0 && punkte.filter((p) => p === beste).length === 1 ? moegliche[punkte.indexOf(beste)].b : undefined;
    const gewuenscht = wahl[schluessel];
    const gewaehlt =
      gewuenscht === NEUE_PERSON ? undefined : (moegliche.find((k) => k.b.kennung === gewuenscht)?.b ?? vorwahl);
    // Fehlt nur der Vorname, ändert sich nichts und es gibt nichts zu wählen
    const unauffaellig =
      moegliche.length === 1 && gewuenscht === undefined && vorwahl !== undefined && nameNorm(nameUebernehmen(vorwahl.angabe, z)) === nameNorm(vorwahl.angabe);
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

