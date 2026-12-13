export function createNavigation(): NavigationState {
  return { activeId: null };
}

export type NavigationState = { activeId: string | null };
