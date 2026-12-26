import type { SerieFaite, SeriePersonnalisee } from '../shared/carnet.ts';
import { enSecondes, type Cible } from '../shared/methode.ts';

/** Today's date on the phone, as YYYY-MM-DD in local time. */
export function todayIso(now = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

const dateFormat = new Intl.DateTimeFormat('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' });
const dateFormatAnnee = new Intl.DateTimeFormat('fr-FR', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });

/** "ven. 16 oct.", with the year when it is not the current one: "ven. 31 oct. 2025". */
export function formatDate(iso: string, now = new Date()): string {
  const format = iso.startsWith(`${now.getFullYear()}-`) ? dateFormat : dateFormatAnnee;
  return format.format(new Date(`${iso}T12:00:00`));
}

const moisFormat = new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric' });

/** "Octobre 2025". */
export function formatMois(iso: string): string {
  const mois = moisFormat.format(new Date(`${iso}T12:00:00`));
  return mois.charAt(0).toUpperCase() + mois.slice(1);
}

/** 90 → "1 min 30", 45 → "45 s". */
export function formatDuree(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = Math.round(seconds % 60);
  if (m === 0) return `${s} s`;
  return s === 0 ? `${m} min` : `${m} min ${String(s).padStart(2, '0')}`;
}

/** A countdown display: 75 → "1:15". */
export function formatChrono(seconds: number): string {
  const s = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function formatCible(cible: Cible): string {
  if (cible.type === 'reps') return `${cible.n} rép.`;
  if (cible.type === 'max') return cible.secondes ? 'max (durée)' : 'max';
  return formatDuree(cible.secondes);
}

/** A Série's number in its unit: répétitions, or a duration for timed Séries. */
export function formatValeur(cible: Cible, value: number | null): string {
  if (value === null) return '—';
  return enSecondes(cible) ? formatDuree(value) : String(value);
}

/** What to aim for on a Série: "9 rép.", "1 min", or "max (à battre : 63)". */
export function formatObjectif(cible: Cible, objectif: number | null, aBattre: number | null): string {
  if (cible.type === 'max') return aBattre === null ? 'max' : `max (à battre : ${formatValeur(cible, aBattre)})`;
  return cible.type === 'reps' && objectif !== null ? `${objectif} rép.` : formatValeur(cible, objectif);
}

/** The Résultats of one Exercice: "8 / 8 + 2 / 7 rép." or "1 min / 45 s". No unit when a Cible is no longer in the Méthode. */
export function formatResultats(series: SerieFaite[], cibles: (Cible | undefined)[]): string {
  const textes = series.map((s, i) => {
    const cible = cibles[i];
    const valeur = cible ? formatValeur(cible, s.resultat) : String(s.resultat ?? '—');
    return s.forcees ? `${valeur} + ${s.forcees}` : valeur;
  });
  return textes.join(' / ') + (cibles.every((c) => c && !enSecondes(c)) ? ' rép.' : '');
}

export function pluriel(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

const poidsFormat = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 });

/** 22.5 → "22,5 kg". */
export function formatPoids(kg: number): string {
  return `${poidsFormat.format(kg)} kg`;
}

/** Added weight, or an élastique's help: "+5 kg", "-10 kg". */
export function formatLest(kg: number): string {
  return `${kg > 0 ? '+' : ''}${formatPoids(kg)}`;
}

function formatSerie(s: SeriePersonnalisee): string {
  if (s.type === 'duree') return formatDuree(s.secondes);
  return s.type === 'poids' ? `${s.reps} à ${formatPoids(s.poids)}` : `${s.reps} rép.`;
}

/** "3 × 10 à 20 kg, 2 × 1 min 30": consecutive equal Séries are grouped. */
export function resumeSeries(series: SeriePersonnalisee[]): string {
  const groupes: { texte: string; n: number }[] = [];
  for (const s of series) {
    const texte = formatSerie(s);
    const dernier = groupes.at(-1);
    if (dernier?.texte === texte) dernier.n++;
    else groupes.push({ texte, n: 1 });
  }
  return groupes.map((g) => `${g.n} × ${g.texte}`).join(', ');
}
