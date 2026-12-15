import { ComponentFixture, TestBed } from '@angular/core/testing';
import { IndicadorConectividadSigah } from './indicador-conectividad-sigah';

describe('IndicadorConectividadSigah', () => {
  let component: IndicadorConectividadSigah;
  let fixture: ComponentFixture<IndicadorConectividadSigah>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [IndicadorConectividadSigah],
    }).compileComponents();

    fixture = TestBed.createComponent(IndicadorConectividadSigah);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
