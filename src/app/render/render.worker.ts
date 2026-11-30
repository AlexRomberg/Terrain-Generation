/// <reference lib="webworker" />

import { errorMessage } from '../models/errorMessage';
import { Awaitable, ProgressReporter } from '../models/layer';
import { buffersOf, LayerImage, zeroElevation } from '../models/layerImage';
import { createLayer } from '../models/layerRegistry';
import { StepSpec } from '../models/pipelineConfig';
import { ExportFormat, exportTerrain } from './exporters';
import {
  RenderRequest,
  RenderRequestKind,
  RenderResponse,
  RenderResponseKind,
  StepJob,
} from './renderProtocol';

const PROGRESS_INTERVAL_MS = 50;

addEventListener('message', async ({ data }: MessageEvent<RenderRequest>) => {
  const completed = await run(data);
  if (completed) {
    post({ kind: RenderResponseKind.Done });
  }
});

function run(request: RenderRequest) {
  switch (request.kind) {
    case RenderRequestKind.Pipeline:
      return runPipeline(request.steps, request.input);
    case RenderRequestKind.Layers:
      return runLayers(request.jobs);
    case RenderRequestKind.Export:
      return runExport(request.image, request.format);
  }
}

async function runExport(image: LayerImage, format: ExportFormat) {
  try {
    const file = await exportTerrain(image, format);
    post({ kind: RenderResponseKind.Export, file });
    return true;
  } catch (error) {
    post({ kind: RenderResponseKind.Error, index: 0, message: errorMessage(error) });
    return false;
  }
}

async function runPipeline(steps: StepSpec[], input?: LayerImage) {
  let source = input;
  for (const [index, spec] of steps.entries()) {
    const result = await attempt(index, async () =>
      zeroElevation(await createLayer(spec, source).render(startReporter(index))),
    );
    if (!result) {
      return false;
    }
    const isLast = index === steps.length - 1;
    post({ kind: RenderResponseKind.Step, index, result }, isLast ? transferablesOf([result]) : []);
    source = result;
  }
  return true;
}

async function runLayers(jobs: StepJob[]) {
  for (const [index, { spec, input }] of jobs.entries()) {
    const layers = await attempt(index, () =>
      createLayer(spec, input).renderLayers(startReporter(index)),
    );
    if (!layers) {
      return false;
    }
    post({ kind: RenderResponseKind.Layers, index, layers }, transferablesOf(layers));
  }
  return true;
}

async function attempt<T>(index: number, run: () => Awaitable<T>): Promise<T | undefined> {
  try {
    return await run();
  } catch (error) {
    post({ kind: RenderResponseKind.Error, index, message: errorMessage(error) });
    return undefined;
  }
}

function startReporter(index: number): ProgressReporter {
  let lastPost = -Infinity;
  const report: ProgressReporter = (fraction) => {
    const now = performance.now();
    if (now - lastPost >= PROGRESS_INTERVAL_MS) {
      lastPost = now;
      post({ kind: RenderResponseKind.Progress, index, fraction });
    }
  };
  report(0);
  return report;
}

function transferablesOf(images: LayerImage[]) {
  return [...buffersOf(images)] as ArrayBuffer[];
}

function post(message: RenderResponse, transfer: Transferable[] = []) {
  postMessage(message, transfer);
}
