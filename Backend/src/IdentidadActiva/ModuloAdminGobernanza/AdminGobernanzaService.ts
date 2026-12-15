import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
  InternalServerErrorException,
  Logger,
  Inject,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, IsNull, DeepPartial } from 'typeorm';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'crypto';
import * as bcrypt from 'bcrypt';
import * as otpGenerator from 'otp-generator';
import * as fsPromises from 'fs/promises';
import * as fs from 'fs';
import * as path from 'path';

import {
  CrearOActualizarOperadorAdminDTO,
  CambiarEstadoOperadorDTO,
  ForzarTransicionFsmAdminDTO,
  AsignarCustodiaNoRepudioAdminDTO,
  RelevoCustodiaForzosaAdminDTO,
  CrearConvenioB2BAdminDTO,
  ActualizarSinodalAdminDTO,
  SaneamientoIdentidadAdminDTO,
  RotarApiKeyConvenioB2BDTO,
  EmitirComunicadoAdminDTO,
  RegistrarRecargaBolsaRenapoDTO,
} from './DTOs/AdminGobernanzaDTOs.js';

import { EstadoTitulacion } from '../../Academico/Constant/FSM_Titulacion.js';
import { CatalogoSinodalEntity } from '../../Academico/Entities/CatalogoSinodalEntity.js';
import { ConvenioInteroperabilidadEntity } from '../../Academico/Entities/ConvenioInteroperabilidadEntity.js';
import { ExpedienteAuditoriaEntity } from '../../Academico/Entities/ExpedienteAuditoriaEntity.js';
import { ExpedienteEntity } from '../../Academico/Entities/ExpedienteEntity.js';
import { TramiteTitulacionEntity } from '../../Academico/Entities/TramiteTitulacionEntity.js';
import { ExpedienteService } from '../../Academico/ModuloExpediente/ExpedienteService.js';

import { ArchivoDigitalEntity } from '../../ArchivoFisico/Entities/ArchivoDigitalEntity.js';
import { PrestamoEntity } from '../../ArchivoFisico/Entities/PrestamoEntity.js';
import { DriveService } from '../../ArchivoFisico/ModuloDigitalizacion/DriveService.js';

import { CatalogoCarreraEntity } from '../../ConfiguracionActiva/Entities/CatalogoCarreraEntity.js';
import { CatalogoRolUsuarioEntity } from '../../ConfiguracionActiva/Entities/CatalogoRolUsuarioEntity.js';

import { LruCacheService } from '../../NucleoActivo/CacheActivo/LruCache.service.js';

import { AlertaSeguridadEntity } from '../Entities/AlertaSeguridadEntity.js';
import { PersonaEntity } from '../Entities/PersonaEntity.js';
import { TicketSoporteEntity } from '../Entities/TicketSoporteEntity.js';
import { UsuarioEntity } from '../Entities/UsuarioEntity.js';

import { NotificacionService } from '../ModuloNotificacion/NotificacionService.js';

import { getApps, initializeApp, cert } from 'firebase-admin/app';
import { getAuth, Auth } from 'firebase-admin/auth';
import { CorreoTransaccionalService } from '../../NucleoActivo/CorreoTransaccional/CorreoTransaccionalService.js';
import { BitacoraConsumoRenapoEntity } from '../../Academico/Entities/BitacoraConsumoRenapoEntity.js';
import { NotificacionEntity } from '../Entities/NotificacionEntity.js';

@Injectable()
export class AdminGobernanzaService {
  private readonly logger = new Logger(AdminGobernanzaService.name);
  private readonly META_ACERVO_HISTORICO = 60000;

  constructor(
    private readonly dataSource: DataSource,
    private readonly configService: ConfigService,
    private readonly cacheService: LruCacheService,
    private readonly notificacionService: NotificacionService,
    private readonly expedienteService: ExpedienteService,
    private readonly driveService: DriveService,
    
    @InjectRepository(BitacoraConsumoRenapoEntity) 
    private readonly finopsRenapoRepo: Repository<BitacoraConsumoRenapoEntity>,

    @InjectRepository(NotificacionEntity) 
    private readonly notificacionRepo: Repository<NotificacionEntity>,

    @InjectRepository(UsuarioEntity)
    private readonly usuarioRepo: Repository<UsuarioEntity>,
    @InjectRepository(PersonaEntity)
    private readonly personaRepo: Repository<PersonaEntity>,
    @InjectRepository(AlertaSeguridadEntity)
    private readonly alertaSeguridadRepo: Repository<AlertaSeguridadEntity>,
    @InjectRepository(TicketSoporteEntity)
    private readonly ticketSoporteRepo: Repository<TicketSoporteEntity>,
    @InjectRepository(CatalogoRolUsuarioEntity)
    private readonly rolRepo: Repository<CatalogoRolUsuarioEntity>,
    @InjectRepository(CatalogoCarreraEntity)
    private readonly carreraRepo: Repository<CatalogoCarreraEntity>,
    @InjectRepository(ExpedienteEntity)
    private readonly expedienteRepo: Repository<ExpedienteEntity>,
    @InjectRepository(TramiteTitulacionEntity)
    private readonly tramiteTitulacionRepo: Repository<TramiteTitulacionEntity>,
    @InjectRepository(CatalogoSinodalEntity)
    private readonly sinodalRepo: Repository<CatalogoSinodalEntity>,

    @InjectRepository(ConvenioInteroperabilidadEntity)
    private readonly convenioRepo: Repository<ConvenioInteroperabilidadEntity>,
    @InjectRepository(ExpedienteAuditoriaEntity)
    private readonly auditoriaRepo: Repository<ExpedienteAuditoriaEntity>,
    @InjectRepository(PrestamoEntity)
    private readonly prestamoRepo: Repository<PrestamoEntity>,
    @InjectRepository(ArchivoDigitalEntity)
    private readonly archivoDigitalRepo: Repository<ArchivoDigitalEntity>,

    private readonly correoService: CorreoTransaccionalService,

    @InjectQueue('digitalizacion-queue')
    private readonly digitalizacionQueue: Queue,
    @InjectQueue('titulacion-queue')
    private readonly titulacionQueue: Queue,
  ) {}

