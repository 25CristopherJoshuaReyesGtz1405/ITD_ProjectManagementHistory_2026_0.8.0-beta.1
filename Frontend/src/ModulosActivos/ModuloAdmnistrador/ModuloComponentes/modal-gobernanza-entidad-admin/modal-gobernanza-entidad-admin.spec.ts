import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ModalGobernanzaEntidadAdmin } from './modal-gobernanza-entidad-admin';

describe('ModalGobernanzaEntidadAdmin', () => {
  let component: ModalGobernanzaEntidadAdmin;
  let fixture: ComponentFixture<ModalGobernanzaEntidadAdmin>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ModalGobernanzaEntidadAdmin],
    }).compileComponents();

    fixture = TestBed.createComponent(ModalGobernanzaEntidadAdmin);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
