export function createSelection(): SelectionState {
  return { mode: 'single', selected: [] };
}

export type SelectionState = { mode: 'single' | 'multiple'; selected: string[] };
