import { useEffect, useState, type ReactNode } from 'react';
import type { Carnet, Entrainement as EntrainementData, ExerciceFait } from '../../shared/carnet.ts';
import { consigneEffective } from '../../shared/consigne.ts';
import { enSecondes, type Bloc, type Cible, type Consigne, type Methode, type Niveau, type Partie } from '../../shared/methode.ts';
import { objectifsDuJour } from '../../shared/objectif.ts';
import { terminerEntrainement } from '../../shared/parcours.ts';
import { finRepos } from '../../shared/repos.ts';
import { blocsFaitsDepuisDebut, blocsProposes, niveauActuel, prochainePartie } from '../../shared/prochain.ts';
import { etapeDe } from '../../shared/progression.ts';
import { nouvelEntrainement, objectifsAvecReglages, passerExercice, reposApres, serieCourante, suggestionsFin, terminerMaintenant } from '../../shared/seance.ts';
import { useEtatAlerte } from '../alerte-repos.ts';
import { newId } from '../api.ts';
import { Layout, Stepper } from '../components.tsx';
import { confirmAction, showToast } from '../feedback.ts';
import { preparerSon, signalFinRepos, useEcranAllume } from '../device.ts';
import { formatChrono, formatDuree, formatObjectif, formatResultats, formatValeur, todayIso } from '../format.ts';
import { DescriptionExercice, PhotoExercice } from '../images.tsx';
import { ciblesFaites, indexConsignes, nomExercice, pageExercice } from '../lookup.ts';
import { isAndroidApp } from '../native.ts';
import { navigate } from '../router.ts';
import { enqueue, saveBrouillon, useStore, type Brouillon, type BrouillonLafay } from '../store.ts';

export function EntrainementPage({ methode, carnet }: { methode: Methode; carnet: Carnet }) {
  const { brouillon } = useStore();
  useEcranAllume(!!brouillon);

  if (!brouillon) {
    const niveau = niveauActuel(methode, carnet);
    if (!niveau) {
      navigate('/', { replace: true });
      return null;
    }
    return <Preparation methode={methode} carnet={carnet} niveau={niveau} partie={prochainePartie(niveau, carnet)} />;
  }

  if (brouillon.personnalise) {
    navigate('/personnalise', { replace: true });
    return null;
  }

  const lieu = indexConsignes(methode);
  const niveau = methode.niveaux.find((n) => n.id === brouillon.entrainement.niveau);
  const partie = niveau?.parties.find((p) => p.id === brouillon.entrainement.partie);
  if (!niveau || !partie) {
    return (
      <Layout title="Entraînement" back="/">
        <p className="banner banner-error">Ce Niveau n’existe plus dans la Méthode chargée.</p>
        <AbandonButton />
      </Layout>
    );
  }
  const position = serieCourante(brouillon.entrainement);
  return (
    <Layout title={`${niveau.nom} · ${partie.nom}`} back="/" entry>
      {brouillon.repos ? (
        <Repos repos={brouillon.repos} brouillon={brouillon}>
          {position ? <Suite methode={methode} carnet={carnet} brouillon={brouillon} position={position} lieu={lieu} /> : null}
        </Repos>
      ) : null}
      {position ? (
        <EnCours methode={methode} carnet={carnet} brouillon={brouillon} partie={partie} position={position} lieu={lieu} />
      ) : (
        <Resume methode={methode} carnet={carnet} brouillon={brouillon} niveau={niveau} partie={partie} />
      )}
    </Layout>
  );
}

