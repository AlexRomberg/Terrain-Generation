import { computed, inject, Service, signal, WritableSignal } from '@angular/core';
import { errorMessage } from '../models/errorMessage';
import { LayerImage } from '../models/layerImage';
import { finalKey, PipelineConfig, pipelineSteps } from '../models/pipelineConfig';
import { fromShareParams } from '../models/shareLink';
import { download } from '../services/download';
import { LayerState } from '../services/layer-state.service';
import { RenderService } from '../services/render.service';
import { AbTestSession, AbTestStore, Side, TrialResponse } from './ab-test-store';
import { AB_TEST, AbTestPreset } from './abTestConfig';
import { ScheduledTrial, sessionTrials } from './schedule';

const IMAGE_CACHE_SIZE = 4;

export type PresetStatus = 'checking' | 'pending' | 'rendering' | 'ready' | 'error';

export interface TestPreset {
  preset: AbTestPreset;
  config?: PipelineConfig;
  key?: string;
  status: WritableSignal<PresetStatus>;
  error: WritableSignal<string | undefined>;
}

interface RunningSession {
  record: AbTestSession;
  trials: ScheduledTrial[];
}

@Service()
export class AbTestService {
  private readonly state = inject(LayerState);
  private readonly renderer = inject(RenderService);
  private readonly store = new AbTestStore();
  private readonly imageCache = new Map<string, Promise<LayerImage>>();
  private readonly seed = hash(AB_TEST.presets.map(({ id, url }) => `${id}=${url}`).join('\n'));

  readonly question = AB_TEST.question;
  readonly testHash = this.seed.toString(16).padStart(8, '0');
  readonly presets = parsePresets(AB_TEST.presets);
  readonly sessions = signal<readonly AbTestSession[]>([]);
  readonly preparing = signal(false);
  readonly message = signal<string | undefined>(undefined);
  private readonly running = signal<RunningSession | undefined>(undefined);

  readonly ready = computed(
    () => this.presets.length >= 2 && this.presets.every(({ status }) => status() === 'ready'),
  );
  readonly hasErrors = computed(() => this.presets.some(({ status }) => status() === 'error'));
  readonly nextSession = computed(
    () => Math.max(0, ...this.sessions().map(({ session }) => session)) + 1,
  );
  readonly renderPercent = computed(() => {
    const progress = this.renderer.progress();
    if (!progress) {
      return 0;
    }
    return Math.min(100, Math.round(((progress.index + progress.fraction) / progress.count) * 100));
  });
  readonly sessionRunning = computed(() => this.running() !== undefined);
  readonly currentTrial = computed(() => this.trialAt(0));
  readonly nextTrial = computed(() => this.trialAt(1));
  readonly trialNumber = computed(() => (this.running()?.record.trials.length ?? 0) + 1);
  readonly trialCount = computed(() => this.running()?.trials.length ?? 0);

  constructor() {
    this.refreshSessions();
    this.prepare();
  }

  async prepare() {
    if (this.preparing()) {
      return;
    }
    this.preparing.set(true);
    navigator.storage?.persist?.().catch(() => false);
    try {
      for (const preset of this.presets) {
        await this.check(preset);
      }
      for (const preset of this.presets) {
        if (preset.status() === 'pending') {
          await this.prerender(preset);
        }
      }
    } finally {
      this.preparing.set(false);
    }
  }

  startSession() {
    if (!this.ready() || this.running()) {
      return;
    }
    const session = this.nextSession();
    const trials = sessionTrials(
      this.presets.map(({ preset }) => preset.id),
      session - 1,
      { seed: this.seed, trialsPerSession: AB_TEST.trialsPerSession, repeats: AB_TEST.repeats },
    );
    this.running.set({
      record: {
        testHash: this.testHash,
        session,
        startedAt: new Date().toISOString(),
        complete: false,
        trials: [],
      },
      trials,
    });
  }

  async respond(side: Side, ms: number, rotated: boolean) {
    const running = this.running();
    const trial = this.currentTrial();
    if (!running || !trial) {
      return;
    }
    const response: TrialResponse = {
      left: trial.left,
      right: trial.right,
      choice: trial[side],
      side,
      ms: Math.round(ms),
      rotated,
      ...(trial.repeatOf === undefined ? {} : { repeatOf: trial.repeatOf }),
    };
    const trials = [...running.record.trials, response];
    const complete = trials.length === running.trials.length;
    const record = { ...running.record, trials, complete };
    this.running.set(complete ? undefined : { ...running, record });
    await this.persist(record);
  }

