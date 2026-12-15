import { ComponentFixture, TestBed } from '@angular/core/testing';
import { PanelSuperiorTitulacion } from './panel-superior-titulacion';

describe('PanelSuperiorTitulacion', () => {
  let component: PanelSuperiorTitulacion;
  let fixture: ComponentFixture<PanelSuperiorTitulacion>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PanelSuperiorTitulacion],
    }).compileComponents();

    fixture = TestBed.createComponent(PanelSuperiorTitulacion);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
