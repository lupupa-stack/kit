# @lupupa/kit

A TypeScript toolkit for UI widgets, with serializable data models and services
for working with that data. Each widget combines state factories with behavior
that your application can connect to any storage or rendering library.

Kit is independent and has no runtime dependencies. Services access application
data through synchronous read and write callbacks.

The current API provides item lists, selection, and navigation. The examples
below demonstrate these capabilities.

## Installation

```sh
npm install @lupupa/kit
```

## Usage

```ts
import {
  createSelection,
  createNavigation,
  SelectionService,
  NavigationService,
} from '@lupupa/kit';

const lists = new Map([
  ['fruit', {
    items: ['apple', 'pear', 'plum'],
    selection: createSelection(),
    navigation: createNavigation(),
  }],
]);

function getList(id: string) {
  const list = lists.get(id);

  if (!list) throw new Error(`Unknown list: ${id}`);

  return list;
}

const selection = new SelectionService({
  read: (id: string) => getList(id),
  write: (id, value) => { getList(id).selection = value; },
});

const navigation = new NavigationService({
  read: (id: string) => getList(id),
  write: (id, value) => { getList(id).navigation = value; },
});

selection.choose('fruit', 'pear');
// getList('fruit').selection: { mode: 'single', selected: ['pear'] }

navigation.next('fruit');
// getList('fruit').navigation: { activeId: 'apple' }
```

Selection and navigation are independent: moving the active item does not change
the selection. Rendering and event handling belong to your application.

## State factories

Each call returns independent, serializable data with fresh arrays.

| Factory | Initial value |
| --- | --- |
| `createItems()` | `[]` |
| `createSelection()` | `{ mode: 'single', selected: [] }` |
| `createNavigation()` | `{ activeId: null }` |

Items are unique string IDs in display order. Store labels and other item data
separately in your application.

## Service callbacks

Both services accept `read(id)` and `write(id, value)`:

- Selection reads `{ items, selection }` and writes a `SelectionState`.
- Navigation reads `{ items, navigation }` and writes a `NavigationState`.

Read snapshots may be deeply readonly. IDs are inferred from the callbacks and
can be branded strings, numbers, objects, or other keys.

Every action reads the current snapshot exactly once and writes at most once,
only when the result changes. Services never mutate snapshots or argument arrays.
Callbacks are synchronous; errors propagate to the caller without retries.

Your callbacks handle storage access and missing records. Kit validates item
uniqueness and behavior rules. Services do not retain snapshots, subscribe to
changes, or automatically update state after external writes. Reads and writes
are separate operations with no transaction guarantee.

## Selection

| Method | Behavior |
| --- | --- |
| `choose(id, itemId)` | Replace the selection in single mode; add the item in multiple mode. |
| `toggle(id, itemId)` | Remove a selected item or add an unselected item. Single mode keeps at most one. |
| `set(id, itemIds)` | Deduplicate, preserve first-occurrence order, and replace the selection. |
| `clear(id)` | Clear the selection. |
| `setMode(id, mode)` | Change mode; switching to single keeps the first valid selected ID. |

Incoming IDs must belong to items. Passing several distinct IDs to `set` in single
mode throws. Each action removes stale selected IDs that no longer belong to
items. External changes alone do not trigger cleanup.

## Navigation

| Method | Behavior |
| --- | --- |
| `first(id)` | Activate the first item. |
| `last(id)` | Activate the last item. |
| `next(id)` | Move forward, stopping at the last item. |
| `previous(id)` | Move backward, stopping at the first item. |

Empty items produce `activeId: null`. Both `next` and `previous` start at the first
item when the current active ID is missing or no longer belongs to items.

## Compatibility

Kit works with any storage or rendering library. It can also be used with:

