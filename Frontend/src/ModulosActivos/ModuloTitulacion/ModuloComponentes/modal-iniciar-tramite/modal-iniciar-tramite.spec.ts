import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ModalIniciarTramite } from './modal-iniciar-tramite';

describe('ModalIniciarTramite', () => {
  let component: ModalIniciarTramite;
  let fixture: ComponentFixture<ModalIniciarTramite>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ModalIniciarTramite],
    }).compileComponents();

    fixture = TestBed.createComponent(ModalIniciarTramite);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
