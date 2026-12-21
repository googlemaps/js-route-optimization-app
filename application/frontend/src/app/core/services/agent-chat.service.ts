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

import { Injectable } from '@angular/core';
import { Store, select } from '@ngrx/store';
import { BehaviorSubject, firstValueFrom } from 'rxjs';
import * as fromRoot from 'src/app/reducers';
import { selectBackendApiRoot } from '../selectors/config.selectors';

export interface AgentChatStep {
  id: string;
  label: string;
  status: 'running' | 'done' | 'error';
  error?: string;
}

/** A Route Optimization API OptimizeToursRequest without parent and solvingMode. */
export type AgentScenario = Record<string, unknown>;

/** The Route Optimization API OptimizeToursResponse of solving the scenario. */
export type AgentSolution = Record<string, unknown>;

export interface AgentChatMessage {
  role: 'user' | 'agent' | 'error';
  text: string;
  steps?: AgentChatStep[];
  pending?: boolean;
}

interface ToolStartEvent {
  id: string;
  name: string;
  reference?: string;
}

interface ToolEndEvent {
  id: string;
  isError: boolean;
  error?: string;
}

interface DoneEvent {
  message: string;
  history: unknown[];
}

export function agentStepLabel({ name, reference }: ToolStartEvent): string {
  switch (name) {
    case 'update_scenario':
      return 'Update scenario';
    case 'validate_scenario':
      return 'Validate scenario';
    case 'solve_scenario':
      return 'Solve scenario (billable)';
    case 'read_skill_reference':
      return `Read reference: ${reference?.split('/').pop() ?? ''}`;
    default:
      return `Run ${name}`;
  }
}

function parseServerSentEvent(block: string): { event: string; data: string } {
  let event = 'message';
  const dataLines: string[] = [];
  for (const line of block.split('\n')) {
    if (line.startsWith('event:')) {
      event = line.slice('event:'.length).trim();
    } else if (line.startsWith('data:')) {
      dataLines.push(line.slice('data:'.length).trim());
    }
  }
  return { event, data: dataLines.join('\n') };
}

async function readServerSentEvents(
  body: ReadableStream<Uint8Array>,
  onEvent: (event: string, data: string) => void
): Promise<void> {
  const reader = body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = '';
  while (true) {
    const { done, value } = await reader.read();
    if (done) {
      return;
    }
    buffer += value;

    // Events are separated by a blank line; the last part may be an incomplete event
    const blocks = buffer.split('\n\n');
    buffer = blocks.pop();
    for (const block of blocks) {
      const { event, data } = parseServerSentEvent(block);
      onEvent(event, data);
    }
  }
}

@Injectable({
  providedIn: 'root',
})
export class AgentChatService {
  private readonly messagesSubject = new BehaviorSubject<AgentChatMessage[]>([]);
  private readonly loadingSubject = new BehaviorSubject<boolean>(false);
  private readonly scenarioSubject = new BehaviorSubject<AgentScenario | null>(null);
  private readonly solutionSubject = new BehaviorSubject<AgentSolution | null>(null);
  private history: unknown[] = [];
  private controller?: AbortController;

  readonly messages$ = this.messagesSubject.asObservable();
  readonly loading$ = this.loadingSubject.asObservable();
  readonly scenario$ = this.scenarioSubject.asObservable();
  readonly solution$ = this.solutionSubject.asObservable();

  constructor(private store: Store<fromRoot.State>) {}

