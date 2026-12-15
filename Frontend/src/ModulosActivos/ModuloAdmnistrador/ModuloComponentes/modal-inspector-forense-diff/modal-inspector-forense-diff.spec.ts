import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ModalInspectorForenseDiff } from './modal-inspector-forense-diff';

describe('ModalInspectorForenseDiff', () => {
  let component: ModalInspectorForenseDiff;
  let fixture: ComponentFixture<ModalInspectorForenseDiff>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ModalInspectorForenseDiff],
    }).compileComponents();

    fixture = TestBed.createComponent(ModalInspectorForenseDiff);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
