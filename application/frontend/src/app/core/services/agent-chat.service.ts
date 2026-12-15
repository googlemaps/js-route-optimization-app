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

import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Store, select } from '@ngrx/store';
import { BehaviorSubject, Subscription } from 'rxjs';
import { finalize, first, mergeMap } from 'rxjs/operators';
import * as fromRoot from 'src/app/reducers';
import { selectBackendApiRoot } from '../selectors/config.selectors';

export interface AgentChatMessage {
  role: 'user' | 'agent' | 'error';
  text: string;
}

interface AgentChatResponse {
  message: string;
  history: unknown[];
}

@Injectable({
  providedIn: 'root',
})
export class AgentChatService {
  private readonly messagesSubject = new BehaviorSubject<AgentChatMessage[]>([]);
  private readonly loadingSubject = new BehaviorSubject<boolean>(false);
  private history: unknown[] = [];
  private request?: Subscription;

  readonly messages$ = this.messagesSubject.asObservable();
  readonly loading$ = this.loadingSubject.asObservable();

  constructor(private store: Store<fromRoot.State>, private http: HttpClient) {}

  send(message: string): void {
    const text = message.trim();
    if (!text || this.loadingSubject.value) {
      return;
    }

    this.addMessage({ role: 'user', text });
    this.loadingSubject.next(true);

    this.request = this.store
      .pipe(
        select(selectBackendApiRoot),
        first(),
        mergeMap((apiRoot) =>
          this.http.post<AgentChatResponse>(`${apiRoot}/agent/chat`, {
            message: text,
            history: this.history,
          })
        ),
        finalize(() => this.loadingSubject.next(false))
      )
      .subscribe({
        next: (response) => {
          this.history = response.history;
          this.addMessage({ role: 'agent', text: response.message });
        },
        error: (error: HttpErrorResponse) => {
          this.addMessage({ role: 'error', text: error.error?.error || error.message });
        },
      });
  }

  reset(): void {
    this.request?.unsubscribe();
    this.history = [];
    this.messagesSubject.next([]);
  }

  private addMessage(message: AgentChatMessage): void {
    this.messagesSubject.next([...this.messagesSubject.value, message]);
  }
}
