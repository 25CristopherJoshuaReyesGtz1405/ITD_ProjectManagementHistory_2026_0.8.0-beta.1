import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ModalResolucionSoporteFinopsAdmin } from './modal-resolucion-soporte-finops-admin';

describe('ModalResolucionSoporteFinopsAdmin', () => {
  let component: ModalResolucionSoporteFinopsAdmin;
  let fixture: ComponentFixture<ModalResolucionSoporteFinopsAdmin>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ModalResolucionSoporteFinopsAdmin],
    }).compileComponents();

    fixture = TestBed.createComponent(ModalResolucionSoporteFinopsAdmin);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
