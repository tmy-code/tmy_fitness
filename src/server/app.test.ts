import { readFileSync } from 'node:fs';
import type { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { API_VERSION } from '../shared/api-version.ts';
import { ANDROID_APP_ORIGIN, appliquerPerso, createApp } from './app.ts';
import { openDatabase } from './db.ts';

let db: DatabaseSync;
let app: ReturnType<typeof createApp>;

beforeEach(() => {
  db = openDatabase(':memory:');
  app = createApp(db);
});

afterEach(() => db.close());

async function call(method: string, path: string, body?: unknown) {
  const res = await app.request(path, {
    method,
    headers: body === undefined ? undefined : { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: res.status, body: res.status === 204 ? null : await res.json() };
}

describe('health', () => {
  it('answers when the database is reachable', async () => {
    expect(await call('GET', '/api/health')).toEqual({ status: 200, body: { ok: true } });
  });
});

describe('Android app access', () => {
  it('tells every answer which API version it speaks, errors included', async () => {
    const ok = await app.request('/api/health');
    expect(ok.headers.get('x-api-version')).toBe(String(API_VERSION));
    const refused = await app.request('/api/entrainements/x', { method: 'PUT', body: 'not json' });
    expect(refused.status).toBe(400);
    expect(refused.headers.get('x-api-version')).toBe(String(API_VERSION));
  });

  it('lets the Android app call the API and read the version', async () => {
    const preflight = await app.request('/api/entrainements/x', {
      method: 'OPTIONS',
      headers: { origin: ANDROID_APP_ORIGIN, 'access-control-request-method': 'PUT', 'access-control-request-headers': 'content-type' },
    });
    expect(preflight.status).toBe(204);
    expect(preflight.headers.get('access-control-allow-origin')).toBe(ANDROID_APP_ORIGIN);
    const res = await app.request('/api/snapshot', { headers: { origin: ANDROID_APP_ORIGIN } });
    expect(res.headers.get('access-control-allow-origin')).toBe(ANDROID_APP_ORIGIN);
    expect(res.headers.get('access-control-expose-headers')).toContain('x-api-version');
  });

  it('does not open the API to other websites', async () => {
    const res = await app.request('/api/snapshot', { headers: { origin: 'https://example.com' } });
    expect(res.headers.get('access-control-allow-origin')).not.toBe('https://example.com');
  });
});

const demo = JSON.parse(readFileSync(new URL('../../demo/methode.json', import.meta.url), 'utf8'));

function seance(id: string, extra: Record<string, unknown> = {}) {
  return {
    id,
    date: '2026-11-02',
    kind: 'entrainement',
    niveau: 'demo-1',
    partie: 'demo-1-p1',
    termine: true,
    exercices: [
      {
        ref: 'demo-1-p1-a1',
        exercice: 'A1',
        note: 'coudes; serrés',
        series: [
          { objectif: 3, resultat: 4, forcees: 1 },
          { objectif: 3, resultat: 3 },
        ],
      },
    ],
    ...extra,
  };
}

describe('methode', () => {
  it('stores an uploaded Méthode and serves it in the snapshot', async () => {
    expect((await call('GET', '/api/snapshot')).body.methode).toBeNull();
    expect((await call('PUT', '/api/methode', demo)).status).toBe(204);
    const { body } = await call('GET', '/api/snapshot');
    expect(body.methode.niveaux.map((n: { id: string }) => n.id)).toEqual(['demo-0', 'demo-1', 'demo-2']);
  });

  it('refuses a Méthode with broken references', async () => {
    const broken = structuredClone(demo);
    broken.niveaux[0].parties[0].blocs[0].consignes[0].exercice = 'Z9';
    const res = await call('PUT', '/api/methode', broken);
    expect(res.status).toBe(422);
    expect(res.body.error).toContain('Z9');
  });

  it('keeps the Carnet and Ajustements when the Méthode is uploaded again', async () => {
    await call('PUT', '/api/methode', demo);
    await call('PUT', '/api/entrainements/test-seance-0001', seance('test-seance-0001'));
    await call('PUT', '/api/ajustements/demo-1-p1-a1', { consigne: 'demo-1-p1-a1', rythme: 'lent' });
    await call('PUT', '/api/methode', demo);
    const { body } = await call('GET', '/api/snapshot');
    expect(body.carnet.entrainements).toHaveLength(1);
    expect(body.carnet.ajustements).toEqual([{ consigne: 'demo-1-p1-a1', rythme: 'lent' }]);
  });
});

describe('exercise descriptions', () => {
  it('keeps an Exercice description sent with the Méthode', async () => {
    expect((await call('PUT', '/api/methode', demo)).status).toBe(204);
    const { methode } = (await call('GET', '/api/snapshot')).body;
    expect(methode.exercices.find((e: { code: string }) => e.code === 'A1').description).toContain('inventée');
    expect(methode.exercices.find((e: { code: string }) => e.code === 'A').description).toBeUndefined();
  });
});

describe('personal Exercice texts', () => {
  const put = (code: string, body: unknown) => call('PUT', `/api/exercices/${encodeURIComponent(code)}`, body);
  const del = (code: string) => call('DELETE', `/api/exercices/${encodeURIComponent(code)}`);
  const find = async (code: string) => (await call('GET', '/api/snapshot')).body.methode.exercices.find((e: { code: string }) => e.code === code);

  it('applies the trimmed name and description over the file without touching the rest', async () => {
    await call('PUT', '/api/methode', demo);
    expect((await put('A2', { nom: '  Nom perso  ', description: '  Texte inventé  ' })).status).toBe(204);
    const a2 = await find('A2');
    expect(a2.nom).toBe('Nom perso');
    expect(a2.description).toBe('Texte inventé');
    expect((await find('A1')).description).toContain('inventée');
    expect((await call('GET', '/api/snapshot')).body.methode.niveaux).toHaveLength(3);
  });

  it('keeps the other field when only one is sent', async () => {
    await call('PUT', '/api/methode', demo);
    await put('A1', { nom: 'Autre nom' });
    expect(await find('A1')).toMatchObject({ nom: 'Autre nom', description: expect.stringContaining('inventée') });
    await put('A2', { description: 'Seulement un texte' });
    expect(await find('A2')).toMatchObject({ nom: 'Pompes démo, sur les genoux', description: 'Seulement un texte' });
    await put('A2', { nom: 'Nom seul' });
    expect(await find('A2')).toMatchObject({ nom: 'Nom seul', description: 'Seulement un texte' });
  });

  it('hides the description of the file when the text is empty', async () => {
    await call('PUT', '/api/methode', demo);
    expect((await put('A1', { description: '' })).status).toBe(204);
    expect((await find('A1')).description).toBeUndefined();
  });

  it('goes back to the file with DELETE, as many times as asked', async () => {
    await call('PUT', '/api/methode', demo);
    await put('A1', { nom: 'Autre nom', description: '' });
    expect((await del('A1')).status).toBe(204);
    expect((await del('A1')).status).toBe(204);
    expect(await find('A1')).toMatchObject({ nom: 'Pompes démo, mains surélevées', description: expect.stringContaining('inventée') });
  });

  it('refuses an unknown Exercice, a missing Méthode and invalid bodies', async () => {
    expect((await put('A2', { nom: 'x' })).status).toBe(404);
    expect((await del('A2')).status).toBe(404);
    await call('PUT', '/api/methode', demo);
    expect((await put('ZZZ', { nom: 'x' })).status).toBe(404);
    expect((await del('ZZZ')).status).toBe(404);
    expect((await put('A2', { description: 'x'.repeat(2001) })).status).toBe(422);
    expect((await put('A2', { nom: '   ' })).status).toBe(422);
    expect((await put('A2', { nom: 'x'.repeat(101) })).status).toBe(422);
    expect((await put('A2', {})).status).toBe(422);
  });

  it('survives reloading the Méthode file', async () => {
    await call('PUT', '/api/methode', demo);
    await put('A2', { nom: 'Nom perso', description: 'Texte inventé' });
    expect((await call('PUT', '/api/methode', demo)).status).toBe(204);
    expect(await find('A2')).toMatchObject({ nom: 'Nom perso', description: 'Texte inventé' });
  });

  it('ignores an override whose code the file lacks, and brings it back with the code', () => {
    const sans = { ...demo, exercices: demo.exercices.filter((e: { code: string }) => e.code !== 'A2') };
    const rows = [{ code: 'A2', nom: 'Nom perso', description: null }];
    expect(appliquerPerso(sans, rows).exercices.some((e) => e.code === 'A2')).toBe(false);
    expect(appliquerPerso(demo, rows).exercices.find((e) => e.code === 'A2')?.nom).toBe('Nom perso');
  });

  it('exports the Méthode file and the CSV with the personal texts', async () => {
    expect((await app.request('/api/methode.json')).status).toBe(404);
    await call('PUT', '/api/methode', demo);
    await put('A2', { description: 'Texte inventé' });
    await put('A1', { nom: 'Nom perso' });
    const res = await app.request('/api/methode.json');
    expect(res.headers.get('content-disposition')).toContain('attachment');
    const exported = await res.json();
    expect(exported.exercices.find((e: { code: string }) => e.code === 'A2').description).toBe('Texte inventé');
    await call('PUT', '/api/entrainements/test-seance-0001', seance('test-seance-0001'));
    expect(await (await app.request('/api/export.csv')).text()).toContain(';A1;Nom perso;');
  });
});

describe('carnet', () => {
  it('saves a replayed Entraînement once', async () => {
    await call('PUT', '/api/entrainements/test-seance-0001', seance('test-seance-0001', { termine: false }));
    await call('PUT', '/api/entrainements/test-seance-0001', seance('test-seance-0001'));
    const { body } = await call('GET', '/api/snapshot');
    expect(body.carnet.entrainements).toHaveLength(1);
    expect(body.carnet.entrainements[0].termine).toBe(true);
    expect(body.carnet.entrainements[0].exercices[0].series[1].forcees).toBe(0);
  });

  it('refuses a body that names another record than the path', async () => {
    expect((await call('PUT', '/api/entrainements/test-seance-0002', seance('test-seance-0001'))).status).toBe(409);
    expect((await call('PUT', '/api/exercices-actuels/x', { consigne: 'y', exercice: 'C2' })).status).toBe(409);
  });

  it('refuses invalid data', async () => {
    const res = await call('PUT', '/api/entrainements/test-seance-0001', seance('test-seance-0001', { date: '02/11/2026' }));
    expect(res.status).toBe(422);
    expect(res.body.error).toContain('date');
  });

  it('records the état: Parcours, reprises, Exercice and Programme actuels, notes and réglages', async () => {
    await call('PUT', '/api/parcours/test-parcours-1', { id: 'test-parcours-1', niveau: 'demo-1', debut: '2026-11-01', boucle: false });
    await call('PUT', '/api/parcours/test-parcours-2', { id: 'test-parcours-2', niveau: 'demo-1', debut: '2026-12-01', boucle: true });
    await call('PUT', '/api/reprises/test-reprise-1', { id: 'test-reprise-1', consigne: 'demo-1-p1-a1', date: '2026-12-01', kind: 'boucle', depart: [5, 5, 4] });
    await call('PUT', '/api/exercices-actuels/demo-1-p1-c', { consigne: 'demo-1-p1-c', exercice: 'C2' });
    await call('PUT', '/api/exercices-actuels/demo-1-p1-c', { consigne: 'demo-1-p1-c', exercice: 'C3' });
    await call('PUT', '/api/programmes-actuels/demo-1', { niveau: 'demo-1', partie: 'demo-1-p2' });
    await call('PUT', '/api/notes/A1', { exercice: 'A1', note: 'garder le dos droit' });
    await call('PUT', '/api/reglages', { frequence: { type: 'parSemaine', n: 2 } });
    await call('DELETE', '/api/parcours/test-parcours-2');
    const { carnet } = (await call('GET', '/api/snapshot')).body;
    expect(carnet.parcours).toEqual([{ id: 'test-parcours-1', niveau: 'demo-1', debut: '2026-11-01', boucle: false }]);
    expect(carnet.reprises[0].depart).toEqual([5, 5, 4]);
    expect(carnet.exercicesActuels).toEqual([{ consigne: 'demo-1-p1-c', exercice: 'C3' }]);
    expect(carnet.programmesActuels).toEqual([{ niveau: 'demo-1', partie: 'demo-1-p2' }]);
    expect(carnet.notes).toEqual([{ exercice: 'A1', note: 'garder le dos droit' }]);
    expect(carnet.reglages).toEqual({ frequence: { type: 'parSemaine', n: 2 } });
  });

  it('keeps a note on an alternating pair, whose code has a slash', async () => {
    const res = await call('PUT', `/api/notes/${encodeURIComponent('H/G')}`, { exercice: 'H/G', note: 'souffler' });
    expect(res.status).toBeLessThan(300);
    const { carnet } = (await call('GET', '/api/snapshot')).body;
    expect(carnet.notes).toEqual([{ exercice: 'H/G', note: 'souffler' }]);
  });
});

describe('custom workouts', () => {
  const perso = {
    id: 'test-perso-0001',
    date: '2026-11-01',
    nom: 'Machines',
    exercices: [
      {
        nom: 'Presse inventée',
        note: 'siège 3',
        repos: 90,
        series: [
          { type: 'reps', reps: 12 },
          { type: 'poids', reps: 8, poids: 22.5 },
          { type: 'duree', secondes: 60 },
        ],
      },
    ],
  };
  const put = (body: unknown) => call('PUT', '/api/personnalises/test-perso-0001', body);

  it('stores the mixed types as sent', async () => {
    expect((await put(perso)).status).toBe(204);
    expect((await call('GET', '/api/snapshot')).body.carnet.personnalises).toEqual([perso]);
  });

  it('refuses 0 répétitions and an unknown type', async () => {
    const avec = (serie: unknown) => ({ ...perso, exercices: [{ ...perso.exercices[0], series: [serie] }] });
    expect((await put(avec({ type: 'reps', reps: 0 }))).status).toBe(422);
    expect((await put(avec({ type: 'distance', reps: 5 }))).status).toBe(422);
  });

  it('adds them to the CSV, sorted by date with the other workouts', async () => {
    await call('PUT', '/api/entrainements/test-seance-0001', seance('test-seance-0001'));
    await put(perso);
    const lines = (await (await app.request('/api/export.csv')).text()).trim().split('\r\n');
    expect(lines.slice(1, 4)).toEqual([
      '2026-11-01;personnalise;;Machines;;;;Presse inventée;1;;12;;;siège 3;;',
      '2026-11-01;personnalise;;Machines;;;;Presse inventée;2;;8;;;;22,5;',
      '2026-11-01;personnalise;;Machines;;;;Presse inventée;3;;;;;;;60',
    ]);
    expect(lines).toHaveLength(6);
  });
});

describe('images', () => {
  // A few made-up bytes: the server stores the picture as sent and never decodes it.
  const fakeJpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 0xff, 0xd9]);
  const upload = (code: string, body: Uint8Array<ArrayBuffer>, type = 'image/jpeg') =>
    app.request(`/api/images/${encodeURIComponent(code)}`, { method: 'PUT', headers: { 'content-type': type }, body });

  it('stores one picture per Exercice, lists it in the snapshot and serves it back', async () => {
    expect((await upload('H/G', fakeJpeg)).status).toBe(204);
    const { images } = (await call('GET', '/api/snapshot')).body;
    expect(images).toEqual([{ exercice: 'H/G', version: expect.any(String) }]);
    const res = await app.request(`/api/images/${encodeURIComponent('H/G')}`);
    expect(res.headers.get('content-type')).toBe('image/jpeg');
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(fakeJpeg);
  });

  it('replaces and deletes a picture', async () => {
    await upload('A1', fakeJpeg);
    await upload('A1', new Uint8Array([1, 2, 3]), 'image/png');
    expect((await app.request('/api/images/A1')).headers.get('content-type')).toBe('image/png');
    await call('DELETE', '/api/images/A1');
    expect((await app.request('/api/images/A1')).status).toBe(404);
    expect((await call('GET', '/api/snapshot')).body.images).toEqual([]);
  });

  it('refuses anything that is not a picture, and pictures that are too big', async () => {
    expect((await upload('A1', fakeJpeg, 'application/pdf')).status).toBe(422);
    expect((await upload('A1', new Uint8Array(4 * 1024 * 1024))).status).toBe(413);
  });
});

describe('export', () => {
  it('writes one row per Série of finished Entraînements', async () => {
    await call('PUT', '/api/methode', demo);
    await call('PUT', '/api/entrainements/test-seance-0001', seance('test-seance-0001'));
    await call('PUT', '/api/entrainements/test-seance-0002', seance('test-seance-0002', { termine: false }));
    const res = await app.request('/api/export.csv');
    const lines = (await res.text()).replace(/^﻿/, '').trim().split('\r\n');
    expect(lines).toEqual([
      'date;type;niveau;seance_ou_programme;bloc;consigne;exercice;nom_exercice;serie;objectif;resultat;repetitions_forcees;lest_kg;note;poids_kg;duree_s',
      '2026-11-02;entrainement;Niveau démo 1;Premier programme;Bloc Haut;demo-1-p1-a1;A1;Pompes démo, mains surélevées;1;3;4;1;;"coudes; serrés";;',
      '2026-11-02;entrainement;Niveau démo 1;Premier programme;Bloc Haut;demo-1-p1-a1;A1;Pompes démo, mains surélevées;2;3;3;;;;;',
    ]);
  });
});
