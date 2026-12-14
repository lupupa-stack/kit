export function validateItems(items: readonly string[]): void {
  if (new Set(items).size !== items.length) throw new Error('Duplicate item IDs');
}
