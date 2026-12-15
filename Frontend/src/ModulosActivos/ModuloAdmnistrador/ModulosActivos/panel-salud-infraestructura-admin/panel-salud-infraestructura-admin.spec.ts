import { ComponentFixture, TestBed } from '@angular/core/testing';
import { PanelSaludInfraestructuraAdmin } from './panel-salud-infraestructura-admin';

describe('PanelSaludInfraestructuraAdmin', () => {
  let component: PanelSaludInfraestructuraAdmin;
  let fixture: ComponentFixture<PanelSaludInfraestructuraAdmin>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PanelSaludInfraestructuraAdmin],
    }).compileComponents();

    fixture = TestBed.createComponent(PanelSaludInfraestructuraAdmin);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
