import { ComponentFixture, TestBed } from '@angular/core/testing';
import { PanelExpedientesGenerales } from './panel-expedientes-generales';

describe('PanelExpedientesGenerales', () => {
  let component: PanelExpedientesGenerales;
  let fixture: ComponentFixture<PanelExpedientesGenerales>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PanelExpedientesGenerales],
    }).compileComponents();

    fixture = TestBed.createComponent(PanelExpedientesGenerales);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
