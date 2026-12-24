import { filter, fromEvent, map, share, take, type Observable } from 'rxjs';
import { resourceLifecycleEvent, type ResourceLifecycle } from '@/dom/resource.js';

export function resourceEvents$<Values extends object = Record<string, unknown>>(target: EventTarget) {
  const events$ = fromEvent<CustomEvent<ResourceLifecycle<string, unknown>>>(
    target,
    resourceLifecycleEvent,
  ).pipe(
    map(event => event.detail),
    filter(event => event != null),
    share(),
  );

  const mounted$ = events$.pipe(
    filter(event => event.phase === 'mounted'),
    map(({ name, value }) => ({
      name,
      value,
      unmounted$: events$.pipe(
        filter(event => event.phase === 'unmounted' && event.name === name && Object.is(event.value, value)),
        take(1),
        map(() => undefined),
      ),
    }) as MountedResource<Values>),
  );

  return { mounted$ };
}

export type MountedResource<Values extends object, Name extends keyof Values = keyof Values> = {
  [Key in Name]: {
    name: Key;
    value: Values[Key];
    unmounted$: Observable<void>;
  };
}[Name];
