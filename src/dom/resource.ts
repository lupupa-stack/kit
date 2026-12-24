export const resourceLifecycleEvent = 'resource:lifecycle';

export function namedResource<Name extends string, Value>(
  name: Name,
  create: () => OwnedResource<Value>,
  target: EventTarget = document,
): () => OwnedResource<Value> {
  return () => {
    const { value, dispose } = create();
    const emit = (phase: ResourceLifecycle<Name, Value>['phase']) => {
      target.dispatchEvent(new CustomEvent<ResourceLifecycle<Name, Value>>(resourceLifecycleEvent, {
        detail: { name, phase, value },
      }));
    };

    emit('mounted');

    return {
      value,
      dispose() {
        try {
          emit('unmounted');
        } finally {
          dispose();
        }
      },
    };
  };
}

export type ResourceLifecycle<Name extends string, Value> = {
  name: Name;
  phase: 'mounted' | 'unmounted';
  value: Value;
};

type OwnedResource<Value> = {
  value: Value;
  dispose: () => void;
};
