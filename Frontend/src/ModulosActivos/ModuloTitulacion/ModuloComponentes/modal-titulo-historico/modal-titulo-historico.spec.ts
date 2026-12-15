import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ModalTituloHistorico } from './modal-titulo-historico';

describe('ModalTituloHistorico', () => {
  let component: ModalTituloHistorico;
  let fixture: ComponentFixture<ModalTituloHistorico>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ModalTituloHistorico],
    }).compileComponents();

    fixture = TestBed.createComponent(ModalTituloHistorico);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
