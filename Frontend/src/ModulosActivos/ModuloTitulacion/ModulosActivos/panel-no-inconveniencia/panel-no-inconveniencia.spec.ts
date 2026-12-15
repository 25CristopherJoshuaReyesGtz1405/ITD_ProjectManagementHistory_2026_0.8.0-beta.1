import { ComponentFixture, TestBed } from '@angular/core/testing';
import { PanelNoInconveniencia } from './panel-no-inconveniencia';

describe('PanelNoInconveniencia', () => {
  let component: PanelNoInconveniencia;
  let fixture: ComponentFixture<PanelNoInconveniencia>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PanelNoInconveniencia],
    }).compileComponents();

    fixture = TestBed.createComponent(PanelNoInconveniencia);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
