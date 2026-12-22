---
status: accepted
---

# Custom workouts are a separate record

A Séance personnalisée (free weights, machines) is stored as its own record kind (`personnalise`), with its own SQLite table and its own list in the Carnet. It is written only once finished, so it has no `termine` field.

## Considered Options

- **Extend `Entrainement`** — rejected: its Exercices are codes of the Méthode and its Séries are Objectif/Résultat pairs. Accepting free names and three Série types would loosen those types and touch every reader, and the Méthode's history (`historique`, `marqueursReprise`) does not filter on kind.

## Consequences

- The Méthode's logic only reads `carnet.entrainements`, so custom workouts can never change an Objectif, the next Séance or the Fréquence line.
- `API_VERSION` is 2: an older server would answer 404 and the workout would end up refused. With the bump, the app keeps its queue until both sides are updated.
