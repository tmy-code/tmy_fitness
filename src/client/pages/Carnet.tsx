import { useState } from 'react';
import type { Carnet, Entrainement } from '../../shared/carnet.ts';
import type { Methode } from '../../shared/methode.ts';
import { enSecondes } from '../../shared/methode.ts';
import { cleExercice } from '../../shared/personnalise.ts';
import { Layout, NotFound } from '../components.tsx';
import { confirmAction, leaveAllowed, showToast, useLeaveGuard } from '../feedback.ts';
import { formatDate, formatDuree, formatLest, formatMois, formatResultats, formatValeur, resumeSeries } from '../format.ts';
import { ciblesFaites, nomExercice } from '../lookup.ts';
import { navigate } from '../router.ts';
import { enqueue } from '../store.ts';

function titre(methode: Methode, e: Entrainement): string {
  if (e.kind === 'test') return methode.tests.find((t) => t.id === e.test)?.nom ?? 'Test';
  if (e.kind === 'souplesse') return methode.souplesse.find((r) => r.id === e.routine)?.nom ?? 'Souplesse';
  const niveau = methode.niveaux.find((n) => n.id === e.niveau);
  const partie = niveau?.parties.find((p) => p.id === e.partie);
  return [niveau?.nom ?? e.niveau, partie?.nom ?? e.partie].filter(Boolean).join(' · ');
}

/** From this many workouts on, the Carnet gets a search box. */
const RECHERCHE_DES = 8;

export function CarnetPage({ methode, carnet }: { methode: Methode; carnet: Carnet }) {
  const [recherche, setRecherche] = useState('');
  const cibles = ciblesFaites(methode, carnet);
  const list = [
    ...carnet.entrainements
      .filter((e) => e.termine)
      .map((e) => ({
        id: e.id,
        date: e.date,
        titre: titre(methode, e) + (e.blocs ? ' · Split' : ''),
        lignes: e.exercices.map((x) => `${nomExercice(methode, x.exercice)}${x.lest ? ` (${formatLest(x.lest)})` : ''} : ${formatResultats(x.series, cibles(e, x))}`),
      })),
    ...carnet.personnalises.map((e) => ({
      id: e.id,
      date: e.date,
      titre: e.nom ?? 'Séance personnalisée',
      lignes: e.exercices.map((x) => `${x.nom} : ${resumeSeries(x.series)}`),
    })),
  ]
    .sort((a, b) => a.date.localeCompare(b.date))
    .reverse();
  const cherche = cleExercice(recherche);
  const trouves = list.filter((e) => cleExercice([e.titre, formatDate(e.date), formatMois(e.date), ...e.lignes].join(' ')).includes(cherche));
  const mois = [...new Set(trouves.map((e) => e.date.slice(0, 7)))];
  return (
    <Layout title="Carnet">
      {list.length === 0 ? <p className="empty muted">Aucun entraînement enregistré.</p> : null}
      {list.length >= RECHERCHE_DES ? (
        <input className="recherche" type="search" aria-label="Rechercher dans le Carnet" placeholder="exercice, niveau, mois…" value={recherche} onChange={(e) => setRecherche(e.target.value)} />
      ) : null}
      {list.length > 0 && trouves.length === 0 ? <p className="empty muted">Rien ne correspond à « {recherche.trim()} ».</p> : null}
      {mois.map((m) => {
        const duMois = trouves.filter((e) => e.date.startsWith(m));
        return (
          <section key={m}>
            <h2 className="mois">
              {formatMois(`${m}-01`)} <span className="muted small">{duMois.length}</span>
            </h2>
            {duMois.map((e) => (
              <a className="card" key={e.id} href={`#/carnet/${e.id}`}>
                <p className="eyebrow">{formatDate(e.date)}</p>
                <h3>{e.titre}</h3>
                {e.lignes.map((l, i) => (
                  <p className="muted small" key={i}>
                    {l}
                  </p>
                ))}
              </a>
            ))}
          </section>
        );
      })}
    </Layout>
  );
}

