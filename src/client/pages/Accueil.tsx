import { useState } from 'react';
import { consignesOf, methode as methodeSchema, type Methode } from '../../shared/methode.ts';
import type { Carnet } from '../../shared/carnet.ts';
import { consigneEffective, exerciceActuel } from '../../shared/consigne.ts';
import { blocsFaitsDepuisDebut, blocsProposes, etapeActuelle, ligneFrequence, niveauActuel, prochainePartie } from '../../shared/prochain.ts';
import { diagnosticNiveau, semainesDepuis } from '../../shared/stagnation.ts';
import { Layout, NeedsConnection } from '../components.tsx';
import { formatDate, pluriel, todayIso } from '../format.ts';
import { nomExercice } from '../lookup.ts';
import { loadMethode } from '../exercice-media.ts';
import { useStore } from '../store.ts';

export function AccueilPage({ methode, carnet }: { methode: Methode | null; carnet: Carnet }) {
  const { brouillon } = useStore();
  if (!methode) return <SansMethode />;

  const niveau = niveauActuel(methode, carnet);
  const etape = etapeActuelle(carnet.parcours);
  return (
    <Layout title="Accueil">
      {brouillon ? (
        <a className="card card-accent" href={brouillon.personnalise ? '#/personnalise' : '#/entrainement'}>
          <h2>{brouillon.personnalise ? 'Séance personnalisée en cours' : 'Entraînement en cours'}</h2>
          <p className="muted">
            {brouillon.personnalise ? `Commencée le ${formatDate(brouillon.personnalise.date)}` : `Commencé le ${formatDate(brouillon.entrainement.date)}`} — toucher pour reprendre.
          </p>
        </a>
      ) : null}

      {!niveau ? (
        <section className="card">
          <h2>Bienvenue</h2>
          <p>Commencez par les Tests : ils indiquent votre Niveau de départ.</p>
          <a className="button button-primary button-block" href="#/tests">
            Passer les Tests
          </a>
          <p className="muted small">
            Ou <a href="#/niveaux">choisir directement un Niveau</a>.
          </p>
        </section>
      ) : (
        <Prochain methode={methode} carnet={carnet} enCours={!!brouillon} />
      )}

      {brouillon ? null : (
        <section>
          <a className="button button-block" href="#/personnalise">
            Séance personnalisée
          </a>
        </section>
      )}

      {niveau ? (
        <a className="card card-link" href="#/niveaux">
          <p className="eyebrow">Niveau</p>
          <h2>{niveau.nom}</h2>
          <p className="muted">
            {etape?.boucle ? 'Boucle · ' : ''}depuis le {etape ? formatDate(etape.debut) : '—'}
          </p>
        </a>
      ) : null}
    </Layout>
  );
}

