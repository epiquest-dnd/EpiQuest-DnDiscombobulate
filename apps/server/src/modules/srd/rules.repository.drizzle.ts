import { desc, eq } from 'drizzle-orm';
import type { Db } from '../../db/client.ts';
import {
  background,
  feat,
  import_version,
  item,
  rule_class,
  species,
  subclass,
} from '../../db/schema/index.ts';
import type { RulesRepository } from './rules.repository.ts';
import type { RulesRows } from './srd.rules.ts';

// Implémentation Drizzle de RulesRepository.

export class DrizzleRulesRepository implements RulesRepository {
  private readonly db: Db;

  constructor(db: Db) {
    this.db = db;
  }

  async latestImportId() {
    const [row] = await this.db
      .select({ id: import_version.id })
      .from(import_version)
      .where(eq(import_version.status, 'succeeded'))
      .orderBy(desc(import_version.finishedAt))
      .limit(1);
    return row?.id ?? null;
  }

  async loadRows(): Promise<RulesRows> {
    const [classes, subclasses, speciesRows, backgrounds, feats, items] = await Promise.all([
      this.db
        .select({
          id: rule_class.id,
          hitDie: rule_class.hitDie,
          spellcastingAbility: rule_class.spellcastingAbility,
          data: rule_class.data,
        })
        .from(rule_class),
      this.db
        .select({ id: subclass.id, classId: subclass.classId, level: subclass.level })
        .from(subclass),
      this.db
        .select({ id: species.id, speedFt: species.speedFt, data: species.data })
        .from(species),
      this.db
        .select({ id: background.id, featId: background.featId, data: background.data })
        .from(background),
      this.db.select({ id: feat.id, data: feat.data }).from(feat),
      this.db.select({ id: item.id, weightLb: item.weightLb, data: item.data }).from(item),
    ]);
    return { classes, subclasses, species: speciesRows, backgrounds, feats, items };
  }
}
