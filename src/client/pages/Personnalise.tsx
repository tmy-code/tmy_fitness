import { Fragment, useState, type FormEvent } from 'react';
import { entrainementPersonnalise, type Carnet, type EntrainementPersonnalise, type ExercicePersonnalise, type SeriePersonnalisee, type TypeSerie } from '../../shared/carnet.ts';
import {
  aCompleter,
  aFaire,
  aPrevoir,
  changerType,
  cleExercice,
  exercicesConnus,
  nettoyer,
  nouvelEntrainementPersonnalise,
  nouvelExercice,
  rempli,
  serieSuivante,
  type ExerciceConnu,
  type SerieSaisie,
} from '../../shared/personnalise.ts';
import { newId } from '../api.ts';
import { ChampNombre, Layout, NotFound, Stepper } from '../components.tsx';
import { preparerSon, useEcranAllume } from '../device.ts';
import { confirmAction, showToast, useLeaveGuard } from '../feedback.ts';
import { formatChrono, formatDate, pluriel, resumeSeries, todayIso } from '../format.ts';
import { navigate } from '../router.ts';
import { enqueue, saveBrouillon, useStore } from '../store.ts';
import { ActionsDetail, AnnulerCorrections } from './Carnet.tsx';
import { AbandonButton, Chrono, Repos } from './Entrainement.tsx';

const RACCOURCIS_REPOS = [60, 90, 120, 180];

/** A Séance personnalisée being done. */
export function PersonnalisePage({ carnet }: { carnet: Carnet }) {
  const { brouillon } = useStore();
  // Kept here until the first change: opening the screen and going back must not leave an empty Brouillon.
  const [nouveau] = useState(() => nouvelEntrainementPersonnalise(newId(), todayIso()));
  useEcranAllume(!!brouillon);

  if (brouillon && !brouillon.personnalise) {
    navigate('/entrainement', { replace: true });
    return null;
  }
  const e = brouillon?.personnalise ?? nouveau;
  const repos = brouillon?.repos ?? null;
  const erreur = aCompleter(e);

  const pasFaites = e.exercices.flatMap((x) => x.series).filter(aFaire).length;

  async function enregistrer() {
    const message = pluriel(pasFaites, 'série n’est pas cochée « Faite » : elle ne sera pas enregistrée.', 'séries ne sont pas cochées « Faite » : elles ne seront pas enregistrées.');
    if (pasFaites > 0 && !(await confirmAction(message, { confirm: 'Enregistrer quand même', cancel: 'Continuer la séance', danger: false }))) return;
    void enqueue({ kind: 'personnalise', data: entrainementPersonnalise.parse(nettoyer(e)) });
    void saveBrouillon(null);
    navigate('/', { replace: true });
    showToast('Séance enregistrée');
  }

  return (
    <Layout title="Séance personnalisée" back="/" entry>
      {brouillon?.repos ? <Repos repos={brouillon.repos} brouillon={brouillon} /> : null}
      <Editeur
        e={e}
        connus={exercicesConnus(carnet.personnalises)}
        onChange={(personnalise) => void saveBrouillon({ personnalise, repos })}
        onRepos={(secondes) => {
          preparerSon();
          void saveBrouillon({ personnalise: e, repos: { fin: Date.now() + secondes * 1000, total: secondes } });
        }}
      />
      <div className="sticky-actions">
        {erreur ? <p className="muted small">{erreur}</p> : null}
        <button type="button" className="button button-primary button-block" disabled={erreur !== null} onClick={() => void enregistrer()}>
          Enregistrer la séance
        </button>
      </div>
      {brouillon ? (
        <div className="row-actions">
          <AbandonButton personnalise />
        </div>
      ) : null}
    </Layout>
  );
}

/** One past Séance personnalisée: shown first, corrected on demand. It never touches the Brouillon. */
export function PersonnaliseDetail({ carnet, id }: { carnet: Carnet; id: string }) {
  const original = carnet.personnalises.find((e) => e.id === id);
  const [draft, setDraft] = useState(original);
  const [edition, setEdition] = useState(false);
  const changed = JSON.stringify(draft) !== JSON.stringify(original);
  useLeaveGuard(edition && changed);
  if (!original || !draft) return <NotFound what="Séance personnalisée" />;
  const erreur = aCompleter(draft);

  if (!edition)
    return (
      <Layout title={formatDate(original.date)} back="/carnet">
        <h2 className="sous-titre">{original.nom ?? 'Séance personnalisée'}</h2>
        {original.exercices.map((x, i) => (
          <section className="card" key={i}>
            <h2>{x.nom}</h2>
            <p>{resumeSeries(x.series)}</p>
            {x.note ? <p className="muted small">Note : {x.note}</p> : null}
          </section>
        ))}
        <ActionsDetail
          onCorriger={() => {
            setDraft(original);
            setEdition(true);
          }}
          onSupprimer={async () => {
            if (!(await confirmAction('Supprimer cette séance du Carnet ? Ses séries seront perdues.', { confirm: 'Supprimer la séance' }))) return;
            void enqueue({ kind: 'supprimer-personnalise', id: original.id });
            navigate('/carnet', { replace: true });
            showToast('Séance supprimée');
          }}
        />
      </Layout>
    );

  return (
    <Layout title={formatDate(original.date)} back="/carnet" entry>
      <Editeur e={draft} connus={exercicesConnus(carnet.personnalises.filter((e) => e.id !== id))} onChange={setDraft} />
      <div className="sticky-actions">
        {erreur ? <p className="muted small">{erreur}</p> : null}
        <button
          type="button"
          className="button button-primary button-block"
          disabled={!changed || erreur !== null}
          onClick={() => {
            void enqueue({ kind: 'personnalise', data: entrainementPersonnalise.parse(nettoyer(draft)) });
            setEdition(false);
            showToast('Corrections enregistrées');
          }}
        >
          Enregistrer les corrections
        </button>
      </div>
      <AnnulerCorrections onAnnuler={() => setEdition(false)} />
    </Layout>
  );
}

