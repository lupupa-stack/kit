# План: Kit с сервисами на колбеках

Статус: реализовано в Kit 0.2.0. Сервисы используют read/write; интеграция проверяется
с локальными State и DOM Press. Общие тесты resource и field access находятся
в соседних библиотеках; Kit проверяет их совместную работу.

## Цель и границы библиотек

Kit предоставляет фабрики сериализуемого состояния и правила выбора/навигации.
Сервисы получают синхронные колбеки чтения и записи. Они не знают о базе,
таблицах, ссылках компонентов, схеме, стримах или DOM.

State разрешает ссылки и предоставляет observeField/readField/readFields/writeField
с типизированными селекторами. DOM Press предоставляет resource, время жизни
дерева, each/text и keys с индивидуальными обработчиками.

Связь этих библиотек задаётся явно в приложении. План опирается на
[план DOM Press](../dom-press/PLAN.md) и [план State](../state/PLAN.md).

## 1. Переписать контракты сервисов

Сохранить методы SelectionService и NavigationService. Заменить options с таблицами
на следующие контракты (названия snapshot-типов можно уточнить при реализации):

```ts
type SelectionOptions<Id> = {
  read(id: Id): {
    readonly items: readonly string[];
    readonly selection: {
      readonly mode: 'single' | 'multiple';
      readonly selected: readonly string[];
    };
  };
  write(id: Id, value: SelectionState): void;
};

type NavigationOptions<Id> = {
  read(id: Id): {
    readonly items: readonly string[];
    readonly navigation: {
      readonly activeId: string | null;
    };
  };
  write(id: Id, value: NavigationState): void;
};
```

- Для production-типов вывести readonly snapshot из типов состояния без
  дублирования определений. Сохранить deeply readonly массивы.
- Один generic Id вместо отдельных entity/component ID. Id — непрозрачный для
  сервиса ключ; branded ID должен выводиться из колбеков. Строковое ограничение
  не требуется, поскольку сервис ничего не делает с самим ключом.
- Каждый публичный вызов заново вызывает read ровно один раз, не сохраняет snapshot
  и не подписывается на данные. Колбеки синхронные, без Promise.
- write получает тот же Id и новое состояние только собственного поведения.
  Вызывается не более одного раза, только если результат изменился.
- Ошибки read/write проходят синхронно вызывающему коду; сервис не перехватывает
  их как ошибки DOM и не повторяет операции.
- Наличие сущности/компонента проверяет адаптер чтения. Проверка корректности
  items и правил поведения остаётся ответственностью Kit.
- Не мутировать входные snapshots или массивы аргументов.

## 2. Сохранить поведение

- Selection: choose/toggle/set/clear/setMode, single/multiple, удаление дублей,
  порядок, проверка входящих ID, очистка устаревших выбранных ID при действии.
- Navigation: first/last/next/previous, остановка на границах, null для пустого
  списка, переход к первому при неизвестном текущем ID.
- Изменения данных извне не запускают автоматическую запись или очистку.
- Замена ссылки компонента учитывается адаптерами State на следующем read/write.
  Сервис не хранит ссылку и не обещает транзакцию между этими вызовами.
- Фабрики createItems/createSelection/createNavigation сохраняют независимые
  сериализуемые значения и свежие массивы.

## 3. Убрать владение деревом и контракты таблиц из Kit

- Удалить createList, ListOptions, ListContext и экспорт оператора.
- Создание/удаление владельца перенести в resource из DOM Press без обёртки Kit.
- Удалить ReadTable/WriteTable/OwnedTable/Getter, ViewOperator и их экспорты,
  если после миграции они больше нигде не нужны.
- При необходимости оставить общий DeepReadonly в отдельном файле типов данных,
  без таблиц и зависимости на State.
- Удалить required, если его единственные вызовы относились к разрешению записей;
  сохранить validateItems и проверки поведения.
- Проверить зависимости: если RxJS больше не используется в runtime Kit, убрать
  runtime dependency и обновить lockfile. Не добавлять runtime зависимости на
  State или DOM Press. Для интеграционных проверок допустимы dev-зависимости.
- Это изменение публичного API: обновить package metadata/версию по принятому
  порядку релиза и явно описать миграцию. Не сохранять скрытый старый путь с таблицами.

## 4. Полный будущий пример для README

Пример ниже использует API из соседних планов, который сначала нужно реализовать.
У resource общий контекст `{ value }`, поэтому ID извлекаем через `{ value: id }`.
keys импортируется из отдельного entry point и получает колбек на каждый паттерн.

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
```

В README объяснить: `each` и `text` владеют подписками через scope; `keys` владеет
своими обработчиками; resource закрывает эффекты ветки до dispose сущности.
Скрытие отдельного дочернего отображения освобождает его подписки, но не удаляет
ресурс, пока жив сам resource. Прямое удаление DOM не заменяет закрытие scope.
Внешнее удаление сущности завершает стримы State, но само по себе не удаляет
ветку resource: автоматическое наблюдение владельца не входит в новый контракт.
Переменная `state = lists.observe(id)`, EntityReader и observeOwner не нужны.

## 5. Проверки

- Переписать unit-тесты сервисов на in-memory snapshots и spies read/write без
  таблиц. Сохранить проверки правил поведения, неизменяемости и отсутствия
  лишних записей. Проверить свежий read при каждом действии и ошибки колбеков.
- Добавить type-тесты вывода Id, readonly входов, неверного состояния write и
  несовместимых ID. Компонентные ID больше не фигурируют в публичных контрактах.
- Обновить fixtures, tests/types.ts, browser и package consumers: убрать старый
  createList и таблицы. Проверить весь репозиторий на ссылки на удалённый API.
- Перенести относящиеся к общему владению проверки list в DOM Press, а проверки
  наблюдения и замены ссылок — в State. В Kit оставить интеграционный smoke test
  полного примера, если он нужен для проверки взаимодействия библиотек.
- Интеграция с реальными новыми версиями: начальные значения, click/keys, вывод
  выбора/навигации, замена ссылки, удаление условной ветки, независимые mounts,
  отсутствие подписок после cleanup и удаление только принадлежащих ветке записей.
- Проверить Node import без document/window, сборку деклараций и tarball consumer.
- Выполнить npm run typecheck, npm run lint, npm test, npm run build,
  npm run test:browser и npm run test:package после обновления их сценариев.

## 6. Порядок внедрения и готовность

1. Реализовать и проверить функции State и resource/keys в DOM Press.
2. Переписать сервисы Kit и unit/type-тесты на read/write.
3. Удалить createList и неиспользуемые контракты/зависимости, обновить сборку.
4. Заменить README целиком с учётом новой архитектуры и сквозного примера выше;
   удалить устаревшие разделы List operator и Structural contracts с таблицами.
5. Проверить пример на реальных декларациях новых библиотек, обновить browser/
   package проверки и подготовить заметки по миграции.

Работа завершена, когда production-код Kit не обращается к таблицам или базе,
владение ресурсом находится в DOM Press, чтение связей находится в State, а полный
пример компилируется и проходит проверку поведения и очистки.
