import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

export type BadgeTone = 'neutral' | 'info' | 'success' | 'warning' | 'danger' | 'highlight';

/**
 * A short status pill. Tone is semantic (`info`, `neutral`, etc.) rather than a colour passed by
 * the caller.
 */
@Component({
  selector: 'app-badge',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<span [class]="classes()">{{ label() }}</span>`,
  styles: `
    :host {
      display: inline-block;
    }
    .app-badge {
      display: inline-block;
      font: inherit;
      font-size: 12px;
      line-height: 1.4;
      font-weight: 600;
      letter-spacing: 0.02em;
      padding: 2px 8px;
      border-radius: 999px;
      border: 1px solid transparent;
      white-space: nowrap;
    }
    .app-badge-neutral {
      background: #f3f4f6;
      color: #374151;
      border-color: #e5e7eb;
    }
    .app-badge-info {
      background: #eff6ff;
      color: #1d4ed8;
      border-color: #bfdbfe;
    }
    .app-badge-success {
      background: #ecfdf5;
      color: #047857;
      border-color: #a7f3d0;
    }
    .app-badge-warning {
      background: #fffbeb;
      color: #b45309;
      border-color: #fde68a;
    }
    .app-badge-danger {
      background: #fef2f2;
      color: #b91c1c;
      border-color: #fecaca;
    }
    .app-badge-highlight {
      background: #f5f3ff;
      color: #6d28d9;
      border-color: #ddd6fe;
    }
  `,
})
export class Badge {
  readonly label = input.required<string>();
  readonly tone = input<BadgeTone>('neutral');

  protected readonly classes = computed(() => `app-badge app-badge-${this.tone()}`);
}
