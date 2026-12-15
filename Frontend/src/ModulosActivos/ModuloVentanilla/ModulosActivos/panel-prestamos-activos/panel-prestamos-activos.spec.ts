import { ComponentFixture, TestBed } from '@angular/core/testing';
import { PanelPrestamosActivos } from './panel-prestamos-activos';

describe('PanelPrestamosActivos', () => {
  let component: PanelPrestamosActivos;
  let fixture: ComponentFixture<PanelPrestamosActivos>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PanelPrestamosActivos],
    }).compileComponents();

    fixture = TestBed.createComponent(PanelPrestamosActivos);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
