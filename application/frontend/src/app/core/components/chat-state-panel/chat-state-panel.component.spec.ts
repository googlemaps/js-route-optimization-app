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

import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatLegacyDialog as MatDialog } from '@angular/material/legacy-dialog';
import { By } from '@angular/platform-browser';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { of } from 'rxjs';
import { MaterialModule } from 'src/app/material';
import { FileService } from '../../services/file.service';
import { ChatJsonDialogComponent } from '../chat-json-dialog/chat-json-dialog.component';
import { ChatStatePanelComponent } from './chat-state-panel.component';

describe('ChatStatePanelComponent', () => {
  const scenario = { model: { vehicles: [{}, {}], shipments: [{}, {}, {}] } };
  const solution = {
    metrics: {
      totalCost: 282.4812,
      usedVehicleCount: 1,
      aggregatedRouteMetrics: {
        performedShipmentCount: 2,
        travelDistanceMeters: 19206,
        totalDuration: '25500s',
      },
    },
    skippedShipments: [{ index: 2 }],
  };
  let component: ChatStatePanelComponent;
  let fixture: ComponentFixture<ChatStatePanelComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [MaterialModule, NoopAnimationsModule],
      declarations: [ChatStatePanelComponent],
    }).compileComponents();
    fixture = TestBed.createComponent(ChatStatePanelComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('scenario', scenario);
    fixture.detectChanges();
  });

  function text(): string {
    return fixture.nativeElement.textContent.replace(/\s+/g, ' ');
  }

  it('should summarize the scenario and solution', () => {
    expect(text()).toContain('Scenario: 2 vehicles, 3 shipments');
    expect(fixture.debugElement.query(By.css('.totals'))).toBeNull();

    fixture.componentRef.setInput('solution', solution);
    fixture.detectChanges();

    expect(text()).toContain('Solved, total cost 282.48');
    const totals = fixture.debugElement.queryAll(By.css('.totals dd'));
    expect(totals.map((dd) => dd.nativeElement.textContent.trim())).toEqual([
      '282.48',
      '1 of 2',
      '2 of 3',
      '1',
      '19.2 km',
      '7h 5m',
    ]);
  });

  it('should emit clear events, disabled while the agent is working', () => {
    fixture.componentRef.setInput('solution', solution);
    fixture.detectChanges();
    const clearScenario = jasmine.createSpy('clearScenario');
    const clearSolution = jasmine.createSpy('clearSolution');
    component.clearScenario.subscribe(clearScenario);
    component.clearSolution.subscribe(clearSolution);

    fixture.debugElement.query(By.css('.clear-scenario')).nativeElement.click();
    fixture.debugElement.query(By.css('.clear-solution')).nativeElement.click();
    expect(clearScenario).toHaveBeenCalledTimes(1);
    expect(clearSolution).toHaveBeenCalledTimes(1);

    fixture.componentRef.setInput('disabled', true);
    fixture.detectChanges();
    expect(fixture.debugElement.query(By.css('.clear-scenario')).nativeElement.disabled).toBeTrue();
    expect(fixture.debugElement.query(By.css('.clear-solution')).nativeElement.disabled).toBeTrue();
  });

  it('should download the scenario alone, or zipped with the solution once solved', () => {
    const fileService = TestBed.inject(FileService);
    const download = spyOn(fileService, 'download');
    const zipBlob = new Blob(['zip']);
    const zip = spyOn(fileService, 'zip').and.returnValue(of(zipBlob));
    function downloadButton(): HTMLButtonElement {
      return fixture.debugElement.query(By.css('.download')).nativeElement;
    }

    downloadButton().click();
    expect(zip).not.toHaveBeenCalled();
    expect(download).toHaveBeenCalledWith(
      'scenario.json',
      [JSON.stringify(scenario, null, 2)],
      'application/json'
    );

    fixture.componentRef.setInput('solution', solution);
    fixture.detectChanges();
    downloadButton().click();
    expect(zip).toHaveBeenCalledWith({
      'scenario.json': JSON.stringify(scenario, null, 2),
      'solution.json': JSON.stringify(solution, null, 2),
    });
    expect(download).toHaveBeenCalledWith('scenario.zip', [zipBlob], 'application/zip');
    expect(fixture.debugElement.queryAll(By.css('.download')).length).toBe(1);
  });

  it('should show the formatted JSON in a dialog', () => {
    const open = spyOn(TestBed.inject(MatDialog), 'open');

    component.viewJson('Scenario', scenario);

    expect(open).toHaveBeenCalledWith(
      ChatJsonDialogComponent,
      jasmine.objectContaining({
        data: { title: 'Scenario', json: JSON.stringify(scenario, null, 2) },
      })
    );
  });
});
