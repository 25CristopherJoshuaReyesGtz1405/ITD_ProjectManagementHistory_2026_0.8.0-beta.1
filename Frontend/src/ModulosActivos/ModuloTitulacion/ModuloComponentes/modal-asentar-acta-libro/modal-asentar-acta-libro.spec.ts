import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ModalAsentarActaLibro } from './modal-asentar-acta-libro';

describe('ModalAsentarActaLibro', () => {
  let component: ModalAsentarActaLibro;
  let fixture: ComponentFixture<ModalAsentarActaLibro>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ModalAsentarActaLibro],
    }).compileComponents();

    fixture = TestBed.createComponent(ModalAsentarActaLibro);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
