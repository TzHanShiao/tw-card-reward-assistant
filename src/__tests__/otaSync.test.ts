import { describe, it, expect } from 'vitest';
import cardsJson from '../data/cards.json';
import { computeSha256Hex, verifyAndApplyOtaPayload } from '../services/otaSync';

describe('M5 OTA Payload Security & Anti-Hallucination Gates', () => {
  it('accepts valid OTA payload with matching SHA-256 hash', async () => {
    const raw = JSON.stringify(cardsJson);
    const hash = await computeSha256Hex(raw);
    const res = await verifyAndApplyOtaPayload(raw, hash);
    expect(res.ok, res.errors.join('; ')).toBe(true);
    expect(res.ruleset?.cards).toHaveLength(27);
  });

  it('rejects tampered OTA payload when SHA-256 does not match', async () => {
    const raw = JSON.stringify(cardsJson);
    const res = await verifyAndApplyOtaPayload(raw, '0'.repeat(64));
    expect(res.ok).toBe(false);
    expect(res.errors[0]).toContain('SHA-256');
  });

  it('rejects corrupted JSON, unsupported schemaVersion, or silently dropped cards', async () => {
    const badJson = await verifyAndApplyOtaPayload('{broken json');
    expect(badJson.ok).toBe(false);

    const wrongVersion = await verifyAndApplyOtaPayload(
      JSON.stringify({ ...cardsJson, schemaVersion: 99 }),
    );
    expect(wrongVersion.ok).toBe(false);

    const droppedCard = await verifyAndApplyOtaPayload(
      JSON.stringify({ ...cardsJson, cards: cardsJson.cards.slice(0, 7) }),
    );
    expect(droppedCard.ok).toBe(false);
  });
});
