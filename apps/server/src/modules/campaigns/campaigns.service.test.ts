import { beforeEach, describe, expect, it } from 'vitest';
import type { UserRepository } from '../users/user.repository.ts';
import { UsersService } from '../users/users.service.ts';
import type { User } from '../users/users.types.ts';
import { hashSessionToken } from '../auth/auth.crypto.ts';
import type { CampaignRepository } from './campaign.repository.ts';
import {
  AlreadyMemberError,
  CampaignNotFoundError,
  GameMasterTakenError,
  InvalidInviteCodeError,
  NotGameMasterError,
} from './campaigns.errors.ts';
import { CampaignAccess } from './campaigns.access.ts';
import { INVITE_TTL_MS, normalizeInviteCode } from './campaigns.invite.ts';
import { CampaignsService } from './campaigns.service.ts';
import type { Campaign, CampaignChanges, CampaignMember } from './campaigns.types.ts';

class InMemoryUserRepository implements UserRepository {
  readonly users = new Map<string, User>();

  async insert(user: User) {
    this.users.set(user.id, user);
  }

  async findById(id: string) {
    return this.users.get(id) ?? null;
  }

  async findCredentialsByEmail() {
    return null;
  }
}

type StoredCampaign = Campaign & { inviteCodeHash: string | null };

class InMemoryCampaignRepository implements CampaignRepository {
  readonly campaigns = new Map<string, StoredCampaign>();
  readonly members: CampaignMember[] = [];

  private toCampaign({ inviteCodeHash: _inviteCodeHash, ...campaign }: StoredCampaign): Campaign {
    return { ...campaign };
  }

  async insertWithGameMaster(campaign: Campaign, gameMasterId: string) {
    this.campaigns.set(campaign.id, { ...campaign, inviteCodeHash: null });
    this.members.push({
      campaignId: campaign.id,
      userId: gameMasterId,
      role: 'gm',
      joinedAt: campaign.createdAt,
    });
  }

  async findById(id: string) {
    const stored = this.campaigns.get(id);
    return stored ? this.toCampaign(stored) : null;
  }

  async findByInviteCodeHash(inviteCodeHash: string) {
    const stored = [...this.campaigns.values()].find((c) => c.inviteCodeHash === inviteCodeHash);
    return stored ? this.toCampaign(stored) : null;
  }

  async listForUser(userId: string) {
    return this.members
      .filter((m) => m.userId === userId)
      .map((m) => ({ campaign: this.toCampaign(this.campaigns.get(m.campaignId)!), role: m.role }));
  }

  async findMember(campaignId: string, userId: string) {
    return this.members.find((m) => m.campaignId === campaignId && m.userId === userId) ?? null;
  }

  async listMembers(campaignId: string) {
    return this.members.filter((m) => m.campaignId === campaignId);
  }

  async addMember(member: CampaignMember) {
    if (await this.findMember(member.campaignId, member.userId)) {
      throw new AlreadyMemberError();
    }
    if (
      member.role === 'gm' &&
      this.members.some((m) => m.campaignId === member.campaignId && m.role === 'gm')
    ) {
      throw new GameMasterTakenError();
    }
    this.members.push(member);
  }

  async setInvite(campaignId: string, inviteCodeHash: string | null, inviteExpiresAt: Date | null) {
    const stored = this.campaigns.get(campaignId);
    if (stored) {
      stored.inviteCodeHash = inviteCodeHash;
      stored.inviteExpiresAt = inviteExpiresAt;
    }
  }

  async update(campaignId: string, changes: CampaignChanges) {
    const stored = this.campaigns.get(campaignId);
    if (!stored) return null;
    Object.assign(stored, changes);
    return this.toCampaign(stored);
  }
}

const START = new Date('2026-12-02T10:00:00Z');

let now: Date;
let users: InMemoryUserRepository;
let campaigns: InMemoryCampaignRepository;
let access: CampaignAccess;
let service: CampaignsService;

