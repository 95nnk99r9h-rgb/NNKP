/**
 * Vorbereitete E-Mails an einem Schritt (`RunStep.erinnerungen`): wie sie
 * heißen und welche davon eine Erinnerung ist. Vermerkt werden dort alle – auch
 * die Versandmail und E-Mails zur Übergabe oder Freigabe. „Zuletzt erinnert“
 * (Fristenliste) fragt deshalb `letzteErinnerungVon`, nicht das Feld
 * `RunStep.letzteErinnerung`: Das nennt die letzte E-Mail jeder Art.
 */
import { kontaktName } from './engine';
import type { Contact, EmailAnlass, Erinnerung, RunStep } from './types';

const EMAIL_ART: Record<EmailAnlass, string> = {
  erinnerung: 'Erinnerung',
  ueberfaellig: 'Mahnung',
  freigabe: 'E-Mail „Freigabe erteilt“',
  uebergabe: 'E-Mail zur Übergabe',
  allgemein: 'E-Mail',
};

/** Name einer vorbereiteten E-Mail nach ihrem Anlass – in Fristenliste, Planlauf, Änderungsprotokoll und Chronik derselbe. */
export const emailArt = (e: Pick<Erinnerung, 'anlass'>): string => EMAIL_ART[e.anlass ?? 'allgemein'];

/**
 * Anlass, der an einem Schritt vermerkt wird, wenn eine E-Mail mehrere Schritte
 * umfasst: Die Sammelmahnung nennt neben Überfälligem auch, was noch im Plan ist –
 * gemahnt wurde nur zum Überfälligen, am übrigen steht „Erinnerung“. Enthält die
 * E-Mail nichts Überfälliges, war die Mahnung ausdrücklich gewählt und gilt.
 */
export function vermerkAnlass(anlass: EmailAnlass, ueberfaellig: boolean, mitUeberfaelligem: boolean): EmailAnlass {
  return anlass === 'ueberfaellig' && mitUeberfaelligem && !ueberfaellig ? 'erinnerung' : anlass;
}

/**
 * Zählt die E-Mail als Erinnerung an den Schritt? Erinnerung und Mahnung immer,
 * ebenso Einträge früherer Fassungen ohne Anlass; eine allgemeine nur an die
 * Person des Schritts. Übergabe (Versandmail) und Freigabe nie.
 */
function istErinnerung(e: Erinnerung, step: Pick<RunStep, 'contactId'>): boolean {
  if (e.anlass === 'allgemein') return e.contactId !== null && e.contactId === step.contactId;
  return e.anlass === null || e.anlass === 'erinnerung' || e.anlass === 'ueberfaellig';
}

/**
 * Die E-Mails des laufenden Durchlaufs. Einträge ohne Durchlauf (vor Fassung 13)
 * gehören dazu, solange seitdem kein Durchlauf endete.
 */
function imDurchlauf(step: RunStep): Erinnerung[] {
  const beginn = (step.historie ?? []).reduce((spaetestes, h) => (h.beendetAm > spaetestes ? h.beendetAm : spaetestes), '');
  return (step.erinnerungen ?? []).filter((e) =>
    e.durchlauf === null ? e.zeitpunkt >= beginn : e.durchlauf === (step.durchlauf ?? 1),
  );
}

const juengste = (liste: readonly Erinnerung[]): Erinnerung | undefined =>
  liste.reduce<Erinnerung | undefined>((letzte, e) => (letzte && letzte.zeitpunkt > e.zeitpunkt ? letzte : e), undefined);

/** Die letzte Erinnerung oder Mahnung des laufenden Durchlaufs; undefined = noch nie erinnert. */
export function letzteErinnerungVon(step: RunStep): Erinnerung | undefined {
  return juengste(imDurchlauf(step).filter((e) => istErinnerung(e, step)));
}

/**
 * Was die Fristenliste je Schritt nennt: die letzte Erinnerung und – wenn
 * danach noch eine andere E-Mail vorbereitet wurde (etwa die Versandmail) – auch diese.
 */
export function letzteEmailsVon(step: RunStep): Erinnerung[] {
  const erinnerung = letzteErinnerungVon(step);
  const email = juengste(imDurchlauf(step));
  return [erinnerung, email === erinnerung ? undefined : email].filter((e): e is Erinnerung => e !== undefined);
}

const gleicherText = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/**
 * An wen die E-Mail ging, wenn der Schritt inzwischen bei jemand anderem oder
 * bei niemandem liegt – sonst leer: Unter dem Namen der neuen Person läse sich
 * die Mahnung an die bisherige, als wäre sie selbst gemahnt. Verglichen wird
 * die Kennung des Kontakts, nicht die Adresse (zwei Personen dürfen sich ein
 * Postfach teilen); nennt der Vermerk keine oder gibt es den Kontakt nicht
 * mehr, der Name, ohne Namen die Adresse. Ausgenommen sind Übergabe und Freigabe
 * an einem Versandschritt: Die Versandmail steht dort, geht aber an die danach
 * Zuständigen (`versandPosten`), oft an mehrere. An jedem anderen Schritt geht
 * auch die E-Mail zur Übergabe in der Regel an die Person, bei der er damals lag;
 * ging sie laut Workflow an eine feste Funktion, steht deren Person dabei.
 */
export function frueherZustaendigerEmpfaenger(
  e: Erinnerung,
  step: Pick<RunStep, 'contactId' | 'versandAnliegen'>,
  kontakte: readonly Contact[],
): string {
  if (step.versandAnliegen && (e.anlass === 'uebergabe' || e.anlass === 'freigabe')) return '';
  const empfaenger = e.kontaktName.trim() || e.an.trim();
  const zustaendig = step.contactId ? kontakte.find((c) => c.id === step.contactId) : undefined;
  if (!zustaendig) return empfaenger;
  if (e.contactId === zustaendig.id) return '';
  if (e.contactId && kontakte.some((c) => c.id === e.contactId)) return empfaenger;
  const dieselbe = e.kontaktName.trim()
    ? gleicherText(e.kontaktName, kontaktName(zustaendig))
    : e.an.split(/[;,]/).some((adresse) => adresse.trim() !== '' && gleicherText(adresse, zustaendig.email));
  return dieselbe ? '' : empfaenger;
}
