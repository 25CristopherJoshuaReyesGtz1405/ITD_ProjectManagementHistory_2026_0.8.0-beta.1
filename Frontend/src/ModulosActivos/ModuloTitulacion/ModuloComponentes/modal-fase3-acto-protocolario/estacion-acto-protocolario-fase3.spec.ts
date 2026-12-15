import { ComponentFixture, TestBed } from '@angular/core/testing';
import { EstacionActoProtocolarioFase3 } from './estacion-acto-protocolario-fase3';

describe('EstacionActoProtocolarioFase3', () => {
  let component: EstacionActoProtocolarioFase3;
  let fixture: ComponentFixture<EstacionActoProtocolarioFase3>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [EstacionActoProtocolarioFase3],
    }).compileComponents();

    fixture = TestBed.createComponent(EstacionActoProtocolarioFase3);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
