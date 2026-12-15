import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ExpedienteCard } from './expediente-card';

describe('ExpedienteCard', () => {
  let component: ExpedienteCard;
  let fixture: ComponentFixture<ExpedienteCard>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ExpedienteCard],
    }).compileComponents();

    fixture = TestBed.createComponent(ExpedienteCard);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
