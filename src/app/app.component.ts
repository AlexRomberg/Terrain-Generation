import { Component, signal } from '@angular/core';
import { LucidePanelLeftClose, LucidePanelLeftOpen } from '@lucide/angular';
import { Sidebar } from './components/sidebar/sidebar.component';
import { Canvas } from './components/canvas/canvas.component';
import { AbTest } from './components/ab-test/ab-test.component';

@Component({
  selector: 'app-root',
  templateUrl: './app.component.html',
  imports: [Sidebar, Canvas, AbTest, LucidePanelLeftClose, LucidePanelLeftOpen],
})
export class App {
  protected readonly abTest = new URLSearchParams(location.search).has('abtest');
  protected readonly sidebarVisible = signal(true);
}
