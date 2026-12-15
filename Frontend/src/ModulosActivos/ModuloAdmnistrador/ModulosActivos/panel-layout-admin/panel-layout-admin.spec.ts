import { ComponentFixture, TestBed } from '@angular/core/testing';
import { PanelLayoutAdmin } from './panel-layout-admin';

describe('PanelLayoutAdmin', () => {
  let component: PanelLayoutAdmin;
  let fixture: ComponentFixture<PanelLayoutAdmin>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PanelLayoutAdmin],
    }).compileComponents();

    fixture = TestBed.createComponent(PanelLayoutAdmin);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