async function newUser(id: string, displayName: string) {
  await users.insert({
    id,
    role: 'user',
    email: `${id}@example.com`,
    displayName,
    locale: 'en',
    preferences: {},
    createdAt: START,
    updatedAt: START,
  });
  return id;
}

beforeEach(async () => {
  now = START;
  users = new InMemoryUserRepository();
  campaigns = new InMemoryCampaignRepository();
  access = new CampaignAccess(campaigns);
  service = new CampaignsService(campaigns, access, new UsersService(users), () => now);
  await newUser('gm', 'Gina');
  await newUser('player', 'Pablo');
  await newUser('stranger', 'Sam');
});

async function campaignWithPlayer() {
  const campaign = await service.create('gm', { name: 'The Lost Mine' });
  const { code } = await service.createInvitation(campaign.id, 'gm');
  await service.join(code, 'player');
  return campaign;
}

describe('CampaignsService.create', () => {
  it('crée la campagne et en fait le créateur MJ', async () => {
    const campaign = await service.create('gm', { name: 'The Lost Mine' });

    expect(campaign).toMatchObject({
      name: 'The Lost Mine',
      description: null,
      version: 0,
      nextLogSeq: 0,
      inviteExpiresAt: null,
      createdAt: START,
      updatedAt: START,
    });
    expect(await service.getForMember(campaign.id, 'gm')).toEqual({ campaign, role: 'gm' });
  });

  it('liste les campagnes de chacun avec son rôle', async () => {
    const campaign = await campaignWithPlayer();

    expect(await service.listForUser('gm')).toEqual([
      { campaign: expect.objectContaining({ id: campaign.id }), role: 'gm' },
    ]);
    expect(await service.listForUser('player')).toEqual([
      { campaign: expect.objectContaining({ id: campaign.id }), role: 'player' },
    ]);
    expect(await service.listForUser('stranger')).toEqual([]);
  });
});

describe("CampaignsService : contrôle d'accès", () => {
  it('cache la campagne à un non-membre comme si elle n’existait pas', async () => {
    const campaign = await campaignWithPlayer();

    await expect(service.getForMember(campaign.id, 'stranger')).rejects.toThrow(
      CampaignNotFoundError,
    );
    await expect(service.listMembers(campaign.id, 'stranger')).rejects.toThrow(
      CampaignNotFoundError,
    );
    await expect(service.update(campaign.id, 'stranger', { name: 'Hacked' })).rejects.toThrow(
      CampaignNotFoundError,
    );
    await expect(service.getForMember('unknown', 'gm')).rejects.toThrow(CampaignNotFoundError);
  });

  it('refuse à un joueur les actions réservées au MJ', async () => {
    const campaign = await campaignWithPlayer();

    await expect(service.update(campaign.id, 'player', { name: 'Mine now' })).rejects.toThrow(
      NotGameMasterError,
    );
    await expect(service.createInvitation(campaign.id, 'player')).rejects.toThrow(
      NotGameMasterError,
    );
    await expect(service.closeInvitations(campaign.id, 'player')).rejects.toThrow(
      NotGameMasterError,
    );
    expect((await service.getForMember(campaign.id, 'gm')).campaign.name).toBe('The Lost Mine');
  });

  it('CampaignAccess vérifie le rôle de MJ pour les autres modules', async () => {
    const campaign = await campaignWithPlayer();

    expect((await access.requireGameMaster(campaign.id, 'gm')).id).toBe(campaign.id);
    await expect(access.requireGameMaster(campaign.id, 'player')).rejects.toThrow(
      NotGameMasterError,
    );
    await expect(access.requireGameMaster(campaign.id, 'stranger')).rejects.toThrow(
      CampaignNotFoundError,
    );
  });

  it('laisse un joueur lire la campagne et ses membres avec leur nom', async () => {
    const campaign = await campaignWithPlayer();

    expect((await service.getForMember(campaign.id, 'player')).role).toBe('player');
    const members = await service.listMembers(campaign.id, 'player');
    expect(members.map((m) => [m.displayName, m.role])).toEqual([
      ['Gina', 'gm'],
      ['Pablo', 'player'],
    ]);
  });

  it('laisse le MJ modifier le nom et la description', async () => {
    const campaign = await service.create('gm', { name: 'Draft' });

    const updated = await service.update(campaign.id, 'gm', {
      name: 'The Lost Mine',
      description: 'Now with dragons',
    });
    expect(updated).toMatchObject({ name: 'The Lost Mine', description: 'Now with dragons' });
  });
});

