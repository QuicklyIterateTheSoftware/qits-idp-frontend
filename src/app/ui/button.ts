import {
  booleanAttribute,
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
} from '@angular/core';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost';
export type ButtonSize = 'sm' | 'md' | 'lg';

/**
 * The button every IdP page renders. Presentational and self-contained: it owns its styles,
 * projects its label, and emits `(pressed)`.
 *
 * `busy` is deliberately separate from `disabled`. Both stop a press, but they say different
 * things to a screen reader (`aria-busy` on the first, nothing on the second).
 */
@Component({
  selector: 'app-button',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button
      [type]="type()"
      [class]="classes()"
      [disabled]="inert()"
      [attr.aria-busy]="busy() ? 'true' : null"
      (click)="pressed.emit($event)"
    >
      <ng-content />
    </button>
  `,
  styles: `
    :host {
      display: inline-block;
    }
    .app-button {
      font: inherit;
      border: 1px solid transparent;
      border-radius: 6px;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 0.5em;
    }
    .app-button:disabled {
      opacity: 0.55;
      cursor: not-allowed;
    }
    .app-button-sm {
      padding: 2px 8px;
      font-size: 13px;
    }
    .app-button-md {
      padding: 6px 14px;
      font-size: 14px;
    }
    .app-button-lg {
      padding: 10px 20px;
      font-size: 16px;
    }
    .app-button-primary {
      background: #1f2937;
      color: #f9fafb;
    }
    .app-button-primary:hover:not(:disabled) {
      background: #374151;
    }
    .app-button-secondary {
      background: #f3f4f6;
      color: #111827;
      border-color: #d1d5db;
    }
    .app-button-secondary:hover:not(:disabled) {
      background: #e5e7eb;
    }
    .app-button-ghost {
      background: transparent;
      color: #1f2937;
    }
    .app-button-ghost:hover:not(:disabled) {
      background: rgba(31, 41, 55, 0.08);
    }
  `,
})
export class Button {
  readonly variant = input<ButtonVariant>('primary');
  readonly size = input<ButtonSize>('md');
  readonly type = input<'button' | 'submit' | 'reset'>('button');
  readonly disabled = input(false, { transform: booleanAttribute });
  readonly busy = input(false, { transform: booleanAttribute });

  readonly pressed = output<MouseEvent>();

  protected readonly inert = computed(() => this.disabled() || this.busy());
  protected readonly classes = computed(
    () => `app-button app-button-${this.variant()} app-button-${this.size()}`,
  );
}