  // =========================================================================
  // 1. TELEMETRÍA EJECUTIVA 360° Y LEAN SIX SIGMA (META 60,000 EXPEDIENTES)
  // =========================================================================
  async obtenerRadiografiaEjecutivaGlobal() {
    const [
      demografia,
      totalArchivosDigitales,
      archivosSinSellarSha256,
      archivosEnBovedaFria,
      prestamosActivosList,
      tramitesTitulacionList,
      operadoresActivosCount,
      alertasSeguridadRecientes,
      ticketsAbiertosCount,
    ] = await Promise.all([
      this.expedienteService.obtenerEstadisticasDemograficas(),
      this.archivoDigitalRepo.count({ where: { fechaBaja: IsNull() } }),
      this.archivoDigitalRepo.count({
        where: { hashSha256: 'calculo_pendiente', fechaBaja: IsNull() },
      }),
      this.archivoDigitalRepo
        .createQueryBuilder('arc')
        .where('arc.rutaLocal LIKE :zip', { zip: '%.zip' })
        .andWhere('arc.fechaBaja IS NULL')
        .getCount(),
      this.prestamoRepo
        .createQueryBuilder('p')
        .leftJoinAndSelect('p.estatusPrestamo', 'est')
        .leftJoinAndSelect('p.expediente', 'exp')
        .leftJoinAndSelect('p.usuarioSolicitante', 'usr')
        .where('est.idEstatusPrestamo IN (:...ids)', { ids: [1, 4] })
        .andWhere('p.fechaBaja IS NULL')
        .getMany(),
      this.tramiteTitulacionRepo.find({
        relations: { expediente: true, firmasSinodo: true },
      }),
      this.usuarioRepo.count({ where: { fechaBaja: IsNull() } }),
      this.alertaSeguridadRepo.find({
        order: { fechaIncidente: 'DESC' },
        take: 15,
      }),
      this.ticketSoporteRepo.count({
        where: [{ estado: 'ABIERTO' }, { estado: 'EN_ATENCION' }],
      }),
    ]);

    const ahoraMs = Date.now();
    const SLA_48_HORAS_MS = 48 * 60 * 60 * 1000;

    let prestamosEnSla = 0;
    let prestamosVencidosSla = 0;
    let solicitudesPendientesOtp = 0;

    for (const p of prestamosActivosList) {
      if (p.estatusPrestamo?.idEstatusPrestamo === 1) {
        solicitudesPendientesOtp++;
      } else {
        const refFecha = p.fechaSalida
          ? new Date(p.fechaSalida).getTime()
          : new Date(p.fechaCreacion).getTime();
        if (ahoraMs - refFecha > SLA_48_HORAS_MS) {
          prestamosVencidosSla++;
        } else {
          prestamosEnSla++;
        }
      }
    }

    const embudoTitulacion = {
      fase1Fiscalizacion: 0,
      fase2NoInconveniencia: 0,
      fase3SinodoYActas: 0,
      finalizadosEntregados: 0,
      totalTramites: tramitesTitulacionList.length,
    };

    for (const t of tramitesTitulacionList) {
      if (
        t.estatusActual === EstadoTitulacion.PASO_1_REGISTRO ||
        t.estatusActual === EstadoTitulacion.PASO_3_TRIAGE_DOCS
      ) {
        embudoTitulacion.fase1Fiscalizacion++;
      } else if (
        t.estatusActual === EstadoTitulacion.PASO_4_PAGO_EXAMEN ||
        t.estatusActual === EstadoTitulacion.PASO_5_CARTA_NO_INCONVENIENCIA
      ) {
        embudoTitulacion.fase2NoInconveniencia++;
      } else if (t.estatusActual === EstadoTitulacion.FINALIZADO_ENTREGADO) {
        embudoTitulacion.finalizadosEntregados++;
      } else {
        embudoTitulacion.fase3SinodoYActas++;
      }
    }

    const totalExp = demografia.resumenGlobal.totalExpedientesActivos;
    const porcentajeMeta60k = Number(
      ((totalExp / this.META_ACERVO_HISTORICO) * 100).toFixed(2),
    );

    return {
      metaInstitucional60k: {
        metaObjetivo: this.META_ACERVO_HISTORICO,
        expedientesActuales: totalExp,
        porcentajeCompletitud: porcentajeMeta60k,
        expedientesRestantes: Math.max(
          0,
          this.META_ACERVO_HISTORICO - totalExp,
        ),
      },
      bovedaYSeguridadCriptografica: {
        totalDocumentosDigitalizados: totalArchivosDigitales,
        documentosSelladosSha256: Math.max(
          0,
          totalArchivosDigitales - archivosSinSellarSha256,
        ),
        documentosPendientesSellado: archivosSinSellarSha256,
        documentosEnBovedaFriaZip: archivosEnBovedaFria,
        porcentajeIntegridadSha256:
          totalArchivosDigitales > 0
            ? Math.round(
                ((totalArchivosDigitales - archivosSinSellarSha256) /
                  totalArchivosDigitales) *
                  100,
              )
            : 100,
      },
      aduanaFisicaSla: {
        totalCarpetasFueraDeBoveda: prestamosActivosList.length,
        enCustodiaDentroDeSla: prestamosEnSla,
        excedidosSla48Horas: prestamosVencidosSla,
        esperandoConfirmacionOtp: solicitudesPendientesOtp,
      },
      embudoTitulacion,
      gobernanzaOperativa: {
        operadoresActivos: operadoresActivosCount,
        ticketsSoportePendientes: ticketsAbiertosCount,
        incidentesCiberseguridadRecientes: alertasSeguridadRecientes.length,
        cacheRamLru: this.cacheService.obtenerEstadisticasRam(),
      },
      demografiaCarreras: demografia.demografia.porCarrera,
      historiaPorGeneracion: demografia.historiaAcademica.porGeneracion,
    };
  }

  private calcularHashSha256Stream(rutaFisica: string): Promise<string> {
    return new Promise((resolve, reject) => {
      const hash = crypto.createHash('sha256');
      const stream = fs.createReadStream(rutaFisica);

      stream.on('data', (chunk) => hash.update(chunk));
      stream.on('end', () => resolve(hash.digest('hex')));
      stream.on('error', (err) => reject(err));
    });
  }

  // =========================================================================
  // 2. BARRIDO MASIVO DE SELLADO Y AUDITORÍA CRIPTOGRÁFICA SHA-256
  // =========================================================================
  async ejecutarBarridoSelladoSha256Masivo(
    idUsuarioAdmin: string,
    ipOrigen: string,
  ) {
    const archivosPendientes = await this.archivoDigitalRepo.find({
      where: { fechaBaja: IsNull() },
      relations: { expediente: true },
      order: { fechaCreacion: 'DESC' },
      take: 250,
    });

    let selladosNuevos = 0;
    let verificadosIntactos = 0;
    let anomaliasCriticas = 0;
    const detalleAnomalias: {
      numControl: string;
      nombreOriginal: string;
      problema: string;
    }[] = [];

    for (const archivo of archivosPendientes) {
      try {
        await fsPromises.access(archivo.rutaLocal, fs.constants.F_OK);

        const hashReal = await this.calcularHashSha256Stream(archivo.rutaLocal);

        if (!archivo.hashSha256 || archivo.hashSha256 === 'calculo_pendiente') {
          archivo.hashSha256 = hashReal;
          await this.archivoDigitalRepo.save(archivo);
          selladosNuevos++;
        } else if (archivo.hashSha256 === hashReal) {
          verificadosIntactos++;
        } else {
          anomaliasCriticas++;
          detalleAnomalias.push({
            numControl: archivo.expediente?.numControl || 'S/N',
            nombreOriginal: archivo.nombreOriginal,
            problema: 'TAMPERING_HASH_MISMATCH',
          });
        }
      } catch {
        anomaliasCriticas++;
        detalleAnomalias.push({
          numControl: archivo.expediente?.numControl || 'S/N',
          nombreOriginal: archivo.nombreOriginal,
          problema: 'ARCHIVO_NO_ENCONTRADO_EN_DISCO',
        });
      }
    }

    if (archivosPendientes[0]?.expediente?.idExpediente) {
      await this.auditoriaRepo.save(
        this.auditoriaRepo.create({
          expediente: {
            idExpediente: archivosPendientes[0].expediente.idExpediente,
          },
          usuarioAccion: { idUsuario: idUsuarioAdmin },
          tipoAccion: 'BARRIDO_MASIVO_SHA256_ADMIN',
          detallesCambio: {
            totalInspeccionados: archivosPendientes.length,
            selladosNuevos,
            verificadosIntactos,
            anomaliasCriticas,
            detalleAnomalias,
          },
          ipOrigen,
        }),
      );
    }

    return {
      totalInspeccionados: archivosPendientes.length,
      selladosNuevos,
      verificadosIntactos,
      anomaliasCriticas,
      detalleAnomalias,
      timestampAuditoria: new Date().toISOString(),
    };
  }

