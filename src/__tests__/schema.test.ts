import { describe, it, expect } from 'vitest';
import Ajv2020 from 'ajv/dist/2020';
import cardsJson from '../data/cards.json';
import cardsSchema from '../data/cards.schema.json';
import sourcesJson from '../data/sources.json';
import merchantsJson from '../data/merchants.json';
import { REQUIRED_CARD_IDS, validateCardRuleset } from '../data/validator';

describe('M1 Data Contract & Schema Validation', () => {
  it('validates cards.json against Zod schema and domain invariants', () => {
    const result = validateCardRuleset(cardsJson);
    expect(result.ok, result.errors.join('; ')).toBe(true);
    expect(result.data?.cards).toHaveLength(22);
  });

  it('validates cards.json against JSON Schema 2020-12 via Ajv', () => {
    const ajv = new Ajv2020({ allErrors: true });
    const validate = ajv.compile(cardsSchema);
    const valid = validate(cardsJson);
    expect(valid, JSON.stringify(validate.errors)).toBe(true);
  });

  it('contains all 30 official sources covering all 22 cards', () => {
    expect(sourcesJson).toHaveLength(30);
    const coveredCards = new Set(sourcesJson.flatMap((s) => s.cardIds));
    for (const id of REQUIRED_CARD_IDS) {
      expect(coveredCards.has(id)).toBe(true);
    }
    for (const card of cardsJson.cards) {
      expect(coveredCards.has(card.id)).toBe(true);
    }
  });

  it('contains merchant dictionary entries with unique IDs', () => {
    expect(merchantsJson.length).toBeGreaterThanOrEqual(25);
    const ids = new Set(merchantsJson.map((m) => m.id));
    expect(ids.size).toBe(merchantsJson.length);
  });

  it('rejects ruleset with missing card or unsupported schemaVersion', () => {
    const missingCard = { ...cardsJson, cards: cardsJson.cards.slice(0, 7) };
    expect(validateCardRuleset(missingCard).ok).toBe(false);

    const wrongVersion = { ...cardsJson, schemaVersion: 2 };
    expect(validateCardRuleset(wrongVersion).ok).toBe(false);
  });
});
