import { useState, type PointerEvent } from 'react';
import type { Carnet, TypeSerie } from '../../shared/carnet.ts';
import { enSecondes, type Methode } from '../../shared/methode.ts';
import { exercicesConnus, progresPersonnalise } from '../../shared/personnalise.ts';
import { dureesParcours, exercicesPratiques, marqueursReprise, progresExercice, type PointProgres } from '../../shared/progres.ts';
import { Layout } from '../components.tsx';
import { formatDate, formatDuree, formatPoids, pluriel, todayIso } from '../format.ts';
import { indexConsignes, nomExercice } from '../lookup.ts';

/** How each type of Série of an Exercice personnalisé is graphed. */
const GRAPHES: Record<TypeSerie, { titre: string; format: (v: number) => string; formatMeilleure?: (v: number) => string; libelles?: { total: string; meilleure: string } }> = {
  reps: { titre: 'Total de répétitions par séance', format: (v) => `${v} rép.` },
  poids: { titre: 'Poids le plus lourd par séance (kg)', format: formatPoids, libelles: { total: 'Poids', meilleure: 'Répétitions à ce poids' } },
  duree: { titre: 'Durée totale par séance (secondes)', format: formatDuree, formatMeilleure: formatDuree },
};

export function ProgresPage({ methode, carnet }: { methode: Methode; carnet: Carnet }) {
  const exercices = exercicesPratiques(carnet.entrainements);
  const personnalises = exercicesConnus(carnet.personnalises);
  // "m:" a code of the Méthode, "p:" a free name, so the two can never clash.
  const valeurs = [...exercices.map((code) => `m:${code}`), ...personnalises.map((c) => `p:${c.cle}`)];
  const [choix, setChoix] = useState('');
  const actuel = valeurs.includes(choix) ? choix : (valeurs[0] ?? '');
  const exercice = actuel.startsWith('m:') ? actuel.slice(2) : '';
  // Results are seconds when the Exercice was done for a Consigne whose Séries are all timed.
  const lieux = indexConsignes(methode);
  const refs = new Set(carnet.entrainements.flatMap((e) => e.exercices.filter((x) => x.exercice === exercice).map((x) => x.ref)));
  const timed = [...refs].some((ref) => lieux.get(ref)?.consigne.series.every((s) => enSecondes(s.cible)));
  return (
    <Layout title="Progrès">
      <section>
        <h2>Par exercice</h2>
        {valeurs.length === 0 ? (
          <p className="muted">Les graphiques apparaîtront après votre premier entraînement.</p>
        ) : (
          <>
            <select className="button-block" aria-label="Exercice" value={actuel} onChange={(e) => setChoix(e.target.value)}>
              {exercices.length > 0 ? (
                <optgroup label="Méthode">
                  {exercices.map((code) => (
                    <option key={code} value={`m:${code}`}>
                      {nomExercice(methode, code)}
                    </option>
                  ))}
                </optgroup>
              ) : null}
              {personnalises.length > 0 ? (
                <optgroup label="Personnalisés">
                  {personnalises.map((c) => (
                    <option key={c.cle} value={`p:${c.cle}`}>
                      {c.exercice.nom}
                    </option>
                  ))}
                </optgroup>
              ) : null}
            </select>
            {exercice ? (
              <Graphique
                points={progresExercice(exercice, carnet.entrainements)}
                marqueurs={marqueursReprise(exercice, carnet)}
                format={(v) => `${v} ${timed ? 's' : 'rép.'}`}
                titre={`Total ${timed ? 'tenu (secondes)' : 'de répétitions'} par entraînement`}
              />
            ) : (
              progresPersonnalise(actuel.slice(2), carnet.personnalises).map(({ type, points }) => <Graphique key={`${actuel}-${type}`} points={points} marqueurs={[]} {...GRAPHES[type]} />)
            )}
          </>
        )}
      </section>
      <Parcours methode={methode} carnet={carnet} />
      <Calendrier carnet={carnet} />
    </Layout>
  );
}

const W = 340;
const H = 180;
const PAD = { top: 12, right: 12, bottom: 24, left: 42 };