- **@lupupa/state** for storage and observation:
  [GitHub](https://github.com/lupupa-stack/state) · [npm](https://www.npmjs.com/package/@lupupa/state)
- **@lupupa/dom-press** for rendering and resource lifetimes:
  [GitHub](https://github.com/lupupa-stack/dom-press) · [npm](https://www.npmjs.com/package/@lupupa/dom-press)

These libraries are optional and are not runtime dependencies of Kit.

## Integration with State and DOM Press

This browser example uses State for storage and observation, Kit for selection
and navigation, and DOM Press for rendering and resource ownership. Click a fruit
to toggle its selection. Focus the list and use the arrow keys, Home, or End to
move the active item.

```ts
import {
  component, entity, createDatabase,
  observeField, readFields, writeField,
} from '@lupupa/state';

import {
  createSelection, createNavigation,
  SelectionService, NavigationService,
} from '@lupupa/kit';

import {
  html, head, title, body,
  button, div, each, li, mount, on, prop, resource, text, ul,
} from '@lupupa/dom-press';

import { keys } from '@lupupa/dom-press/keys';

import { map } from 'rxjs';

const items = component('items', {
  defaults: (): string[] => ['apple', 'pear', 'plum'],
});

const selection = component('selection', { defaults: createSelection });

const navigation = component('navigation', { defaults: createNavigation });

const db = createDatabase({
  components: { items, selection, navigation },
  entities: {
    list: entity('list', [items, selection, navigation.as('cursor')]),
  },
});

type ListId = ReturnType<typeof db.entities.list.create>;

// Application readers return lazy observables.
const lists = {
  items: (id: ListId) =>
    observeField(db.entities.list, id, fields => fields.items),
  selection: (id: ListId) =>
    observeField(db.entities.list, id, fields => fields.selection),
  cursor: (id: ListId) =>
    observeField(db.entities.list, id, fields => fields.cursor),
};

// Configure storage access once for the application.
const selectionService = new SelectionService({
  read: (id: ListId) => readFields(db.entities.list, id, fields => ({
    items: fields.items,
    selection: fields.selection,
  })),
  write: (id: ListId, value) =>
    writeField(db.entities.list, id, fields => fields.selection, value),
});

const navigationService = new NavigationService({
  read: (id: ListId) => readFields(db.entities.list, id, fields => ({
    items: fields.items,
    navigation: fields.cursor,
  })),
  write: (id: ListId, value) =>
    writeField(db.entities.list, id, fields => fields.cursor, value),
});

const list = resource({
  create: () => db.entities.list.create(),
  dispose: (id: ListId) => db.entities.list.delete(id),
});

const app = mount(
  document,
  html(
    head(title('Fruit')),
    body(
      list(({ value: id }) => div(
        ul(
          prop('tabIndex', 0),
          keys([
            { key: 'ArrowDown', callback: () => navigationService.next(id) },
            { key: 'ArrowUp', callback: () => navigationService.previous(id) },
            { key: 'Home', callback: () => navigationService.first(id) },
            { key: 'End', callback: () => navigationService.last(id) },
          ], { repeat: true }),
          each(lists.items(id), {
            key: itemId => itemId,
            render: item$ => li(button(
              text(item$),
              on('click', () => selectionService.toggle(id, item$.value)),
            )),
          }),
        ),
        text(lists.cursor(id).pipe(
          map(cursor => `Active: ${cursor.activeId ?? '—'}`),
        )),
        text(lists.selection(id).pipe(
          map(value => `Selected: ${value.selected.join(', ')}`),
        )),
        button(
          text('Previous'),
          on('click', () => navigationService.previous(id)),
        ),
        button(
          text('Next'),
          on('click', () => navigationService.next(id)),
        ),
      )),
    ),
  ),
  { onError: error => console.error(error) },
);

// When the page is no longer needed:
app.unmount();
```

The read/write callbacks connect Kit to State. `observeField` supplies updates to
DOM Press, while `resource` creates an entity for each mount and deletes it when
that branch is unmounted. DOM Press closes the branch's subscriptions and event
handlers before disposing the entity.

## Package format

Kit provides ES modules and TypeScript declarations targeting ES2022. Importing
it in Node does not access `document` or `window`.
