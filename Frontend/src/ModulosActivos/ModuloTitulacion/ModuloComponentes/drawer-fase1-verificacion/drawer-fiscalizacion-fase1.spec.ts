import { ComponentFixture, TestBed } from '@angular/core/testing';
import { DrawerFiscalizacionFase1 } from './drawer-fiscalizacion-fase1';

describe('DrawerFiscalizacionFase1', () => {
  let component: DrawerFiscalizacionFase1;
  let fixture: ComponentFixture<DrawerFiscalizacionFase1>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [DrawerFiscalizacionFase1],
    }).compileComponents();

    fixture = TestBed.createComponent(DrawerFiscalizacionFase1);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
