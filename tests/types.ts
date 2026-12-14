import { SelectionService, NavigationService, createSelection, createNavigation } from '@/index.js';
import type { SelectionOptions, SelectionSnapshot } from '@/index.js';

declare const id: Id;
declare const wrong: OtherId;
declare const snapshot: SelectionSnapshot;

const options: SelectionOptions<Id> = {
  read: (key: Id) => {
    void key;

    return snapshot;
  },
  write: (_id, value) => {
    value.selected.push('a');
  },
};
const selection = new SelectionService(options);

selection.clear(id);
// @ts-expect-error incompatible branded ID
selection.clear(wrong);
// @ts-expect-error deeply readonly array
snapshot.selection.selected.push('a');
// @ts-expect-error readonly items
snapshot.items.push('b');
// @ts-expect-error incorrect write state
options.write(id, createNavigation());
// @ts-expect-error async reads are unsupported
new SelectionService({ read: async () => snapshot, write: options.write });
new NavigationService({
  read: (key: number) => {
    void key;

    return { items: ['a'] as const, navigation: createNavigation() };
  },
  write: (_id, value) => {
    const active: string | null = value.activeId;

    void active;
  },
}).next(1);
new SelectionService({
  read: (key: object) => {
    void key;

    return { items: [], selection: createSelection() };
  },
  write: () => {},
}).clear({});

new SelectionService({
  read: (key: Id) => {
    void key;

    return snapshot;
  },
  // @ts-expect-error write cannot accept an incompatible ID
  write: (_key: OtherId, _value) => {
    void _key;
    void _value;
  },
});

type Id = string & { readonly owner: unique symbol };

type OtherId = string & { readonly other: unique symbol };
