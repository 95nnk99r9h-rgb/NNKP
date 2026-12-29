/**
 * Projekteinstellungen: Projektdaten, Stammdaten, Fristenrechnung, E-Mails (Absender), Export, Archivieren und Löschen.
 * Die E-Mail-Vorlagen gelten für alle Projekte und stehen auf der Seite „Vorlagen“ – hier nur der Verweis.
 */
import { useState } from 'react';
import { ArchivKnopf, useArchivierbar, useLoeschHinweis } from '../../../../gemeinsam/ProjektBereiche';
import { eigenstaendigeLaeufe } from '../../domain/engine';
import type { DocumentKind, ID, Project } from '../../domain/types';
import type { Route } from '../../lib/router';
import { exportiereDaten } from '../../store/storage';
import { useStore } from '../../store/store';
import { tageEinheit } from '../../domain/zaehlweise';
import { useToast } from '../../../../shared/toast';
import { ProjektDialog } from '../Projekte';
import { FreieTageFeld } from '../../components/FreieTage';
import { ExportDialog } from './ExportDialog';
import { StammdatenKarte } from './Stammdaten';
import {
  Callout,
  Card,
  CardHeader,
  Field,
  Modal,
  TextInput,
} from '../../../../shared/ui';
import { Icon } from '../../../../shared/icons';