/** A single-series line: total per Entraînement, with Mini-boucle and Boucle markers. Tap a point for its values. */
function Graphique({
  points,
  marqueurs,
  format,
  formatMeilleure = String,
  libelles = { total: 'Total', meilleure: 'Meilleure série' },
  titre,
}: {
  points: PointProgres[];
  marqueurs: { date: string; kind: string }[];
  format: (v: number) => string;
  formatMeilleure?: (v: number) => string;
  libelles?: { total: string; meilleure: string };
  titre: string;
}) {
  const [actif, setActif] = useState<number | null>(null);
  if (points.length === 0) return <p className="muted">Pas encore de données.</p>;
  const time = (d: string) => Date.parse(`${d}T00:00:00Z`);
  const t0 = time(points[0]!.date);
  const t1 = Math.max(time(points.at(-1)!.date), t0 + 86_400_000);
  const max = Math.max(...points.map((p) => p.total), 1);
  const yMax = Math.ceil(max / 5) * 5;
  const x = (d: string) => PAD.left + ((time(d) - t0) / (t1 - t0)) * (W - PAD.left - PAD.right);
  const y = (v: number) => H - PAD.bottom - (v / yMax) * (H - PAD.top - PAD.bottom);
  const path = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${x(p.date).toFixed(1)},${y(p.total).toFixed(1)}`).join(' ');
  const ticks = [0, yMax / 2, yMax];

  function onMove(e: PointerEvent<SVGRectElement>) {
    const box = e.currentTarget.ownerSVGElement!.getBoundingClientRect();
    const px = ((e.clientX - box.left) / box.width) * W;
    let best = 0;
    points.forEach((p, i) => {
      if (Math.abs(x(p.date) - px) < Math.abs(x(points[best]!.date) - px)) best = i;
    });
    setActif(best);
  }

  const point = actif !== null ? points[actif] : undefined;
  return (
    <figure className="chart">
      <figcaption>{titre}</figcaption>
      <div className="chart-tooltip" aria-live="polite">
        {point ? (
          <>
            <strong>{format(point.total)}</strong> · {libelles.meilleure.toLowerCase()} {formatMeilleure(point.meilleure)} · {formatDate(point.date)}
          </>
        ) : (
          <span className="muted">Touchez le graphique pour voir les valeurs.</span>
        )}
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={titre}>
        {ticks.map((t) => (
          <g key={t}>
            <line className="chart-grid" x1={PAD.left} x2={W - PAD.right} y1={y(t)} y2={y(t)} />
            <text className="chart-axis" x={PAD.left - 6} y={y(t) + 4} textAnchor="end">
              {String(t).replace('.', ',')}
            </text>
          </g>
        ))}
        {marqueurs.map((m, i) =>
          time(m.date) >= t0 && time(m.date) <= t1 ? (
            <g key={i}>
              <line className="chart-marker" x1={x(m.date)} x2={x(m.date)} y1={PAD.top} y2={H - PAD.bottom} />
              {/* Near the right edge the name goes to the left of its line, or it would be cut off. */}
              <text className="chart-axis" x={x(m.date) + (x(m.date) > W - 90 ? -3 : 3)} y={PAD.top + 8} textAnchor={x(m.date) > W - 90 ? 'end' : 'start'}>
                {m.kind === 'boucle' ? 'Boucle' : 'Mini-boucle'}
              </text>
            </g>
          ) : null,
        )}
        <path className="chart-line" d={path} />
        {point ? <line className="chart-crosshair" x1={x(point.date)} x2={x(point.date)} y1={PAD.top} y2={H - PAD.bottom} /> : null}
        {points.map((p, i) => (
          <circle key={i} className="chart-dot" cx={x(p.date)} cy={y(p.total)} r={i === actif ? 6 : 4} />
        ))}
        <text className="chart-axis" x={PAD.left} y={H - 6}>
          {formatDate(points[0]!.date)}
        </text>
        {points.length > 1 ? (
          <text className="chart-axis" x={W - PAD.right} y={H - 6} textAnchor="end">
            {formatDate(points.at(-1)!.date)}
          </text>
        ) : null}
        <rect x={PAD.left} y={0} width={W - PAD.left - PAD.right} height={H} fill="transparent" onPointerMove={onMove} onPointerDown={onMove} onPointerLeave={() => setActif(null)} />
      </svg>
      <details>
        <summary className="small muted">Voir le tableau</summary>
        <table className="series">
          <thead>
            <tr>
              <th>Date</th>
              <th>{libelles.total}</th>
              <th>{libelles.meilleure}</th>
            </tr>
          </thead>
          <tbody>
            {[...points].reverse().map((p, i) => (
              // Two workouts can share a day.
              <tr key={i}>
                <td>{formatDate(p.date)}</td>
                <td>{format(p.total)}</td>
                <td>{formatMeilleure(p.meilleure)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}

function Parcours({ methode, carnet }: { methode: Methode; carnet: Carnet }) {
  const etapes = dureesParcours(carnet, todayIso());
  return (
    <section>
      <h2>Parcours</h2>
      {etapes.length === 0 ? <p className="muted">Aucun Niveau commencé.</p> : null}
      <ol className="timeline">
        {etapes.map((e, i) => (
          <li key={i} className={i === etapes.length - 1 ? 'actuel' : ''}>
            <strong>
              {e.boucle ? 'Boucle · ' : ''}
              {methode.niveaux.find((n) => n.id === e.niveau)?.nom ?? e.niveau}
            </strong>
            <span className="muted small">
              {' '}
              depuis le {formatDate(e.debut)} · {pluriel(e.jours, 'jour', 'jours')}
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}

/** The last 12 weeks, Monday first: which days had an Entraînement, a Routine de souplesse, or both. */
function Calendrier({ carnet }: { carnet: Carnet }) {
  const kinds = new Map<string, Set<string>>();
  for (const e of carnet.entrainements) {
    if (!e.termine) continue;
    const set = kinds.get(e.date) ?? new Set();
    set.add(e.kind === 'souplesse' ? 'souplesse' : 'entrainement');
    kinds.set(e.date, set);
  }
  for (const e of carnet.personnalises) kinds.set(e.date, new Set(kinds.get(e.date)).add('entrainement'));
  const today = new Date(`${todayIso()}T12:00:00`);
  const start = new Date(today);
  start.setDate(start.getDate() - ((today.getDay() + 6) % 7) - 7 * 11);
  const days: string[] = [];
  for (const d = new Date(start); d <= today; d.setDate(d.getDate() + 1)) days.push(todayIso(d));
  return (
    <section>
      <h2>Calendrier</h2>
      <div className="calendar" role="img" aria-label="Jours d’entraînement des 12 dernières semaines">
        {['L', 'M', 'M', 'J', 'V', 'S', 'D'].map((d, i) => (
          <span key={`h${i}`} className="calendar-head">
            {d}
          </span>
        ))}
        {days.map((d) => {
          const k = kinds.get(d);
          const cls = k ? (k.size === 2 ? 'both' : [...k][0]) : '';
          return <span key={d} className={`calendar-day ${cls}`} title={`${formatDate(d)}${k ? ` · ${[...k].join(' + ')}` : ''}`} />;
        })}
      </div>
      <p className="legend small muted">
        <span className="calendar-day entrainement" /> Entraînement <span className="calendar-day souplesse" /> Souplesse
      </p>
    </section>
  );
}
