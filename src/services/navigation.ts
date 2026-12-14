import type { DeepReadonly } from '@/data/readonly.js';
import type { createItems } from '@/data/items.js';

import type { NavigationState } from '@/data/navigation.js';

import { validateItems } from '@/services/shared.js';

export class NavigationService<Id> {
  constructor(private readonly options: NavigationOptions<Id>) {}
  next(id: Id): void {
    this.move(id, 'next');
  }

  previous(id: Id): void {
    this.move(id, 'previous');
  }

  first(id: Id): void {
    this.move(id, 'first');
  }

  last(id: Id): void {
    this.move(id, 'last');
  }

  private move(id: Id, direction: 'next' | 'previous' | 'first' | 'last'): void {
    const { items, navigation: old } = this.options.read(id);

    validateItems(items);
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

    if (activeId !== old.activeId) this.options.write(id, { activeId });
  }
}

export type NavigationSnapshot = DeepReadonly<{
  items: ReturnType<typeof createItems>;
  navigation: NavigationState;
}>;

export type NavigationOptions<Id> = {
  read(id: Id): NavigationSnapshot;
  write(id: Id, value: NavigationState): void;
};
