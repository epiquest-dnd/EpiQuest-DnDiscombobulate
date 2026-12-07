import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import {
  apiErrorSchema,
  characterComputationSchema,
  type CharacterComputation,
  type CharacterDraftInput,
} from '@epiquest/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../app.ts';
import { createTestDb, resetDb } from '../../test/db.ts';
import { bruna, elara, pip, thorgar } from '../../test/reference-characters.ts';
import { readCache } from '../srd/srd.cache.ts';
import { importSrd } from '../srd/srd.import.ts';

// API du moteur de règles (issue #29), avec les données réelles du SRD importées dans la base
// de test. Les fiches complètes des personnages de référence sont vérifiées valeur par valeur
// dans srd/srd.rules.test.ts ; ici, on vérifie l'API : contrat, authentification, erreurs, choix.

const { db, close } = createTestDb();
let server: Server;
let baseUrl: string;
let token: string;
let cookie: string;

beforeAll(async () => {
  await resetDb(db);
  await importSrd(db, await readCache());
  server = createApp({ db }).listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://localhost:${(server.address() as AddressInfo).port}`;

  const credentials = { email: 'ana@example.com', password: 'correct horse', displayName: 'Ana' };
  const mobile = await fetch(`${baseUrl}/api/auth/mobile/register`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(credentials),
  });
  ({ token } = (await mobile.json()) as { token: string });
  const web = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(credentials),
  });
  cookie = web.headers.get('set-cookie')!.split(';')[0]!;
});

afterAll(async () => {
  server.close();
  await close();
});

function post(body: unknown, auth: Record<string, string> = { authorization: `Bearer ${token}` }) {
  return fetch(`${baseUrl}/api/characters/compute`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...auth },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
}

async function compute(draft: CharacterDraftInput): Promise<CharacterComputation> {
  const response = await post(draft);
  expect(response.status).toBe(200);
  // La réponse respecte exactement le contrat publié dans l'OpenAPI.
  return characterComputationSchema.strict().parse(await response.json());
}

describe('personnages de référence', () => {
  it.each([
    ['Bruna', bruna, { level: 1, ac: 18, hp: 12, initiative: 4 }],
    ['Elara', elara, { level: 3, ac: 12, hp: 21, initiative: 2 }],
    ['Pip', pip, { level: 2, ac: 14, hp: 15, initiative: 5 }],
    ['Thorgar', thorgar, { level: 5, ac: 17, hp: 60, initiative: 2 }],
  ])('%s : fiche complète, sans problème', async (_name, draft, expected) => {
    const { sheet, issues, complete } = await compute(draft);
    expect(issues).toEqual([]);
    expect(complete).toBe(true);
    expect({
      level: sheet?.level,
      ac: sheet?.armorClass.value,
      hp: sheet?.hitPoints.max,
      initiative: sheet?.initiative,
    }).toEqual(expected);
  });

  it('Elara : incantation calculée par le moteur', async () => {
    const { sheet } = await compute(elara);
    expect(sheet?.spellcasting).toMatchObject({ saveDc: 13, slots: [4, 2, 0, 0, 0, 0, 0, 0, 0] });
  });
});

describe('même point pour le web et le mobile', () => {
  it('accepte le cookie de session du web et donne le même résultat', async () => {
    const web = await post(bruna, { cookie });
    expect(web.status).toBe(200);
    expect(await web.json()).toEqual(await compute(bruna));
  });

  it('refuse une requête sans session', async () => {
    const response = await post(bruna, {});
    expect(response.status).toBe(401);
    expect(await response.json()).toMatchObject({ code: 'auth.unauthenticated' });
  });
});

