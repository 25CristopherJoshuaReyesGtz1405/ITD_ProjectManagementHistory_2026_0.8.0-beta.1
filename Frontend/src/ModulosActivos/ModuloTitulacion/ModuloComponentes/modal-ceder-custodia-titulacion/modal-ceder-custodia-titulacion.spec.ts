import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ModalCederCustodiaTitulacion } from './modal-ceder-custodia-titulacion';

describe('ModalCederCustodiaTitulacion', () => {
  let component: ModalCederCustodiaTitulacion;
  let fixture: ComponentFixture<ModalCederCustodiaTitulacion>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ModalCederCustodiaTitulacion],
    }).compileComponents();

    fixture = TestBed.createComponent(ModalCederCustodiaTitulacion);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