describe('CampaignsService : invitations', () => {
  it('génère un code valable 7 jours, stocké uniquement sous forme d’empreinte', async () => {
    const campaign = await service.create('gm', { name: 'The Lost Mine' });

    const invitation = await service.createInvitation(campaign.id, 'gm');

    expect(invitation.code).toMatch(/^[A-Z2-9]{4}-[A-Z2-9]{4}$/);
    expect(invitation.expiresAt).toEqual(new Date(START.getTime() + INVITE_TTL_MS));
    const stored = campaigns.campaigns.get(campaign.id)!;
    expect(stored.inviteCodeHash).toBe(hashSessionToken(normalizeInviteCode(invitation.code)));
    expect(JSON.stringify(stored)).not.toContain(invitation.code);
  });

  it('fait rejoindre un joueur avec le code tapé sans tiret ni majuscules', async () => {
    const campaign = await service.create('gm', { name: 'The Lost Mine' });
    const { code } = await service.createInvitation(campaign.id, 'gm');

    const joined = await service.join(code.replace('-', ' ').toLowerCase(), 'player');

    expect(joined.id).toBe(campaign.id);
    expect(await campaigns.findMember(campaign.id, 'player')).toEqual({
      campaignId: campaign.id,
      userId: 'player',
      role: 'player',
      joinedAt: START,
    });
  });

  it('accepte de rejoindre deux fois, et laisse le MJ MJ s’il utilise son propre code', async () => {
    const campaign = await service.create('gm', { name: 'The Lost Mine' });
    const { code } = await service.createInvitation(campaign.id, 'gm');

    await service.join(code, 'player');
    await expect(service.join(code, 'player')).resolves.toMatchObject({ id: campaign.id });
    await expect(service.join(code, 'gm')).resolves.toMatchObject({ id: campaign.id });

    expect(campaigns.members.filter((m) => m.campaignId === campaign.id)).toHaveLength(2);
    expect((await service.getForMember(campaign.id, 'gm')).role).toBe('gm');
  });

  it('refuse un code inconnu', async () => {
    await expect(service.join('ABCD-EFGH', 'player')).rejects.toThrow(InvalidInviteCodeError);
  });

  it('refuse un code expiré', async () => {
    const campaign = await service.create('gm', { name: 'The Lost Mine' });
    const { code } = await service.createInvitation(campaign.id, 'gm');

    now = new Date(START.getTime() + INVITE_TTL_MS);

    await expect(service.join(code, 'player')).rejects.toThrow(InvalidInviteCodeError);
    expect(await campaigns.findMember(campaign.id, 'player')).toBeNull();
  });

  it('refuse un code fermé par le MJ', async () => {
    const campaign = await service.create('gm', { name: 'The Lost Mine' });
    const { code } = await service.createInvitation(campaign.id, 'gm');

    await service.closeInvitations(campaign.id, 'gm');

    await expect(service.join(code, 'player')).rejects.toThrow(InvalidInviteCodeError);
  });

  it("invalide l'ancien code quand le MJ en génère un nouveau", async () => {
    const campaign = await service.create('gm', { name: 'The Lost Mine' });
    const first = await service.createInvitation(campaign.id, 'gm');
    const second = await service.createInvitation(campaign.id, 'gm');

    await expect(service.join(first.code, 'player')).rejects.toThrow(InvalidInviteCodeError);
    await expect(service.join(second.code, 'player')).resolves.toMatchObject({ id: campaign.id });
  });
});
