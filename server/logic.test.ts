import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validateStoreCatalog,
  calculateOrderTotals,
  validateOrderInput,
  validateNewsInput,
  validateGameModeInput,
  validatePlayerUsernameForType,
  canRemoveOrDeactivateAdmin,
} from './logic';
import { isValidServerAddress } from './minecraft';
import { hashPassword, verifyPassword } from './auth';
import type { StoreItem, StoredAdmin } from './types';

const sampleItem: StoreItem = {
  id: 'ck-rank',
  name: 'Supporter Rank',
  server: 'CLUBKHMER',
  category: 'Ranks',
  priceUsd: 5.5,
  currency: 'USD',
  description: 'Custom rank package.',
  perks: ['Prefix'],
  inStock: true,
  featured: true,
  deliveryNote: 'Delivered after verification.',
};

test('validateStoreCatalog returns comingSoon when empty or incomplete', () => {
  assert.equal(validateStoreCatalog(null).comingSoon, true);
  assert.equal(validateStoreCatalog('').comingSoon, true);
  assert.equal(validateStoreCatalog('[]').comingSoon, true);
  assert.equal(validateStoreCatalog(JSON.stringify([{ id: 'x', name: 'Bad' }])).comingSoon, true);
});

test('validateStoreCatalog accepts complete CLUBKHMER store items', () => {
  const valid = validateStoreCatalog(JSON.stringify([sampleItem]));
  assert.equal(valid.comingSoon, false);
  assert.equal(valid.items.length, 1);
});

test('validatePlayerUsernameForType validates cracked, premium, and bedrock names', () => {
  assert.equal(validatePlayerUsernameForType('SovannKH', 'cracked').ok, true);
  assert.equal(validatePlayerUsernameForType('Not Valid!', 'cracked').ok, false);
  assert.equal(validatePlayerUsernameForType('Dream', 'premium').ok, true);
  assert.equal(validatePlayerUsernameForType('.BedrockPlayer', 'bedrock').ok, true);
  assert.equal(validatePlayerUsernameForType('Player One', 'bedrock').ok, true);
});

test('validateOrderInput requires verified account and valid accountType', () => {
  const unverified = validateOrderInput({
    playerName: 'SovannKH',
    accountType: 'cracked',
    playerVerified: false,
    targetServer: 'CLUBKHMER',
    contactEmail: 's@example.com',
    paymentMethod: 'aba_khqr',
    paymentReference: 'ABA-123456',
    items: [{ itemId: 'ck-rank', quantity: 1 }],
  });
  assert.equal(unverified.ok, false);

  const valid = validateOrderInput({
    playerName: 'SovannKH',
    accountType: 'cracked',
    playerVerified: true,
    targetServer: 'CLUBKHMER',
    contactEmail: 's@example.com',
    paymentMethod: 'aba_khqr',
    paymentReference: 'ABA-123456',
    items: [{ itemId: 'ck-rank', quantity: 1 }],
  });
  assert.equal(valid.ok, true);

  const acleda = validateOrderInput({
    playerName: 'SovannKH',
    accountType: 'cracked',
    playerVerified: true,
    targetServer: 'CLUBKHMER',
    contactEmail: 's@example.com',
    paymentMethod: 'acleda',
    paymentReference: 'ACL-998877',
    items: [{ itemId: 'ck-rank', quantity: 1 }],
  });
  assert.equal(acleda.ok, true);
  if (acleda.ok) {
    assert.equal(acleda.data.sourceBank, 'ACLEDA Bank');
  }

  const wing = validateOrderInput({
    playerName: 'SovannKH',
    accountType: 'cracked',
    playerVerified: true,
    targetServer: 'CLUBKHMER',
    contactEmail: 's@example.com',
    paymentMethod: 'wing',
    paymentReference: 'WNG-445566',
    items: [{ itemId: 'ck-rank', quantity: 1 }],
  });
  assert.equal(wing.ok, true);
  if (wing.ok) {
    assert.equal(wing.data.sourceBank, 'Wing Bank');
  }

  const otherMissingBank = validateOrderInput({
    playerName: 'SovannKH',
    accountType: 'cracked',
    playerVerified: true,
    targetServer: 'CLUBKHMER',
    contactEmail: 's@example.com',
    paymentMethod: 'other_bank',
    sourceBank: ' ',
    paymentReference: 'OTH-112233',
    items: [{ itemId: 'ck-rank', quantity: 1 }],
  });
  assert.equal(otherMissingBank.ok, false);

  const otherValid = validateOrderInput({
    playerName: 'SovannKH',
    accountType: 'cracked',
    playerVerified: true,
    targetServer: 'CLUBKHMER',
    contactEmail: 's@example.com',
    paymentMethod: 'other_bank',
    sourceBank: 'Canadia Bank',
    paymentReference: 'OTH-112233',
    items: [{ itemId: 'ck-rank', quantity: 1 }],
  });
  assert.equal(otherValid.ok, true);
  if (otherValid.ok) {
    assert.equal(otherValid.data.sourceBank, 'Canadia Bank');
  }
});

test('validateGameModeInput validates custom admin game modes', () => {
  assert.equal(
    validateGameModeInput({
      name: 'Survival SMP',
      category: 'Survival',
      version: '1.21.4',
      maxPlayers: 150,
      description: 'Custom economy survival world.',
    }).ok,
    true
  );
  assert.equal(validateGameModeInput({ name: 'A', maxPlayers: 0 }).ok, false);
});

test('isValidServerAddress blocks localhost/private SSRF addresses and allows domains', () => {
  assert.equal(isValidServerAddress('play.clubkhmer.net'), true);
  assert.equal(isValidServerAddress('127.0.0.1'), false);
  assert.equal(isValidServerAddress('localhost'), false);
  assert.equal(isValidServerAddress('192.168.1.1'), false);
  assert.equal(isValidServerAddress('169.254.169.254'), false);
});

test('calculateOrderTotals computes authoritative USD and KHR totals', () => {
  const out = calculateOrderTotals([sampleItem], [{ itemId: 'ck-rank', quantity: 2 }], 4100);
  assert.equal(out.ok, true);
  if (out.ok) {
    assert.equal(out.totalUsd, 11);
    assert.equal(out.totalKhr, 45100);
  }
});

test('validateNewsInput accepts valid CLUBKHMER article', () => {
  const good = validateNewsInput({
    title: 'Welcome to CLUBKHMER',
    server: 'CLUBKHMER',
    category: 'Update',
    summary: 'Fresh server launch announcement for players.',
    content: 'Connect now via play.clubkhmer.net on Java or Bedrock.',
  });
  assert.equal(good.ok, true);
});

test('scrypt password hashing and admin guard checks work properly', () => {
  const { hash, salt } = hashPassword('StrongPass#2026');
  assert.equal(verifyPassword('StrongPass#2026', hash, salt), true);
  assert.equal(verifyPassword('WrongPass', hash, salt), false);

  const admins: StoredAdmin[] = [
    {
      id: 'a1',
      username: 'owner1',
      displayName: 'Owner',
      role: 'owner',
      active: true,
      passwordHash: hash,
      passwordSalt: salt,
      createdAt: '',
      lastLoginAt: null,
    },
  ];
  assert.equal(canRemoveOrDeactivateAdmin(admins, 'a1', 'a1').ok, false);
});
