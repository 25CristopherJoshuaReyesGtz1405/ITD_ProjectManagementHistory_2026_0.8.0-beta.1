import { ComponentFixture, TestBed } from '@angular/core/testing';
import { PanelAuditoriaBoveda } from './panel-auditoria-boveda';

describe('PanelAuditoriaBoveda', () => {
  let component: PanelAuditoriaBoveda;
  let fixture: ComponentFixture<PanelAuditoriaBoveda>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PanelAuditoriaBoveda],
    }).compileComponents();

    fixture = TestBed.createComponent(PanelAuditoriaBoveda);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
