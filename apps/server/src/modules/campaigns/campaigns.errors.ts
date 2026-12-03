export class CampaignNotFoundError extends Error {
  constructor() {
    super('Campaign not found');
    this.name = 'CampaignNotFoundError';
  }
}

export class NotGameMasterError extends Error {
  constructor() {
    super('Only the game master of this campaign can do this');
    this.name = 'NotGameMasterError';
  }
}

export class InvalidInviteCodeError extends Error {
  constructor() {
    super('Invite code unknown, closed or expired');
    this.name = 'InvalidInviteCodeError';
  }
}

export class AlreadyMemberError extends Error {
  constructor() {
    super('User is already a member of this campaign');
    this.name = 'AlreadyMemberError';
  }
}

export class GameMasterTakenError extends Error {
  constructor() {
    super('This campaign already has a game master');
    this.name = 'GameMasterTakenError';
  }
}
