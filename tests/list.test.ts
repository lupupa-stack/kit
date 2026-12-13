import { expect, it, vi } from 'vitest';
import { Subscription } from 'rxjs';
import { createList } from '@/index.js';
import type { ListContext } from '@/index.js';
import { fixture } from '@tests/fixture.js';

const parent = {} as HTMLElement;

it('is lazy, switches items, completes and cleans independent mounts', () => {
  const f = fixture();
  const contexts: ListContext<string>[] = [];
  const values: (readonly string[])[] = [];
  const cleanup = vi.fn();
  const report = vi.fn();
  const view = createList(f)((context) => {
    contexts.push(context);

    return (_p, _b, scope) => {
      scope.add(context.items$.subscribe(v => values.push(v)));
      scope.add(cleanup);
    };
  });

  expect(f.entities.records.size).toBe(0);
  const scope = new Subscription();

  view(parent, null, scope, report);
  const id = contexts[0]!.id;

  expect(values).toEqual([[]]);
  f.items.set(id, ['a']);
  f.items.insert('new', ['b']);
  f.entities.set(id, { items: 'new', selection: id, navigation: id });
  f.items.set(id, ['old']);
  expect(values).toEqual([[], ['a'], ['b']]);
  const second = new Subscription();

  view(parent, null, second, report);
  expect(f.entities.records.size).toBe(2);
  f.entities.delete(id);
  expect(cleanup).toHaveBeenCalledTimes(1);
  expect(f.entities.records.size).toBe(1);
  let complete = false;

  contexts[0]!.items$.subscribe({ next: () => {
    throw Error('late value');
  }, complete: () => {
    complete = true;
  } });
  expect(complete).toBe(true);
  scope.unsubscribe();
  second.unsubscribe();
  second.unsubscribe();
  expect(cleanup).toHaveBeenCalledTimes(2);
  expect(report).not.toHaveBeenCalled();
});
it.each(['build', 'child', 'duplicate', 'missing', 'close', 'delete'] as const)(
  'cleans on %s during synchronous work',
  (kind) => {
    const f = fixture();
    const scope = new Subscription();
    const report = vi.fn();
    const child = vi.fn();

    createList(f)((context) => {
      if (kind === 'build') throw Error('build');
      if (kind === 'duplicate') f.items.set(context.id, ['a', 'a']);
      if (kind === 'missing') f.items.delete(context.id);
      if (kind === 'close') scope.unsubscribe();
      if (kind === 'delete') f.entities.delete(context.id);

      return (_p, _b, effects) => {
        child();
        effects.add(() => {});
        if (kind === 'child') throw Error('child');
      };
    })(parent, null, scope, report);
    expect(f.entities.records.size).toBe(0);
    expect(child).toHaveBeenCalledTimes(kind === 'child' ? 1 : 0);
    expect(report).toHaveBeenCalledTimes(['close', 'delete'].includes(kind) ? 0 : 1);
  },
);
it('does nothing for closed scope and releases all resources after cleanup errors', () => {
  const f = fixture();
  const closed = new Subscription();

  closed.unsubscribe();
  const build = vi.fn();

  createList(f)(build)(parent, null, closed, vi.fn());
  expect(build).not.toHaveBeenCalled();
  const report = vi.fn();
  const scope = new Subscription();

  createList(f)(() => (_p, _b, effects) => {
    effects.add(() => {
      throw Error('cleanup');
    });
  })(parent, null, scope, report);
  scope.unsubscribe();
  expect(f.entities.records.size).toBe(0);
  expect(report).toHaveBeenCalledTimes(1);
});
it('handles synchronous teardown from an items subscriber without mounting', () => {
  const f = fixture();
  const scope = new Subscription();
  const mounted = vi.fn();
  const report = vi.fn();

  createList(f)(({ items$ }) => {
    items$.subscribe(() => scope.unsubscribe());

    return mounted;
  })(parent, null, scope, report);
  expect(mounted).not.toHaveBeenCalled();
  expect(f.entities.records.size).toBe(0);
  expect(report).not.toHaveBeenCalled();
});
it('reports stream errors and initial invalid items before build', () => {
  for (const kind of ['invalid', 'error'] as const) {
    const f = fixture();
    const original = f.entities.create.bind(f.entities);

    f.entities.create = () => {
      const id = original();

      if (kind === 'invalid') f.items.set(id, ['a', 'a']);

      return id;
    };

    const build = vi.fn(() => () => {});
    const report = vi.fn();
    const scope = new Subscription();

    createList(f)(build)(parent, null, scope, report);
    if (kind === 'error') f.items.records.values().next().value!.error(Error('stream'));
    expect(build).toHaveBeenCalledTimes(kind === 'invalid' ? 0 : 1);
    expect(report).toHaveBeenCalledTimes(1);
    expect(f.entities.records.size).toBe(0);
  }
});