export function Einstellungen({ project, navigate }: { project: Project; navigate: (r: Route) => void }) {
  const { updateProject } = useStore();
  const [projektDialog, setProjektDialog] = useState(false);
  const [loeschen, setLoeschen] = useState(false);
  const [exportOffen, setExportOffen] = useState(false);
  // Die Karte steht nur, wenn es etwas zu archivieren gibt (nicht archiviert, dem Register bekannt)
  const archivierbar = useArchivierbar('planlauf', project.id);

  const s = project.settings;
  const setSettings = (patch: Partial<typeof s>) => updateProject(project.id, { settings: { ...s, ...patch } });

  return (
    <div className="stack">
      {/* id: Ziel des Sprungs aus „Vor der Ausgabe prüfen“ im Reiter „Pflichtenheft“ */}
      <Card id="projekt-projektdaten">
        <CardHeader
          titel="Projektdaten"
          sub="Grunddaten des Projekts"
          actions={
            <button type="button" className="btn btn-outline btn-sm" onClick={() => setProjektDialog(true)}>
              <Icon name="bearbeiten" size={13} /> Bearbeiten
            </button>
          }
        />
        <div className="card-pad">
          <dl className="kv">
            <dt>Projektnummer</dt>
            <dd className="mono">{project.nummer || '–'}</dd>
            <dt>G-Nummer</dt>
            <dd className="mono">{project.gNummer || '–'}</dd>
            <dt>Beschreibung</dt>
            <dd>{project.beschreibung || '–'}</dd>
          </dl>
        </div>
      </Card>

      <StammdatenKarte project={project} />

      {/* Grundlage der Soll-Termine und der Ampel; „Fristen & Erinnerungen“ heißt die Fristenliste der Seitenleiste */}
      <Card>
        {/* Fristen zählen stets in Arbeitstagen (domain/zaehlweise.ts) – eine Wahl gibt es seit Fassung 20 nicht mehr */}
        <CardHeader
          titel="Fristenrechnung"
          sub="Grundlage der Soll-Termine und der Ampel – Fristen zählen in Arbeitstagen (Mo–Fr ohne Feiertage und freie Tage)"
        />
        <div className="card-pad">
          <div className="form-grid">
            {/* Die Vorlaufzeit zählt wie die Fristen in Arbeitstagen (zaehlweise.vorlaufVon) */}
            <Field
              label={`Vorlaufzeit „Demnächst fällig“ (${tageEinheit()})`}
              hint="Ein anstehender Schritt gilt als „demnächst fällig“, sobald bis zu seinem Soll höchstens so viele Arbeitstage bleiben."
            >
              <TextInput
                value={String(s.erinnerungVorlaufTage)}
                onChange={(v) => setSettings({ erinnerungVorlaufTage: Number(v.replace(/\D/g, '')) || 0 })}
                inputMode="numeric"
              />
            </Field>
            {/* Feiertage Baden-Württembergs mit Namen, freie Zeiträume zusammengefasst (components/FreieTage.tsx) */}
            <Field label="Feiertage und freie Tage" full hint="Werden bei der Fristenrechnung übersprungen.">
              <FreieTageFeld project={project} />
            </Field>
          </div>
        </div>
      </Card>

      <Card>
        <CardHeader titel="E-Mails" sub="Absender in diesem Projekt; die Texte stehen projektübergreifend unter „Vorlagen“" />
        <div className="card-pad stack">
          <div className="form-grid">
            {/* Die mitgelieferten Vorlagen enden ohne Gruß und Absender – Outlook hängt die Signatur an (domain/seed.ts) */}
            <Field
              label="Absendername"
              hint="für {{absender}} in selbst angelegten Vorlagen – die mitgelieferten Vorlagen verwenden den Absender nicht mehr"
            >
              <TextInput value={s.absenderName} onChange={(v) => setSettings({ absenderName: v })} />
            </Field>
            <Field
              label="Absender-E-Mail"
              hint="für {{absender.email}} in selbst angelegten Vorlagen – die mitgelieferten Vorlagen verwenden den Absender nicht mehr"
            >
              <TextInput value={s.absenderEmail} onChange={(v) => setSettings({ absenderEmail: v })} type="email" />
            </Field>
          </div>
          <Callout icon="i">
            Die Standardtexte der E-Mails stehen unter <strong>Vorlagen</strong> in der Seitenleiste. Sie gelten
            für alle Projekte; Absender und Fristenrechnung bleiben projektbezogen. Ihre Signatur hängt Outlook beim
            Öffnen der E-Mail selbst an.
          </Callout>
        </div>
      </Card>

      <Card>
        <CardHeader
          titel="Export"
          sub="Planläufe als Excel-Datei oder PDF ausgeben"
          actions={
            <button type="button" className="btn btn-outline btn-sm" onClick={() => setExportOffen(true)}>
              <Icon name="export" size={13} /> Export
            </button>
          }
        />
        <div className="card-pad">
          <p className="small muted">
            Auswahl der Einträge nach Planpaketen gegliedert, wahlweise als Kurz- oder Langfassung – auch über „Export“ im Reiter „Planläufe“.
          </p>
        </div>
      </Card>

      {!archivierbar ? null : (
        <Card>
          <CardHeader
            titel="Projekt archivieren"
            sub="Nimmt das Projekt aus Übersicht und Seitenleiste – es bleibt erhalten und lässt sich zurückholen"
          />
          <div className="card-pad">
            <ArchivKnopf bereich="planlauf" lokaleId={project.id} />
          </div>
        </Card>
      )}

      <Card>
        <CardHeader titel="Projekt löschen" sub="Entfernt Pläne, Funktionen und Planläufe dauerhaft" />
        <div className="card-pad">
          <button type="button" className="btn btn-danger" onClick={() => setLoeschen(true)}>
            <Icon name="loeschen" size={14} /> Projekt löschen
          </button>
        </div>
      </Card>

      {exportOffen ? <ExportDialog project={project} onClose={() => setExportOffen(false)} /> : null}
      {projektDialog ? <ProjektDialog project={project} onClose={() => setProjektDialog(false)} /> : null}
      {loeschen ? (
        <ProjektLoeschenDialog
          project={project}
          onClose={() => setLoeschen(false)}
          onGeloescht={() => navigate({ view: 'projekte' })}
        />
      ) : null}
    </div>
  );
}

