/*
Copyright 2026 Google LLC

Licensed under the Apache License, Version 2.0 (the "License");
you may not use this file except in compliance with the License.
You may obtain a copy of the License at

    https://www.apache.org/licenses/LICENSE-2.0

Unless required by applicable law or agreed to in writing, software
distributed under the License is distributed on an "AS IS" BASIS,
WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
See the License for the specific language governing permissions and
limitations under the License.
*/

import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  NgZone,
  OnDestroy,
  ViewChild,
} from '@angular/core';
import { select, Store } from '@ngrx/store';
import { marked } from 'marked';
import { map, take } from 'rxjs/operators';
import Split from 'split.js';
import { State } from 'src/app/reducers';
import { selectMapOptions } from '../../selectors/config.selectors';
import { AgentChatService, AgentScenario, AgentSolution } from '../../services/agent-chat.service';
import { FileService } from '../../services/file.service';
import { MapService } from '../../services/map.service';

function countScenario(scenario: AgentScenario): { vehicles: number; shipments: number } {
  const model = (scenario.model ?? {}) as { vehicles?: unknown[]; shipments?: unknown[] };
  return {
    vehicles: model.vehicles?.length ?? 0,
    shipments: model.shipments?.length ?? 0,
  };
}

function summarizeSolution(solution: AgentSolution): {
  usedVehicles: number;
  skippedShipments: number;
  totalCost: number;
} {
  const metrics = (solution.metrics ?? {}) as { usedVehicleCount?: number; totalCost?: number };
  const skipped = (solution.skippedShipments ?? []) as unknown[];
  return {
    usedVehicles: metrics.usedVehicleCount ?? 0,
    skippedShipments: skipped.length,
    totalCost: metrics.totalCost ?? 0,
  };
}

@Component({
  selector: 'app-chat-page',
  templateUrl: './chat-page.component.html',
  styleUrls: ['./chat-page.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [MapService],
})
export class ChatPageComponent implements AfterViewInit, OnDestroy {
  @ViewChild('chatPane', { static: true }) private chatPane!: ElementRef<HTMLElement>;
  @ViewChild('mapPane', { static: true }) private mapPane!: ElementRef<HTMLElement>;

  readonly options$ = this.store.pipe(select(selectMapOptions), take(1));
  readonly messages$ = this.chat.messages$.pipe(
    map((messages) =>
      messages.map((message) => ({
        ...message,
        html:
          message.role === 'agent' && message.text ? (marked.parse(message.text) as string) : null,
      }))
    )
  );
  readonly loading$ = this.chat.loading$;
  readonly scenario$ = this.chat.scenario$.pipe(
    map((scenario) => (scenario ? { scenario, ...countScenario(scenario) } : null))
  );
  readonly solution$ = this.chat.solution$.pipe(
    map((solution) => (solution ? { solution, ...summarizeSolution(solution) } : null))
  );
  draft = '';
  private split?: Split.Instance;

  constructor(
    private store: Store<State>,
    private zone: NgZone,
    private chat: AgentChatService,
    private fileService: FileService
  ) {}

  send(): void {
    this.chat.send(this.draft);
    this.draft = '';
  }

  onEnter(event: Event): void {
    if (!(event as KeyboardEvent).shiftKey) {
      event.preventDefault();
      this.send();
    }
  }

  reset(): void {
    this.chat.reset();
  }

  downloadScenario(scenario: AgentScenario): void {
    const json = JSON.stringify(scenario, null, 2);
    this.fileService.download('scenario.json', [json], 'application/json');
  }

  downloadSolution(solution: AgentSolution): void {
    const json = JSON.stringify(solution, null, 2);
    this.fileService.download('solution.json', [json], 'application/json');
  }

  ngAfterViewInit(): void {
    this.zone.runOutsideAngular(() => {
      this.split = Split([this.chatPane.nativeElement, this.mapPane.nativeElement], {
        direction: 'horizontal',
        sizes: [50, 50],
        minSize: 0,
        gutterSize: 15,
        gutterStyle: (_dimension, size) => ({
          width: `${size}px`,
          boxSizing: 'border-box',
          border: 'solid #b4b4b4',
          borderWidth: '0 1px',
        }),
      });
    });
  }

  ngOnDestroy(): void {
    this.split?.destroy();
  }
}
