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

import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideMockStore } from '@ngrx/store/testing';
import * as fromConfig from '../selectors/config.selectors';
import { AgentChatMessage, AgentChatService } from './agent-chat.service';

describe('AgentChatService', () => {
  let service: AgentChatService;
  let http: HttpTestingController;
  let messages: AgentChatMessage[];
  let loading: boolean;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [HttpClientTestingModule],
      providers: [
        provideMockStore({
          selectors: [{ selector: fromConfig.selectBackendApiRoot, value: '/api' }],
        }),
      ],
    });
    service = TestBed.inject(AgentChatService);
    http = TestBed.inject(HttpTestingController);
    service.messages$.subscribe((value) => (messages = value));
    service.loading$.subscribe((value) => (loading = value));
  });

  afterEach(() => http.verify());

  it('should send messages and the previous history', () => {
    service.send('Hello');
    expect(loading).toBeTrue();
    const first = http.expectOne('/api/agent/chat');
    expect(first.request.body).toEqual({ message: 'Hello', history: [] });
    first.flush({ message: 'Hi there', history: ['h1'] });

    expect(loading).toBeFalse();
    expect(messages).toEqual([
      { role: 'user', text: 'Hello' },
      { role: 'agent', text: 'Hi there' },
    ]);

    service.send('Again');
    const second = http.expectOne('/api/agent/chat');
    expect(second.request.body).toEqual({ message: 'Again', history: ['h1'] });
    second.flush({ message: 'Ok', history: ['h1', 'h2'] });
  });

  it('should ignore empty messages and messages sent while loading', () => {
    service.send('   ');
    http.expectNone('/api/agent/chat');

    service.send('First');
    service.send('Second');
    http.expectOne('/api/agent/chat').flush({ message: 'Done', history: [] });
    expect(messages.map((m) => m.text)).toEqual(['First', 'Done']);
  });

  it('should add an error message when the request fails', () => {
    service.send('Hello');
    http
      .expectOne('/api/agent/chat')
      .flush({ error: 'model unavailable' }, { status: 500, statusText: 'Server Error' });

    expect(loading).toBeFalse();
    expect(messages[1]).toEqual({ role: 'error', text: 'model unavailable' });
  });

  it('should reset the conversation and cancel a pending request', () => {
    service.send('Hello');
    const pending = http.expectOne('/api/agent/chat');
    service.reset();

    expect(pending.cancelled).toBeTrue();
    expect(messages).toEqual([]);
    expect(loading).toBeFalse();

    service.send('New');
    const next = http.expectOne('/api/agent/chat');
    expect(next.request.body.history).toEqual([]);
    next.flush({ message: 'Ok', history: [] });
  });
});