function Editeur({
  e,
  connus,
  onChange,
  onRepos,
}: {
  e: EntrainementPersonnalise;
  connus: ExerciceConnu[];
  onChange: (e: EntrainementPersonnalise) => void;
  /** Given while the workout is being done: rests can be started. */
  onRepos?: (secondes: number) => void;
}) {
  const [ouvert, setOuvert] = useState(e.exercices.length - 1);
  const [texte, setTexte] = useState('');
  // Stable React keys, so a running Chrono stays with its exercise when another is removed.
  const [cles, setCles] = useState(() => e.exercices.map(newId));
  const listes = new Set(e.exercices.map((x) => cleExercice(x.nom)));
  const propositions = connus.filter((c) => !listes.has(c.cle) && c.cle.includes(cleExercice(texte))).slice(0, 6);

  function ajouter(nom: string) {
    const x = nouvelExercice(nom, connus);
    onChange({ ...e, exercices: [...e.exercices, onRepos ? { ...x, series: aPrevoir(x.series) } : x] });
    setCles([...cles, newId()]);
    setOuvert(e.exercices.length);
    setTexte('');
  }

  function soumettre(event: FormEvent) {
    event.preventDefault();
    if (texte.trim()) ajouter(texte);
  }

  return (
    <>
      {e.exercices.map((x, i) => (
        <Fragment key={cles[i]}>
          {i === ouvert ? null : (
            <button type="button" className="card choice" onClick={() => setOuvert(i)}>
              <h2>{x.nom || `Exercice ${i + 1}`}</h2>
              <p className="muted small">
                {resumeSeries(x.series)}
                {x.series.some(aFaire) ? ` · ${x.series.filter((s) => !aFaire(s)).length}/${x.series.length} faites` : ''}
              </p>
            </button>
          )}
          {/* Hidden rather than removed: its Chrono may be running. */}
          <div hidden={i !== ouvert}>
            <CarteExercice
              x={x}
              numero={i + 1}
              connu={onRepos ? connus.find((c) => c.cle === cleExercice(x.nom)) : undefined}
              onChange={(next) => onChange({ ...e, exercices: e.exercices.map((other, k) => (k === i ? next : other)) })}
              onRepos={onRepos}
              onRetirer={() => {
                onChange({ ...e, exercices: e.exercices.filter((_, k) => k !== i) });
                setCles(cles.filter((_, k) => k !== i));
                setOuvert(e.exercices.length - 2);
              }}
            />
          </div>
        </Fragment>
      ))}

      <section className="card">
        <form onSubmit={soumettre}>
          <label className="field">
            <span className="field-label">Ajouter un exercice</span>
            <input maxLength={80} value={texte} placeholder="nom de l’exercice" onChange={(event) => setTexte(event.target.value)} />
          </label>
          {propositions.length > 0 ? (
            <div className="row-actions">
              {propositions.map((c) => (
                <button type="button" className="button" key={c.cle} onClick={() => ajouter(c.exercice.nom)}>
                  {c.exercice.nom}
                </button>
              ))}
            </div>
          ) : null}
          <button type="submit" className="button button-block" disabled={!texte.trim()}>
            Ajouter
          </button>
        </form>
      </section>

      <label className="field">
        <span className="field-label">Date</span>
        <input type="date" value={e.date} onChange={(event) => event.target.value && onChange({ ...e, date: event.target.value })} />
      </label>
      <label className="field">
        <span className="field-label">Nom (facultatif)</span>
        <input maxLength={80} value={e.nom ?? ''} placeholder="haut du corps, machines…" onChange={(event) => onChange({ ...e, nom: event.target.value || undefined })} />
      </label>
    </>
  );
}

