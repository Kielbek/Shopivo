import { Category } from '@shopivo/shared-models';
import { describe, expect, it } from 'vitest';
import { moveAmongSiblings } from './category-tree';

const cat = (id: string, position: number, parentId: string | null = null) => ({ id, name: id, position, parentId }) as unknown as Category;

describe('category order', () => {
  const all = [cat('a', 0), cat('b', 1), cat('c', 2), cat('a1', 0, 'a'), cat('a2', 1, 'a')];

  it('swaps a category with its neighbour on the same level only', () => {
    expect(moveAmongSiblings(all, 'b', -1)).toEqual({ parentId: null, ids: ['b', 'a', 'c'] });
    expect(moveAmongSiblings(all, 'a1', 1)).toEqual({ parentId: 'a', ids: ['a2', 'a1'] });
  });

  it('does nothing at the edge of a level', () => {
    expect(moveAmongSiblings(all, 'a', -1)).toBeNull();
    expect(moveAmongSiblings(all, 'a2', 1)).toBeNull();
  });
});
