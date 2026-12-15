import { ComponentFixture, TestBed } from '@angular/core/testing';
import { DrawerExpedienteDetalle } from './drawer-expediente-detalle';

describe('DrawerExpedienteDetalle', () => {
  let component: DrawerExpedienteDetalle;
  let fixture: ComponentFixture<DrawerExpedienteDetalle>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [DrawerExpedienteDetalle],
    }).compileComponents();

    fixture = TestBed.createComponent(DrawerExpedienteDetalle);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
