import { ComponentFixture, TestBed } from '@angular/core/testing';
import { PanelLateralTitulacion } from './panel-lateral-titulacion';

describe('PanelLateralTitulacion', () => {
  let component: PanelLateralTitulacion;
  let fixture: ComponentFixture<PanelLateralTitulacion>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PanelLateralTitulacion],
    }).compileComponents();

    fixture = TestBed.createComponent(PanelLateralTitulacion);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
