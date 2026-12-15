import { ComponentFixture, TestBed } from '@angular/core/testing';
import { PanelSoporteTecnico } from './panel-soporte-tecnico';

describe('PanelSoporteTecnico', () => {
  let component: PanelSoporteTecnico;
  let fixture: ComponentFixture<PanelSoporteTecnico>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PanelSoporteTecnico],
    }).compileComponents();

    fixture = TestBed.createComponent(PanelSoporteTecnico);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
