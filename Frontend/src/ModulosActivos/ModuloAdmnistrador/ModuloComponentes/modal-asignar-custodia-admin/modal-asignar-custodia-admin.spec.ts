import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ModalAsignarCustodiaAdmin } from './modal-asignar-custodia-admin';

describe('ModalAsignarCustodiaAdmin', () => {
  let component: ModalAsignarCustodiaAdmin;
  let fixture: ComponentFixture<ModalAsignarCustodiaAdmin>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ModalAsignarCustodiaAdmin],
    }).compileComponents();

    fixture = TestBed.createComponent(ModalAsignarCustodiaAdmin);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
