/*
Copyright 2024 Google LLC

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

import { Component, EventEmitter, Input, Output } from '@angular/core';
import { HttpClientTestingModule } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { FormsModule } from '@angular/forms';
import { Actions } from '@ngrx/effects';
import { provideMockActions } from '@ngrx/effects/testing';
import { By } from '@angular/platform-browser';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { MockStore, provideMockStore } from '@ngrx/store/testing';
import { EMPTY, Observable } from 'rxjs';
import { MaterialModule } from 'src/app/material';
import { ChatPageComponent } from '../../components/chat-page/chat-page.component';
import { Page, WorkspaceMode } from '../../models';
import { selectMapOptions } from '../../selectors/config.selectors';
import DispatcherApiSelectors from '../../selectors/dispatcher-api.selectors';
import * as fromUI from '../../selectors/ui.selectors';
import { MapApiService } from '../../services/map-api.service';
import { MapService } from '../../services/map.service';
import { MapWrapperComponent } from '../map-wrapper/map-wrapper.component';
import { AppComponent } from './app.component';

@Component({
  selector: 'app-side-bar',
  template: '',
})
class MockSideBarComponent {}

@Component({
  selector: 'app-body',
  template: '',
})
class MockBodyComponent {
  @Input() page: Page;
  @Input() hasMap = false;
  @Input() loading = false;
  @Input() splitSizes: number[];
  @Output() splitSizesChange = new EventEmitter<number[]>();
}

@Component({
  selector: 'app-shared-defs',
  template: '',
})
class MockSharedDefsComponent {}

@Component({
  selector: 'app-top-bar',
  template: '',
})
export class MockTopBarComponent {
  @Input() started: boolean;
  @Input() workspaceMode: WorkspaceMode;
  @Output() workspaceModeChange = new EventEmitter<WorkspaceMode>();
}

describe('AppComponent', () => {
  const mapOptions: google.maps.MapOptions = { center: { lat: 48.86, lng: 2.35 }, zoom: 10 };
  let actions$: Observable<any>;
  let mapApiService: jasmine.SpyObj<MapApiService>;

  beforeEach(async () => {
    mapApiService = jasmine.createSpyObj<MapApiService>('MapApiService', ['initMap']);
    mapApiService.initMap.and.returnValue(EMPTY);
    spyOn(MapService.prototype, 'initViewDefault').and.returnValue(EMPTY);

    await TestBed.configureTestingModule({
      imports: [FormsModule, HttpClientTestingModule, MaterialModule, NoopAnimationsModule],
      declarations: [
        MockBodyComponent,
        MockSharedDefsComponent,
        MockSideBarComponent,
        MockTopBarComponent,
        AppComponent,
        ChatPageComponent,
        MapWrapperComponent,
      ],
      providers: [
        provideMockStore({
          selectors: [
            { selector: selectMapOptions, value: mapOptions },
            { selector: fromUI.selectStarted, value: false },
            { selector: fromUI.selectHasMap, value: false },
            { selector: DispatcherApiSelectors.selectOptimizeToursLoading, value: false },
            { selector: fromUI.selectPage, value: null },
            { selector: fromUI.selectSplitSizes, value: null },
          ],
        }),
        provideMockActions(() => actions$),
        { provide: MapApiService, useValue: mapApiService },
      ],
    }).compileComponents();

    actions$ = TestBed.inject(Actions);
  });

  it('keeps the existing body visible before the workspace starts', () => {
    const fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();

    const planner: HTMLElement = fixture.debugElement.query(By.css('.core-content')).nativeElement;
    expect(planner.hidden).toBeFalse();
    expect(fixture.debugElement.query(By.directive(MockBodyComponent))).not.toBeNull();
    expect(fixture.debugElement.query(By.directive(ChatPageComponent))).toBeNull();
  });

  it('opens Chat with a resizable split and initializes its own map from the app config', () => {
    TestBed.inject(MockStore).overrideSelector(fromUI.selectStarted, true);
    const fixture = TestBed.createComponent(AppComponent);
    const app: HTMLElement = fixture.nativeElement;
    app.style.width = '900px';
    app.style.height = '500px';
    fixture.detectChanges();

    fixture.debugElement
      .query(By.directive(MockTopBarComponent))
      .componentInstance.workspaceModeChange.emit('chat');
    fixture.detectChanges();

    const chatPane = app.querySelector<HTMLElement>('.chat-pane');
    const gutter = app.querySelector<HTMLElement>('.gutter-horizontal');
    const mapPane = app.querySelector<HTMLElement>('.map-pane');
    const mapWrapper = fixture.debugElement.query(By.directive(MapWrapperComponent));
    const mapElement: HTMLElement = mapWrapper.nativeElement;
    expect(mapPane.contains(mapElement)).toBeTrue();
    expect(mapElement.id).toBe('chat-map-container');
    expect(mapApiService.initMap).toHaveBeenCalledOnceWith(mapElement, mapOptions);
    expect(mapWrapper.injector.get(MapService)).not.toBe(TestBed.inject(MapService));

    const chatRect = chatPane.getBoundingClientRect();
    const gutterRect = gutter.getBoundingClientRect();
    const mapRect = mapPane.getBoundingClientRect();
    expect(chatRect.right).toBeCloseTo(gutterRect.left);
    expect(gutterRect.right).toBeCloseTo(mapRect.left);
    expect(chatRect.width).toBeCloseTo(mapRect.width);
    expect(chatRect.height).toBe(500);
    expect(mapRect.height).toBe(chatRect.height);
    expect(mapElement.getBoundingClientRect().height).toBe(mapRect.height);
    expect(gutterRect.height).toBe(chatRect.height);
    expect(gutterRect.width).toBe(15);
    expect(getComputedStyle(gutter).cursor).toBe('col-resize');

    const dragStart = gutterRect.left + gutterRect.width / 2;
    gutter.dispatchEvent(new MouseEvent('mousedown', { clientX: dragStart }));
    window.dispatchEvent(new MouseEvent('mousemove', { clientX: dragStart + 100 }));
    window.dispatchEvent(new MouseEvent('mouseup', { clientX: dragStart + 100 }));
    expect(chatPane.getBoundingClientRect().width - chatRect.width).toBeCloseTo(100, 0);
    expect(mapRect.width - mapPane.getBoundingClientRect().width).toBeCloseTo(100, 0);
  });

  it('switches between Planner and Chat without remounting the planner body', () => {
    TestBed.inject(MockStore).overrideSelector(fromUI.selectStarted, true);
    const fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();

    const topBar: MockTopBarComponent = fixture.debugElement.query(
      By.directive(MockTopBarComponent)
    ).componentInstance;
    const planner: HTMLElement = fixture.debugElement.query(By.css('.core-content')).nativeElement;
    const body = fixture.debugElement.query(By.directive(MockBodyComponent)).componentInstance;
    expect(topBar.workspaceMode).toBe('planner');
    expect(getComputedStyle(planner).display).toBe('flex');
    expect(fixture.debugElement.query(By.directive(ChatPageComponent))).toBeNull();

    topBar.workspaceModeChange.emit('chat');
    fixture.detectChanges();

    expect(topBar.workspaceMode).toBe('chat');
    expect(getComputedStyle(planner).display).toBe('none');
    expect(fixture.debugElement.query(By.css('app-chat-page form.composer'))).toBeTruthy();
    expect(fixture.debugElement.query(By.directive(MockBodyComponent)).componentInstance).toBe(
      body
    );

    topBar.workspaceModeChange.emit('planner');
    fixture.detectChanges();

    expect(topBar.workspaceMode).toBe('planner');
    expect(getComputedStyle(planner).display).toBe('flex');
    expect(fixture.debugElement.query(By.directive(ChatPageComponent))).toBeNull();
    expect(fixture.debugElement.query(By.directive(MockBodyComponent)).componentInstance).toBe(
      body
    );
  });
});
