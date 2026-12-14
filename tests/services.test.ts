import { describe, it, expect, vi } from 'vitest';
import { createItems, createSelection, createNavigation, SelectionService, NavigationService } from '@/index.js';
import type { SelectionSnapshot, NavigationSnapshot } from '@/index.js';

describe('callback services', () => {
  it('creates independent serializable values', () => {
    const items = createItems();
    const selection = createSelection();

    items.push('a');
    selection.selected.push('a');
    expect(createItems()).toEqual([]);
    expect(createSelection()).toEqual({ mode: 'single', selected: [] });
    expect(createNavigation()).not.toBe(createNavigation());
    expect(JSON.parse(JSON.stringify(createNavigation()))).toEqual({ activeId: null });
  });

  it('selects, deduplicates, preserves order, validates and cleans stale IDs', () => {
    const id = {};
    let snapshot: SelectionSnapshot = Object.freeze({
      items: Object.freeze(['a', 'b', 'c']),
      selection: Object.freeze({ mode: 'single', selected: Object.freeze([]) }),
    });
    const read = vi.fn(() => snapshot);
    const write = vi.fn((key: object, selection: ReturnType<typeof createSelection>) => {
      expect(key).toBe(id);
      snapshot = { ...snapshot, selection };
    });
    const service = new SelectionService({ read, write });

    service.choose(id, 'a');
    service.choose(id, 'a');
    expect(write).toHaveBeenCalledTimes(1);
    expect(() => service.set(id, ['a', 'b'])).toThrow('Single');
    expect(() => service.toggle(id, 'missing')).toThrow('Unknown');
    expect(write).toHaveBeenCalledTimes(1);
    service.setMode(id, 'multiple');
    const input = Object.freeze(['b', 'a', 'b']);

    service.set(id, input);
    expect(snapshot.selection.selected).toEqual(['b', 'a']);
    expect(input).toEqual(['b', 'a', 'b']);
    service.choose(id, 'c');
    service.toggle(id, 'a');
    service.setMode(id, 'single');
    expect(snapshot.selection.selected).toEqual(['b']);
    snapshot = { items: ['a'], selection: { mode: 'multiple', selected: ['gone', 'a', 'a'] } };
    service.setMode(id, 'multiple');
    expect(snapshot.selection.selected).toEqual(['a']);
    service.toggle(id, 'a');
    service.clear(id);
    expect(snapshot.selection.selected).toEqual([]);
    expect(read).toHaveBeenCalledTimes(12);
    snapshot = { ...snapshot, items: ['a', 'a'] };
    expect(() => service.clear(id)).toThrow('Duplicate');
  });

  it('navigates without wrapping using fresh snapshots', () => {
    let snapshot: NavigationSnapshot = { items: [], navigation: createNavigation() };
    const read = vi.fn(() => snapshot);
    const write = vi.fn((id: number, navigation: ReturnType<typeof createNavigation>) => {
      expect(id).toBe(42);
      snapshot = { ...snapshot, navigation };
    });
    const service = new NavigationService({ read, write });

    service.next(42);
    expect(write).not.toHaveBeenCalled();
    snapshot = { ...snapshot, items: Object.freeze(['a', 'b']) };
    service.previous(42);
    service.previous(42);
    service.next(42);
    service.next(42);
    expect(write).toHaveBeenCalledTimes(2);
    service.first(42);
    service.last(42);
    snapshot = { ...snapshot, navigation: { activeId: 'gone' } };
    service.next(42);
    expect(snapshot.navigation.activeId).toBe('a');
    snapshot = { ...snapshot, navigation: { activeId: 'gone' } };
    service.previous(42);
    expect(snapshot.navigation.activeId).toBe('a');
    snapshot = { ...snapshot, items: [] };
    service.last(42);
    expect(snapshot.navigation.activeId).toBeNull();
    expect(read).toHaveBeenCalledTimes(10);
    snapshot = { ...snapshot, items: ['a', 'a'] };
    expect(() => service.first(42)).toThrow('Duplicate');
  });

  it('reads exactly once per public action and avoids redundant writes', () => {
    const selectionRead = vi.fn(() => ({
      items: Object.freeze(['a']),
      selection: Object.freeze({ mode: 'single' as const, selected: Object.freeze(['a']) }),
    }));
    const selectionWrite = vi.fn();
    const selection = new SelectionService({ read: selectionRead, write: selectionWrite });
    const selectionActions = [
      () => selection.choose(1, 'a'),
      () => selection.toggle(1, 'a'),
      () => selection.set(1, ['a', 'a']),
      () => selection.clear(1),
      () => selection.setMode(1, 'single'),
    ];

    for (const action of selectionActions) {
      selectionRead.mockClear();
      selectionWrite.mockClear();
      action();
      expect(selectionRead).toHaveBeenCalledExactlyOnceWith(1);
      expect(selectionWrite.mock.calls.length).toBeLessThanOrEqual(1);
    }

    const navigationRead = vi.fn(() => ({ items: ['a'], navigation: { activeId: 'a' } }));
    const navigationWrite = vi.fn();
    const navigation = new NavigationService({ read: navigationRead, write: navigationWrite });

    for (const action of ['first', 'last', 'next', 'previous'] as const) {
      navigationRead.mockClear();
      navigation[action](1);
      expect(navigationRead).toHaveBeenCalledExactlyOnceWith(1);
      expect(navigationWrite).not.toHaveBeenCalled();
    }
  });

  it('propagates callback errors synchronously without retries', () => {
    const error = new Error('adapter');
    const read = vi.fn((): never => {
      throw error;
    });
    const write = vi.fn(() => {
      throw error;
    });

    expect(() => new SelectionService({ read, write }).clear('id')).toThrow(error);
    expect(() => new NavigationService({ read, write }).first('id')).toThrow(error);
    expect(read).toHaveBeenCalledTimes(2);
    expect(write).not.toHaveBeenCalled();
    const selection = new SelectionService({
      read: () => ({ items: ['a'], selection: createSelection() }),
      write,
    });
    const navigation = new NavigationService({
      read: () => ({ items: ['a'], navigation: createNavigation() }),
      write,
    });

    expect(() => selection.choose('id', 'a')).toThrow(error);
    expect(() => navigation.next('id')).toThrow(error);
    expect(write).toHaveBeenCalledTimes(2);
  });
});
