import { filter, fromEvent, map, share } from 'rxjs';
import { resourceLifecycleEvent, type ResourceLifecycle } from './resource.js';

type ResourceEvent<Values extends object> = {
  [Name in Extract<keyof Values, string>]: ResourceLifecycle<Name, Values[Name]>;
}[Extract<keyof Values, string>];

export function resourceEvents$<Values extends object = Record<string, unknown>>(target: EventTarget) {
  return fromEvent<CustomEvent<ResourceEvent<Values>>>(target, resourceLifecycleEvent).pipe(
    map(event => event.detail),
    filter(event => event != null),
    map(event => ({
      ...event,
      isMounted: () => event.phase === 'mounted',
      isUnmounted: () => event.phase === 'unmounted',
    })),
    share(),
  );
}
