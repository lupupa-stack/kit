import {
  component,
  entity,
  createDatabase,
  observeField,
  readFields,
  writeField,
} from '@lupupa/state';

import {
  createSelection,
  createNavigation,
  SelectionService,
  NavigationService,
} from '@lupupa/kit';

import {
  html,
  head,
  title,
  body,
  button,
  div,
  each,
  li,
  mount,
  on,
  prop,
  resource,
  text,
  ul,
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

// Явный ридер приложения. Вызов метода только создаёт ленивый Observable.
const lists = {
  items: (id: ListId) =>
    observeField(db.entities.list, id, fields => fields.items),
  selection: (id: ListId) =>
    observeField(db.entities.list, id, fields => fields.selection),
  cursor: (id: ListId) =>
    observeField(db.entities.list, id, fields => fields.cursor),
};

// Одна настройка сервисов для всего приложения.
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
          map(cursor => `Активный: ${cursor.activeId ?? '—'}`),
        )),
        text(lists.selection(id).pipe(
          map(value => `Выбрано: ${value.selected.join(', ')}`),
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

// В момент завершения жизни страницы:
app.unmount();

type ListId = ReturnType<typeof db.entities.list.create>;
