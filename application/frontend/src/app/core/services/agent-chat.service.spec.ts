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

import { TestBed } from '@angular/core/testing';
import { provideMockStore } from '@ngrx/store/testing';
import * as fromConfig from '../selectors/config.selectors';
import { AgentChatMessage, AgentChatService, agentStepLabel } from './agent-chat.service';

function sseText(...events: [string, unknown][]): string {
  return events
    .map(([event, data]) => `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
    .join('');
}

function sseResponse(...events: [string, unknown][]): Response {
  return new Response(sseText(...events), {
    status: 200,
    headers: { 'Content-Type': 'text/event-stream' },
  });
}

function controllableResponse(): {
  response: Response;
  push: (text: string) => void;
  close: () => void;
} {
  let controller: ReadableStreamDefaultController<Uint8Array>;
  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({ start: (c) => (controller = c) });
  return {
    response: new Response(stream, { status: 200 }),
    push: (text) => controller.enqueue(encoder.encode(text)),
    close: () => controller.close(),
  };
}

const tick = (): Promise<void> => new Promise((resolve) => setTimeout(resolve));

describe('AgentChatService', () => {
  let service: AgentChatService;
  let fetchSpy: jasmine.Spy<typeof fetch>;
  let messages: AgentChatMessage[];
  let loading: boolean;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideMockStore({
          selectors: [{ selector: fromConfig.selectBackendApiRoot, value: '/api' }],
        }),
      ],
    });
    fetchSpy = spyOn(window, 'fetch');
    service = TestBed.inject(AgentChatService);
    service.messages$.subscribe((value) => (messages = value));
    service.loading$.subscribe((value) => (loading = value));
  });

  function requestBody(call: number): any {
    return JSON.parse(fetchSpy.calls.argsFor(call)[1].body as string);
  }

  it('should show live steps, then the reply, and send the history on the next turn', async () => {
    const stream = controllableResponse();
    fetchSpy.and.resolveTo(stream.response);

    const sending = service.send('Hello');
    expect(loading).toBeTrue();
    await tick();
    expect(fetchSpy.calls.argsFor(0)[0]).toBe('/api/agent/chat');
    expect(requestBody(0)).toEqual({ message: 'Hello', history: [] });

    const startEvent = sseText(['tool_start', { id: '1', name: 'validate_scenario' }]);
    stream.push(startEvent.slice(0, 20));
    await tick();
    expect(messages.length).toBe(1);

    stream.push(startEvent.slice(20));
    await tick();
    expect(messages[1]).toEqual({
      role: 'agent',
      text: '',
      steps: [{ id: '1', label: 'Validate scenario', status: 'running' }],
      pending: true,
    });

    stream.push(
      sseText(
        ['tool_end', { id: '1', name: 'validate_scenario', isError: false }],
        ['done', { message: 'Valid.', history: ['h1'] }]
      )
    );
    stream.close();
    await sending;

    expect(loading).toBeFalse();
    expect(messages).toEqual([
      { role: 'user', text: 'Hello' },
      {
        role: 'agent',
        text: 'Valid.',
        steps: [{ id: '1', label: 'Validate scenario', status: 'done', error: undefined }],
        pending: false,
      },
    ]);

    fetchSpy.and.resolveTo(sseResponse(['done', { message: 'Ok', history: ['h1', 'h2'] }]));
    await service.send('Again');
    expect(requestBody(1)).toEqual({ message: 'Again', history: ['h1'] });
    expect(messages[3]).toEqual({ role: 'agent', text: 'Ok', steps: [], pending: false });
  });

  it('should ignore empty messages and messages sent while loading', async () => {
    fetchSpy.and.resolveTo(sseResponse(['done', { message: 'Done', history: [] }]));

    await service.send('   ');
    expect(fetchSpy).not.toHaveBeenCalled();

    const first = service.send('First');
    await service.send('Second');
    await first;
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(messages.map((m) => m.text)).toEqual(['First', 'Done']);
  });

  it('should show the error of a rejected request', async () => {
    fetchSpy.and.resolveTo(
      new Response(JSON.stringify({ error: 'Message is too long' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      })
    );

    await service.send('Hello');

    expect(loading).toBeFalse();
    expect(messages[1]).toEqual({ role: 'error', text: 'Message is too long' });
  });

  it('should keep completed steps and show the error of a failed turn', async () => {
    fetchSpy.and.resolveTo(
      sseResponse(
        ['tool_start', { id: '1', name: 'get_operation' }],
        ['tool_end', { id: '1', name: 'get_operation', isError: true, error: 'Not found' }],
        ['tool_start', { id: '2', name: 'get_operation' }],
        ['error', { error: 'model unavailable' }]
      )
    );

    await service.send('Hello');

    expect(messages[1].pending).toBeFalse();
    expect(messages[1].steps.map(({ status, error }) => [status, error])).toEqual([
      ['error', 'Not found'],
      ['error', undefined],
    ]);
    expect(messages[2]).toEqual({ role: 'error', text: 'model unavailable' });
  });

  it('should show an error when the stream ends before the agent finishes', async () => {
    fetchSpy.and.resolveTo(sseResponse());

    await service.send('Hello');

    expect(messages[1].role).toBe('error');
  });

  it('should reset the conversation and abort a pending request', async () => {
    let signal: AbortSignal;
    fetchSpy.and.callFake(
      (_url, init) =>
        new Promise<Response>((_resolve, reject) => {
          signal = init.signal;
          signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')));
        })
    );

    const sending = service.send('Hello');
    await tick();
    service.reset();
    await sending;

    expect(signal.aborted).toBeTrue();
    expect(messages).toEqual([]);
    expect(loading).toBeFalse();

    fetchSpy.and.resolveTo(sseResponse(['done', { message: 'Ok', history: [] }]));
    await service.send('New');
    expect(requestBody(1).history).toEqual([]);
  });

  it('should keep the latest scenario and solution, send them each turn, and clear them', async () => {
    let scenario: unknown;
    let solution: unknown;
    service.scenario$.subscribe((value) => (scenario = value));
    service.solution$.subscribe((value) => (solution = value));
    const demo = { model: { vehicles: [{}], shipments: [{}] } };
    const solved = { routes: [{ vehicleIndex: 0 }] };
    fetchSpy.and.resolveTo(
      sseResponse(
        ['tool_start', { id: '1', name: 'update_scenario' }],
        ['scenario', { scenario: demo }],
        ['tool_end', { id: '1', name: 'update_scenario', isError: false }],
        ['tool_start', { id: '2', name: 'solve_scenario' }],
        ['solution', { solution: solved }],
        ['tool_end', { id: '2', name: 'solve_scenario', isError: false }],
        ['done', { message: 'Solved.', history: ['h1'] }]
      )
    );

    await service.send('Build and solve a demo');
    expect(scenario).toEqual(demo);
    expect(solution).toEqual(solved);

    const changed = { model: { vehicles: [{}, {}], shipments: [{}] } };
    fetchSpy.and.resolveTo(
      sseResponse(['scenario', { scenario: changed }], ['done', { message: 'Ok', history: [] }])
    );
    await service.send('Add a vehicle');
    expect(requestBody(1)).toEqual({
      message: 'Add a vehicle',
      history: ['h1'],
      scenario: demo,
      solution: solved,
    });
    expect(scenario).toEqual(changed);
    expect(solution).toBeNull();

    service.reset();
    expect(scenario).toBeNull();
  });

  it('should clear the solution alone, or the scenario together with its solution', async () => {
    let scenario: unknown;
    let solution: unknown;
    service.scenario$.subscribe((value) => (scenario = value));
    service.solution$.subscribe((value) => (solution = value));
    const demo = { model: { vehicles: [{}], shipments: [{}] } };
    const solved = { routes: [{ vehicleIndex: 0 }] };
    const solvedResponse = (): Response =>
      sseResponse(
        ['scenario', { scenario: demo }],
        ['solution', { solution: solved }],
        ['done', { message: 'Solved.', history: ['h1'] }]
      );

    fetchSpy.and.resolveTo(solvedResponse());
    await service.send('Build and solve');
    service.clearSolution();
    expect(scenario).toEqual(demo);
    expect(solution).toBeNull();

    fetchSpy.and.resolveTo(solvedResponse());
    await service.send('Build and solve again');
    service.clearScenario();
    expect(scenario).toBeNull();
    expect(solution).toBeNull();

    fetchSpy.and.resolveTo(sseResponse(['done', { message: 'Ok', history: [] }]));
    await service.send('Hi');
    expect(requestBody(2)).toEqual({ message: 'Hi', history: ['h1'] });
  });

  it('should label agent steps', () => {
    expect(agentStepLabel({ id: '1', name: 'update_scenario' })).toBe('Update scenario');
    expect(agentStepLabel({ id: '1', name: 'validate_scenario' })).toBe('Validate scenario');
    expect(agentStepLabel({ id: '1', name: 'solve_scenario' })).toBe('Solve scenario (billable)');
    expect(
      agentStepLabel({
        id: '1',
        name: 'read_skill_reference',
        reference: 'references/vehicle_fleet.md',
      })
    ).toBe('Read reference: vehicle_fleet.md');
  });
});
