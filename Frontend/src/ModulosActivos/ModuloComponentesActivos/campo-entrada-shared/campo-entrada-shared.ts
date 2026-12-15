import { Component, EventEmitter, Input, Output, forwardRef, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';

@Component({
  selector: 'app-campo-entrada-shared',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './campo-entrada-shared.html',
  styleUrls: ['./campo-entrada-shared.scss'],
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: forwardRef(() => CampoEntradaShared),
      multi: true,
    },
  ],
})
export class CampoEntradaShared implements ControlValueAccessor {
  @Input() label: string = 'Label';
  @Input() type: string = 'text';
  @Input() iconClass: string = '';
  @Input() autocomplete: string = 'off';

  private readonly _value = signal<string>('');
  private readonly _isDisabled = signal<boolean>(false);
  private readonly _mostrarPassword = signal<boolean>(false);

  @Input()
  get value(): string {
    return this._value();
  }
  set value(val: string | null | undefined) {
    this._value.set(val ?? '');
  }

  get isDisabled(): boolean {
    return this._isDisabled();
  }
  set isDisabled(val: boolean) {
    this._isDisabled.set(Boolean(val));
  }

  get mostrarPassword(): boolean {
    return this._mostrarPassword();
  }
  set mostrarPassword(val: boolean) {
    this._mostrarPassword.set(Boolean(val));
  }

  @Output() valueChange = new EventEmitter<string>();
  @Output() capsLockChange = new EventEmitter<boolean>();

  onChange: (value: string) => void = () => {};
  onTouched: () => void = () => {};

  get inputType(): string {
    if (this.type === 'password') {
      return this._mostrarPassword() ? 'text' : 'password';
    }
    return this.type;
  }

  toggleVisibilidadPassword(event: Event): void {
    event.stopPropagation();
    this._mostrarPassword.update((visible) => !visible);
  }

  verificarCapsLock(event: KeyboardEvent): void {
    if (event.getModifierState) {
      const activo = event.getModifierState('CapsLock');
      this.capsLockChange.emit(activo);
    }
  }

  writeValue(value: string | null | undefined): void {
    this._value.set(value ?? '');
  }

  registerOnChange(fn: (value: string) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  setDisabledState(isDisabled: boolean): void {
    this._isDisabled.set(Boolean(isDisabled));
  }

  onNativeInput(event: Event): void {
    const input = event.target as HTMLInputElement | null;
    this.onValueChange(input?.value ?? '');
  }

  onValueChange(newValue: string): void {
    const limpio = newValue ?? '';
    this._value.set(limpio);
    this.valueChange.emit(limpio);
    this.onChange(limpio);
  }
}