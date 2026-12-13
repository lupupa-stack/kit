import type { Observable } from 'rxjs';

export type DeepReadonly<T> = T extends Primitive
  ? T
  : { readonly [K in keyof T]: DeepReadonly<T[K]> };

type Primitive = string | number | boolean | bigint | symbol | null | undefined;

export type ReadTable<Id extends string, Value> = {
  get(id: Id): DeepReadonly<Value> | undefined;
  observe(id: Id): Observable<DeepReadonly<Value> | undefined>;
};

export type WriteTable<Id extends string, Value> = ReadTable<Id, Value> & { set(id: Id, value: Value): void };

export type OwnedTable<Id extends string, Value> = ReadTable<Id, Value> & { create(): Id; delete(id: Id): void };

export type Getter<Id extends string, Value> = { get(id: Id): Readonly<Value> | undefined };
