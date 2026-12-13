import type { Getter, WriteTable } from '@/contracts/tables.js';

import type { SelectionState } from '@/data/selection.js';

import { required, validateItems } from '@/services/shared.js';

export class SelectionService<E extends string, I extends string, S extends string> {
  constructor(private readonly tables: SelectionOptions<E, I, S>) {}
  choose(id: E, itemId: string): void {
    this.change(id, 'choose', [itemId]);
  }

  toggle(id: E, itemId: string): void {
    this.change(id, 'toggle', [itemId]);
  }

  set(id: E, itemIds: readonly string[]): void {
    this.change(id, 'set', itemIds);
  }

  clear(id: E): void {
    this.change(id, 'set', []);
  }

  setMode(id: E, mode: SelectionState['mode']): void {
    this.change(id, 'mode', [], mode);
  }

  private change(
    id: E,
    action: 'choose' | 'toggle' | 'set' | 'mode',
    incoming: readonly string[],
    mode?: SelectionState['mode'],
  ): void {
    const entity = required(this.tables.entities.get(id), 'owner');
    const items = required(this.tables.items.get(entity.items), 'items');

    validateItems(items);
    const old = required(this.tables.selection.get(entity.selection), 'selection');
    const valid = new Set(items);
    const values = [...new Set(incoming)];

    if (values.some(value => !valid.has(value))) throw new Error('Unknown item ID');
    const nextMode = mode ?? old.mode;
    let selected = [...new Set(old.selected.filter(value => valid.has(value)))];
    const item = values[0];

    switch (action) {
      case 'set':
        selected = values;
        break;

      case 'choose':
        if (item !== undefined) {
          selected = nextMode === 'single' ? [item] : [...new Set([...selected, item])];
        }

        break;

      case 'toggle':
        if (item !== undefined) {
          if (selected.includes(item)) {
            selected = selected.filter(value => value !== item);
          } else {
            selected = nextMode === 'single' ? [item] : [...selected, item];
          }
        }

        break;

      case 'mode':
        if (nextMode === 'single') selected = selected.slice(0, 1);
        break;
    }

    if (nextMode === 'single' && selected.length > 1) throw new Error('Single selection requires at most one item');

    const changed = nextMode !== old.mode
      || selected.length !== old.selected.length
      || selected.some((value, index) => value !== old.selected[index]);

    if (changed) {
      this.tables.selection.set(entity.selection, { mode: nextMode, selected });
    }
  }
}

export type SelectionOptions<E extends string, I extends string, S extends string> = {
  entities: Getter<E, { items: I; selection: S }>;
  items: Getter<I, string[]>;
  selection: Pick<WriteTable<S, SelectionState>, 'get' | 'set'>;
};
