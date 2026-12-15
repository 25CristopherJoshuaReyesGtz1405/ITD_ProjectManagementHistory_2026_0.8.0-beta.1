import { ComponentFixture, TestBed } from '@angular/core/testing';
import { PanelPrincipalTitulacion } from './panel-principal-titulacion';

describe('PanelPrincipalTitulacion', () => {
  let component: PanelPrincipalTitulacion;
  let fixture: ComponentFixture<PanelPrincipalTitulacion>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PanelPrincipalTitulacion],
    }).compileComponents();

    fixture = TestBed.createComponent(PanelPrincipalTitulacion);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
