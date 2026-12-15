import { ComponentFixture, TestBed } from '@angular/core/testing';
import { PanelGobernanzaOperativa } from './panel-gobernanza-operativa';

describe('PanelGobernanzaOperativa', () => {
  let component: PanelGobernanzaOperativa;
  let fixture: ComponentFixture<PanelGobernanzaOperativa>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PanelGobernanzaOperativa],
    }).compileComponents();

    fixture = TestBed.createComponent(PanelGobernanzaOperativa);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
