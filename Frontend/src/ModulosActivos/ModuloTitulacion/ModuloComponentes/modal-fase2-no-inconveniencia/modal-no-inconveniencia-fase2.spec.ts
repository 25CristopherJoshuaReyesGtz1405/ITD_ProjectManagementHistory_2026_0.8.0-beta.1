import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ModalNoInconvenienciaFase2 } from './modal-no-inconveniencia-fase2';

describe('ModalNoInconvenienciaFase2', () => {
  let component: ModalNoInconvenienciaFase2;
  let fixture: ComponentFixture<ModalNoInconvenienciaFase2>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ModalNoInconvenienciaFase2],
    }).compileComponents();

    fixture = TestBed.createComponent(ModalNoInconvenienciaFase2);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
