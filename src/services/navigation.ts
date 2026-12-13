import type { Getter, WriteTable } from '@/contracts/tables.js';

import type { NavigationState } from '@/data/navigation.js';

import { required, validateItems } from '@/services/shared.js';

export class NavigationService<E extends string, I extends string, N extends string> {
  constructor(private readonly tables: NavigationOptions<E, I, N>) {}
  next(id: E): void {
    this.move(id, 'next');
  }

  previous(id: E): void {
    this.move(id, 'previous');
  }

  first(id: E): void {
    this.move(id, 'first');
  }

  last(id: E): void {
    this.move(id, 'last');
  }

  private move(id: E, direction: 'next' | 'previous' | 'first' | 'last'): void {
    const entity = required(this.tables.entities.get(id), 'owner');
    const items = required(this.tables.items.get(entity.items), 'items');

    validateItems(items);
    const old = required(this.tables.navigation.get(entity.navigation), 'navigation');
    const current = old.activeId === null ? -1 : items.indexOf(old.activeId);
    let index = 0;

    if (direction === 'last') {
      index = items.length - 1;
    } else if (direction === 'next' && current >= 0) {
      index = Math.min(current + 1, items.length - 1);
    } else if (direction === 'previous' && current >= 0) {
      index = Math.max(0, current - 1);
    }

    const activeId = items[index] ?? null;

    if (activeId !== old.activeId) this.tables.navigation.set(entity.navigation, { activeId });
  }
}

export type NavigationOptions<E extends string, I extends string, N extends string> = {
  entities: Getter<E, { items: I; navigation: N }>;
  items: Getter<I, string[]>;
  navigation: Pick<WriteTable<N, NavigationState>, 'get' | 'set'>;
};
