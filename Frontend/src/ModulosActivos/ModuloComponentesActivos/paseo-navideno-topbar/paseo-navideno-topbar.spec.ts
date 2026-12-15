import { ComponentFixture, TestBed } from '@angular/core/testing';
import { PaseoNavidenoTopbar } from './paseo-navideno-topbar';

describe('PaseoNavidenoTopbar', () => {
  let component: PaseoNavidenoTopbar;
  let fixture: ComponentFixture<PaseoNavidenoTopbar>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PaseoNavidenoTopbar],
    }).compileComponents();

    fixture = TestBed.createComponent(PaseoNavidenoTopbar);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
