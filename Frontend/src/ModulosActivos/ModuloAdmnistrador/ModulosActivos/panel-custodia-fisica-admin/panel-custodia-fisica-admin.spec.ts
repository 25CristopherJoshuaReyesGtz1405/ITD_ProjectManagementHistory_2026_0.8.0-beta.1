import { ComponentFixture, TestBed } from '@angular/core/testing';
import { PanelCustodiaFisicaAdmin } from './panel-custodia-fisica-admin';

describe('PanelCustodiaFisicaAdmin', () => {
  let component: PanelCustodiaFisicaAdmin;
  let fixture: ComponentFixture<PanelCustodiaFisicaAdmin>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PanelCustodiaFisicaAdmin],
    }).compileComponents();

    fixture = TestBed.createComponent(PanelCustodiaFisicaAdmin);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