  // =========================================================================
  // 3. GOBIERNO DE OPERADORES ZERO-TRUST + PURGA INSTANTÁNEA EN RAM (LRU)
  // =========================================================================
  async listarOperadoresInstitucionales() {
    const usuarios = await this.usuarioRepo.find({
      withDeleted: true,
      relations: { rol: true },
      order: { fechaCreacion: 'DESC' },
    });

    const prestamosActivos = await this.prestamoRepo
      .createQueryBuilder('p')
      .leftJoinAndSelect('p.usuarioSolicitante', 'u')
      .leftJoinAndSelect('p.estatusPrestamo', 'est')
      .where('est.idEstatusPrestamo IN (:...ids)', { ids: [1, 4] })
      .andWhere('p.fechaBaja IS NULL')
      .getMany();

    const conteoPorUsuario = new Map<string, number>();
    for (const p of prestamosActivos) {
      const idUsr = p.usuarioSolicitante?.idUsuario;
      if (idUsr) {
        conteoPorUsuario.set(idUsr, (conteoPorUsuario.get(idUsr) || 0) + 1);
      }
    }

    return usuarios.map((u) => ({
      idUsuario: u.idUsuario,
      uidFirebase: u.uidFirebase,
      email: u.email,
      nombreCompleto: u.nombreCompleto,
      rol: u.rol?.nombre || 'VENTANILLA',
      idRol: u.rol?.idRol || 4,
      departamento: u.departamento || 'Servicios Escolares ITD',
      trustScore: u.trustScore ?? 100,
      activo: !u.fechaBaja,
      fechaBaja: u.fechaBaja,
      ultimoAcceso: u.ultimoAcceso,
      fechaCreacion: u.fechaCreacion,
      carpetasEnCustodiaActual: conteoPorUsuario.get(u.idUsuario) || 0,
    }));
  }

  // =========================================================================
  // 4. ADUANA FÍSICA SUPREMA: PRÉSTAMOS GLOBALES, NO REPUDIO Y RELEVO FORZOSO
  // =========================================================================
  async listarTodosLosPrestamosActivosGlobal() {
    const prestamos = await this.prestamoRepo
      .createQueryBuilder('prestamo')
      .innerJoinAndSelect('prestamo.expediente', 'expediente')
      .leftJoinAndSelect('expediente.persona', 'persona')
      .leftJoinAndSelect('expediente.carrera', 'carrera')
      .innerJoinAndSelect('prestamo.estatusPrestamo', 'estatus')
      .leftJoinAndSelect('prestamo.motivo', 'motivo')
      .leftJoinAndSelect('prestamo.usuarioSolicitante', 'solicitante')
      .leftJoinAndSelect('prestamo.usuarioAutoriza', 'autoriza')
      .where('estatus.idEstatusPrestamo IN (:...estados)', { estados: [1, 4] })
      .andWhere('prestamo.fechaBaja IS NULL')
      .orderBy('prestamo.fechaCreacion', 'DESC')
      .getMany();

    const ahoraMs = Date.now();
    const SLA_48H_MS = 48 * 60 * 60 * 1000;

    return prestamos.map((p) => {
      const refMs = p.fechaSalida
        ? new Date(p.fechaSalida).getTime()
        : new Date(p.fechaCreacion).getTime();
      const horasTranscurridas = Math.round(
        (ahoraMs - refMs) / (1000 * 60 * 60),
      );

      return {
        ...p,
        horasTranscurridas,
        excedeSla48Horas:
          horasTranscurridas > 48 && p.estatusPrestamo?.idEstatusPrestamo === 4,
      };
    });
  }

