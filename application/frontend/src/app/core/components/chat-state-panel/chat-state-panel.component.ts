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
  ChangeDetectionStrategy,
  Component,
  EventEmitter,
  Input,
  OnChanges,
  Output,
} from '@angular/core';
import { MatLegacyDialog as MatDialog } from '@angular/material/legacy-dialog';
import { AgentScenario, AgentSolution } from '../../services/agent-chat.service';
import { FileService } from '../../services/file.service';
import { ChatJsonDialogComponent } from '../chat-json-dialog/chat-json-dialog.component';

export interface ChatScenarioSummary {
  vehicles: number;
  shipments: number;
}

export interface ChatSolutionSummary {
  totalCost: number;
  usedVehicles: number;
  performedShipments: number;
  skippedShipments: number;
  travelDistanceKm: number;
  totalDuration: string;
}

interface SolutionMetrics {
  totalCost?: number;
  usedVehicleCount?: number;
  aggregatedRouteMetrics?: {
    performedShipmentCount?: number;
    travelDistanceMeters?: number;
    totalDuration?: string;
  };
}

export function summarizeScenario(scenario: AgentScenario): ChatScenarioSummary {
  const model = (scenario.model ?? {}) as { vehicles?: unknown[]; shipments?: unknown[] };
  return {
    vehicles: model.vehicles?.length ?? 0,
    shipments: model.shipments?.length ?? 0,
  };
}

/** Formats a number of seconds as hours and minutes, e.g. "7h 5m". */
export function formatHoursMinutes(seconds: number): string {
  const totalMinutes = Math.round(seconds / 60);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return hours > 0 ? `${hours}h ${minutes}m` : `${minutes}m`;
}

export function summarizeSolution(solution: AgentSolution): ChatSolutionSummary {
  const metrics = (solution.metrics ?? {}) as SolutionMetrics;
  const routeMetrics = metrics.aggregatedRouteMetrics ?? {};
  const skippedShipments = (solution.skippedShipments ?? []) as unknown[];
  // Durations are JSON-encoded as seconds, e.g. "25200s"
  const totalDurationSeconds = parseFloat(routeMetrics.totalDuration ?? '0') || 0;
  return {
    totalCost: metrics.totalCost ?? 0,
    usedVehicles: metrics.usedVehicleCount ?? 0,
    performedShipments: routeMetrics.performedShipmentCount ?? 0,
    skippedShipments: skippedShipments.length,
    travelDistanceKm: (routeMetrics.travelDistanceMeters ?? 0) / 1000,
    totalDuration: formatHoursMinutes(totalDurationSeconds),
  };
}

@Component({
  selector: 'app-chat-state-panel',
  templateUrl: './chat-state-panel.component.html',
  styleUrls: ['./chat-state-panel.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChatStatePanelComponent implements OnChanges {
  @Input() scenario: AgentScenario;
  @Input() solution: AgentSolution | null = null;
  @Input() disabled = false;
  @Output() clearScenario = new EventEmitter<void>();
  @Output() clearSolution = new EventEmitter<void>();

  scenarioSummary: ChatScenarioSummary;
  solutionSummary: ChatSolutionSummary | null = null;

  constructor(private dialog: MatDialog, private fileService: FileService) {}

  ngOnChanges(): void {
    this.scenarioSummary = summarizeScenario(this.scenario);
    this.solutionSummary = this.solution ? summarizeSolution(this.solution) : null;
  }

  viewJson(title: string, value: AgentScenario | AgentSolution): void {
    this.dialog.open(ChatJsonDialogComponent, {
      data: { title, json: JSON.stringify(value, null, 2) },
      width: '800px',
      maxWidth: '90vw',
    });
  }

  download(): void {
    const scenarioJson = JSON.stringify(this.scenario, null, 2);
    if (!this.solution) {
      this.fileService.download('scenario.json', [scenarioJson], 'application/json');
      return;
    }
    const files = {
      'scenario.json': scenarioJson,
      'solution.json': JSON.stringify(this.solution, null, 2),
    };
    this.fileService.zip(files).subscribe((blob) => {
      this.fileService.download('scenario.zip', [blob], 'application/zip');
    });
  }
}
