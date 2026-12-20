import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeCartSummary,
  filterStoreItems,
  formatSessionDuration,
  generateQrMatrix,
  updateCartQuantity,
} from './storeLogic';
import type { StoreItem } from '../types';

const items: StoreItem[] = [
  {
    id: 'i1',
    name: 'VIP Rank',
    server: 'CLUBKHMER',
    category: 'Ranks',
    priceUsd: 5,
    currency: 'USD',
    description: 'Starter rank for Survival SMP',
    perks: ['Prefix'],
    inStock: true,
    featured: true,
    deliveryNote: 'Fast delivery',
  },
  {
    id: 'i2',
    name: 'Cosmetic Pack',
    server: 'CLUBKHMER',
    category: 'Cosmetics',
    priceUsd: 4.5,
    currency: 'USD',
    description: 'Cosmetic trails',
    perks: ['Effect'],
    inStock: true,
    featured: false,
    deliveryNote: 'Fast delivery',
  },
];

test('computeCartSummary calculates count, USD, and KHR accurately', () => {
  const summary = computeCartSummary(
    [
      { item: items[0], quantity: 2 },
      { item: items[1], quantity: 1 },
    ],
    4100
  );
  assert.equal(summary.itemCount, 3);
  assert.equal(summary.subtotalUsd, 14.5);
  assert.equal(summary.subtotalKhr, 59450);
});

test('filterStoreItems filters by server, category, and search', () => {
  assert.equal(filterStoreItems(items, 'CLUBKHMER', 'All', '').length, 2);
  assert.equal(filterStoreItems(items, 'ALL', 'Cosmetics', '').length, 1);
  assert.equal(filterStoreItems(items, 'ALL', 'All', 'survival').length, 1);
});

test('updateCartQuantity removes item at zero and clamps max', () => {
  const base = [{ item: items[0], quantity: 2 }];
  assert.equal(updateCartQuantity(base, 'i1', 0).length, 0);
  assert.equal(updateCartQuantity(base, 'i1', 99)[0].quantity, 25);
});

test('formatSessionDuration formats minutes and hours cleanly', () => {
  assert.equal(formatSessionDuration(45), '45m');
  assert.equal(formatSessionDuration(120), '2h');
  assert.equal(formatSessionDuration(135), '2h 15m');
});

test('generateQrMatrix produces deterministic square grid with finder corners', () => {
  const m1 = generateQrMatrix('CK-TEST-1001', 21);
  const m2 = generateQrMatrix('CK-TEST-1001', 21);
  assert.deepEqual(m1, m2);
  assert.equal(m1.length, 21);
  assert.equal(m1[0][0], true);
  assert.equal(m1[0][20], true);
  assert.equal(m1[20][0], true);
});
