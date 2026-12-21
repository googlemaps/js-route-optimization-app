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
import { combineLatest, Subscription } from 'rxjs';
import { map, take } from 'rxjs/operators';
import Split from 'split.js';
import { State } from 'src/app/reducers';
import { MapInitializeEvent } from '../../containers/map-wrapper/map-wrapper.component';
import { selectMapOptions } from '../../selectors/config.selectors';
import { AgentChatService } from '../../services/agent-chat.service';
import { ChatMapLayer } from '../../services/chat-map-layer.service';
import { MapService } from '../../services/map.service';

@Component({
  selector: 'app-chat-page',
  templateUrl: './chat-page.component.html',
  styleUrls: ['./chat-page.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [MapService, ChatMapLayer],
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
  readonly scenario$ = this.chat.scenario$;
  readonly solution$ = this.chat.solution$;
  draft = '';
  private split?: Split.Instance;
  private mapSubscription?: Subscription;

  constructor(
    private store: Store<State>,
    private zone: NgZone,
    private chat: AgentChatService,
    private chatMapLayer: ChatMapLayer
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

  clearScenario(): void {
    this.chat.clearScenario();
  }

  clearSolution(): void {
    this.chat.clearSolution();
  }

  onMapInitialize({ map: chatMap }: MapInitializeEvent): void {
    this.chatMapLayer.setMap(chatMap);
    this.mapSubscription = combineLatest([this.scenario$, this.solution$]).subscribe(
      ([scenario, solution]) => this.chatMapLayer.render(scenario, solution)
    );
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
    this.mapSubscription?.unsubscribe();
  }
}