function Prochain({ methode, carnet, enCours }: { methode: Methode; carnet: Carnet; enCours: boolean }) {
  const niveau = niveauActuel(methode, carnet)!;
  const partie = prochainePartie(niveau, carnet);
  const faits = blocsFaitsDepuisDebut(partie, carnet.entrainements);
  const restants = partie.blocs.filter((b) => !faits.includes(b.id));
  const ligne = ligneFrequence(niveau, carnet, todayIso());
  const faitAujourdhui = ligne.joursDepuis === 0;
  // The remaining Blocs of a Split are done on the following days, whatever the Fréquence says.
  const jourEntrainement = !faitAujourdhui && (ligne.jourEntrainement || faits.length > 0);
  const etape = etapeActuelle(carnet.parcours);
  const semaines = etape ? semainesDepuis(etape.debut, todayIso()) : 0;
  const diagnostic = carnet.reglages.entretien ? { bloques: [], total: 0, partout: false } : diagnosticNiveau(niveau, carnet);
  const consigneDe = (code: string) => consignesOf(niveau).find(({ consigne }) => exerciceActuel(consigneEffective(consigne, carnet), carnet) === code)?.consigne.id;
  return (
    <section className="card">
      <p className="eyebrow">Prochain entraînement</p>
      <h2>
        {niveau.nom} · {partie.nom}
      </h2>
      <p className="muted">
        {faits.length > 0
          ? `Split : reste ${restants.map((b) => b.nom).join(', ')}`
          : partie.split
            ? `Split conseillé · aujourd’hui : ${partie.blocs.filter((b) => blocsProposes(partie, carnet.entrainements).includes(b.id)).map((b) => b.nom).join(', ')}`
            : pluriel(partie.blocs.length, 'bloc', 'blocs')}
      </p>
      {ligne.libelle ? (
        <p className={jourEntrainement ? 'ok small' : 'muted small'}>
          <strong>{faitAujourdhui ? 'Entraînement fait aujourd’hui' : jourEntrainement ? 'Jour d’entraînement' : 'Jour de repos'}</strong> · fréquence conseillée : {ligne.libelle}
          {ligne.joursDepuis ? ` · dernier entraînement il y a ${pluriel(ligne.joursDepuis, 'jour', 'jours')}` : ''}
        </p>
      ) : null}
      {carnet.reglages.entretien ? (
        <p className="small">
          Période d’entretien depuis {pluriel(semainesDepuis(carnet.reglages.entretien.debut, todayIso()), 'semaine', 'semaines')} : objectifs à 80 % de vos meilleurs résultats (3 à 6 mois conseillés).
        </p>
      ) : null}
      {semaines >= 1 ? (
        <p className="small">
          Sur ce Niveau depuis {pluriel(semaines, 'semaine', 'semaines')}{semaines >= 8 ? ' (en général 4 à 8 semaines, mais restez tant que vous progressez)' : ''}.
        </p>
      ) : null}
      {diagnostic.partout ? (
        <p className="banner banner-warn">
          Pas de progrès sur {diagnostic.bloques.length} exercices sur {diagnostic.total} : tentez d’abord une <a href={`#/boucle/${niveau.id}`}>Boucle</a>, puis changez la Fréquence, et seulement ensuite de Niveau.
        </p>
      ) : diagnostic.bloques.length > 0 ? (
        <>
          <p className="small">À la traîne : une Mini-boucle peut les débloquer.</p>
          {diagnostic.bloques.map((c) => (
            <a className="ligne-consigne" key={c} href={`#/consigne/${consigneDe(c)}`}>
              <span>{nomExercice(methode, c)}</span>
              <span className="muted small">Voir ›</span>
            </a>
          ))}
        </>
      ) : null}
      {enCours ? null : (
        <a className="button button-primary button-block" href="#/entrainement">
          Commencer
        </a>
      )}
    </section>
  );
}

function SansMethode() {
  const { reachable, syncing } = useStore();
  return (
    <Layout title="Accueil">
      <section className="card">
        <h2>Aucune Méthode chargée</h2>
        <p className="muted">
          {syncing ? 'Chargement…' : reachable ? 'Chargez le fichier de la Méthode pour commencer.' : 'Ouvrez l’application une première fois avec une connexion au serveur.'}
        </p>
        <ChargerMethode />
      </section>
    </Layout>
  );
}

/** Uploads the private Méthode file (never part of the app itself, see ADR 0001). */
export function ChargerMethode() {
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function onFile(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    setMessage(null);
    try {
      const parsed = methodeSchema.safeParse(JSON.parse(await file.text()));
      if (!parsed.success) {
        const issue = parsed.error.issues[0]!;
        setMessage(`Fichier invalide : ${issue.path.join('.')} ${issue.message}`);
        return;
      }
      await loadMethode(parsed.data);
      setMessage('Méthode chargée ✓');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Échec du chargement');
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="form">
      <NeedsConnection />
      <label className="button button-block">
        {busy ? 'Chargement…' : 'Charger un fichier Méthode (.json)'}
        <input type="file" accept="application/json,.json" hidden disabled={busy} onChange={(e) => void onFile(e.target.files?.[0])} />
      </label>
      <p className="muted small">Vos noms et descriptions modifiés dans l’application sont conservés.</p>
      {message ? <p className="small">{message}</p> : null}
    </div>
  );
}