/** One past Entraînement: shown first, corrected only on demand so a stray tap changes nothing. */
export function CarnetDetail({ methode, carnet, id }: { methode: Methode; carnet: Carnet; id: string }) {
  const original = carnet.entrainements.find((e) => e.id === id);
  const [draft, setDraft] = useState(original);
  const [edition, setEdition] = useState(false);
  const changed = JSON.stringify(draft) !== JSON.stringify(original);
  useLeaveGuard(edition && changed);
  if (!original || !draft) return <NotFound what="Entraînement" />;
  const cibles = ciblesFaites(methode, carnet);
  const affiche = edition ? draft : original;

  function set(i: number, j: number, field: 'resultat' | 'forcees', value: string) {
    const next = structuredClone(draft!);
    const n = value === '' ? null : Math.max(0, Math.round(Number(value)) || 0);
    if (field === 'resultat') next.exercices[i]!.series[j]!.resultat = n;
    else next.exercices[i]!.series[j]!.forcees = n ?? 0;
    setDraft(next);
  }

  return (
    <Layout title={formatDate(original.date)} back="/carnet" entry={edition}>
      <h2 className="sous-titre">{titre(methode, original)}</h2>
      {edition ? (
        <label className="field">
          <span className="field-label">Date</span>
          <input type="date" value={draft.date} onChange={(e) => e.target.value && setDraft({ ...draft, date: e.target.value })} />
        </label>
      ) : null}
      {affiche.exercices.map((x, i) => {
        const desSeries = cibles(affiche, x);
        return (
          <section className="card" key={`${x.ref}-${i}`}>
            <h2>{nomExercice(methode, x.exercice)}</h2>
            {x.lest ? <p className="muted small">Lest : {formatLest(x.lest)}</p> : null}
            <table className="series">
              <thead>
                <tr>
                  <th>Série</th>
                  <th>Objectif</th>
                  <th>Résultat</th>
                  <th>Forcées</th>
                </tr>
              </thead>
              <tbody>
                {x.series.map((s, j) => {
                  const cible = desSeries[j];
                  const valeur = (n: number) => (cible ? formatValeur(cible, n) : String(n));
                  return (
                    <tr key={j}>
                      <td>{j + 1}</td>
                      <td>{s.objectif !== null ? valeur(s.objectif) : cible?.type === 'duree' ? formatDuree(cible.secondes) : 'max'}</td>
                      <td>
                        {edition ? (
                          <>
                            <input className="num" type="number" inputMode="numeric" min={0} aria-label={`Résultat, série ${j + 1}`} value={s.resultat ?? ''} onChange={(e) => set(i, j, 'resultat', e.target.value)} />
                            {cible && enSecondes(cible) ? ' s' : null}
                          </>
                        ) : s.resultat === null ? (
                          '—'
                        ) : (
                          valeur(s.resultat)
                        )}
                      </td>
                      <td>
                        {edition ? (
                          <input className="num" type="number" inputMode="numeric" min={0} aria-label={`Répétitions forcées, série ${j + 1}`} value={s.forcees || ''} onChange={(e) => set(i, j, 'forcees', e.target.value)} />
                        ) : (
                          s.forcees || '—'
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {x.note ? <p className="muted small">Note : {x.note}</p> : null}
          </section>
        );
      })}
      {edition ? (
        <>
          <button
            type="button"
            className="button button-primary button-block"
            disabled={!changed}
            onClick={() => {
              void enqueue({ kind: 'entrainement', data: draft });
              setEdition(false);
              showToast('Corrections enregistrées');
            }}
          >
            Enregistrer les corrections
          </button>
          <AnnulerCorrections
            onAnnuler={() => {
              setDraft(original);
              setEdition(false);
            }}
          />
        </>
      ) : (
        <ActionsDetail
          onCorriger={() => {
            setDraft(original);
            setEdition(true);
          }}
          onSupprimer={async () => {
            if (!(await confirmAction('Supprimer cet entraînement du Carnet ? Ses séries seront perdues.', { confirm: 'Supprimer l’entraînement' }))) return;
            void enqueue({ kind: 'supprimer-entrainement', id: original.id });
            navigate('/carnet', { replace: true });
            showToast('Entraînement supprimé');
          }}
        />
      )}
    </Layout>
  );
}

/** Under a workout of the Carnet being read. */
export function ActionsDetail({ onCorriger, onSupprimer }: { onCorriger: () => void; onSupprimer: () => Promise<void> }) {
  return (
    <div className="row-actions">
      <button type="button" className="button button-secondary" onClick={onCorriger}>
        Corriger
      </button>
      <button type="button" className="button button-danger" onClick={() => void onSupprimer()}>
        Supprimer
      </button>
    </div>
  );
}

/** Back to reading, asking first when something was changed. */
export function AnnulerCorrections({ onAnnuler }: { onAnnuler: () => void }) {
  return (
    <button
      type="button"
      className="button button-block"
      onClick={async () => {
        if (await leaveAllowed()) onAnnuler();
      }}
    >
      Annuler
    </button>
  );
}
