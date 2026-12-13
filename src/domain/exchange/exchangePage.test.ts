import { describe, expect, it } from 'vitest';
import { collectNewestFirst, compareNewestFirst, isAfterCursor, pageNewestFirst } from './exchangePage';

interface Item {
  id: string;
  startedAt: number;
  ok?: boolean;
}

const all = (): Item[] => [
  { id: 'a', startedAt: 100, ok: true },
  { id: 'b', startedAt: 200 },
  { id: 'c', startedAt: 200, ok: true },
  { id: 'd', startedAt: 300, ok: true },
  { id: 'e', startedAt: 400 },
];
const ids = (items: Item[]) => items.map((i) => i.id);
const any = () => true;

describe('compareNewestFirst / isAfterCursor', () => {
  it('orders by startedAt descending, then id descending', () => {
    expect(
      all()
        .sort(compareNewestFirst)
        .map((i) => i.id),
    ).toEqual(['e', 'd', 'c', 'b', 'a']);
    expect(compareNewestFirst({ id: 'x', startedAt: 1 }, { id: 'x', startedAt: 1 })).toBe(0);
  });

  it('treats an empty cursor id as "strictly before that time"', () => {
    expect(isAfterCursor({ id: 'c', startedAt: 200 }, { startedAt: 200, id: '' })).toBe(false);
    expect(isAfterCursor({ id: 'a', startedAt: 100 }, { startedAt: 200, id: '' })).toBe(true);
    expect(isAfterCursor({ id: 'b', startedAt: 200 }, { startedAt: 200, id: 'c' })).toBe(true);
  });
});

describe('pageNewestFirst', () => {
  it('pages through everything with the returned cursor', () => {
    const first = pageNewestFirst(all(), { matches: any, limit: 2, scanLimit: 100 });
    expect(ids(first.items)).toEqual(['e', 'd']);
    expect(first).toMatchObject({ hasMore: true, next: { startedAt: 300, id: 'd' } });
    const second = pageNewestFirst(all(), { matches: any, limit: 2, scanLimit: 100, before: first.next });
    expect(ids(second.items)).toEqual(['c', 'b']);
    const third = pageNewestFirst(all(), { matches: any, limit: 2, scanLimit: 100, before: second.next });
    expect(ids(third.items)).toEqual(['a']);
    expect(third).toEqual({ items: third.items, hasMore: false });
  });

  it('has no next cursor when the page ends exactly on the last item', () => {
    const page = pageNewestFirst(all(), { matches: any, limit: 5, scanLimit: 100 });
    expect(page.hasMore).toBe(false);
    expect(page.next).toBeUndefined();
  });

  it('filters, and resumes after the last item examined rather than the last one matched', () => {
    const page = pageNewestFirst(all(), { matches: (i) => i.ok === true, limit: 10, scanLimit: 3 });
    expect(ids(page.items)).toEqual(['d', 'c']);
    expect(page.next).toEqual({ startedAt: 200, id: 'c' });
    const rest = pageNewestFirst(all(), { matches: (i) => i.ok === true, limit: 10, scanLimit: 3, before: page.next });
    expect(ids(rest.items)).toEqual(['a']);
  });

  it('has nothing more when the page fills and the next item is already older than `since`', () => {
    const page = pageNewestFirst(all(), { matches: any, limit: 1, scanLimit: 100, since: 400 });
    expect(page).toEqual({ items: [{ id: 'e', startedAt: 400 }], hasMore: false });
    expect(pageNewestFirst(all(), { matches: any, limit: 1, scanLimit: 100, since: 300 }).hasMore).toBe(true);
  });

  it('stops at the first item older than `since`', () => {
    const page = pageNewestFirst(all(), { matches: any, limit: 10, scanLimit: 100, since: 200 });
    expect(ids(page.items)).toEqual(['e', 'd', 'c', 'b']);
    expect(page.hasMore).toBe(false);
  });
});

describe('collectNewestFirst', () => {
  it('asks for more batches until the page fills, passing the last cursor seen', () => {
    const sorted = all().sort(compareNewestFirst);
    const asked: Array<string | undefined> = [];
    const page = collectNewestFirst<Item>(
      (after) => {
        asked.push(after?.id);
        const rest = sorted.filter((i) => after === undefined || isAfterCursor(i, after));
        return { items: rest.slice(0, 2), more: rest.length > 2 };
      },
      { matches: (i) => i.ok === true, limit: 3, scanLimit: 100 },
    );
    expect(ids(page.items)).toEqual(['d', 'c', 'a']);
    expect(asked).toEqual([undefined, 'd', 'b']);
    expect(page.hasMore).toBe(false);
  });

  it('reports more when the batch source says so even though this batch is used up', () => {
    const page = collectNewestFirst<Item>(() => ({ items: [{ id: 'x', startedAt: 1 }], more: true }), {
      matches: any,
      limit: 1,
      scanLimit: 10,
    });
    expect(page).toEqual({ items: [{ id: 'x', startedAt: 1 }], hasMore: true, next: { startedAt: 1, id: 'x' } });
  });

  it('stops on an empty batch even if the source claims more', () => {
    const page = collectNewestFirst<Item>(() => ({ items: [], more: true }), { matches: any, limit: 1, scanLimit: 10 });
    expect(page).toEqual({ items: [], hasMore: false });
  });
});