function Preparation({ methode, carnet, niveau, partie }: { methode: Methode; carnet: Carnet; niveau: Niveau; partie: Partie }) {
  const faits = blocsFaitsDepuisDebut(partie, carnet.entrainements);
  const [blocs, setBlocs] = useState(() => blocsProposes(partie, carnet.entrainements));
  const [coches, setCoches] = useState<number[]>([]);
  const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  /** Ticking one alternative unticks the others of its choice. */
  function toggleBloc(bloc: Bloc) {
    if (blocs.includes(bloc.id) || !bloc.choix) return setBlocs(toggle(blocs, bloc.id));
    const autres = partie.blocs.filter((b) => b.choix === bloc.choix).map((b) => b.id);
    setBlocs([...blocs.filter((b) => !autres.includes(b)), bloc.id]);
  }

  function commencer() {
    preparerSon();
    const split = blocs.length < partie.blocs.length ? blocs : undefined;
    void saveBrouillon({ entrainement: nouvelEntrainement(niveau, partie, carnet, newId(), todayIso(), split), repos: null });
  }

  return (
    <Layout title={`${niveau.nom} · ${partie.nom}`} back="/">
      {methode.echauffement.length > 0 ? (
        <section className="card">
          <h2>Échauffement</h2>
          <ul className="checklist">
            {methode.echauffement.map((item, i) => (
              <li key={i}>
                <label>
                  <input type="checkbox" checked={coches.includes(i)} onChange={() => setCoches(toggle(coches, i))} /> {item}
                </label>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      <section className="card">
        <h2>Blocs du jour</h2>
        <p className="muted small">
          {partie.split && faits.length === 0
            ? 'Split conseillé par la Méthode : le reste de la séance suivra un autre jour. Cochez tous les Blocs pour tout faire aujourd’hui.'
            : 'Décochez des Blocs pour répartir la séance sur plusieurs jours (Split).'}
        </p>
        <ul className="checklist">
          {partie.blocs.map((b) => (
            <li key={b.id}>
              <label>
                <input type="checkbox" checked={blocs.includes(b.id)} onChange={() => toggleBloc(b)} /> {b.nom}
                {b.facultatif ? <span className="muted small"> · facultatif</span> : null}
                {b.choix ? <span className="muted small"> · au choix</span> : null}
                {faits.includes(b.id) ? <span className="muted small"> · déjà fait</span> : null}
              </label>
            </li>
          ))}
        </ul>
      </section>
      <button type="button" className="button button-primary button-block" disabled={blocs.length === 0} onClick={commencer}>
        {coches.length < methode.echauffement.length && methode.echauffement.length > 0 ? 'Commencer (sans finir l’échauffement)' : 'Commencer'}
      </button>
    </Layout>
  );
}

function update(brouillon: BrouillonLafay, change: (e: EntrainementData) => void, repos: Brouillon['repos'] = brouillon.repos) {
  const entrainement = structuredClone(brouillon.entrainement);
  change(entrainement);
  void saveBrouillon({ entrainement, repos });
}

/** The Série to do now: its Consigne as adjusted, and what to aim for. */
function serieEnCours(e: EntrainementData, position: { exercice: number; serie: number }, consigneDuLivre: Consigne, carnet: Carnet) {
  const fait = e.exercices[position.exercice]!;
  const consigne = consigneEffective(consigneDuLivre, carnet);
  const { series: objectifs } = objectifsAvecReglages(consigne, fait.exercice, carnet, fait.lest);
  const cible: Cible = consigne.series[position.serie]?.cible ?? { type: 'max' };
  const { objectif } = fait.series[position.serie]!;
  const aBattre = objectifs[position.serie]?.aBattre ?? null;
  const libelle = `Série ${position.serie + 1}/${fait.series.length} · objectif ${formatObjectif(cible, objectif, aBattre)}`;
  return { fait, consigne, objectifs, cible, initial: objectif ?? aBattre ?? 0, libelle };
}

/** On the rest screen: what comes next, and a way back to a mistyped Série. */
function Suite({
  methode,
  carnet,
  brouillon,
  position,
  lieu,
}: {
  methode: Methode;
  carnet: Carnet;
  brouillon: BrouillonLafay;
  position: { exercice: number; serie: number };
  lieu: ReturnType<typeof indexConsignes>;
}) {
  const where = lieu.get(brouillon.entrainement.exercices[position.exercice]!.ref);
  if (!where) return null;
  const { fait, libelle } = serieEnCours(brouillon.entrainement, position, where.consigne, carnet);
  return (
    <>
      <div className="repos-suite">
        <p className="eyebrow">Ensuite</p>
        <h2>{nomExercice(methode, fait.exercice)}</h2>
        <p>{libelle}</p>
      </div>
      <button type="button" className="button" onClick={() => update(brouillon, annulerDerniere, null)}>
        Corriger la dernière série
      </button>
    </>
  );
}

function EnCours({
  methode,
  carnet,
  brouillon,
  partie,
  position,
  lieu,
}: {
  methode: Methode;
  carnet: Carnet;
  brouillon: BrouillonLafay;
  partie: Partie;
  position: { exercice: number; serie: number };
  lieu: ReturnType<typeof indexConsignes>;
}) {
  const e = brouillon.entrainement;
  const { ref } = e.exercices[position.exercice]!;
  const where = lieu.get(ref);
  // Another Exercice: its name and picture come first, wherever the previous one was scrolled.
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [ref]);
  if (!where) return <p className="banner banner-error">Consigne introuvable dans la Méthode.</p>;
  const { fait, consigne, objectifs, cible, initial, libelle } = serieEnCours(e, position, where.consigne, carnet);
  const note = carnet.notes.find((n) => n.exercice === fait.exercice)?.note;
  const page = pageExercice(methode, fait.exercice);

  return (
    <>
      <p className="eyebrow">
        {where.bloc.nom} · exercice {position.exercice + 1}/{e.exercices.length}
      </p>
      <section className="card">
        <h2>{nomExercice(methode, fait.exercice)}</h2>
        <p className="muted small">
          {[consigne.rythme ? `Rythme ${consigne.rythme}` : null, page ? `Descriptif p. ${page}` : null].filter(Boolean).join(' · ')}
        </p>
        <PhotoExercice exercice={fait.exercice} />
        <DescriptionExercice methode={methode} exercice={fait.exercice} />
        <Progression methode={methode} consigne={consigne} exercice={fait.exercice} />
        {consigne.note ? <p className="consigne-note">{consigne.note}</p> : null}
        {note ? <p className="perso-note">Note : {note}</p> : null}
        <table className="series">
          <thead>
            <tr>
              <th>Série</th>
              <th>Objectif</th>
              <th>Dernière fois</th>
              <th>Fait</th>
            </tr>
          </thead>
          <tbody>
            {fait.series.map((s, i) => {
              const c = consigne.series[i]?.cible ?? cible;
              return (
                <tr key={i} className={i === position.serie ? 'current' : s.resultat !== null ? 'done' : ''}>
                  <td>{i + 1}</td>
                  <td>{c.type === 'max' ? 'max' : formatValeur(c, s.objectif)}</td>
                  <td>{formatValeur(c, objectifs[i]?.aBattre ?? null)}</td>
                  <td>
                    {formatValeur(c, s.resultat)}
                    {s.forcees ? ` + ${s.forcees}` : ''}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>

      <SaisieSerie
        key={`${e.id}-${position.exercice}-${position.serie}`}
        cible={cible}
        libelle={libelle}
        initial={initial}
        onValider={(resultat, forcees) => {
          preparerSon();
          const rest = reposApres(partie, e, position.exercice, position.serie, carnet);
          update(
            brouillon,
            (x) => {
              const target = x.exercices[position.exercice]!.series[position.serie]!;
              target.resultat = resultat;
              target.forcees = forcees;
            },
            rest > 0 ? { fin: Date.now() + rest * 1000, total: rest } : null,
          );
        }}
      />

      <div className="liens">
        <LestExercice
          key={position.exercice}
          fait={fait}
          onChange={(lest) =>
            update(brouillon, (x) => {
              const cible = x.exercices[position.exercice]!;
              cible.lest = lest;
              // A new lest restarts the climb lower (like a Mini-boucle): refresh the Séries not done yet.
              const { series: nouveaux } = objectifsAvecReglages(consigne, cible.exercice, carnet, lest);
              cible.series.forEach((s, i) => {
                if (s.resultat === null && nouveaux[i]) s.objectif = nouveaux[i]!.objectif;
              });
            })
          }
        />
        <NoteExercice fait={fait} onChange={(text) => update(brouillon, (x) => (x.exercices[position.exercice]!.note = text || undefined))} />
      </div>

      <div className="row-actions">
        <button type="button" className="button" disabled={position.serie === 0 && position.exercice === 0 && fait.series[0]!.resultat === null} onClick={() => update(brouillon, annulerDerniere, null)}>
          ↶ Annuler la dernière série
        </button>
      </div>
      {/* Apart from the harmless button above: these cannot be taken back. */}
      <div className="row-actions fin-seance">
        <button
          type="button"
          className="button"
          onClick={async () => {
            const message = `Passer « ${nomExercice(methode, fait.exercice)} » ? Ses séries non faites seront retirées de cet entraînement.`;
            if (!(await confirmAction(message, { confirm: 'Passer l’exercice', danger: false }))) return;
            update(brouillon, (x) => passerExercice(x, position.exercice), null);
          }}
        >
          Passer cet exercice
        </button>
        {e.exercices.some((x) => x.series.some((s) => s.resultat !== null)) ? (
          <button
            type="button"
            className="button"
            onClick={async () => {
              const message = 'Terminer l’entraînement maintenant ? Les séries non faites seront retirées. Les Blocs non commencés vous seront reproposés la prochaine fois.';
              if (!(await confirmAction(message, { confirm: 'Terminer', cancel: 'Continuer', danger: false }))) return;
              update(brouillon, (x) => terminerMaintenant(x, partie), null);
            }}
          >
            Terminer maintenant
          </button>
        ) : (
          <AbandonButton />
        )}
      </div>
    </>
  );
}

function annulerDerniere(e: EntrainementData) {
  for (let i = e.exercices.length - 1; i >= 0; i--) {
    const series = e.exercices[i]!.series;
    for (let j = series.length - 1; j >= 0; j--) {
      if (series[j]!.resultat !== null) {
        series[j]!.resultat = null;
        series[j]!.forcees = 0;
        return;
      }
    }
  }
}

function Progression({ methode, consigne, exercice }: { methode: Methode; consigne: ReturnType<typeof consigneEffective>; exercice: string }) {
  if (!consigne.progression) return null;
  const index = etapeDe(consigne, exercice);
  const etape = consigne.progression[index];
  return (
    <div className="progression">
      <p>
        {consigne.progression.map((p, i) => (
          <span key={p.exercice}>
            {i > 0 ? ' → ' : ''}
            <span className={i === index ? 'actuel' : ''} title={nomExercice(methode, p.exercice)}>
              {p.exercice}
            </span>
          </span>
        ))}
        {index === -1 ? <span className="muted"> (remplacé par {exercice})</span> : null}
      </p>
      {etape?.condition ? (
        <p className="muted small">
          Passer au suivant :{' '}
          {etape.condition.type === 'series' ? `${etape.condition.series} séries de ${etape.condition.reps} répétitions` : etape.condition.texte}
        </p>
      ) : null}
    </div>
  );
}

/** Stays at the bottom of the screen, however long the picture and the table above it. */
function SaisieSerie({ cible, libelle, initial, onValider }: { cible: Cible; libelle: string; initial: number; onValider: (resultat: number, forcees: number) => void }) {
  const [value, setValue] = useState(initial);
  const [forcees, setForcees] = useState(0);
  const [showForcees, setShowForcees] = useState(false);
  const timed = enSecondes(cible);
  const saisie = (
    <>
      <Stepper value={value} onChange={setValue} step={timed ? 5 : 1} format={timed ? formatDuree : undefined} />
      {timed ? null : showForcees ? (
        <>
          <p className="field-label">Répétitions forcées</p>
          <Stepper value={forcees} onChange={setForcees} />
        </>
      ) : (
        <button type="button" className="link" onClick={() => setShowForcees(true)}>
          + répétitions forcées
        </button>
      )}
      <button type="button" className="button button-primary button-block button-big" onClick={() => onValider(value, forcees)}>
        ✓ Valider la série
      </button>
    </>
  );
  return (
    <section className="saisie sticky-actions">
      <p className="field-label">{libelle}</p>
      {timed ? (
        <Chrono secondes={cible.type === 'duree' ? initial : undefined} onFin={setValue}>
          {saisie}
        </Chrono>
      ) : (
        saisie
      )}
    </section>
  );
}

/**
 * A hold timer for timed Séries: counts down the target, then signals.
 * Without a target ("as long as possible") it counts up until stopped.
 * Its children (the Résultat and its Valider button) step aside while it runs: the time held is only known at the end.
 */
export function Chrono({ secondes, onFin, children }: { secondes?: number; onFin: (s: number) => void; children?: ReactNode }) {
  const [debut, setDebut] = useState<number | null>(null);
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (debut === null) return;
    const timer = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(timer);
  }, [debut]);
  const ecoule = debut === null ? 0 : (now - debut) / 1000;
  useEffect(() => {
    if (debut !== null && secondes !== undefined && ecoule >= secondes) {
      signalFinRepos();
      onFin(secondes);
      setDebut(null);
    }
  }, [debut, ecoule, secondes, onFin]);
  if (debut === null)
    return (
      <>
        <button
          type="button"
          className="button button-block"
          onClick={() => {
            preparerSon();
            setNow(Date.now());
            setDebut(Date.now());
          }}
        >
          Démarrer le chrono{secondes !== undefined ? ` (${formatDuree(secondes)})` : ''}
        </button>
        {children}
      </>
    );
  return (
    <div className="chrono">
      <output>{formatChrono(secondes !== undefined ? secondes - ecoule : ecoule)}</output>
      <button
        type="button"
        className="button button-block button-big"
        onClick={() => {
          onFin(Math.floor(ecoule));
          setDebut(null);
        }}
      >
        Arrêter ({formatDuree(Math.floor(ecoule))})
      </button>
    </div>
  );
}

/** Lest or élastique for this Exercice today, kept for the next time (Mini-boucle with a load, p. 77–79). */
function LestExercice({ fait, onChange }: { fait: ExerciceFait; onChange: (lest: number | undefined) => void }) {
  const [open, setOpen] = useState(fait.lest !== undefined);
  if (!open)
    return (
      <button type="button" className="link" onClick={() => setOpen(true)}>
        + lest ou élastique
      </button>
    );
  return (
    <label className="field">
      <span className="field-label">Lest (kg)</span>
      <span className="small">Négatif avec un élastique qui vous allège.</span>
      <input
        className="num"
        type="number"
        inputMode="decimal"
        step="0.5"
        min={-100}
        max={200}
        defaultValue={fait.lest ?? ''}
        onChange={(e) => {
          const n = Number(e.target.value);
          onChange(e.target.value === '' || n === 0 || n < -100 || n > 200 ? undefined : n);
        }}
      />
    </label>
  );
}

function NoteExercice({ fait, onChange }: { fait: ExerciceFait; onChange: (text: string) => void }) {
  const [open, setOpen] = useState(!!fait.note);
  if (!open)
    return (
      <button type="button" className="link" onClick={() => setOpen(true)}>
        + note sur cet exercice
      </button>
    );
  return (
    <label className="field">
      <span className="field-label">Note du jour</span>
      <textarea rows={2} defaultValue={fait.note ?? ''} onBlur={(e) => onChange(e.target.value.trim())} placeholder="douleur, variante, matériel…" />
    </label>
  );
}

/** The rest countdown. Its end is a wall-clock time, so it keeps running if the app is closed and reopened. */
export function Repos({ repos, brouillon, children }: { repos: NonNullable<Brouillon['repos']>; brouillon: Brouillon; children?: ReactNode }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(timer);
  }, []);
  const reste = (repos.fin - now) / 1000;
  const alerte = useEtatAlerte();
  // Without an alarm, the screen itself must ring, even late.
  const etat = finRepos(repos.fin - now, { android: isAndroidApp && alerte === 'ok', visible: document.visibilityState === 'visible' });
  useEffect(() => {
    if (etat === 'en-cours') return;
    if (etat === 'sonner') signalFinRepos();
    void saveBrouillon({ ...brouillon, repos: null });
  }, [etat]); // eslint-disable-line react-hooks/exhaustive-deps
  const stop = () => void saveBrouillon({ ...brouillon, repos: null });
  return (
    <div className="repos" role="timer">
      <p className="eyebrow">Repos</p>
      <output>{formatChrono(reste)}</output>
      <div className="row-actions">
        <button type="button" className="button" onClick={() => void saveBrouillon({ ...brouillon, repos: { fin: repos.fin + 30_000, total: repos.total + 30 } })}>
          +30 s
        </button>
        <button type="button" className="button button-primary" onClick={stop}>
          Passer le repos
        </button>
      </div>
      {children}
      {alerte === 'echec' ? <p className="banner banner-warn">L’alerte n’a pas pu être programmée : gardez cet écran ouvert.</p> : null}
      {alerte === 'refusee' ? (
        <p className="banner banner-warn">
          Notifications refusées : le minuteur ne sonnera que si cet écran reste ouvert. Pour l’autoriser : Paramètres du téléphone › Applications › _fitness › Notifications.
        </p>
      ) : null}
    </div>
  );
}

function Resume({ methode, carnet, brouillon, niveau, partie }: { methode: Methode; carnet: Carnet; brouillon: BrouillonLafay; niveau: Niveau; partie: Partie }) {
  const e = brouillon.entrainement;
  const suggestions = suggestionsFin(niveau, partie, e, carnet);
  const [acceptees, setAcceptees] = useState<number[]>([]);
  const cibles = ciblesFaites(methode, carnet);

  function enregistrer() {
    void enqueue(...terminerEntrainement(e, niveau, suggestions, acceptees));
    showToast('Entraînement enregistré');
    void saveBrouillon(null);
    navigate('/', { replace: true });
  }

  return (
    <>
      <section className="card">
        <h2>Entraînement terminé</h2>
        {e.exercices.length === 0 ? <p className="muted">Aucune série faite.</p> : null}
        <ul className="resume">
          {e.exercices.map((x) => (
            <li key={x.ref}>
              <strong>{nomExercice(methode, x.exercice)}</strong>
              <span className="muted">
                {' '}
                {formatResultats(x.series, cibles(e, x))}
              </span>
            </li>
          ))}
        </ul>
      </section>
      {suggestions.map((s, i) => (
        <section className="card card-accent" key={i}>
          <p>{s.libelle}</p>
          <div className="row-actions">
            <button type="button" className={`button ${acceptees.includes(i) ? 'button-primary' : ''}`} onClick={() => setAcceptees([...acceptees, i])}>
              Oui
            </button>
            <button type="button" className={`button ${acceptees.includes(i) ? '' : 'button-primary'}`} onClick={() => setAcceptees(acceptees.filter((x) => x !== i))}>
              Pas encore
            </button>
          </div>
        </section>
      ))}
      <button type="button" className="button button-primary button-block button-big" disabled={e.exercices.length === 0} onClick={enregistrer}>
        Enregistrer l’entraînement
      </button>
      <div className="row-actions">
        <button type="button" className="button button-small" onClick={() => update(brouillon, annulerDerniere, null)}>
          ↶ Annuler la dernière série
        </button>
        <AbandonButton />
      </div>
    </>
  );
}

export function AbandonButton({ personnalise = false }: { personnalise?: boolean }) {
  const [message, confirm] = personnalise
    ? ['Abandonner cette séance ? Les séries saisies seront perdues.', 'Abandonner la séance']
    : ['Abandonner cet entraînement ? Les séries saisies seront perdues.', 'Abandonner l’entraînement'];
  return (
    <button
      type="button"
      className="button button-danger"
      onClick={async () => {
        if (!(await confirmAction(message, { confirm, cancel: 'Continuer' }))) return;
        void saveBrouillon(null);
        navigate('/', { replace: true });
      }}
    >
      Abandonner
    </button>
  );
}