  async send(message: string): Promise<void> {
    const text = message.trim();
    if (!text || this.loadingSubject.value) {
      return;
    }

    this.addMessage({ role: 'user', text });
    this.loadingSubject.next(true);
    const controller = new AbortController();
    this.controller = controller;

    try {
      const apiRoot = await firstValueFrom(this.store.pipe(select(selectBackendApiRoot)));
      const requestBody: {
        message: string;
        history: unknown[];
        scenario?: AgentScenario;
        solution?: AgentSolution;
      } = {
        message: text,
        history: this.history,
      };
      if (this.scenarioSubject.value) {
        requestBody.scenario = this.scenarioSubject.value;
      }
      if (this.solutionSubject.value) {
        requestBody.solution = this.solutionSubject.value;
      }
      const response = await fetch(`${apiRoot}/agent/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream' },
        body: JSON.stringify(requestBody),
        signal: controller.signal,
      });
      if (!response.ok || !response.body) {
        const body = await response.json().catch(() => null);
        throw new Error(body?.error || `${response.status} ${response.statusText}`);
      }

      let finished = false;
      await readServerSentEvents(response.body, (event, data) => {
        if (controller.signal.aborted) {
          return;
        }
        this.handleEvent(event, JSON.parse(data));
        if (event === 'done') {
          finished = true;
        }
      });
      if (!finished && !controller.signal.aborted) {
        throw new Error('The connection closed before the agent finished.');
      }
    } catch (error) {
      if (!controller.signal.aborted) {
        this.finishAgentMessage();
        this.addMessage({
          role: 'error',
          text: error instanceof Error ? error.message : String(error),
        });
      }
    } finally {
      if (this.controller === controller) {
        this.controller = undefined;
        this.loadingSubject.next(false);
      }
    }
  }

  reset(): void {
    this.controller?.abort();
    this.controller = undefined;
    this.loadingSubject.next(false);
    this.history = [];
    this.messagesSubject.next([]);
    this.clearScenario();
  }

  clearScenario(): void {
    this.scenarioSubject.next(null);
    this.solutionSubject.next(null);
  }

  clearSolution(): void {
    this.solutionSubject.next(null);
  }

  private handleEvent(event: string, data: unknown): void {
    if (event === 'tool_start') {
      const start = data as ToolStartEvent;
      const step: AgentChatStep = {
        id: start.id,
        label: agentStepLabel(start),
        status: 'running',
      };
      this.updateAgentMessage((message) => ({ ...message, steps: [...message.steps, step] }));
    } else if (event === 'tool_end') {
      const end = data as ToolEndEvent;
      const status = end.isError ? 'error' : 'done';
      this.updateAgentMessage((message) => ({
        ...message,
        steps: message.steps.map((step) =>
          step.id === end.id ? { ...step, status, error: end.error } : step
        ),
      }));
    } else if (event === 'scenario') {
      this.scenarioSubject.next((data as { scenario: AgentScenario }).scenario);
      this.solutionSubject.next(null);
    } else if (event === 'solution') {
      this.solutionSubject.next((data as { solution: AgentSolution }).solution);
    } else if (event === 'done') {
      const done = data as DoneEvent;
      this.history = done.history;
      this.updateAgentMessage((message) => ({ ...message, text: done.message }));
      this.finishAgentMessage();
    } else if (event === 'error') {
      const error = (data as { error?: string }).error;
      throw new Error(error || 'The agent failed.');
    }
  }

  /** Updates the pending agent message of the current turn, creating it if needed. */
  private updateAgentMessage(update: (message: AgentChatMessage) => AgentChatMessage): void {
    const messages = this.messagesSubject.value;
    const last = messages[messages.length - 1];
    if (last?.role === 'agent' && last.pending) {
      this.messagesSubject.next([...messages.slice(0, -1), update(last)]);
    } else {
      this.messagesSubject.next([
        ...messages,
        update({ role: 'agent', text: '', steps: [], pending: true }),
      ]);
    }
  }

  private finishAgentMessage(): void {
    const messages = this.messagesSubject.value;
    const last = messages[messages.length - 1];
    if (last?.role === 'agent' && last.pending) {
      const steps = last.steps.map((step) =>
        step.status === 'running' ? { ...step, status: 'error' as const } : step
      );
      this.messagesSubject.next([...messages.slice(0, -1), { ...last, steps, pending: false }]);
    }
  }

  private addMessage(message: AgentChatMessage): void {
    this.messagesSubject.next([...this.messagesSubject.value, message]);
  }
}
