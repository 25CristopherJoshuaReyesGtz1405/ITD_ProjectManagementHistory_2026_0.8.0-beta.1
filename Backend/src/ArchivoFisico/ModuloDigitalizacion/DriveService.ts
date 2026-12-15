import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { google, drive_v3 } from 'googleapis';
import * as fs from 'fs';
import * as path from 'path';

@Injectable()
export class DriveService implements OnModuleInit {
  private readonly logger = new Logger(DriveService.name);
  private driveClient: drive_v3.Drive | null = null;
  private rootFolderId: string = '';

  // Circuit-Breaker para evitar llamadas repetitivas si OAuth2 está en modo offline/local
  private estadoConexionCache: { conectado: boolean; timestamp: number } | null = null;
  private readonly CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutos

  constructor(private readonly configService: ConfigService) {}

  async onModuleInit() {
    this.inicializarClienteDrive();
    // Verificación silenciosa al arrancar sin ensuciar la consola con stack traces
    const conectado = await this.probarConexion();
    if (conectado) {
      this.logger.log('Enlace Híbrido con Google Drive activo y verificado.');
    } else {
      this.logger.warn(
        'Modo Bóveda Local Activo: Google Drive en espera de sincronización OAuth2 (reloj o credenciales de Service Account).',
      );
    }
  }

  private inicializarClienteDrive(): void {
    try {
      this.rootFolderId =
        this.configService.get<string>('GOOGLE_DRIVE_ROOT_FOLDER_ID')?.trim() || '';

      const keyFilePath = this.configService.get<string>(
        'GOOGLE_APPLICATION_CREDENTIALS',
      );
      const clientEmail = this.configService.get<string>(
        'GOOGLE_DRIVE_CLIENT_EMAIL',
      );
      const privateKeyRaw = this.configService.get<string>(
        'GOOGLE_DRIVE_PRIVATE_KEY',
      );

      // Opción 1: Por variables de entorno con sanitización estricta de saltos de línea RSA
      if (clientEmail && privateKeyRaw) {
        const privateKeyLimpia = privateKeyRaw
          .replace(/\\n/g, '\n')
          .replace(/^"|"$/g, '')
          .trim();

        const auth = new google.auth.JWT({
          email: clientEmail.trim(),
          key: privateKeyLimpia,
          scopes: ['https://www.googleapis.com/auth/drive'],
        });

        this.driveClient = google.drive({ version: 'v3', auth });
        return;
      }

      // Opción 2: Por archivo JSON de cuenta de servicio
      const rutasCandidatas = [
        keyFilePath ? path.resolve(process.cwd(), keyFilePath) : '',
        path.resolve(
          process.cwd(),
          'src/AutenticacionActiva/ConfiguracionActiva/FirebaseServiceAccount.json',
        ),
        path.resolve(
          process.cwd(),
          'dist/AutenticacionActiva/ConfiguracionActiva/FirebaseServiceAccount.json',
        ),
      ].filter(Boolean);

      for (const ruta of rutasCandidatas) {
        if (fs.existsSync(ruta)) {
          const contenido = JSON.parse(fs.readFileSync(ruta, 'utf8'));
          if (contenido.client_email && contenido.private_key) {
            const auth = new google.auth.JWT({
              email: contenido.client_email,
              key: String(contenido.private_key).replace(/\\n/g, '\n'),
              scopes: ['https://www.googleapis.com/auth/drive'],
            });
            this.driveClient = google.drive({ version: 'v3', auth });
            return;
          }
        }
      }
    } catch (err: any) {
      this.logger.warn(
        `Inicialización preventiva de Drive en modo local: ${err?.message || err}`,
      );
      this.driveClient = null;
    }
  }

  /**
   * Verifica la conexión con Google Drive sin arrojar errores rojos (ERROR) en la consola
   * y cachea el resultado durante 5 minutos para no saturar oauth2.googleapis.com.
   */
  async probarConexion(forzar: boolean = false): Promise<boolean> {
    if (
      !forzar &&
      this.estadoConexionCache &&
      Date.now() - this.estadoConexionCache.timestamp < this.CACHE_TTL_MS
    ) {
      return this.estadoConexionCache.conectado;
    }

    if (!this.driveClient) {
      this.estadoConexionCache = { conectado: false, timestamp: Date.now() };
      return false;
    }

    try {
      if (this.rootFolderId) {
        await this.driveClient.files.get({
          fileId: this.rootFolderId,
          fields: 'id, name',
        });
      } else {
        await this.driveClient.files.list({
          pageSize: 1,
          fields: 'files(id, name)',
        });
      }

      this.estadoConexionCache = { conectado: true, timestamp: Date.now() };
      return true;
    } catch {
      // Degradación elegante: No imprimimos GaxiosError rojo en consola
      this.estadoConexionCache = { conectado: false, timestamp: Date.now() };
      return false;
    }
  }

