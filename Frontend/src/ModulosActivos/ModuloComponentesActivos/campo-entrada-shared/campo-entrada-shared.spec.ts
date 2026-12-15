import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

import { CampoEntradaShared } from './campo-entrada-shared';
import { curpMatematicaValidator } from '../../../ConfiguracionesActivas/Utilidades/validador-curp-mx.util';

@Component({
  standalone: true,
  imports: [ReactiveFormsModule, CampoEntradaShared],
  template: `
    <form [formGroup]="form">
      <app-campo-entrada-shared
        label="CURP Oficial"
        type="text"
        iconClass="bi bi-person-vcard"
        formControlName="curp"
        (valueChange)="ultimoValorCurp = $event"
      ></app-campo-entrada-shared>

      <app-campo-entrada-shared
        label="Clave de Acceso"
        type="password"
        formControlName="clave"
        (capsLockChange)="capsActivo = $event"
      ></app-campo-entrada-shared>
    </form>
  `,
})
class HostFormularioValidacion {
  public form: FormGroup;
  public ultimoValorCurp = '';
  public capsActivo: boolean | null = null;

  constructor(fb: FormBuilder) {
    this.form = fb.group({
      curp: ['', [Validators.required, curpMatematicaValidator()]],
      clave: ['', [Validators.required, Validators.minLength(6)]],
    });
  }
}

describe('CampoEntradaShared (ControlValueAccessor, Validaciones de Texto y UX)', () => {
  let fixture: ComponentFixture<HostFormularioValidacion>;
  let host: HostFormularioValidacion;
  let errorSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(async () => {
    errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    await TestBed.configureTestingModule({
      imports: [HostFormularioValidacion],
    }).compileComponents();

    fixture = TestBed.createComponent(HostFormularioValidacion);
    host = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
  });

  afterEach(() => {
    errorSpy.mockRestore();
  });

  it('se integra con Reactive Forms sin disparar el error NG01354 en consola', () => {
    const erroresAngular = errorSpy.mock.calls
      .map((args: any[]) => args.join(' '))
      .filter((msg: string | string[]) => msg.includes('NG01354'));

    expect(erroresAngular).toEqual([]);
  });

  it('propaga la escritura del usuario al FormControl, dispara validadores de CURP y marca touched en blur', () => {
    const inputs = fixture.nativeElement.querySelectorAll('input.form-input') as NodeListOf<HTMLInputElement>;
    const inputCurp = inputs[0];
    const ctrlCurp = host.form.get('curp')!;

    // 1. Estado inicial: requerido e intocado
    expect(ctrlCurp.invalid).toBe(true);
    expect(ctrlCurp.hasError('required')).toBe(true);
    expect(ctrlCurp.touched).toBe(false);

    // 2. Usuario teclea una CURP con dígito verificador alterado
    inputCurp.value = 'ROGA960229HDGRMN09';
    inputCurp.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    expect(ctrlCurp.value).toBe('ROGA960229HDGRMN09');
    expect(host.ultimoValorCurp).toBe('ROGA960229HDGRMN09');
    expect(ctrlCurp.hasError('curpMatematica')).toBe(true);

    // 3. Usuario corrige la CURP a valor válido
    inputCurp.value = 'ROGA960229HDGRMN08';
    inputCurp.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    expect(ctrlCurp.valid).toBe(true);

    // 4. Al perder foco (blur) debe marcar el control padre como touched
    inputCurp.dispatchEvent(new Event('blur'));
    fixture.detectChanges();
    expect(ctrlCurp.touched).toBe(true);
  });

  it('sanitiza null/undefined al hacer reset() y sincroniza disable()/enable() en el input nativo', async () => {
    const inputs = fixture.nativeElement.querySelectorAll('input.form-input') as NodeListOf<HTMLInputElement>;
    const inputCurp = inputs[0];
    const ctrlCurp = host.form.get('curp')!;

    ctrlCurp.setValue(null);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(inputCurp.value).toBe('');

    ctrlCurp.disable();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(inputCurp.disabled).toBe(true);

    ctrlCurp.enable();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(inputCurp.disabled).toBe(false);
  });

  it('alterna visibilidad únicamente en campos password, usa type="button" y detiene propagación del clic', () => {
    const wrappers = fixture.nativeElement.querySelectorAll('.input-wrapper') as NodeListOf<HTMLElement>;
    const btnOjoEnTexto = wrappers[0].querySelector('button.btn-toggle-pwd');
    const btnOjoEnPassword = wrappers[1].querySelector('button.btn-toggle-pwd') as HTMLButtonElement | null;
    const inputClave = wrappers[1].querySelector('input.form-input') as HTMLInputElement;

    expect(btnOjoEnTexto).toBeNull();
    expect(btnOjoEnPassword).not.toBeNull();
    expect(btnOjoEnPassword?.type).toBe('button');
    expect(inputClave.type).toBe('password');

    // Simula clic verificando que no burbujee hacia el formulario
    const clicEvento = new MouseEvent('click', { bubbles: true });
    const stopSpy = vi.spyOn(clicEvento, 'stopPropagation');
    btnOjoEnPassword!.dispatchEvent(clicEvento);
    fixture.detectChanges();

    expect(stopSpy).toHaveBeenCalledTimes(1);
    expect(inputClave.type).toBe('text');

    // Segundo clic vuelve a ocultar la contraseña
    btnOjoEnPassword!.click();
    fixture.detectChanges();
    expect(inputClave.type).toBe('password');
  });

  it('detecta activación/desactivación de CapsLock en keydown y keyup y valida longitud mínima en clave', () => {
    const inputs = fixture.nativeElement.querySelectorAll('input.form-input') as NodeListOf<HTMLInputElement>;
    const inputClave = inputs[1];
    const ctrlClave = host.form.get('clave')!;

    // Clave demasiado corta
    inputClave.value = '12345';
    inputClave.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(ctrlClave.hasError('minlength')).toBe(true);

    // Clave válida
    inputClave.value = 'ClaveSegura2026';
    inputClave.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(ctrlClave.valid).toBe(true);

    // Simula tecla con Bloq Mayús activo
    const evCapsOn = new KeyboardEvent('keydown', { key: 'A' });
    vi.spyOn(evCapsOn, 'getModifierState').mockReturnValue(true);
    inputClave.dispatchEvent(evCapsOn);
    fixture.detectChanges();
    expect(host.capsActivo).toBe(true);

    // Simula tecla con Bloq Mayús inactivo
    const evCapsOff = new KeyboardEvent('keyup', { key: 'a' });
    vi.spyOn(evCapsOff, 'getModifierState').mockReturnValue(false);
    inputClave.dispatchEvent(evCapsOff);
    fixture.detectChanges();
    expect(host.capsActivo).toBe(false);
  });
});