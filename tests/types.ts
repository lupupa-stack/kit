import { createList, SelectionService, NavigationService } from '@/index.js';

import type { OwnedTable, ReadTable, WriteTable, SelectionState, NavigationState } from '@/index.js';

declare const entities: OwnedTable<E, { items: I; selection: S; navigation: N; extra: number }>;

declare const items: ReadTable<I, string[]>;

declare const selection: WriteTable<S, SelectionState>;

declare const navigation: WriteTable<N, NavigationState>;

declare const id: E;

declare const wrong: I;

const s = new SelectionService({ entities, items, selection });

s.clear(id);

// @ts-expect-error independently branded owner ID
s.clear(wrong);

new NavigationService({ entities, items, navigation }).next(id);

createList({ entities, items })((context) => {
  const inferred: E = context.id;

  void inferred;

  return () => {};
});

// @ts-expect-error selection table has incompatible ID
new SelectionService({ entities, items, selection: navigation });

type E = string & { readonly entity: unique symbol };

type I = string & { readonly items: unique symbol };

type S = string & { readonly selection: unique symbol };

type N = string & { readonly navigation: unique symbol };
