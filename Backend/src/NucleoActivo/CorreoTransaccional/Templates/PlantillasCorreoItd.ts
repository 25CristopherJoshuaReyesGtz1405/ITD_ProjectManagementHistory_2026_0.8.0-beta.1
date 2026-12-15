import {
  PayloadCorreoBienvenidaOperador,
  PayloadCorreoKitB2B,
} from '../DTOs/CorreoTransaccionalDTOs.js';

export function escaparHtml(valor: string | number | undefined | null): string {
  return String(valor ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function envolverMarcoInstitucional(
  subtituloHeader: string,
  cuerpoHtml: string,
  avisoPie: string,
): string {
  return `
<!DOCTYPE html>
<html lang="es">
<head><meta charset="UTF-8" /></head>
<body style="margin:0;padding:24px;background-color:#f1f5f9;font-family:Roboto,Arial,Helvetica,sans-serif;color:#0f172a;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:620px;margin:0 auto;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #c5a059;">
    <tr>
      <td style="background:linear-gradient(135deg,#5a121c 0%,#3b070f 100%);padding:22px 28px;border-bottom:3px solid #c5a059;">
        <p style="margin:0;font-size:11px;font-weight:700;letter-spacing:0.8px;color:#fde68a;text-transform:uppercase;">
          Tecnológico Nacional de México • Instituto Tecnológico de Durango
        </p>
        <h1 style="margin:6px 0 0 0;font-size:20px;color:#ffffff;font-weight:800;">
          SIGAH v3.0 — Servicios Escolares
        </h1>
        <p style="margin:4px 0 0 0;font-size:13px;color:rgba(255,255,255,0.85);">
          ${escaparHtml(subtituloHeader)}
        </p>
      </td>
    </tr>
    <tr>
      <td style="padding:26px 28px;font-size:14px;line-height:1.6;color:#1e293b;">
        ${cuerpoHtml}
      </td>
    </tr>
    <tr>
      <td style="padding:16px 28px;background:#f8fafc;border-top:1px solid #e2e8f0;font-size:11px;color:#64748b;line-height:1.5;">
        ${escaparHtml(avisoPie)}
      </td>
    </tr>
  </table>
</body>
</html>`.trim();
}

export function construirPlantillaBienvenidaOperador(
  datos: PayloadCorreoBienvenidaOperador,
): { asunto: string; html: string; textoPlano: string } {
  const nombre = escaparHtml(datos.nombreCompleto);
  const email = escaparHtml(datos.emailDestino);
  const rol = escaparHtml(datos.rolAsignado);
  const depto = escaparHtml(datos.departamento);
  const pass = escaparHtml(datos.passwordTemporal);
  const url = escaparHtml(datos.urlAccesoSistema);

  const cuerpoHtml = `
    <p style="margin-top:0;">Estimado(a) <strong>${nombre}</strong>,</p>
    <p>
      La Jefatura del Departamento de Servicios Escolares ha aprovisionado tu cuenta oficial en el
      <strong>Sistema Integral de Gestión de Archivos Históricos (SIGAH v3.0)</strong>.
    </p>

    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:18px 0;background:#f8fafc;border:1px solid #cbd5e1;border-radius:10px;">
      <tr>
        <td style="padding:14px 18px;">
          <p style="margin:0 0 6px 0;"><strong>Rol RBAC asignado:</strong> <span style="color:#5a121c;font-weight:800;">${rol}</span></p>
          <p style="margin:0 0 6px 0;"><strong>Área de adscripción:</strong> ${depto}</p>
          <p style="margin:0 0 6px 0;"><strong>Correo de acceso:</strong> ${email}</p>
          <p style="margin:0;">
            <strong>Contraseña temporal inicial:</strong>
            <code style="background:#fffbeb;border:1px solid #c5a059;padding:3px 8px;border-radius:6px;color:#5a121c;font-weight:700;font-size:13px;">${pass}</code>
          </p>
        </td>
      </tr>
    </table>

    <div style="margin:20px 0;text-align:center;">
      <a href="${url}" style="display:inline-block;background:#5a121c;color:#ffffff;text-decoration:none;font-weight:700;padding:12px 24px;border-radius:10px;font-size:14px;">
        Ingresar al Portal SIGAH ITD
      </a>
    </div>

    <div style="background:#fffbeb;border-left:4px solid #c5a059;padding:12px 14px;border-radius:6px;font-size:12.5px;color:#78350f;">
      <strong>Política de Seguridad Zero-Trust:</strong> Esta credencial es personal e intransferible.
      Por tu seguridad, utiliza la opción <em>"Recuperar / Cambiar contraseña"</em> inmediatamente después de tu primer inicio de sesión.
    </div>
  `;

  const textoPlano = [
    `SIGAH v3.0 - Instituto Tecnológico de Durango`,
    `Estimado(a) ${datos.nombreCompleto},`,
    `Se ha creado tu acceso institucional con rol ${datos.rolAsignado} (${datos.departamento}).`,
    `Correo: ${datos.emailDestino}`,
    `Contraseña temporal: ${datos.passwordTemporal}`,
    `Portal de acceso: ${datos.urlAccesoSistema}`,
    `Por seguridad, cambia tu contraseña en tu primer acceso.`,
  ].join('\n');

  return {
    asunto: `Credenciales de Acceso Institucional • SIGAH ITD (${datos.rolAsignado})`,
    html: envolverMarcoInstitucional(
      'Aprovisionamiento de Identidad Zero-Trust (IAM)',
      cuerpoHtml,
      'Aviso de Confidencialidad: Este correo contiene credenciales de acceso restringido del Departamento de Servicios Escolares del ITD. Si lo recibiste por error, notifícalo a Administración General y elimínalo.',
    ),
    textoPlano,
  };
}

export function construirPlantillaKitIntegracionB2B(
  datos: PayloadCorreoKitB2B,
): { asunto: string; html: string; textoPlano: string } {
  const contacto = escaparHtml(datos.nombreContacto || 'Equipo Técnico de Integración');
  const institucion = escaparHtml(datos.nombreInstitucion);
  const folio = escaparHtml(datos.folioConvenio);
  const apiKey = escaparHtml(datos.apiKeyPlana);
  const cuota = escaparHtml(datos.cuotaDiaria);
  const vigencia = escaparHtml(datos.fechaVencimiento);
  const urlBase = escaparHtml(datos.urlBaseApi.replace(/\/$/, ''));
  const endpointEjemplo = `${urlBase}/api/v3/academico/interoperabilidad/validar/CURP_18_CARACTERES`;

  const etiquetaAccion = datos.esRotacion
    ? 'ROTACIÓN DE CREDENCIAL CRIPTOGRÁFICA (LA LLAVE ANTERIOR QUEDÓ REVOCADA)'
    : 'ALTA DE CONVENIO DE INTEROPERABILIDAD B2B';

  const ejemploCurl = `curl -X GET "${endpointEjemplo}" \\\n  -H "x-api-key: ${datos.apiKeyPlana}" \\\n  -H "Accept: application/json"`;

  const cuerpoHtml = `
    <p style="margin-top:0;">Estimado(a) <strong>${contacto}</strong> — <strong>${institucion}</strong>,</p>
    <p>
      Se ha completado el proceso de <strong>${etiquetaAccion}</strong> bajo el folio jurídico
      <code>${folio}</code> para el consumo controlado de la API de validación académica del
      <strong>Instituto Tecnológico de Durango</strong>.
    </p>

    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:16px 0;background:#f8fafc;border:1px solid #cbd5e1;border-radius:10px;">
      <tr>
        <td style="padding:14px 18px;">
          <p style="margin:0 0 6px 0;"><strong>Folio de Convenio:</strong> ${folio}</p>
          <p style="margin:0 0 6px 0;"><strong>Cabecera HTTP Obligatoria:</strong> <code>x-api-key</code></p>
          <p style="margin:0 0 6px 0;"><strong>Cuota FinOps Asignada:</strong> ${cuota} peticiones / día</p>
          <p style="margin:0 0 10px 0;"><strong>Vigencia Autorizada:</strong> ${vigencia}</p>
          <p style="margin:0;"><strong>Llave Secreta (Entrega Única):</strong></p>
          <div style="margin-top:6px;padding:10px 12px;background:#ffffff;border:1.5px dashed #5a121c;border-radius:8px;font-family:monospace;font-size:12.5px;font-weight:700;color:#5a121c;word-break:break-all;">
            ${apiKey}
          </div>
        </td>
      </tr>
    </table>

    <p style="margin:14px 0 6px 0;"><strong>Ejemplo rápido de prueba (cURL):</strong></p>
    <pre style="margin:0 0 16px 0;padding:12px 14px;background:#0f172a;color:#e2e8f0;border-radius:8px;font-size:11.5px;overflow-x:auto;line-height:1.45;">${escaparHtml(ejemploCurl)}</pre>

    <div style="background:#fffbeb;border-left:4px solid #c5a059;padding:12px 14px;border-radius:6px;font-size:12.5px;color:#78350f;">
      <strong>Buenas Prácticas de Resguardo:</strong> Almacena esta llave exclusivamente en variables de entorno o un gestor de secretos (nunca en código fuente ni repositorios públicos). En SIGAH solo conservamos su hash <strong>SHA-256</strong> irreversible; ante sospecha de exposición, solicita de inmediato una rotación de llave.
    </div>
  `;

  const textoPlano = [
    `SIGAH v3.0 - Kit de Integración B2B (${datos.folioConvenio})`,
    `Institución: ${datos.nombreInstitucion}`,
    `Header: x-api-key`,
    `Llave: ${datos.apiKeyPlana}`,
    `Cuota diaria: ${datos.cuotaDiaria} peticiones/día | Vigencia: ${datos.fechaVencimiento}`,
    `Ejemplo cURL:\n${ejemploCurl}`,
  ].join('\n\n');

  return {
    asunto: datos.esRotacion
      ? `Nueva Llave x-api-key Rotada • Convenio ${datos.folioConvenio} (SIGAH ITD)`
      : `Kit de Integración API B2B • Convenio ${datos.folioConvenio} (SIGAH ITD)`,
    html: envolverMarcoInstitucional(
      'Pasarela de Interoperabilidad Externa B2B',
      cuerpoHtml,
      'Instituto Tecnológico de Durango • Departamento de Servicios Escolares. Toda consulta a la pasarela B2B queda auditada bajo protocolo Zero-Trust.',
    ),
    textoPlano,
  };
}