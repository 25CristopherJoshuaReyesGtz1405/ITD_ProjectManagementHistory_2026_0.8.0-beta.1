import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ModalValidarCurpRenapo } from './modal-validar-curp-renapo';

describe('ModalValidarCurpRenapo', () => {
  let component: ModalValidarCurpRenapo;
  let fixture: ComponentFixture<ModalValidarCurpRenapo>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ModalValidarCurpRenapo],
    }).compileComponents();

    fixture = TestBed.createComponent(ModalValidarCurpRenapo);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
