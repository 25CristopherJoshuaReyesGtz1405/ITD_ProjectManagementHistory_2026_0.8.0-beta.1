import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ModalArbitrajeEjecutivoAdmin } from './modal-arbitraje-ejecutivo-admin';

describe('ModalArbitrajeEjecutivoAdmin', () => {
  let component: ModalArbitrajeEjecutivoAdmin;
  let fixture: ComponentFixture<ModalArbitrajeEjecutivoAdmin>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ModalArbitrajeEjecutivoAdmin],
    }).compileComponents();

    fixture = TestBed.createComponent(ModalArbitrajeEjecutivoAdmin);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
