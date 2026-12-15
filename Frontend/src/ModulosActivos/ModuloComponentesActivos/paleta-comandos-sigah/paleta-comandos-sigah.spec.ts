import { ComponentFixture, TestBed } from '@angular/core/testing';
import { PaletaComandosSigah } from './paleta-comandos-sigah';

describe('PaletaComandosSigah', () => {
  let component: PaletaComandosSigah;
  let fixture: ComponentFixture<PaletaComandosSigah>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PaletaComandosSigah],
    }).compileComponents();

    fixture = TestBed.createComponent(PaletaComandosSigah);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
