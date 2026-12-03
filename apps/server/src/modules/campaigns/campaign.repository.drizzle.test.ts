import { v7 } from 'uuid';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createTestDb, resetDb } from '../../test/db.ts';
import { DrizzleUserRepository } from '../users/user.repository.drizzle.ts';
import { DrizzleCampaignRepository } from './campaign.repository.drizzle.ts';
import { AlreadyMemberError, GameMasterTakenError } from './campaigns.errors.ts';
import type { Campaign, CampaignMember } from './campaigns.types.ts';

const { db, close } = createTestDb();
const users = new DrizzleUserRepository(db);
const repository = new DrizzleCampaignRepository(db);

const NOW = new Date('2026-12-02T10:00:00Z');
let gmId: string;
let playerId: string;

async function newUser(email: string) {
  const id = v7();
  await users.insert(
    {
      id,
      role: 'user',
      email,
      displayName: email.split('@')[0]!,
      locale: 'en',
      preferences: {},
      createdAt: NOW,
      updatedAt: NOW,
    },
    'hash',
  );
  return id;
}

function newCampaign(overrides: Partial<Campaign> = {}): Campaign {
  return {
    id: v7(),
    name: 'The Lost Mine',
    description: null,
    inviteExpiresAt: null,
    version: 0,
    nextLogSeq: 0,
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  };
}

function member(
  campaignId: string,
  userId: string,
  role: CampaignMember['role'],
  joinedAt = NOW,
): CampaignMember {
  return { campaignId, userId, role, joinedAt };
}

beforeEach(async () => {
  await resetDb(db);
  gmId = await newUser('gm@example.com');
  playerId = await newUser('player@example.com');
});

afterAll(close);

describe('DrizzleCampaignRepository', () => {
  it('crée la campagne avec son MJ et la relit sans empreinte de code', async () => {
    const created = newCampaign({ description: 'A classic start' });
    await repository.insertWithGameMaster(created, gmId);

    const found = await repository.findById(created.id);
    expect(found).toEqual(created);
    expect(found).not.toHaveProperty('inviteCodeHash');
    expect(await repository.findMember(created.id, gmId)).toEqual(member(created.id, gmId, 'gm'));
  });

  it("n'enregistre pas la campagne si son MJ ne peut pas être ajouté", async () => {
    const created = newCampaign();
    await expect(repository.insertWithGameMaster(created, v7())).rejects.toThrow();

    expect(await repository.findById(created.id)).toBeNull();
  });

  it('renvoie null pour une campagne ou un membre inconnu', async () => {
    expect(await repository.findById(v7())).toBeNull();
    expect(await repository.findMember(v7(), gmId)).toBeNull();
  });

  it("liste les campagnes d'un utilisateur avec son rôle, la plus récente d'abord", async () => {
    const older = newCampaign({ name: 'Older' });
    const newer = newCampaign({ name: 'Newer', createdAt: new Date('2026-12-02T11:00:00Z') });
    await repository.insertWithGameMaster(older, gmId);
    await repository.insertWithGameMaster(newer, playerId);
    await repository.addMember(member(newer.id, gmId, 'player', new Date('2026-12-02T12:00:00Z')));

    const list = await repository.listForUser(gmId);
    expect(list.map((entry) => [entry.campaign.name, entry.role])).toEqual([
      ['Newer', 'player'],
      ['Older', 'gm'],
    ]);
    expect(await repository.listForUser(v7())).toEqual([]);
  });

  it("liste les membres d'une campagne dans l'ordre d'arrivée", async () => {
    const created = newCampaign();
    await repository.insertWithGameMaster(created, gmId);
    await repository.addMember(
      member(created.id, playerId, 'player', new Date('2026-12-02T11:00:00Z')),
    );

    const members = await repository.listMembers(created.id);
    expect(members.map((entry) => [entry.userId, entry.role])).toEqual([
      [gmId, 'gm'],
      [playerId, 'player'],
    ]);
  });

  it('refuse un membre déjà présent et un second MJ', async () => {
    const created = newCampaign();
    await repository.insertWithGameMaster(created, gmId);
    await repository.addMember(member(created.id, playerId, 'player'));

    await expect(repository.addMember(member(created.id, playerId, 'player'))).rejects.toThrow(
      AlreadyMemberError,
    );

    const otherId = await newUser('other@example.com');
    await expect(repository.addMember(member(created.id, otherId, 'gm'))).rejects.toThrow(
      GameMasterTakenError,
    );
  });

  it("retrouve la campagne par l'empreinte de son code, puis plus après la fermeture", async () => {
    const created = newCampaign();
    await repository.insertWithGameMaster(created, gmId);
    const expiresAt = new Date('2026-12-09T10:00:00Z');

    await repository.setInvite(created.id, 'code-hash', expiresAt);
    const found = await repository.findByInviteCodeHash('code-hash');
    expect(found).toMatchObject({ id: created.id, inviteExpiresAt: expiresAt });
    expect(found).not.toHaveProperty('inviteCodeHash');
    expect(found!.updatedAt.getTime()).toBeGreaterThan(created.updatedAt.getTime());

    await repository.setInvite(created.id, null, null);
    expect(await repository.findByInviteCodeHash('code-hash')).toBeNull();
    expect((await repository.findById(created.id))?.inviteExpiresAt).toBeNull();
  });

  it('modifie le nom et la description', async () => {
    const created = newCampaign();
    await repository.insertWithGameMaster(created, gmId);

    const updated = await repository.update(created.id, {
      name: 'Renamed',
      description: 'Now with dragons',
    });
    expect(updated).toMatchObject({ name: 'Renamed', description: 'Now with dragons' });
    expect(await repository.update(v7(), { name: 'Nobody' })).toBeNull();
  });
});