function CarteExercice({
  x,
  numero,
  connu,
  onChange,
  onRepos,
  onRetirer,
}: {
  x: ExercicePersonnalise;
  numero: number;
  connu?: ExerciceConnu;
  onChange: (x: ExercicePersonnalise) => void;
  onRepos?: (secondes: number) => void;
  onRetirer: () => void;
}) {
  const [noteOuverte, setNoteOuverte] = useState(!!x.note);
  const [cles, setCles] = useState(() => x.series.map(newId));
  const serie = (j: number, next: SerieSaisie) => onChange({ ...x, series: x.series.map((s, k) => (k === j ? next : s)) });
  // Typing a result says the Série was done.
  const saisir = (j: number, next: SeriePersonnalisee) => serie(j, { ...next, aFaire: undefined });

  async function retirer() {
    if (x.series.some(rempli) && !(await confirmAction(`Retirer « ${x.nom || `Exercice ${numero}`} » et ses séries ?`, { confirm: 'Retirer l’exercice' }))) return;
    onRetirer();
  }

  return (
    <section className="card">
      <label className="field">
        <span className="field-label">Nom de l’exercice</span>
        <input maxLength={80} value={x.nom} onChange={(e) => onChange({ ...x, nom: e.target.value })} />
      </label>
      {connu ? (
        <p className="muted small">
          Dernière fois ({formatDate(connu.date)}) : {resumeSeries(connu.exercice.series)}
        </p>
      ) : null}

      {x.series.map((s, j) => (
        <div className="serie-perso" key={cles[j]}>
          <div className="serie-perso-ligne">
            <span className="field-label">Série {j + 1}</span>
            <select aria-label={`Type de la série ${j + 1}`} value={s.type} onChange={(e) => saisir(j, changerType(s, e.target.value as TypeSerie))}>
              <option value="reps">Répétitions</option>
              <option value="poids">Rép. + poids</option>
              <option value="duree">Durée</option>
            </select>
            <button
              type="button"
              className="button serie-perso-retirer"
              aria-label={`Retirer la série ${j + 1}`}
              disabled={x.series.length === 1}
              onClick={() => {
                onChange({ ...x, series: x.series.filter((_, k) => k !== j) });
                setCles(cles.filter((_, k) => k !== j));
              }}
            >
              ×
            </button>
          </div>
          {s.type === 'duree' ? (
            <>
              <div className="serie-perso-ligne">
                <ChampNombre label={`Minutes, série ${j + 1}`} value={Math.floor(s.secondes / 60)} max={1440} onChange={(m) => saisir(j, { ...s, secondes: Math.min(86_400, m * 60 + (s.secondes % 60)) })} />
                <span>min</span>
                <ChampNombre label={`Secondes, série ${j + 1}`} value={s.secondes % 60} max={86_400} onChange={(n) => saisir(j, { ...s, secondes: Math.min(86_400, Math.floor(s.secondes / 60) * 60 + n) })} />
                <span>s</span>
              </div>
              <Chrono onFin={(secondes) => saisir(j, { ...s, secondes })} />
            </>
          ) : (
            <div className="serie-perso-ligne">
              <ChampNombre label={`Répétitions, série ${j + 1}`} value={s.reps} max={10_000} onChange={(reps) => saisir(j, { ...s, reps })} />
              <span>rép.</span>
              {s.type === 'poids' ? (
                <>
                  <span>×</span>
                  <ChampNombre label={`Poids en kg, série ${j + 1}`} value={s.poids} decimal max={1000} onChange={(poids) => saisir(j, { ...s, poids })} />
                  <span>kg</span>
                </>
              ) : null}
            </div>
          )}
          {onRepos && rempli(s) ? (
            <label className="serie-perso-faite">
              <input type="checkbox" checked={!aFaire(s)} onChange={(e) => serie(j, { ...s, aFaire: !e.target.checked })} />
              Faite
            </label>
          ) : null}
        </div>
      ))}
      <button
        type="button"
        className="button button-block"
        disabled={x.series.length >= 50}
        onClick={() => {
          const suivante = [serieSuivante(x.series)];
          onChange({ ...x, series: [...x.series, ...(onRepos ? aPrevoir(suivante) : suivante)] });
          setCles([...cles, newId()]);
        }}
      >
        + Série
      </button>

      {onRepos ? (
        <>
          <p className="field-label">Temps de repos</p>
          <Stepper value={x.repos} min={15} step={15} format={formatChrono} onChange={(v) => onChange({ ...x, repos: Math.min(1800, v) })} />
          <div className="actions serie-perso-repos">
            {RACCOURCIS_REPOS.map((s) => (
              <button type="button" className="button" key={s} aria-pressed={x.repos === s} onClick={() => onChange({ ...x, repos: s })}>
                {x.repos === s ? '✓ ' : ''}
                {formatChrono(s)}
              </button>
            ))}
          </div>
          <button type="button" className="button button-primary button-block button-big" onClick={() => onRepos(x.repos)}>
            Lancer le repos
          </button>
        </>
      ) : null}

      {noteOuverte || x.note !== undefined ? (
        <label className="field">
          <span className="field-label">Note</span>
          <textarea rows={2} maxLength={500} value={x.note ?? ''} placeholder="douleur, réglage de la machine, matériel…" onChange={(e) => onChange({ ...x, note: e.target.value || undefined })} />
        </label>
      ) : (
        <button type="button" className="link" onClick={() => setNoteOuverte(true)}>
          + note sur cet exercice
        </button>
      )}
      <div className="row-actions">
        <button type="button" className="button button-danger" onClick={() => void retirer()}>
          Retirer l’exercice
        </button>
      </div>
    </section>
  );
}