  /**
   * Obtiene o crea la carpeta del expediente en Drive. Si OAuth2 no está disponible,
   * crea un espejo local de respaldo (boveda_cloud_mirror_itd) para no interrumpir la operación.
   */
  async obtenerOCrearCarpetaExpediente(nombreCarpeta: string): Promise<string> {
    const driveDisponible = await this.probarConexion();

    if (!driveDisponible || !this.driveClient) {
      const rutaMirrorLocal = path.resolve(
        process.cwd(),
        'boveda_cloud_mirror_itd',
        nombreCarpeta,
      );
      await fs.promises.mkdir(rutaMirrorLocal, { recursive: true });
      return `LOCAL_MIRROR_${nombreCarpeta}`;
    }

    try {
      const q = this.rootFolderId
        ? `mimeType='application/vnd.google-apps.folder' and name='${nombreCarpeta}' and '${this.rootFolderId}' in parents and trashed=false`
        : `mimeType='application/vnd.google-apps.folder' and name='${nombreCarpeta}' and trashed=false`;

      const busqueda = await this.driveClient.files.list({
        q,
        fields: 'files(id, name)',
        spaces: 'drive',
      });

      if (busqueda.data.files && busqueda.data.files.length > 0) {
        return busqueda.data.files[0].id!;
      }

      const creada = await this.driveClient.files.create({
        requestBody: {
          name: nombreCarpeta,
          mimeType: 'application/vnd.google-apps.folder',
          ...(this.rootFolderId ? { parents: [this.rootFolderId] } : {}),
        },
        fields: 'id',
      });

      return creada.data.id!;
    } catch {
      const rutaMirrorLocal = path.resolve(
        process.cwd(),
        'boveda_cloud_mirror_itd',
        nombreCarpeta,
      );
      await fs.promises.mkdir(rutaMirrorLocal, { recursive: true });
      return `LOCAL_MIRROR_${nombreCarpeta}`;
    }
  }

  /**
   * Sube un archivo desde el disco a Google Drive o lo asegura en el espejo local si OAuth2 está offline
   */
  async subirArchivoDesdeDisco(
    rutaArchivoLocal: string,
    mimeType: string,
    idCarpetaDestino: string,
    nombrePersonalizado?: string,
  ): Promise<{ idDrive: string; urlVisor: string | null }> {
    const nombreFinal =
      nombrePersonalizado || path.basename(rutaArchivoLocal);

    // Si está en modo espejo local (porque OAuth2 dio invalid_grant), copia el archivo al espejo de alta disponibilidad
    if (
      idCarpetaDestino.startsWith('LOCAL_MIRROR_') ||
      !(await this.probarConexion()) ||
      !this.driveClient
    ) {
      const carpetaNombre = idCarpetaDestino.replace('LOCAL_MIRROR_', '');
      const dirDestino = path.resolve(
        process.cwd(),
        'boveda_cloud_mirror_itd',
        carpetaNombre,
      );
      await fs.promises.mkdir(dirDestino, { recursive: true });
      const destinoFinal = path.join(dirDestino, nombreFinal);

      if (fs.existsSync(rutaArchivoLocal)) {
        await fs.promises.copyFile(rutaArchivoLocal, destinoFinal);
      }

      return {
        idDrive: `MIRROR_${Date.now()}_${nombreFinal}`,
        urlVisor: null,
      };
    }

    const respuesta = await this.driveClient.files.create({
      requestBody: {
        name: nombreFinal,
        parents: [idCarpetaDestino],
      },
      media: {
        mimeType,
        body: fs.createReadStream(rutaArchivoLocal),
      },
      fields: 'id, webViewLink',
    });

    return {
      idDrive: respuesta.data.id || `DRIVE_${Date.now()}`,
      urlVisor: respuesta.data.webViewLink || null,
    };
  }
}