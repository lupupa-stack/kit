import type { DeepReadonly } from '@/data/readonly.js';
import type { createItems } from '@/data/items.js';

import type { SelectionState } from '@/data/selection.js';

import { validateItems } from '@/services/shared.js';

export class SelectionService<Id> {
  constructor(private readonly options: SelectionOptions<Id>) {}
  choose(id: Id, itemId: string): void {
    this.change(id, 'choose', [itemId]);
  }

  toggle(id: Id, itemId: string): void {
    this.change(id, 'toggle', [itemId]);
  }

  set(id: Id, itemIds: readonly string[]): void {
    this.change(id, 'set', itemIds);
  }

  clear(id: Id): void {
    this.change(id, 'set', []);
  }

  setMode(id: Id, mode: SelectionState['mode']): void {
    this.change(id, 'mode', [], mode);
  }

  private change(
    id: Id,
    action: 'choose' | 'toggle' | 'set' | 'mode',
    incoming: readonly string[],
    mode?: SelectionState['mode'],
  ): void {
    const { items, selection: old } = this.options.read(id);

    validateItems(items);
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
      this.options.write(id, { mode: nextMode, selected });
    }
  }
}

export type SelectionSnapshot = DeepReadonly<{
  items: ReturnType<typeof createItems>;
  selection: SelectionState;
}>;

export type SelectionOptions<Id> = {
  read(id: Id): SelectionSnapshot;
  write(id: Id, value: SelectionState): void;
};
