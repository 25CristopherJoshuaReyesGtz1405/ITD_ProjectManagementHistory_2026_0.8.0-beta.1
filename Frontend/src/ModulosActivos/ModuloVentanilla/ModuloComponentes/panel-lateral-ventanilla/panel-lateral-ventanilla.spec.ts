import { ComponentFixture, TestBed } from '@angular/core/testing';

import { PanellateralVentanilla } from './panel-lateral-ventanilla';

describe('PanellateralVentanilla', () => {
  let component: PanellateralVentanilla;
  let fixture: ComponentFixture<PanellateralVentanilla>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PanellateralVentanilla],
    }).compileComponents();

    fixture = TestBed.createComponent(PanellateralVentanilla);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
