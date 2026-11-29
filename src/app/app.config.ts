import {
  ApplicationConfig,
  inject,
  provideAppInitializer,
  provideBrowserGlobalErrorListeners,
} from '@angular/core';
import { fromShareParams } from './models/shareLink';
import { ExportService } from './services/export.service';
import { LayerState } from './services/layer-state.service';

declare global {
  interface Window {
    layers: ExportService['layers'];
    exportImage: ExportService['exportImage'];
    exportAllLayers: ExportService['exportAllLayers'];
  }
}

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideAppInitializer(() => {
      const shared = fromShareParams(new URLSearchParams(location.search));
      if (shared) {
        inject(LayerState).restore(shared);
        history.replaceState(null, '', location.pathname);
      }
    }),
    provideAppInitializer(() => {
      const exporter = inject(ExportService);
      window.layers = () => exporter.layers();
      window.exportImage = (image, name) => exporter.exportImage(image, name);
      window.exportAllLayers = () => exporter.exportAllLayers();
    }),
  ],
};
