import {
  afterNextRender,
  Component,
  DestroyRef,
  ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { LucideLoaderCircle, LucideRotateCcw, LucideX } from '@lucide/angular';
import { AbTestService } from '../../ab-test/ab-test.service';
import { Side } from '../../ab-test/ab-test-store';
import { errorMessage } from '../../models/errorMessage';
import { ComparisonView } from './comparisonView';

const TRIAL_GAP_MS = 400;

@Component({
  selector: 'app-ab-session',
  templateUrl: './ab-session.component.html',
  styleUrl: './ab-session.component.css',
  host: {
    class: 'relative block size-full scheme-light text-stone-900',
    '(window:keydown)': 'onKeydown($event)',
  },
  imports: [LucideLoaderCircle, LucideRotateCcw, LucideX],
})
export class AbSession {
  protected readonly test = inject(AbTestService);
  private readonly canvasRef = viewChild.required<ElementRef<HTMLCanvasElement>>('canvasRef');
  private view?: ComparisonView;
  private shownAt = 0;
  private destroyed = false;

  protected readonly showing = signal(false);
  protected readonly error = signal<string | undefined>(undefined);

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.destroyed = true;
      this.view?.dispose();
    });
    afterNextRender(() => {
      this.view = new ComparisonView(this.canvasRef().nativeElement);
      this.present();
    });
  }

  protected choose(side: Side) {
    if (!this.showing()) {
      return;
    }
    this.showing.set(false);
    this.test.respond(side, performance.now() - this.shownAt, this.view?.rotated ?? false);
    this.present();
  }

  protected onKeydown(event: KeyboardEvent) {
    if (event.repeat) {
      return;
    }
    switch (event.key) {
      case 'ArrowLeft':
        this.choose('left');
        break;
      case 'ArrowRight':
        this.choose('right');
        break;
      case 'Escape':
        this.test.abortSession();
        break;
      default:
        return;
    }
    event.preventDefault();
  }

  protected async present() {
    const trial = this.test.currentTrial();
    if (!trial || !this.view) {
      return;
    }
    this.error.set(undefined);
    try {
      const [[left, right]] = await Promise.all([this.test.images(trial), delay(TRIAL_GAP_MS)]);
      if (this.destroyed || trial !== this.test.currentTrial()) {
        return;
      }
      this.view.show(left, right);
      this.test.prefetch(this.test.nextTrial());
      this.shownAt = performance.now();
      this.showing.set(true);
    } catch (error) {
      this.error.set(errorMessage(error));
    }
  }
}

function delay(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
