import { ComponentFixture, TestBed } from '@angular/core/testing';
import { PanelSinodalActas } from './panel-sinodal-actas';

describe('PanelSinodalActas', () => {
  let component: PanelSinodalActas;
  let fixture: ComponentFixture<PanelSinodalActas>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PanelSinodalActas],
    }).compileComponents();

    fixture = TestBed.createComponent(PanelSinodalActas);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
