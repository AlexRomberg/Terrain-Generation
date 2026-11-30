import { Component, computed, inject } from '@angular/core';
import {
  LucideCheck,
  LucideDownload,
  LucideHourglass,
  LucideLoaderCircle,
  LucidePlay,
  LucideRotateCcw,
  LucideTriangleAlert,
  LucideX,
} from '@lucide/angular';
import { AbTestService } from '../../ab-test/ab-test.service';
import { AbSession } from './ab-session.component';

@Component({
  selector: 'app-ab-test',
  templateUrl: './ab-test.component.html',
  host: {
    class: 'block h-svh overflow-auto bg-stone-200 dark:bg-stone-950',
  },
  imports: [
    AbSession,
    LucideCheck,
    LucideDownload,
    LucideHourglass,
    LucideLoaderCircle,
    LucidePlay,
    LucideRotateCcw,
    LucideTriangleAlert,
    LucideX,
  ],
})
export class AbTest {
  protected readonly test = inject(AbTestService);

  protected readonly readyCount = computed(
    () => this.test.presets.filter(({ status }) => status() === 'ready').length,
  );
  protected readonly completeCount = computed(
    () => this.test.sessions().filter(({ complete }) => complete).length,
  );
}
