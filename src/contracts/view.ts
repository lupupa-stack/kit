import type { Subscription } from 'rxjs';

export type ViewOperator = (
  parent: HTMLElement,
  before: ChildNode | null,
  scope: Subscription,
  report: (error: unknown) => void,
) => void;
