import type { CartEntry, ServerScope, StoreItem } from '../types';

export function formatUsd(amount: number): string {
  return `$${amount.toFixed(2)}`;
}

export function formatKhr(amountUsd: number, rate = 4100): string {
  const khr = Math.round(amountUsd * rate);
  return `${khr.toLocaleString('en-US')} KHR`;
}

export function formatSessionDuration(minutes: number): string {
  if (minutes < 60) return `${minutes}m`;
  const hrs = Math.floor(minutes / 60);
  const rem = minutes % 60;
  return rem === 0 ? `${hrs}h` : `${hrs}h ${rem}m`;
}

export function formatArticleDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function computeCartSummary(entries: CartEntry[], khrRate = 4100): {
  itemCount: number;
  subtotalUsd: number;
  subtotalKhr: number;
} {
  const itemCount = entries.reduce((sum, entry) => sum + entry.quantity, 0);
  const subtotalUsd = Number(
    entries.reduce((sum, entry) => sum + entry.item.priceUsd * entry.quantity, 0).toFixed(2)
  );
  const subtotalKhr = Math.round(subtotalUsd * khrRate);
  return { itemCount, subtotalUsd, subtotalKhr };
}

export function filterStoreItems(
  items: StoreItem[],
  serverFilter: ServerScope,
  categoryFilter: string,
  searchQuery: string
): StoreItem[] {
  const q = searchQuery.trim().toLowerCase();
  return items.filter((item) => {
    const matchesServer =
      serverFilter === 'ALL' || item.server === 'ALL' || item.server === serverFilter;
    const matchesCategory = categoryFilter === 'All' || item.category === categoryFilter;
    const matchesQuery =
      !q ||
      item.name.toLowerCase().includes(q) ||
      item.description.toLowerCase().includes(q) ||
      item.category.toLowerCase().includes(q);
    return matchesServer && matchesCategory && matchesQuery;
  });
}

export function updateCartQuantity(entries: CartEntry[], itemId: string, nextQty: number): CartEntry[] {
  if (nextQty <= 0) {
    return entries.filter((e) => e.item.id !== itemId);
  }
  const clamped = Math.min(25, Math.floor(nextQty));
  return entries.map((e) => (e.item.id === itemId ? { ...e, quantity: clamped } : e));
}

export function generateQrMatrix(seed: string, size = 21): boolean[][] {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }

  const grid: boolean[][] = Array.from({ length: size }, () => Array(size).fill(false));

  const placeFinder = (rowOffset: number, colOffset: number) => {
    for (let r = 0; r < 7; r += 1) {
      for (let c = 0; c < 7; c += 1) {
        const border = r === 0 || r === 6 || c === 0 || c === 6;
        const center = r >= 2 && r <= 4 && c >= 2 && c <= 4;
        grid[rowOffset + r][colOffset + c] = border || center;
      }
    }
  };

  placeFinder(0, 0);
  placeFinder(0, size - 7);
  placeFinder(size - 7, 0);

  let state = hash >>> 0;
  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      const inTopLeft = r < 8 && c < 8;
      const inTopRight = r < 8 && c >= size - 8;
      const inBottomLeft = r >= size - 8 && c < 8;
      if (inTopLeft || inTopRight || inBottomLeft) continue;
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      grid[r][c] = (state & 3) !== 0 && ((r + c + (state & 1)) % 2 === 0 || (state & 7) === 1);
    }
  }
  return grid;
}