/**
 * Rückfrage „Projekt löschen?“: nennt in Zahlen, was mit dem Projekt entfällt
 * (auch durch einen neuen Index ersetzte Planläufe – sie werden mit gelöscht),
 * bietet an, den Bestand vorher zu sichern, und verweist auf das Archiv – der
 * Hinweis entfällt, wenn das Projekt schon archiviert ist.
 */
function ProjektLoeschenDialog({
  project,
  onClose,
  onGeloescht,
}: {
  project: Project;
  onClose: () => void;
  onGeloescht: () => void;
}) {
  const { data, deleteProject } = useStore();
  const toast = useToast();
  const loeschHinweis = useLoeschHinweis('planlauf', project.id);
  const archivierbar = useArchivierbar('planlauf', project.id);

  const imProjekt = (x: { projectId: ID | null }) => x.projectId === project.id;
  const eintraege = (art: DocumentKind) => data.documents.filter((d) => imProjekt(d) && d.kind === art).length;
  const laeufe = eigenstaendigeLaeufe(data.documents, data.runs).filter(imProjekt);
  const laufend = laeufe.filter((r) => r.status === 'laufend').length;
  // Der eigene Kontakt zählt nicht – er steht in jedem markierten Projekt
  const personen = data.contacts.filter((c) => imProjekt(c) && !c.eigen).length;
  const varianten = data.templates.filter(imProjekt).length;
  const teil = (n: number, eins: string, mehr: string, zusatz = '') => (n > 0 ? [`${n} ${n === 1 ? eins : mehr}${zusatz}`] : []);
  const umfang = [
    ...teil(eintraege('paket'), 'Planpaket', 'Planpakete'),
    ...teil(eintraege('verzeichnis'), 'Planverzeichnis', 'Planverzeichnisse'),
    ...teil(eintraege('plan'), 'Plan', 'Pläne'),
    ...teil(laeufe.length, 'Planlauf', 'Planläufe', laufend > 0 ? `, davon ${laufend} laufend` : ''),
    ...teil(personen, 'Person', 'Personen'),
    ...teil(varianten, 'Projektvariante eines Workflows', 'Projektvarianten von Workflows'),
    ...(project.pflichtenheft ? ['das Pflichtenheft'] : []),
  ];

  return (
    <Modal
      titel="Projekt löschen?"
      sub={[project.nummer, project.name].filter(Boolean).join(' ')}
      onClose={onClose}
      footer={
        <>
          <button
            type="button"
            className="btn btn-outline"
            title="Den jetzigen Bestand vorher als JSON sichern"
            onClick={() => {
              exportiereDaten(data);
              toast('Sicherung heruntergeladen.');
            }}
          >
            <Icon name="export" size={14} /> Aktuellen Stand sichern
          </button>
          <span className="spacer" />
          <button type="button" className="btn" onClick={onClose}>
            Abbrechen
          </button>
          <button
            type="button"
            className="btn btn-primary btn-rot"
            onClick={() => {
              deleteProject(project.id);
              toast('Projekt gelöscht.');
              onClose();
              onGeloescht();
            }}
          >
            <Icon name="loeschen" size={14} /> Projekt löschen
          </button>
        </>
      }
    >
      <div className="stack" style={{ gap: 12 }}>
        {umfang.length > 0 ? (
          <div>
            <p>„{project.name}“ wird gelöscht – mit:</p>
            <ul className="list-disc pl-5 mt-1 flex flex-col gap-0.5">
              {umfang.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
          </div>
        ) : (
          <p>„{project.name}“ wird gelöscht. Es enthält noch keine Einträge und keine Personen.</p>
        )}
        <p>
          <strong>Das lässt sich nicht rückgängig machen.</strong>
          {loeschHinweis}
        </p>
        {archivierbar ? (
          <Callout icon="i">
            Soll das Projekt nur aus Übersicht und Seitenleiste verschwinden, genügt „Archivieren“ (Karte „Projekt
            archivieren“) – es bleibt dann vollständig erhalten und lässt sich zurückholen.
          </Callout>
        ) : null}
      </div>
    </Modal>
  );
}
