import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateAchievements } from '../src/achievements.mjs';

test('conquistas derivam a data de desbloqueio a partir dos eventos persistidos',()=>{
  const events=[
    {kind:'donation',pieces:4,date:'2026-02-10'},
    {kind:'redemption',date:'2026-03-01'},
    {kind:'donation',pieces:6,campaign:'aceita',date:'2026-02-11'}
  ];
  const badges=Object.fromEntries(calculateAchievements(events).map(badge=>[badge.id,badge]));
  assert.equal(badges.first.unlockedAt,'2026-02-10');
  assert.equal(badges.ten.unlockedAt,'2026-02-11');
  assert.equal(badges.fifty.progress,10);
  assert.equal(badges.fifty.unlockedAt,null);
  assert.equal(badges.campaign.unlockedAt,'2026-02-11');
  assert.equal(badges.reward.unlockedAt,'2026-03-01');
});