describe('brouillons invalides', () => {
  it('400 si le brouillon est mal formé, avec les erreurs par champ', async () => {
    const response = await post({
      ...bruna,
      baseAbilities: { ...bruna.baseAbilities, STR: 40 },
      skills: ['cooking'],
      levels: [{ level: 25, classId: 'srd-2024_fighter' }],
    });
    expect(response.status).toBe(400);
    const body = apiErrorSchema.parse(await response.json());
    expect(body.code).toBe('characters.invalidDraft');
    expect(body.fields?.map((f) => f.path).sort()).toEqual([
      'baseAbilities.STR',
      'levels.0.level',
      'skills.0',
    ]);
  });

  it('200 avec les problèmes de règles, chacun avec un message lisible', async () => {
    const { sheet, issues, complete } = await compute({
      ...pip,
      speciesId: 'srd-2024_kender',
      levels: [{ level: 1, classId: 'srd-2024_rogue', hpMethod: 'max', expertise: ['arcana'] }],
    });
    expect(complete).toBe(false);
    expect(sheet?.level).toBe(1);
    expect(issues).toEqual([
      {
        path: 'speciesId',
        code: 'character.unknownSpecies',
        params: { id: 'srd-2024_kender' },
        message: 'Unknown species "srd-2024_kender".',
      },
      {
        path: 'levels.0.expertise.0',
        code: 'character.expertiseWithoutProficiency',
        params: { skill: 'arcana' },
        message: 'Expertise requires proficiency in arcana.',
      },
    ]);
  });

  it('sans classe : pas de fiche, et ce qu’il manque', async () => {
    const { sheet, issues, choices } = await compute({});
    expect(sheet).toBeNull();
    expect(issues[0]).toMatchObject({ path: 'levels', code: 'character.noLevels' });
    expect(choices).toEqual({
      size: null,
      backgroundBonuses: null,
      classSkills: null,
      subclass: null,
      abilityScoreImprovementLevels: [],
      nextLevel: null,
    });
  });

  it('un brouillon valide mais incomplet n’est pas « complete »', async () => {
    const { issues, complete } = await compute({
      ...bruna,
      backgroundId: null,
      backgroundBonuses: {},
    });
    expect(issues).toEqual([]);
    expect(complete).toBe(false);
  });
});

describe('choix encore possibles', () => {
  it('taille, bonus d’historique et compétences de classe hors celles de l’historique', async () => {
    const { choices } = await compute(bruna);
    expect(choices.size).toEqual(['medium', 'small']);
    expect(choices.backgroundBonuses).toEqual({ abilities: ['STR', 'DEX', 'CON'] });
    // Soldat : athlétisme et intimidation déjà maîtrisés, retirés des 9 options du Guerrier.
    expect(choices.classSkills?.count).toBe(2);
    expect(choices.classSkills?.options).toHaveLength(7);
    expect(choices.classSkills?.options).not.toContain('athletics');
    expect(choices.nextLevel).toBe(2);
  });

  it('sous-classe à choisir au niveau 3', async () => {
    const draft = {
      ...elara,
      levels: elara.levels.map(({ subclassId: _subclassId, ...level }) => level),
    };
    expect((await compute(draft)).choices.subclass).toEqual({
      level: 3,
      options: ['srd-2024_evoker'],
    });
    expect((await compute(elara)).choices.subclass).toBeNull();
  });

  it('augmentation de caractéristique pas encore choisie', async () => {
    const draft = {
      ...thorgar,
      levels: thorgar.levels.map(({ abilityIncrease: _increase, ...level }) => level),
    };
    expect((await compute(draft)).choices.abilityScoreImprovementLevels).toEqual([4]);
    expect((await compute(thorgar)).choices.abilityScoreImprovementLevels).toEqual([]);
  });
});

describe('temps de réponse', () => {
  it('donne le temps de chargement des règles et de calcul (Server-Timing)', async () => {
    const response = await post(bruna);
    expect(response.headers.get('server-timing')).toMatch(
      /^rules;dur=\d+\.\d, engine;dur=\d+\.\d$/,
    );
  });
});

describe('sans données de règles', () => {
  it('503 rules.unavailable tant que le SRD n’est pas importé', async () => {
    await db.execute('TRUNCATE rules.import_version CASCADE');
    const response = await post(bruna);
    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({ code: 'rules.unavailable' });
  });
});
