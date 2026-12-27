/**
 * Vorbereitete E-Mails an einem Schritt (`RunStep.erinnerungen`): wie sie
 * heißen und welche davon eine Erinnerung ist. Vermerkt werden dort alle – auch
 * die Versandmail und E-Mails zur Übergabe oder Freigabe. „Zuletzt erinnert“
 * (Fristenliste) fragt deshalb `letzteErinnerungVon`, nicht das Feld
 * `RunStep.letzteErinnerung`: Das nennt die letzte E-Mail jeder Art.
 */
import type { EmailAnlass, Erinnerung, RunStep } from './types';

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
