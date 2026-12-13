export function required<T>(value: T | undefined, name: string): T {
  if (value === undefined) throw new Error(`Missing ${name}`);

  return value;
}

export function validateItems(items: readonly string[]): void {
  if (new Set(items).size !== items.length) throw new Error('Duplicate item IDs');
}
