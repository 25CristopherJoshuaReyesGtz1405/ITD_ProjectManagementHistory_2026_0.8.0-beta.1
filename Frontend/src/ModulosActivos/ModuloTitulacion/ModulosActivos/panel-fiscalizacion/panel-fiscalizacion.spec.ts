import { ComponentFixture, TestBed } from '@angular/core/testing';
import { PanelFiscalizacion } from './panel-fiscalizacion';

describe('PanelFiscalizacion', () => {
  let component: PanelFiscalizacion;
  let fixture: ComponentFixture<PanelFiscalizacion>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PanelFiscalizacion],
    }).compileComponents();

    fixture = TestBed.createComponent(PanelFiscalizacion);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
