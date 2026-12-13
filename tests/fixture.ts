import { BehaviorSubject, Observable } from 'rxjs';
import type { DeepReadonly } from '@/index.js';

export class Table<Id extends string, V> {
  records = new Map<Id, BehaviorSubject<DeepReadonly<V> | undefined>>();
  writes = 0;
  get(id: Id): DeepReadonly<V> | undefined {
    return this.records.get(id)?.value;
  }

  observe(id: Id): Observable<DeepReadonly<V> | undefined> {
    return this.records.get(id)?.asObservable() ?? new Observable((s) => {
      s.next(undefined);
      s.complete();
    });
  }

  insert(id: Id, value: DeepReadonly<V>): void {
    this.records.set(id, new BehaviorSubject<DeepReadonly<V> | undefined>(value));
  }

  set(id: Id, value: V): void {
    const record = this.records.get(id);

    if (!record) throw new Error('Missing record');
    this.writes++;
    record.next(value as DeepReadonly<V>);
  }

  delete(id: Id): void {
    const record = this.records.get(id);

    this.records.delete(id);
    record?.next(undefined);
    record?.complete();
  }
}

export function fixture() {
  const items = new Table<string, string[]>();
  const entities = new Table<string, { items: string; selection: string; navigation: string }>();
  let sequence = 0;
  const owned = Object.assign(entities, {
    create(): string {
      const id = `owner-${++sequence}`;

      items.insert(id, []);
      entities.insert(id, { items: id, selection: id, navigation: id });

      return id;
    },
    delete(id: string): void {
      const value = entities.get(id);

      Table.prototype.delete.call(entities, id);
      if (value) items.delete(value.items);
    },
  });

  return { items, entities: owned };
}
