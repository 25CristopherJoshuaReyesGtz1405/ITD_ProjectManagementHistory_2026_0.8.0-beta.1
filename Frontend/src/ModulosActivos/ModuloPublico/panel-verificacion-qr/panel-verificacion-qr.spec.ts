import { ComponentFixture, TestBed } from '@angular/core/testing';
import { PanelVerificacionQr } from './panel-verificacion-qr';

describe('PanelVerificacionQr', () => {
  let component: PanelVerificacionQr;
  let fixture: ComponentFixture<PanelVerificacionQr>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PanelVerificacionQr],
    }).compileComponents();

    fixture = TestBed.createComponent(PanelVerificacionQr);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
