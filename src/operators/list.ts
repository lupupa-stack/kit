import { Observable, ReplaySubject, Subscription } from 'rxjs';

import type { OwnedTable, ReadTable } from '@/contracts/tables.js';

import type { ViewOperator } from '@/contracts/view.js';

import { validateItems } from '@/services/shared.js';

export function createList<E extends string, I extends string>(
  tables: ListOptions<E, I>,
): (build: (context: ListContext<E>) => ViewOperator) => ViewOperator {
  return build => (parent, before, scope, report) => {
    if (scope.closed) return;
    const own = new Subscription();
    const effects = new Subscription();
    const observers = new Subscription();
    const subject = new ReplaySubject<readonly string[]>(1);
    let stopped = false;
    let id: E | undefined;
    let itemId: I | undefined;
    let itemScope: Subscription | undefined;
    let generation = 0;

    const safely = (fn: () => void): void => {
      try {
        fn();
      } catch (error) {
        report(error);
      }
    };

    const stop = (): void => {
      if (stopped) return;
      stopped = true;
      safely(() => effects.unsubscribe());
      safely(() => observers.unsubscribe());
      safely(() => subject.complete());

      if (id !== undefined) {
        const ownedId = id;

        safely(() => tables.entities.delete(ownedId));
      }

      safely(() => own.unsubscribe());
    };

    const fail = (error: unknown): void => {
      stop();
      report(error);
    };

    own.add(stop);
    scope.add(own);
    const items$ = new Observable<readonly string[]>((subscriber) => {
      if (stopped) {
        subscriber.complete();

        return;
      }

      return subject.subscribe(subscriber);
    });

    try {
      id = tables.entities.create();

      if (stopped || scope.closed) {
        tables.entities.delete(id);

        return;
      }

      const ownerScope = new Subscription();

      observers.add(ownerScope);
      ownerScope.add(tables.entities.observe(id).subscribe({
        next: (entity) => {
          if (stopped) return;

          if (entity === undefined) {
            stop();

            return;
          }

          if (itemId === entity.items) return;
          const token = ++generation;

          itemId = entity.items;
          const previous = itemScope;
          const current = new Subscription();

          itemScope = current;
          observers.add(current);
          if (previous) safely(() => previous.unsubscribe());
          if (stopped || token !== generation) return;

          try {
            current.add(tables.items.observe(entity.items).subscribe({
              next: (value) => {
                if (stopped || token !== generation) return;

                try {
                  if (value === undefined) throw new Error('Missing items');
                  validateItems(value);
                  subject.next(value);
                } catch (error) {
                  fail(error);
                }
              },
              error: fail,
            }));
          } catch (error) {
            fail(error);
          }
        },
        error: fail,
      }));
      if (stopped) return;

      if (tables.entities.get(id) === undefined) {
        stop();

        return;
      }

      const view = build({ id, items$ });

      if (stopped) return;

      if (tables.entities.get(id) === undefined) {
        stop();

        return;
      }

      view(parent, before, effects, fail);
    } catch (error) {
      fail(error);
    }
  };
}

export type ListContext<Id extends string> = { readonly id: Id; readonly items$: Observable<readonly string[]> };

export type ListOptions<E extends string, I extends string> = {
  entities: Pick<OwnedTable<E, { items: I }>, 'create' | 'delete'> & {
    get(id: E): Readonly<{ items: I }> | undefined;
    observe(id: E): Observable<Readonly<{ items: I }> | undefined>;
  };
  items: ReadTable<I, string[]>;
};
