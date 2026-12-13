# @lupupa/kit

State and behavior for UI widgets, designed to work with
[@lupupa/state](https://www.npmjs.com/package/@lupupa/state) for storage and
[@lupupa/dom-press](https://www.npmjs.com/package/@lupupa/dom-press) for rendering.

Kit provides serializable state factories, selection and navigation services,
and a declarative list operator that owns its records for the lifetime of a
mounted view. Your application defines the schema, supplies the tables, and
chooses how to render and connect user events.

The current API covers lists. Selection and navigation can also be used
independently of the list operator. Kit uses structural contracts rather than
importing either companion package: RxJS is its only runtime dependency.

## Package setup

The package provides ES modules and TypeScript declarations targeting ES2022.
Importing it in Node does not access `document` or `window`.

This repository is currently marked `private: true`. To use a local build:

```sh
# In this repository:
npm ci
npm pack

# In your application; replace the path with the generated archive:
npm install /path/to/lupupa-kit-0.1.0.tgz @lupupa/state @lupupa/dom-press rxjs
```

The following examples use the companion packages. Other storage and rendering
implementations can supply the same contracts without adapters tied to a database.

## Define your schema

Use the factories as component defaults. Each call returns fresh data, including
fresh arrays. A list entity connects its components by ID:

```ts
import { component, entity, createDatabase } from '@lupupa/state';
import { createItems, createSelection, createNavigation } from '@lupupa/kit';

const items = component('items', { defaults: createItems });
const selection = component('selection', { defaults: createSelection });
const navigation = component('navigation', { defaults: createNavigation });
const listEntity = entity('list', [items, selection, navigation]);

const db = createDatabase({
  components: { items, selection, navigation },
  entities: { list: listEntity },
});
```

The initial values are:

| Factory | Initial value |
| --- | --- |
| `createItems()` | `[]` |
| `createSelection()` | `{ mode: 'single', selected: [] }` |
| `createNavigation()` | `{ activeId: null }` |

Items are unique string IDs in display order. Store labels and other item data
separately in your application. Selection and navigation are independent: moving
the active item does not change the selection.

## Change selection and navigation

Continuing with the schema above, pass the relevant tables to each service.
The services do not create records, subscribe to streams, or retain state copies.

```ts
import { SelectionService, NavigationService } from '@lupupa/kit';

const selectionService = new SelectionService({
  entities: db.entities.list,
  items: db.components.items,
  selection: db.components.selection,
});
const navigationService = new NavigationService({
  entities: db.entities.list,
  items: db.components.items,
  navigation: db.components.navigation,
});

const ownerId = db.entities.list.create();
const owner = db.entities.list.get(ownerId)!;

db.components.items.set(owner.items, ['apple', 'pear', 'plum']);

selectionService.choose(ownerId, 'apple');
// { mode: 'single', selected: ['apple'] }

selectionService.setMode(ownerId, 'multiple');
selectionService.toggle(ownerId, 'pear');
// { mode: 'multiple', selected: ['apple', 'pear'] }

selectionService.set(ownerId, ['plum', 'apple', 'plum']);
// { mode: 'multiple', selected: ['plum', 'apple'] }

navigationService.next(ownerId); // activeId: 'apple'
navigationService.next(ownerId); // activeId: 'pear'
navigationService.last(ownerId); // activeId: 'plum'

selectionService.clear(ownerId);
db.entities.list.delete(ownerId);
```

### Selection API

| Method | Behavior |
| --- | --- |
| `choose(id, itemId)` | Replace the selection in single mode; add the item in multiple mode. |
| `toggle(id, itemId)` | Remove a selected item or add an unselected item; single mode keeps at most one. |
| `set(id, itemIds)` | Remove duplicates, preserve first-occurrence order, then replace the selection. |
| `clear(id)` | Clear the selection. |
| `setMode(id, mode)` | Change mode; switching to single keeps the first valid selected ID. |

Passing several distinct IDs to `set` in single mode throws. Incoming IDs must
belong to items. Before applying an action, the service removes old selected IDs
that no longer belong to items. External writes to items do not trigger automatic
selection cleanup; the next service call restores consistency.

### Navigation API

| Method | Behavior |
| --- | --- |
| `first(id)` | Activate the first item. |
| `last(id)` | Activate the last item. |
| `next(id)` | Move forward, stopping at the last item. |
| `previous(id)` | Move backward, stopping at the first item. |

An empty list produces `activeId: null`. Both `next` and `previous` start at the
first item when the current active ID is missing or no longer belongs to items.

Each service call reads the current entity references and components again, so
replacing a component reference is respected on the next call. Missing records,
duplicate items, and invalid incoming IDs throw synchronously before writing.
Each call writes only its own state component, at most once; unchanged results
are not written. Snapshots are never mutated.

## Render a list with DOM Press

This example continues with the same database and services. The list operator
creates a new entity on mount. Populate its items in `build`, then return a
DOM Press node:

```ts
import { createList } from '@lupupa/kit';
import { button, div, each, li, mount, on, text, ul } from '@lupupa/dom-press';
import { map } from 'rxjs';

const list = createList({
  entities: db.entities.list,
  items: db.components.items,
});

const view = list(({ id, items$ }) => {
  const record = db.entities.list.get(id)!;

  db.components.items.set(record.items, ['apple', 'pear', 'plum']);
  selectionService.setMode(id, 'multiple');

  const selected$ = db.components.selection.observe(record.selection).pipe(
    map(state => state?.selected.join(', ') || 'none'),
  );
  const active$ = db.components.navigation.observe(record.navigation).pipe(
    map(state => state?.activeId ?? 'none'),
  );

  return div(
    ul(each(items$, {
      key: itemId => itemId,
      render: item$ => li(button(
        text(item$),
        on('click', () => selectionService.toggle(id, item$.value)),
      )),
    })),
    div(text('Selected: ', selected$)),
    div(text('Active: ', active$)),
    button(text('Previous'), on('click', () => navigationService.previous(id))),
    button(text('Next'), on('click', () => navigationService.next(id))),
  );
});

const app = mount(document.body, view, { onError: error => console.error(error) });

// When the application no longer needs this view:
app.unmount();
```

`createList` and `list(build)` only describe the view; neither creates records.
Every mount creates an independent owner and calls `build` with its ID and
`items$`. A simple list needs only an `items` component; selection and navigation
are optional capabilities supplied by your schema.

`items$` synchronously emits the current readonly array to each subscriber and
then emits updates. If the entity's `items` reference changes, the operator
unsubscribes from the old component and observes the replacement.

Kit creates no HTML wrapper and does not render individual items. In this
example, DOM Press supplies the elements, keyed rendering, and event handlers.
Keyboard bindings, focus, scrolling, and ARIA behavior remain application concerns.

### Ownership and cleanup

The mounted operator owns the entity it creates. Its table must atomically
create the entity and required components with their defaults, and atomically
delete the entity and owned components. With `@lupupa/state`, component relations
use `onOwnerDelete('delete')` by default. Keep operator-owned records private:
external references must not block their deletion.

Unmounting closes child effects and internal subscriptions before deleting the
owner. External deletion of the owner also ends the view and completes `items$`;
the operator never recreates that owner. Cleanup is idempotent and affects only
this operator's branch. After cleanup, new `items$` subscribers receive completion
without values or new table subscriptions.

Missing items, duplicate IDs, stream errors, and exceptions from creation,
`build`, or the child operator stop the list, release resources, and call `report`.
Cleanup errors are also reported while remaining cleanup steps are attempted.
Use an error handler that does not throw.

## Structural contracts

All public contracts and option types are exported from `@lupupa/kit`.
IDs are independent string type parameters: an entity ID and each component ID
can have different branded types. Extra record fields and table methods are allowed.

| Contract | Methods |
| --- | --- |
| `ReadTable<Id, Value>` | `get(id)`, `observe(id)` |
| `WriteTable<Id, Value>` | Read methods plus `set(id, value)` |
| `OwnedTable<Id, Value>` | Read methods plus `create()`, `delete(id)` |

`get` returns a deeply readonly snapshot or `undefined`. `observe` immediately
emits the current snapshot, then updates. Missing or deleted records emit
`undefined` and complete. `set` replaces an existing record and throws if it is
missing. Operations are synchronous; state changes before notifications.
Subscribers may write during notification delivery, so adapters must support
reentrancy and may queue notifications. Deleted IDs must not be reused during
the lifetime of services or operators.

Each capability requires only the methods it uses:

| Capability | Entity fields / methods | Component methods |
| --- | --- | --- |
| `SelectionService` | `items`, `selection` / `get` | items: `get`; selection: `get`, `set` |
| `NavigationService` | `items`, `navigation` / `get` | items: `get`; navigation: `get`, `set` |
| `createList` | `items` / `get`, `observe`, `create`, `delete` | items: `get`, `observe` |

The common rendering protocol is structurally compatible with DOM Press nodes:

```ts
import type { Subscription } from 'rxjs';

type ViewOperator = (
  parent: HTMLElement,
  before: ChildNode | null,
  scope: Subscription,
  report: (error: unknown) => void,
) => void;
```

A custom renderer inserts before `before` (or appends when it is `null`) and
registers subscriptions, listeners, and DOM removal with `scope`. An already
closed scope prevents mounting. List-specific context is `{ id, items$ }`;
other widgets do not need to adopt that context or entity structure.

## Scope of the current API

The package does not provide a database, schema declarations, an application,
or an item renderer. Tooltips, popups, tables, range selection, select-all,
virtualization, loading, and automatic synchronization after external state
writes are outside the current implementation.

## Development

```sh
npm ci
npm run typecheck
npm run lint
npm run lint:fix
npm test
npm run build
npx playwright install chromium
npm run test:browser
npm run test:package
```

`prepack` runs type checks, lint, unit tests, and the build. The browser smoke
test checks insertion order, updates, and teardown. The package test installs a
real tarball into a temporary consumer and checks Node imports, declarations,
and external RxJS imports. Only `dist`, README, and package metadata are packed;
test fixtures and scripts are not shipped.

ESLint and `@stylistic` handle formatting without Prettier. Rules enforce blank
lines between declarations, place top-level types and interfaces at the bottom,
check a 120-character line limit, and reject nested ternary expressions.
`lint:fix` fixes formatting; arbitrary long expressions need manual restructuring.
Source imports use `@/` for `src` and `@tests/` for test fixtures. The build
rewrites aliases in JavaScript and declarations, so consumers need no alias setup.

License and publication metadata must be established before publishing.
