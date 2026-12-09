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
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatButtonToggle, MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatIconModule, MatIconRegistry } from '@angular/material/icon';
import { By } from '@angular/platform-browser';

import { TopBarComponent } from './top-bar.component';
import { MockStore, provideMockStore } from '@ngrx/store/testing';
import { Component } from '@angular/core';
import { of } from 'rxjs';
import { FakeMatIconRegistry } from 'src/test/material-fakes';
import { DocumentationActions } from '../../actions';

@Component({
  selector: 'app-logo',
  template: '',
})
export class MockLogoComponent {}

@Component({
  selector: 'app-dataset',
  template: '',
})
export class MockDatasetComponent {}

describe('TopBarComponent', () => {
  let component: TopBarComponent;
  let fixture: ComponentFixture<TopBarComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [MatButtonToggleModule, MatIconModule],
      declarations: [TopBarComponent, MockLogoComponent, MockDatasetComponent],
      providers: [provideMockStore(), { provide: MatIconRegistry, useClass: FakeMatIconRegistry }],
    }).compileComponents();

    fixture = TestBed.createComponent(TopBarComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('workspaceMode', 'planner');
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('hides the workspace toggle and Help before the app starts', () => {
    expect(fixture.debugElement.query(By.css('.top-bar-actions'))).toBeNull();
  });

  it('reflects the selected mode and emits changes without dispatching an action', () => {
    fixture.componentRef.setInput('started', true);
    fixture.detectChanges();
    const dispatch = spyOn(TestBed.inject(MockStore), 'dispatch');
    const emitMode = spyOn(component.workspaceModeChange, 'emit');
    const [planner, chat] = fixture.debugElement.queryAll(By.directive(MatButtonToggle));
    const plannerToggle = planner.injector.get(MatButtonToggle);
    const chatToggle = chat.injector.get(MatButtonToggle);

    expect(plannerToggle.value).toBe('planner');
    expect(chatToggle.value).toBe('chat');
    expect(plannerToggle.checked).toBeTrue();

    const chatButton: HTMLButtonElement = chat.query(By.css('button')).nativeElement;
    chatButton.click();

    expect(emitMode).toHaveBeenCalledOnceWith('chat');
    expect(chatToggle.checked).toBeTrue();
    expect(plannerToggle.checked).toBeFalse();
    expect(dispatch).not.toHaveBeenCalled();
  });

  it('uses a light blue background and matches the Help icon color only for the selected option', () => {
    const svgNamespace = 'http://www.w3.org/2000/svg';
    const helpSvg = document.createElementNS(svgNamespace, 'svg');
    helpSvg.appendChild(document.createElementNS(svgNamespace, 'path'));
    spyOn(TestBed.inject(MatIconRegistry), 'getNamedSvgIcon').and.returnValue(of(helpSvg));

    fixture.componentRef.setInput('started', true);
    fixture.detectChanges();
    const [planner, chat] = fixture.debugElement.queryAll(By.directive(MatButtonToggle));
    const plannerElement: HTMLElement = planner.nativeElement;
    const chatElement: HTMLElement = chat.nativeElement;
    const plannerLabel: HTMLElement = planner.query(
      By.css('.mat-button-toggle-label-content')
    ).nativeElement;
    const chatLabel: HTMLElement = chat.query(
      By.css('.mat-button-toggle-label-content')
    ).nativeElement;
    const plannerIcon: HTMLElement = planner.query(By.css('mat-icon')).nativeElement;
    const chatIcon: HTMLElement = chat.query(By.css('mat-icon')).nativeElement;
    const helpPath: SVGPathElement = fixture.debugElement.query(
      By.css('.help-icon svg path')
    ).nativeElement;
    const blue = getComputedStyle(helpPath).fill;
    const lightBlue = 'rgb(243, 248, 255)';
    const unselectedColor = getComputedStyle(chatLabel).color;
    const unselectedBackground = getComputedStyle(chatElement).backgroundColor;

    expect(getComputedStyle(plannerElement).backgroundColor).toBe(lightBlue);
    expect(unselectedBackground).not.toBe(lightBlue);
    expect(getComputedStyle(plannerLabel).color).toBe(blue);
    expect(getComputedStyle(plannerIcon).color).toBe(blue);
    expect(unselectedColor).not.toBe(blue);
    expect(getComputedStyle(chatIcon).color).toBe(unselectedColor);

    const chatButton: HTMLButtonElement = chat.query(By.css('button')).nativeElement;
    chatButton.click();
    fixture.detectChanges();

    expect(getComputedStyle(chatElement).backgroundColor).toBe(lightBlue);
    expect(getComputedStyle(plannerElement).backgroundColor).toBe(unselectedBackground);
    expect(getComputedStyle(chatLabel).color).toBe(blue);
    expect(getComputedStyle(chatIcon).color).toBe(blue);
    expect(getComputedStyle(plannerLabel).color).toBe(unselectedColor);
    expect(getComputedStyle(plannerIcon).color).toBe(unselectedColor);
  });

  it('still opens Help when clicked', () => {
    fixture.componentRef.setInput('started', true);
    fixture.detectChanges();
    const dispatch = spyOn(TestBed.inject(MockStore), 'dispatch');

    fixture.debugElement.query(By.css('.help-icon')).triggerEventHandler('click');

    expect(dispatch).toHaveBeenCalledWith(DocumentationActions.open());
  });
});
