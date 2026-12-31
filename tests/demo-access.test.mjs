import test from 'node:test';
import assert from 'node:assert/strict';
import { isDemoEnabled, acceptsDemoCredentials } from '../src/app/demoAccess.ts';

test('live/default release never accepts sample credentials', () => {
  for (const flag of [undefined,'','false','TRUE','0']) {
    assert.equal(isDemoEnabled(flag),false);
    assert.equal(acceptsDemoCredentials(isDemoEnabled(flag),'admin@smartschool.demo','SmartSchool@2026'),false);
  }
});
test('explicit demo accepts only the sandbox identity', () => {
  assert.equal(acceptsDemoCredentials(isDemoEnabled('true'),' ADMIN@SMARTSCHOOL.DEMO ','SmartSchool@2026'),true);
  assert.equal(acceptsDemoCredentials(true,'admin@school.example','SmartSchool@2026'),false);
  assert.equal(acceptsDemoCredentials(true,'admin@smartschool.demo','wrong'),false);
});
