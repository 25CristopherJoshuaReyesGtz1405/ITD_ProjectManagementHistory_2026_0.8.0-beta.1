import { ComponentFixture, TestBed } from '@angular/core/testing';
import { PanelLateralAdministrador } from './panel-lateral-administrador';

describe('PanelLateralAdministrador', () => {
  let component: PanelLateralAdministrador;
  let fixture: ComponentFixture<PanelLateralAdministrador>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PanelLateralAdministrador],
    }).compileComponents();

    fixture = TestBed.createComponent(PanelLateralAdministrador);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
