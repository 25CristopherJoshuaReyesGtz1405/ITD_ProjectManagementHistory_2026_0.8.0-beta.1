import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ModalImportadorHistorico } from './modal-importador-historico';

describe('ModalImportadorHistorico', () => {
  let component: ModalImportadorHistorico;
  let fixture: ComponentFixture<ModalImportadorHistorico>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ModalImportadorHistorico],
    }).compileComponents();

    fixture = TestBed.createComponent(ModalImportadorHistorico);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
