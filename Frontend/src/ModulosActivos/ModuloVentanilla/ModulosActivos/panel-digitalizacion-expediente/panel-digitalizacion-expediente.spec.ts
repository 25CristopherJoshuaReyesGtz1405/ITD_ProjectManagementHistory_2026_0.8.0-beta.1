import { ComponentFixture, TestBed } from '@angular/core/testing';
import { PanelDigitalizacionExpediente } from './panel-digitalizacion-expediente';

describe('PanelDigitalizacionExpediente', () => {
  let component: PanelDigitalizacionExpediente;
  let fixture: ComponentFixture<PanelDigitalizacionExpediente>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PanelDigitalizacionExpediente],
    }).compileComponents();

    fixture = TestBed.createComponent(PanelDigitalizacionExpediente);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