  /**
   * El Administrador asigna directamente la custodia de un expediente a un operador
   * y dispara una alerta de No Repudio con el código OTP directo a la campana del operador.
   */
  async asignarCustodiaDirectaConNoRepudio(
    dto: AsignarCustodiaNoRepudioAdminDTO,
    usuarioAdmin: UsuarioEntity,
    ipOrigen: string,
  ) {
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      // A) En asignarCustodiaDirectaConNoRepudio:
      const matriculaLimpia = dto.numControl.trim().toUpperCase();

      // 1. Fase de bloqueo (sin relaciones LEFT JOIN)
      const expedienteLock = await queryRunner.manager.findOne(
        ExpedienteEntity,
        {
          select: { idExpediente: true },
          where: { numControl: matriculaLimpia },
          lock: { mode: 'pessimistic_write' },
          loadEagerRelations: false,
        },
      );

      if (!expedienteLock) {
        throw new NotFoundException(
          `No existe el expediente con matrícula ${dto.numControl}.`,
        );
      }

      // 2. Fase de extracción con relación a persona
      const expediente = await queryRunner.manager.findOne(ExpedienteEntity, {
        where: { idExpediente: expedienteLock.idExpediente },
        relations: { persona: true },
      });

      if (!expediente) {
        throw new NotFoundException(
          `No existe el expediente con matrícula ${dto.numControl}.`,
        );
      }

      const operadorDestino = await queryRunner.manager.findOne(UsuarioEntity, {
        where: { idUsuario: dto.idUsuarioOperadorDestino, fechaBaja: IsNull() },
      });

      if (!operadorDestino) {
        throw new NotFoundException(
          'El operador destino seleccionado no existe o está inactivo.',
        );
      }

      const prestamoAbierto = await queryRunner.manager.findOne(
        PrestamoEntity,
        {
          where: [
            {
              expediente: { idExpediente: expediente.idExpediente },
              estatusPrestamo: { idEstatusPrestamo: 1 },
            },
            {
              expediente: { idExpediente: expediente.idExpediente },
              estatusPrestamo: { idEstatusPrestamo: 4 },
            },
          ],
        },
      );

      if (prestamoAbierto) {
        throw new ConflictException(
          `El expediente ${expediente.numControl} ya tiene el préstamo activo ${prestamoAbierto.folio}. Usa el Relevo Forzoso si deseas reasignarlo.`,
        );
      }

      const otpPlano = otpGenerator.generate(6, {
        upperCaseAlphabets: false,
        specialChars: false,
        lowerCaseAlphabets: false,
      });
      const salt = await bcrypt.genSalt(10);
      const otpHashed = await bcrypt.hash(otpPlano, salt);

      const fechaExpiracionOtp = new Date();
      fechaExpiracionOtp.setHours(fechaExpiracionOtp.getHours() + 24);

      const folioPrestamo = `PR-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;

      const nuevoPrestamo = queryRunner.manager.create(PrestamoEntity, {
        folio: folioPrestamo,
        expediente: { idExpediente: expediente.idExpediente },
        usuarioSolicitante: { idUsuario: operadorDestino.idUsuario },
        usuarioAutoriza: { idUsuario: usuarioAdmin.idUsuario },
        motivo: { idMotivo: dto.idMotivo || 5 }, // 5 = Auditoría de Jefatura
        estatusPrestamo: { idEstatusPrestamo: 1 }, // 1 = SOLICITADO (Requiere firma OTP del operador)
        observacionesSalida:
          dto.observacionesJefatura ||
          `Asignación de Custodia Oficial por Jefatura (${usuarioAdmin.nombreCompleto})`,
        otpHashed,
        otpExpiracion: fechaExpiracionOtp,
      });

      await queryRunner.manager.save(nuevoPrestamo);

      // Registro en Caja Negra Forense
      await queryRunner.manager.save(
        ExpedienteAuditoriaEntity,
        queryRunner.manager.create(ExpedienteAuditoriaEntity, {
          expediente: { idExpediente: expediente.idExpediente },
          usuarioAccion: { idUsuario: usuarioAdmin.idUsuario },
          tipoAccion: 'ASIGNACION_CUSTODIA_NO_REPUDIO_ADMIN',
          detallesCambio: {
            folioPrestamo,
            operadorAsignado: operadorDestino.email,
            motivo: dto.observacionesJefatura || 'Auditoría de Jefatura',
          },
          ipOrigen,
        }),
      );

      await queryRunner.commitTransaction();

      const nombreAlumno = [
        expediente.persona?.nombre,
        expediente.persona?.primerApellido,
        expediente.persona?.segundoApellido,
      ]
        .filter((v) => v && v.toUpperCase() !== 'N/A')
        .join(' ');

      // Dispara la alerta de No Repudio OTP directo a la campana del operador
      await this.notificacionService.emitirAlertaNoRepudioCustodia({
        idUsuarioVentanillaDestino: operadorDestino.idUsuario,
        nombreAdminAutoriza: usuarioAdmin.nombreCompleto,
        numControl: expediente.numControl,
        nombreAlumno: nombreAlumno || expediente.numControl,
        folioPrestamo,
        codigoOtp: otpPlano,
      });

      return {
        folio: folioPrestamo,
        numControl: expediente.numControl,
        operadorAsignado: operadorDestino.nombreCompleto,
        otpGenerado: otpPlano,
        expira: fechaExpiracionOtp,
      };
    } catch (error) {
      await queryRunner.rollbackTransaction();
      if (
        error instanceof ConflictException ||
        error instanceof NotFoundException
      ) {
        throw error;
      }
      throw new InternalServerErrorException(
        'Fallo al asignar la custodia con No Repudio OTP.',
      );
    } finally {
      await queryRunner.release();
    }
  }

  /**
   * Relevo Forzoso o Devolución de Oficio por el Administrador (rescate de carpetas huérfanas)
   */
  async ejecutarRelevoCustodiaForzosaAdmin(
    folioPrestamo: string,
    dto: RelevoCustodiaForzosaAdminDTO,
    usuarioAdmin: UsuarioEntity,
    ipOrigen: string,
  ) {
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      // B) En ejecutarRelevoCustodiaForzosaAdmin:
      const prestamoLock = await queryRunner.manager
        .createQueryBuilder(PrestamoEntity, 'prestamo')
        .select('prestamo.idPrestamo')
        .where('prestamo.folio = :folio', { folio: folioPrestamo.trim() })
        .setLock('pessimistic_write')
        .getOne();

      if (!prestamoLock) {
        throw new NotFoundException(
          `No se encontró el préstamo con folio ${folioPrestamo}.`,
        );
      }

      const prestamo = await queryRunner.manager
        .createQueryBuilder(PrestamoEntity, 'prestamo')
        .innerJoinAndSelect('prestamo.expediente', 'expediente')
        .innerJoinAndSelect('prestamo.estatusPrestamo', 'estatusPrestamo')
        .leftJoinAndSelect('prestamo.usuarioSolicitante', 'solicitante')
        .where('prestamo.idPrestamo = :id', { id: prestamoLock.idPrestamo })
        .getOne();

      if (!prestamo) {
        throw new NotFoundException(
          `No se encontró el préstamo con folio ${folioPrestamo}.`,
        );
      }

      const custodioAnterior =
        prestamo.usuarioSolicitante?.email || 'DESCONOCIDO';

      if (dto.tipoAccion === 'DEVOLVER_BOVEDA') {
        prestamo.estatusPrestamo = { idEstatusPrestamo: 5 } as any; // 5 = DEVUELTO
        prestamo.estadoConservacionRetorno = {
          idEstado: dto.idEstadoConservacionRetorno || 1,
        } as any;
        prestamo.observacionesRetorno = `[CHECK-IN FORZOSO JEFATURA] ${dto.motivoForense}`;
        prestamo.fechaRetorno = new Date();
        prestamo.otpHashed = null;
        prestamo.otpExpiracion = null;
      } else {
        if (!dto.idNuevoUsuarioCustodio) {
          throw new BadRequestException(
            'Debes indicar el nuevo operador custodio para transferir el préstamo.',
          );
        }
        prestamo.usuarioSolicitante = {
          idUsuario: dto.idNuevoUsuarioCustodio,
        } as any;
        prestamo.usuarioAutoriza = { idUsuario: usuarioAdmin.idUsuario } as any;
        prestamo.observacionesSalida = `${prestamo.observacionesSalida || ''} | [RELEVO ADMIN: ${dto.motivoForense}]`;
      }

      await queryRunner.manager.save(prestamo);

      await queryRunner.manager.save(
        ExpedienteAuditoriaEntity,
        queryRunner.manager.create(ExpedienteAuditoriaEntity, {
          expediente: { idExpediente: prestamo.expediente.idExpediente },
          usuarioAccion: { idUsuario: usuarioAdmin.idUsuario },
          tipoAccion: `RELEVO_CUSTODIA_${dto.tipoAccion}`,
          detallesCambio: {
            folioPrestamo: prestamo.folio,
            custodioAnterior,
            nuevoCustodio: dto.idNuevoUsuarioCustodio || 'BOVEDA_CENTRAL',
            motivoForense: dto.motivoForense,
          },
          ipOrigen,
        }),
      );

      await queryRunner.commitTransaction();

      return {
        folio: prestamo.folio,
        numControl: prestamo.expediente.numControl,
        accionEjecutada: dto.tipoAccion,
        mensaje:
          dto.tipoAccion === 'DEVOLVER_BOVEDA'
            ? 'El expediente fue reingresado de oficio a la bóveda central y quedó libre de bloqueos.'
            : 'La custodia física del expediente fue transferida exitosamente al nuevo operador.',
      };
    } catch (error) {
      await queryRunner.rollbackTransaction();
      if (
        error instanceof NotFoundException ||
        error instanceof BadRequestException
      ) {
        throw error;
      }
      throw new InternalServerErrorException(
        'Error al ejecutar el relevo forzoso de custodia.',
      );
    } finally {
      await queryRunner.release();
    }
  }

  // =========================================================================
  // 5. ARBITRAJE SUPREMO DEL GRAFO FSM DE TITULACIÓN (OVERRIDE Y ROLLBACK)
  // =========================================================================
  async forzarTransicionFsmAdmin(
    idTramite: string,
    dto: ForzarTransicionFsmAdminDTO,
    usuarioAdmin: UsuarioEntity,
    ipOrigen: string,
  ) {
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      // C) En forzarTransicionFsmAdmin:
      const tramiteLock = await queryRunner.manager
        .createQueryBuilder(TramiteTitulacionEntity, 'tramite')
        .select('tramite.idTramite')
        .where('tramite.idTramite = :idTramite', { idTramite })
        .setLock('pessimistic_write')
        .getOne();

      if (!tramiteLock) {
        throw new NotFoundException(
          `No se encontró el trámite con ID ${idTramite}.`,
        );
      }

      const tramite = await queryRunner.manager
        .createQueryBuilder(TramiteTitulacionEntity, 'tramite')
        .innerJoinAndSelect('tramite.expediente', 'expediente')
        .leftJoinAndSelect('tramite.firmasSinodo', 'firmas')
        .where('tramite.idTramite = :idTramite', {
          idTramite: tramiteLock.idTramite,
        })
        .getOne();
        
      if (!tramite) {
        throw new NotFoundException(
          `No se encontró el trámite con ID ${idTramite}.`,
        );
      }

      const mapaProgreso: Record<EstadoTitulacion, number> = {
        [EstadoTitulacion.PASO_1_REGISTRO]: 12.5,
        [EstadoTitulacion.PASO_3_TRIAGE_DOCS]: 25.0,
        [EstadoTitulacion.PASO_4_PAGO_EXAMEN]: 37.5,
        [EstadoTitulacion.PASO_5_CARTA_NO_INCONVENIENCIA]: 50.0,
        [EstadoTitulacion.PASO_6_EXAMEN_PROGRAMADO]: 62.5,
        [EstadoTitulacion.PASO_7_FIRMAS_ACTA]: 75.0,
        [EstadoTitulacion.PASO_8_TRAMITE_SEP]: 87.5,
        [EstadoTitulacion.FINALIZADO_ENTREGADO]: 100.0,
      };

      const estadoAnterior = tramite.estatusActual;
      const progresoAnterior = tramite.progresoPorcentaje;

      tramite.estatusActual = dto.estadoDestino;
      tramite.progresoPorcentaje =
        mapaProgreso[dto.estadoDestino] ?? tramite.progresoPorcentaje;

      if (
        mapaProgreso[dto.estadoDestino] &&
        mapaProgreso[dto.estadoDestino] >= 37.5
      ) {
        tramite.documentosValidados = true;
      }

      const historialNotasMarginales = Array.isArray(
        tramite.pagosConciliados?.notasMarginalesJefatura,
      )
        ? tramite.pagosConciliados.notasMarginalesJefatura
        : [];

      historialNotasMarginales.unshift({
        fechaIso: new Date().toISOString(),
        autorizadoPor: usuarioAdmin.nombreCompleto,
        estadoOrigen: estadoAnterior,
        estadoDestino: dto.estadoDestino,
        folioOficio: dto.folioOficioAutorizacion || 'S/F',
        justificacionLegal: dto.justificacionLegal,
      });

      tramite.pagosConciliados = {
        ...(tramite.pagosConciliados || {}),
        ...(dto.metadatosOverride || {}),
        notasMarginalesJefatura: historialNotasMarginales,
        ultimaIntervencionAdmin: new Date().toISOString(),
      };

      const tramiteGuardado = await queryRunner.manager.save(tramite);

      // Inyección inmutable en la Caja Negra de Auditoría
      await queryRunner.manager.save(
        ExpedienteAuditoriaEntity,
        queryRunner.manager.create(ExpedienteAuditoriaEntity, {
          expediente: { idExpediente: tramite.expediente.idExpediente },
          usuarioAccion: { idUsuario: usuarioAdmin.idUsuario },
          tipoAccion: 'ARBITRAJE_OVERRIDE_FSM_TITULACION',
          detallesCambio: {
            folioTramite: tramite.folio,
            antes: {
              estatusActual: estadoAnterior,
              progreso: progresoAnterior,
            },
            despues: {
              estatusActual: dto.estadoDestino,
              progreso: tramiteGuardado.progresoPorcentaje,
            },
            folioOficioAutorizacion:
              dto.folioOficioAutorizacion || 'OFICIO_INTERNO_JEFATURA',
            justificacionLegal: dto.justificacionLegal,
          },
          ipOrigen,
        }),
      );

      await queryRunner.commitTransaction();
      return tramiteGuardado;
    } catch (error) {
      await queryRunner.rollbackTransaction();
      if (error instanceof NotFoundException) throw error;
      throw new InternalServerErrorException(
        'Fallo al ejecutar el arbitraje administrativo sobre la Máquina de Estados.',
      );
    } finally {
      await queryRunner.release();
    }
  }

  /**
   * Libera el candado FinOps diario de Verificamex RENAPO para un número de control específico
   */
  async liberarCandadoDiarioRenapoAdmin(
    numControl: string,
    usuarioAdmin: UsuarioEntity,
    ipOrigen: string,
  ) {
    const matricula = numControl.trim().toUpperCase();
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      const tramiteLock = await queryRunner.manager
        .createQueryBuilder(TramiteTitulacionEntity, 'tramite')
        .innerJoin('tramite.expediente', 'exp')
        .select('tramite.idTramite')
        .where('UPPER(exp.numControl) = :matricula', { matricula })
        .orderBy('tramite.fechaCreacion', 'DESC')
        .setLock('pessimistic_write')
        .getOne();

      if (!tramiteLock) {
        throw new NotFoundException(
          `No se encontró trámite de titulación para la matrícula ${matricula}.`,
        );
      }

      const tramite = await queryRunner.manager.findOne(
        TramiteTitulacionEntity,
        {
          where: { idTramite: tramiteLock.idTramite },
          relations: { expediente: true },
        },
      );

      const meta = { ...(tramite!.pagosConciliados || {}) };
      delete meta.renapoUltimaFechaDia;
      meta.candadoRenapoLiberadoPor = usuarioAdmin.nombreCompleto;
      tramite!.pagosConciliados = meta;

      await queryRunner.manager.save(TramiteTitulacionEntity, tramite!);

      await queryRunner.manager.save(
        ExpedienteAuditoriaEntity,
        queryRunner.manager.create(ExpedienteAuditoriaEntity, {
          expediente: { idExpediente: tramite!.expediente.idExpediente },
          usuarioAccion: { idUsuario: usuarioAdmin.idUsuario },
          tipoAccion: 'LIBERACION_CANDADO_FINOPS_RENAPO',
          detallesCambio: {
            numControl: matricula,
            folioTramite: tramite!.folio,
            autorizadoPor: usuarioAdmin.email,
          },
          ipOrigen,
        }),
      );

      await queryRunner.commitTransaction();

      await this.finopsRenapoRepo.save(
      this.finopsRenapoRepo.create({
        numControl: numControl.trim().toUpperCase(),
        curpEnmascarada: null,
        curpHashSha256: null,
        tipoEvento: 'LIBERACION_CANDADO_ADMIN',
        costoTokens: 0,
        tokensRecargados: 0,
        resultadoApi: 'ADMIN_OVERRIDE',
        ejecutadoPorNombre: usuarioAdmin.nombreCompleto || 'Jefatura de Servicios Escolares',
        observaciones: 'Liberación extraordinaria de candado diario de idempotencia RENAPO.',
      }),
    );

      return {
        numControl: matricula,
        mensaje: `Candado FinOps diario liberado. El operador ya puede ejecutar una nueva validación oficial en RENAPO para ${matricula}.`,
      };
    } catch (error) {
      await queryRunner.rollbackTransaction();
      if (error instanceof NotFoundException) throw error;
      throw new InternalServerErrorException(
        'Fallo al liberar el candado FinOps de RENAPO.',
      );
    } finally {
      await queryRunner.release();
    }
  }

  // =========================================================================
  // 6. GOBIERNO DEL CATÁLOGO DE SINODALES Y RECTIFICACIÓN DE IDENTIDAD
  // =========================================================================
  async listarTodosLosSinodalesAdmin() {
    return await this.sinodalRepo.find({
      order: { activo: 'DESC', nombreCompleto: 'ASC' },
    });
  }

  async actualizarSinodalAdmin(
    idSinodal: string,
    dto: ActualizarSinodalAdminDTO,
  ) {
    const sinodal = await this.sinodalRepo.findOne({ where: { idSinodal } });
    if (!sinodal) {
      throw new NotFoundException(
        `No se encontró el sinodal con ID ${idSinodal}.`,
      );
    }

    if (dto.gradoAcademico !== undefined)
      sinodal.gradoAcademico = dto.gradoAcademico.trim();
    if (dto.nombreCompleto !== undefined)
      sinodal.nombreCompleto = dto.nombreCompleto.trim();
    if (dto.departamento !== undefined)
      sinodal.departamento = dto.departamento.trim();
    if (dto.claveEmpleado !== undefined)
      sinodal.claveEmpleado = dto.claveEmpleado.trim();
    if (dto.activo !== undefined) sinodal.activo = dto.activo;

    return await this.sinodalRepo.save(sinodal);
  }

  async rectificarIdentidadPersonaAdmin(
    dto: SaneamientoIdentidadAdminDTO,
    usuarioAdmin: UsuarioEntity,
    ipOrigen: string,
  ) {
    const expediente = await this.expedienteRepo.findOne({
      where: { numControl: dto.numControl.trim().toUpperCase() },
      relations: { persona: true },
    });

    if (!expediente || !expediente.persona) {
      throw new NotFoundException(
        `No se encontró el expediente o persona para la matrícula ${dto.numControl}.`,
      );
    }

    const persona = expediente.persona;
    const estadoAnterior = {
      curp: persona.curp,
      nombre: persona.nombre,
      primerApellido: persona.primerApellido,
      segundoApellido: persona.segundoApellido,
    };

    const nuevaCurp = dto.curpOficial.trim().toUpperCase();
    const duplicada = await this.personaRepo
      .createQueryBuilder('p')
      .where('UPPER(p.curp) = :curp', { curp: nuevaCurp })
      .andWhere('p.idPersona != :idActual', { idActual: persona.idPersona })
      .getOne();

    if (!duplicada) {
      persona.curp = nuevaCurp;
    }

    persona.nombre = dto.nombre.trim().toUpperCase();
    persona.primerApellido = dto.primerApellido.trim().toUpperCase();
    persona.segundoApellido = (dto.segundoApellido || '').trim().toUpperCase();

    const personaGuardada = await this.personaRepo.save(persona);

    await this.auditoriaRepo.save(
      this.auditoriaRepo.create({
        expediente: { idExpediente: expediente.idExpediente },
        usuarioAccion: { idUsuario: usuarioAdmin.idUsuario },
        tipoAccion: 'RECTIFICACION_JURIDICA_IDENTIDAD',
        detallesCambio: {
          antes: estadoAnterior,
          despues: {
            curp: personaGuardada.curp,
            nombre: personaGuardada.nombre,
            primerApellido: personaGuardada.primerApellido,
            segundoApellido: personaGuardada.segundoApellido,
          },
          motivoRectificacion: dto.motivoRectificacion,
        },
        ipOrigen,
      }),
    );

    return personaGuardada;
  }

  // =========================================================================
  // 7. GOBIERNO DE CONVENIOS B2B (GENERACIÓN DE LLAVES API ZERO-TRUST)
  // =========================================================================
  async listarConveniosInteroperabilidad() {
    return await this.convenioRepo.find({
      order: { fechaCreacion: 'DESC' },
    });
  }

  async crearConvenioInteroperabilidadAdmin(dto: CrearConvenioB2BAdminDTO) {
    // Generamos la API Key plana que el Administrador entregará a la institución externa
    const entropiaHex = crypto.randomBytes(18).toString('hex').toUpperCase();
    const apiKeyPlanaUnicaVez = `ITD_B2B_LIVE_${entropiaHex}`;

    // En la base de datos jamás se guarda la llave plana, solo su hash SHA-256
    const apiKeyHash = crypto
      .createHash('sha256')
      .update(apiKeyPlanaUnicaVez)
      .digest('hex');

    const nuevoConvenio = this.convenioRepo.create({
      nombreEmpresa: dto.nombreEmpresa.trim(),
      folioOficioLegal: dto.folioOficioLegal.trim().toUpperCase(),
      apiKeyHash,
      limiteDiarioPeticiones: dto.limiteDiarioPeticiones,
      activo: true,
      motivoBloqueo: null as any,
      fechaVencimiento: new Date(dto.fechaVencimiento),
    });

    const guardado = await this.convenioRepo.save(nuevoConvenio);

    let kitCorreoEncolado = false;
    if (dto.emailEnlaceTecnico?.trim()) {
      const resCorreo = await this.correoService.encolarCorreoKitB2B({
        emailDestino: dto.emailEnlaceTecnico.trim().toLowerCase(),
        nombreContacto: dto.nombreContactoTecnico?.trim(),
        nombreInstitucion: guardado.nombreEmpresa,
        folioConvenio: guardado.folioOficioLegal,
        apiKeyPlana: apiKeyPlanaUnicaVez,
        cuotaDiaria: guardado.limiteDiarioPeticiones,
        fechaVencimiento: new Date(guardado.fechaVencimiento)
          .toISOString()
          .split('T')[0],
        esRotacion: false,
      });
      kitCorreoEncolado = resCorreo.encolado;
    }

    return {
      convenio: guardado,
      apiKeyPlanaMostrarUnaSolaVez: apiKeyPlanaUnicaVez,
      kitCorreoEncolado,
    };
  }

  async recargarOReactivarConvenioB2B(
    idConvenio: string,
    body: { nuevaCuotaDiaria?: number; activo?: boolean },
  ) {
    const convenio = await this.convenioRepo.findOne({ where: { idConvenio } });
    if (!convenio) {
      throw new NotFoundException(
        `No existe el convenio con ID ${idConvenio}.`,
      );
    }

    if (body.nuevaCuotaDiaria !== undefined) {
      convenio.limiteDiarioPeticiones = body.nuevaCuotaDiaria;
    }
    if (body.activo !== undefined) {
      convenio.activo = body.activo;
      if (body.activo) {
        convenio.motivoBloqueo = null as any;
      }
    }

    return await this.convenioRepo.save(convenio);
  }

  // =========================================================================
  // 8. ORQUESTADOR DE COLAS BULLMQ, GOOGLE DRIVE Y CAJA NEGRA DE SEGURIDAD
  // =========================================================================
  async obtenerEstadoColasYAlmacenamientoHibrido() {
    const [conteosDigitalizacion, conteosTitulacion, driveConectado] =
      await Promise.all([
        this.digitalizacionQueue.getJobCounts(
          'waiting',
          'active',
          'completed',
          'failed',
          'delayed',
        ),
        this.titulacionQueue.getJobCounts(
          'waiting',
          'active',
          'completed',
          'failed',
          'delayed',
        ),
        this.driveService.probarConexion().catch(() => false),
      ]);

    return {
      colasBullMq: {
        digitalizacionOcrQueue: conteosDigitalizacion,
        titulacionRpaSepQueue: conteosTitulacion,
      },
      bovedaNubeGoogleDrive: {
        enlaceOauthServiceAccountActivo: driveConectado,
        rootFolderIdConfigurado: Boolean(
          this.configService.get<string>('GOOGLE_DRIVE_ROOT_FOLDER_ID'),
        ),
      },
      cacheLruRam: this.cacheService.obtenerEstadisticasRam(),
    };
  }

  async reintentarTrabajosFallidosBullMq() {
    const [fallidosDig, fallidosTit] = await Promise.all([
      this.digitalizacionQueue.getFailed(0, 50),
      this.titulacionQueue.getFailed(0, 50),
    ]);

    let reintentados = 0;
    for (const job of [...fallidosDig, ...fallidosTit]) {
      try {
        await job.retry();
        reintentados++;
      } catch (err) {
        this.logger.warn(`No se pudo reintentar el job ${job.id}: ${err}`);
      }
    }

    return {
      totalReintentados: reintentados,
      mensaje: `Se reencolaron ${reintentados} trabajo(s) en los workers de BullMQ.`,
    };
  }

  /**
   * Respalda bajo demanda los PDFs de un expediente hacia la Bóveda Híbrida en Google Drive
   */
  async respaldarExpedienteEnGoogleDriveAdmin(numControl: string) {
    const matricula = numControl.trim().toUpperCase();
    const expediente = await this.expedienteRepo.findOne({
      where: { numControl: matricula },
      relations: { archivosDigitales: true },
    });

    if (!expediente) {
      throw new NotFoundException(`No existe el expediente ${matricula}.`);
    }

    const archivos = (expediente.archivosDigitales || []).filter(
      (a) => !a.fechaBaja,
    );
    if (archivos.length === 0) {
      throw new BadRequestException(
        `El expediente ${matricula} no tiene archivos digitales para respaldar en Google Drive.`,
      );
    }

    const idCarpetaDrive =
      await this.driveService.obtenerOCrearCarpetaExpediente(
        `EXP_${matricula}`,
      );

    const respaldados: {
      nombre: string;
      idDrive: string;
      urlVisor?: string | null;
    }[] = [];

    for (const arc of archivos) {
      const resultado = await this.driveService.subirArchivoDesdeDisco(
        arc.rutaLocal,
        'application/pdf',
        idCarpetaDrive,
        arc.nombreOriginal,
      );
      respaldados.push({
        nombre: arc.nombreOriginal,
        idDrive: resultado.idDrive,
        urlVisor: resultado.urlVisor,
      });
    }

    return {
      numControl: matricula,
      idCarpetaDrive,
      totalRespaldados: respaldados.length,
      archivos: respaldados,
    };
  }

  async listarBitacoraGlobalYAlertasSeguridad() {
    const [eventosForenses, alertasCiberseguridad] = await Promise.all([
      this.auditoriaRepo.find({
        relations: { expediente: true, usuarioAccion: true },
        order: { fechaAccion: 'DESC' },
        take: 80,
      }),
      this.alertaSeguridadRepo.find({
        relations: { usuarioSospechoso: true },
        order: { fechaIncidente: 'DESC' },
        take: 50,
      }),
    ]);

    return {
      eventosForenses: eventosForenses.map((ev) => ({
        idAuditoria: ev.idAuditoria,
        numControl: ev.expediente?.numControl || 'GLOBAL',
        tipoAccion: ev.tipoAccion,
        responsable:
          ev.usuarioAccion?.nombreCompleto ||
          ev.usuarioAccion?.email ||
          'SISTEMA',
        ipOrigen: ev.ipOrigen,
        fechaAccion: ev.fechaAccion,
        detallesCambio: ev.detallesCambio,
      })),
      alertasCiberseguridad,
    };
  }

  async crearOActualizarOperadorAdmin(dto: CrearOActualizarOperadorAdminDTO) {
    const emailLimpio = dto.email.trim().toLowerCase();
    const nombreLimpio = dto.nombreCompleto.trim();
    const nombreRolLimpio = dto.rolNombre.charAt(0).toLocaleUpperCase() + dto.rolNombre.slice(1).toLocaleLowerCase();
    const passwordInicial = dto.passwordTemporal?.trim() || 'Password123!';

    // 1. Si el frontend aún no nos mandó el UID, usamos el método nativo de Firebase Admin:
    let uidFirebaseReal = dto.uidFirebase?.trim() || '';

    if (!uidFirebaseReal) {
      const auth = getAuth();
      try {
        // Método nativo 1: Buscar si ya existe por correo
        const userRecord = await auth.getUserByEmail(emailLimpio);
        uidFirebaseReal = userRecord.uid;
      } catch {
        // Método nativo 2: Crear el usuario directamente en Firebase Auth
        const nuevoUser = await auth.createUser({
          email: emailLimpio,
          password: passwordInicial,
          displayName: nombreLimpio,
          emailVerified: true,
        });
        uidFirebaseReal = nuevoUser.uid;
      }

      // Método nativo 3: Asignar el rol en el token de Firebase
      await auth.setCustomUserClaims(uidFirebaseReal, { rol: nombreRolLimpio });
    }

    // 2. Buscar o crear el rol en PostgreSQL
    let rolEntidad = await this.rolRepo.findOne({ where: { nombre: nombreRolLimpio } });
    if (!rolEntidad) {
      rolEntidad = await this.rolRepo.save(this.rolRepo.create({ nombre: nombreRolLimpio }));
    }

    // 3. Enlazar el UID oficial de Firebase en la tabla identidad.usuario de PostgreSQL
    let usuario = await this.usuarioRepo.findOne({
      where: [{ email: emailLimpio }, { uidFirebase: uidFirebaseReal }],
      withDeleted: true,
    });

    if (usuario) {
      usuario.uidFirebase = uidFirebaseReal;
      usuario.nombreCompleto = nombreLimpio;
      usuario.email = emailLimpio;
      usuario.rol = rolEntidad;
      usuario.departamento = dto.departamento || usuario.departamento;
      usuario.trustScore = dto.trustScore ?? 100;
      usuario.fechaBaja = null as any;
    } else {
      usuario = this.usuarioRepo.create({
        uidFirebase: uidFirebaseReal,
        email: emailLimpio,
        nombreCompleto: nombreLimpio,
        rol: rolEntidad,
        departamento: dto.departamento || 'Departamento de Servicios Escolares',
        trustScore: dto.trustScore ?? 100,
      });
    }

    const guardado = await this.usuarioRepo.save(usuario);
    this.cacheService.delete(`user_identity_${guardado.uidFirebase}`);

    // 5. Despacho asíncrono de correo con credenciales iniciales (no bloquea el HTTP)
    let correoBienvenidaEncolado = false;
    const debeEnviarCorreo =
      dto.enviarCorreoBienvenida !== false &&
      (usuario || Boolean(dto.passwordTemporal?.trim()));

    if (debeEnviarCorreo) {
      const resultadoCorreo =
        await this.correoService.encolarCorreoBienvenidaOperador({
          emailDestino: guardado.email,
          nombreCompleto: guardado.nombreCompleto,
          rolAsignado: rolEntidad.nombre,
          departamento: guardado.departamento,
          passwordTemporal: passwordInicial,
        });
      correoBienvenidaEncolado = resultadoCorreo.encolado;
    }

    return {
      operador: guardado,
      uidFirebaseEnlazado: guardado.uidFirebase,
      usuario,
      passwordTemporalAsignada: passwordInicial,
      correoBienvenidaEncolado,
    };

  }

  async cambiarEstadoORolOperador(
    idUsuario: string,
    dto: CambiarEstadoOperadorDTO,
  ) {
    const usuario = await this.usuarioRepo.findOne({
      where: { idUsuario },
      withDeleted: true,
      relations: { rol: true },
    });

    if (!usuario) {
      throw new NotFoundException(`No existe el operador con ID ${idUsuario}.`);
    }

    if (dto.rolNombre) {
      const nombreRolLimpio = dto.rolNombre.trim().toUpperCase();
      let rolEntidad = await this.rolRepo.findOne({
        where: { nombre: nombreRolLimpio },
      });
      if (!rolEntidad) {
        rolEntidad = await this.rolRepo.save(
          this.rolRepo.create({ nombre: nombreRolLimpio }),
        );
      }
      usuario.rol = rolEntidad;
    }

    if (dto.trustScore !== undefined) {
      usuario.trustScore = dto.trustScore;
    }

    if (dto.departamento !== undefined) {
      usuario.departamento = dto.departamento.trim();
    }

    if (dto.activo !== undefined) {
      usuario.fechaBaja = dto.activo ? (null as any) : new Date();
    }

    const actualizado = await this.usuarioRepo.save(usuario);
    this.cacheService.delete(`user_identity_${actualizado.uidFirebase}`);

    return {
      idUsuario: actualizado.idUsuario,
      uidFirebase: actualizado.uidFirebase,
      nombreCompleto: actualizado.nombreCompleto,
      rol: actualizado.rol?.nombre,
      trustScore: actualizado.trustScore,
      activo: !actualizado.fechaBaja,
      cacheRamInvalidado: true,
    };
  }
  
  /**
   * Revoca criptográficamente la x-api-key anterior sobrescribiendo su hash SHA-256 en PostgreSQL,
   * devuelve la nueva llave plana por única vez y despacha el Kit de Rotación por correo si se indica.
   */
  async rotarApiKeyConvenioB2B(
    idConvenio: string,
    dto: RotarApiKeyConvenioB2BDTO,
    responsableNombre: string,
    ipOrigen: string,
  ) {
    const convenio = await this.convenioRepo.findOne({
      where: { idConvenio },
    });

    if (!convenio) {
      throw new NotFoundException(
        `No existe ningún convenio B2B registrado con ID ${idConvenio}.`,
      );
    }

    // 1. Generación de nueva llave criptográfica de 256 bits + hash SHA-256
    const nuevaApiKeyPlana = `sigah_b2b_${crypto.randomBytes(24).toString('hex')}`;
    const nuevoHashSha256 = crypto
      .createHash('sha256')
      .update(nuevaApiKeyPlana, 'utf8')
      .digest('hex');

    const hashAnteriorParcial = String((convenio as any).apiKeyHash || '').slice(0, 10);

    // 2. Reemplazo atómico en BD (invalida al instante la llave anterior)
    (convenio as any).apiKeyHash = nuevoHashSha256; // <-- Verifica nombre de propiedad en ConvenioInteroperabilidadEntity
    const actualizado = await this.convenioRepo.save(convenio);

    this.logger.warn(
      `[ROTACION_API_KEY_B2B] Convenio ${actualizado.folioOficioLegal} rotado por ${responsableNombre} (IP: ${ipOrigen}). Hash previo: ${hashAnteriorParcial}... | Motivo: ${dto.motivoRotacion}`,
    );

    // 3. Despacho asíncrono por correo (si se proporcionó enlace técnico)
    let kitCorreoEncolado = false;
    if (dto.emailDestino?.trim()) {
      const resCorreo = await this.correoService.encolarCorreoKitB2B({
        emailDestino: dto.emailDestino.trim().toLowerCase(),
        nombreContacto: dto.nombreContacto?.trim(),
        nombreInstitucion: actualizado.nombreEmpresa,
        folioConvenio: actualizado.folioOficioLegal,
        apiKeyPlana: nuevaApiKeyPlana,
        cuotaDiaria: actualizado.limiteDiarioPeticiones,
        fechaVencimiento: new Date(actualizado.fechaVencimiento)
          .toISOString()
          .split('T')[0],
        esRotacion: true,
      });
      kitCorreoEncolado = resCorreo.encolado;
    }

    return {
      idConvenio: actualizado.idConvenio,
      folioOficioLegal: actualizado.folioOficioLegal,
      nombreEmpresa: actualizado.nombreEmpresa,
      apiKeyPlanaMostrarUnaSolaVez: nuevaApiKeyPlana,
      kitCorreoEncolado,
      emailNotificado: dto.emailDestino?.trim().toLowerCase() || null,
      fechaRotacion: new Date().toISOString(),
    };
  }

  /**
   * Contabilidad real de la bolsa FinOps RENAPO desde PostgreSQL.
   * Elimina cualquier estimación o conteo inferido en el frontend.
   */
  async obtenerResumenFinopsRenapo() {
    const bolsaBase = Number(
      this.configService.get<string>('FINOPS_RENAPO_BOLSA_TOTAL') || 100,
    );

    const inicioHoy = new Date();
    inicioHoy.setHours(0, 0, 0, 0);

    const agregados = await this.finopsRenapoRepo
      .createQueryBuilder('b')
      .select('COALESCE(SUM(b.costo_tokens), 0)', 'consumidos')
      .addSelect('COALESCE(SUM(b.tokens_recargados), 0)', 'recargados')
      .getRawOne();

    const consumidosHoyRaw = await this.finopsRenapoRepo
      .createQueryBuilder('b')
      .select('COALESCE(SUM(b.costo_tokens), 0)', 'hoy')
      .where('b.fecha_registro >= :inicioHoy', { inicioHoy })
      .getRawOne();

    const tokensConsumidosHistorico = Number(agregados?.consumidos || 0);
    const tokensRecargados = Number(agregados?.recargados || 0);
    const tokensConsumidosHoy = Number(consumidosHoyRaw?.hoy || 0);
    const bolsaTotalContratada = bolsaBase + tokensRecargados;
    const tokensDisponibles = Math.max(
      0,
      bolsaTotalContratada - tokensConsumidosHistorico,
    );
    const porcentajeDisponible =
      bolsaTotalContratada > 0
        ? Math.round((tokensDisponibles / bolsaTotalContratada) * 100)
        : 0;

    const nivelAlerta: 'OPTIMO' | 'PREVENTIVA' | 'CRITICA' =
      porcentajeDisponible <= 15
        ? 'CRITICA'
        : porcentajeDisponible <= 35
          ? 'PREVENTIVA'
          : 'OPTIMO';

    const historialReciente = await this.finopsRenapoRepo.find({
      order: { fechaRegistro: 'DESC' },
      take: 15,
    });

    return {
      bolsaTotalContratada,
      tokensConsumidosHistorico,
      tokensConsumidosHoy,
      tokensDisponibles,
      porcentajeDisponible,
      nivelAlerta,
      historialReciente,
    };
  }

  /**
   * Permite registrar ampliaciones formales de la bolsa de tokens con trazabilidad de oficio.
   */
  async registrarRecargaBolsaRenapo(
    dto: RegistrarRecargaBolsaRenapoDTO,
    responsable: { idUsuario?: string; nombreCompleto: string },
  ) {
    const registro = this.finopsRenapoRepo.create({
      numControl: 'BOLSA_GLOBAL',
      curpEnmascarada: null,
      curpHashSha256: null,
      tipoEvento: 'RECARGA_BOLSA_ADMIN',
      costoTokens: 0,
      tokensRecargados: dto.tokensAdicionales,
      resultadoApi: 'ADMIN_OVERRIDE',
      idUsuarioEjecutor: responsable.idUsuario || null,
      ejecutadoPorNombre: responsable.nombreCompleto,
      observaciones: dto.referenciaOficio.trim(),
    });

    await this.finopsRenapoRepo.save(registro);
    return this.obtenerResumenFinopsRenapo();
  }

  /**
   * Persiste un comunicado oficial en identidad.notificacion_usuario para los operadores activos destino
   * para que aparezca de inmediato en sus campanas de notificaciones.
   */
  async emitirComunicadoGlobalOperadores(
    dto: EmitirComunicadoAdminDTO,
    remitente: { idUsuario?: string; nombreCompleto: string },
  ) {
    const inicioMs = Date.now();
    const destino = dto.destinatario.trim();
    const esUuid =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        destino,
      );

    let destinatarios: Array<{ idUsuario: string; nombreCompleto: string }> = [];

    if (esUuid) {
      const unico = await this.usuarioRepo.findOne({
        select: { idUsuario: true, nombreCompleto: true },
        where: { idUsuario: destino },
      });
      if (unico) destinatarios = [unico];
    } else if (destino === 'TODOS') {
      destinatarios = await this.usuarioRepo.find({
        select: { idUsuario: true, nombreCompleto: true },
      });
    } else if (destino.startsWith('ROL:')) {
      const rolBuscado = destino.replace('ROL:', '').trim().toUpperCase();
      destinatarios = await this.usuarioRepo
        .createQueryBuilder('u')
        .innerJoin('u.rol', 'r')
        .select(['u.idUsuario', 'u.nombreCompleto'])
        .where('UPPER(r.nombre) = :rolBuscado', { rolBuscado })
        .getMany();
    } else {
      const porEmail = await this.usuarioRepo.findOne({
        select: { idUsuario: true, nombreCompleto: true },
        where: { email: destino.toLowerCase() },
      });
      if (porEmail) destinatarios = [porEmail];
    }

    if (destinatarios.length === 0) {
      throw new NotFoundException(
        `No se encontraron operadores activos para el destino "${destino}".`,
      );
    }

    const tipoAlerta =
      dto.prioridad === 'ALTA' ? 'COMUNICADO_URGENTE' : 'COMUNICADO_OFICIAL';
    const tituloLimpio = dto.titulo.trim().slice(0, 150);
    const mensajeCompleto = `${dto.mensaje.trim()} — Emitido por: ${remitente.nombreCompleto}`;
    const metadata = {
      origen: 'JEFATURA_COMUNICADO',
      prioridad: dto.prioridad,
    };

    // Inserción masiva directa (1 solo round-trip a PostgreSQL, sin transacción pesada por entidad)
    await this.notificacionRepo
      .createQueryBuilder()
      .insert()
      .into(NotificacionEntity)
      .values(
        destinatarios.map(op => ({
          titulo: tituloLimpio,
          mensaje: mensajeCompleto,
          tipoAlerta,
          metadataEnlace: metadata as any,
          leida: false,
          usuarioDestino: { idUsuario: op.idUsuario } as any,
        })),
      )
      .execute();

    const duracionMs = Date.now() - inicioMs;
    this.logger.log(
      `[COMUNICADO_GLOBAL] "${tituloLimpio}" persistido para ${destinatarios.length} operador(es) en ${duracionMs}ms por ${remitente.nombreCompleto}.`,
    );

    return {
      totalDestinatariosNotificados: destinatarios.length,
      destinatariosResumen: destinatarios.map(d => d.nombreCompleto),
      titulo: tituloLimpio,
      prioridad: dto.prioridad,
      duracionMs,
      fechaEmision: new Date().toISOString(),
    };
  }

}