  abortSession() {
    this.running.set(undefined);
  }

  images(trial: ScheduledTrial) {
    return Promise.all([this.image(trial.left), this.image(trial.right)]);
  }

  prefetch(trial?: ScheduledTrial) {
    if (trial) {
      this.images(trial).catch(() => undefined);
    }
  }

  async downloadResponses() {
    try {
      const sessions = await this.store.listSessions(this.testHash);
      const data = {
        testHash: this.testHash,
        exportedAt: new Date().toISOString(),
        question: this.question,
        presets: AB_TEST.presets,
        sessions: sessions.map(({ testHash, ...session }) => session),
      };
      const stamp = data.exportedAt.slice(0, 16).replace(/[:T]/g, '-');
      download(
        new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }),
        `ab-test-${this.testHash}-${stamp}.json`,
      );
    } catch (error) {
      this.message.set(`Exporting the responses failed: ${errorMessage(error)}`);
    }
  }

  private trialAt(offset: number) {
    const running = this.running();
    return running?.trials[running.record.trials.length + offset];
  }

  private async check(preset: TestPreset) {
    if (!preset.key || preset.status() === 'ready') {
      return;
    }
    preset.status.set('checking');
    preset.error.set(undefined);
    try {
      preset.status.set((await this.store.hasResult(preset.key)) ? 'ready' : 'pending');
    } catch (error) {
      this.fail(preset, `The cache could not be read: ${errorMessage(error)}`);
    }
  }

  private async prerender(preset: TestPreset) {
    if (!preset.config || !preset.key) {
      return;
    }
    preset.status.set('rendering');
    this.state.restore(preset.config);
    if (!(await this.renderer.render())) {
      this.fail(preset, this.renderer.error() ?? 'Rendering was cancelled');
      return;
    }
    const result = this.renderer.rendered()?.steps.at(-1)?.result;
    if (!result) {
      this.fail(preset, 'Rendering produced no terrain');
      return;
    }
    try {
      await this.store.saveResult(preset.key, result);
      preset.status.set('ready');
    } catch (error) {
      this.fail(preset, `Storing the result failed: ${errorMessage(error)}`);
    }
  }

  private fail(preset: TestPreset, message: string) {
    preset.status.set('error');
    preset.error.set(message);
  }

  private image(id: string) {
    const cached = this.imageCache.get(id);
    if (cached) {
      this.imageCache.delete(id);
      this.imageCache.set(id, cached);
      return cached;
    }
    const loading = this.loadImage(id);
    loading.catch(() => this.imageCache.delete(id));
    this.imageCache.set(id, loading);
    for (const oldest of this.imageCache.keys()) {
      if (this.imageCache.size <= IMAGE_CACHE_SIZE) {
        break;
      }
      this.imageCache.delete(oldest);
    }
    return loading;
  }

  private async loadImage(id: string) {
    const key = this.presets.find(({ preset }) => preset.id === id)?.key;
    const image = key ? await this.store.loadResult(key) : undefined;
    if (!image) {
      throw new Error(`No prerendered terrain for "${id}"`);
    }
    return image;
  }

  private async persist(record: AbTestSession) {
    try {
      await this.store.saveSession(record);
      this.sessions.update((sessions) => [
        ...sessions.filter(({ session }) => session !== record.session),
        record,
      ]);
    } catch (error) {
      this.message.set(`Saving session ${record.session} failed: ${errorMessage(error)}`);
    }
  }

  private async refreshSessions() {
    try {
      this.sessions.set(await this.store.listSessions(this.testHash));
    } catch (error) {
      this.message.set(`The stored sessions could not be loaded: ${errorMessage(error)}`);
    }
  }
}

function parsePresets(presets: readonly AbTestPreset[]): TestPreset[] {
  const seen = new Set<string>();
  return presets.map((preset) => {
    const config = fromShareParams(new URL(preset.url, location.href).searchParams);
    const duplicate = seen.has(preset.id);
    seen.add(preset.id);
    const error = duplicate
      ? `The id "${preset.id}" is used twice`
      : config
        ? undefined
        : 'The URL is not a valid preset link';
    const valid = error ? undefined : config;
    return {
      preset,
      config: valid,
      key: valid && finalKey(pipelineSteps(valid)),
      status: signal<PresetStatus>(error ? 'error' : 'checking'),
      error: signal(error),
    };
  });
}

function hash(text: string) {
  let value = 0x811c9dc5;
  for (let index = 0; index < text.length; index++) {
    value = Math.imul(value ^ text.charCodeAt(index), 0x01000193) >>> 0;
  }
  return value;
}
