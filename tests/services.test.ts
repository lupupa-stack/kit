import { describe, it, expect } from 'vitest';
import { createItems, createSelection, createNavigation, SelectionService, NavigationService } from '@/index.js';
import { fixture, Table } from '@tests/fixture.js';

describe('state and services', () => {
  it('creates independent serializable state', () => {
    const a = createItems();

    a.push('a');
    expect(createItems()).toEqual([]);
    const b = createSelection();

    b.selected.push('a');
    expect(createSelection()).toEqual({ mode: 'single', selected: [] });
    expect(createNavigation()).toEqual({ activeId: null });
  });
  it('selects, validates before writing, cleans stale IDs, and follows references', () => {
    const f = fixture();
    const id = f.entities.create();

    f.items.set(id, ['a', 'b', 'c']);
    const selection = new Table<string, ReturnType<typeof createSelection>>();

    selection.insert(id, createSelection());
    const s = new SelectionService({ ...f, selection });

    s.choose(id, 'a');
    s.choose(id, 'a');
    expect(selection.writes).toBe(1);
    expect(() => s.set(id, ['a', 'b'])).toThrow();
    expect(selection.writes).toBe(1);
    s.setMode(id, 'multiple');
    s.set(id, ['b', 'a', 'b']);
    expect(selection.get(id)?.selected).toEqual(['b', 'a']);
    s.toggle(id, 'c');
    s.toggle(id, 'a');
    s.setMode(id, 'single');
    expect(selection.get(id)?.selected).toEqual(['b']);
    f.items.set(id, ['a']);
    expect(() => s.choose(id, 'z')).toThrow();
    s.clear(id);
    expect(selection.get(id)?.selected).toEqual([]);
    selection.insert('other', createSelection());
    f.entities.set(id, { items: id, selection: 'other', navigation: id });
    s.choose(id, 'a');
    expect(selection.get('other')?.selected).toEqual(['a']);
    f.items.set(id, ['a', 'a']);
    expect(() => s.clear(id)).toThrow();
    expect(() => s.clear('missing')).toThrow();
  });
  it('navigates without wrapping and handles empty or stale state', () => {
    const f = fixture();
    const id = f.entities.create();
    const navigation = new Table<string, ReturnType<typeof createNavigation>>();

    navigation.insert(id, createNavigation());
    const n = new NavigationService({ ...f, navigation });

    n.next(id);
    expect(navigation.writes).toBe(0);
    f.items.set(id, ['a', 'b']);
    n.previous(id);
    expect(navigation.get(id)?.activeId).toBe('a');
    n.next(id);
    n.next(id);
    expect(navigation.writes).toBe(2);
    n.first(id);
    n.last(id);
    n.previous(id);
    expect(navigation.get(id)?.activeId).toBe('a');
    navigation.set(id, { activeId: 'gone' });
    n.next(id);
    expect(navigation.get(id)?.activeId).toBe('a');
    f.items.set(id, []);
    n.last(id);
    expect(navigation.get(id)?.activeId).toBeNull();
  });
});
