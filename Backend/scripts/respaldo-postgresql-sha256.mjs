#!/usr/bin/env node
import { spawn } from 'child_process';
import crypto from 'crypto';
import fs from 'fs';
import fsp from 'fs/promises';
import path from 'path';
import zlib from 'zlib';

// Carga sencilla de Backend/.env si existe (sin depender de librerías externas)
async function cargarEnvLocal() {
  const rutaEnv = path.resolve(process.cwd(), '.env');
  try {
    const contenido = await fsp.readFile(rutaEnv, 'utf8');
    for (const linea of contenido.split(/\r?\n/)) {
      const limpia = linea.trim();
      if (!limpia || limpia.startsWith('#')) continue;
      const idx = limpia.indexOf('=');
      if (idx === -1) continue;
      const clave = limpia.slice(0, idx).trim();
      const valor = limpia
        .slice(idx + 1)
        .trim()
        .replace(/^['"]|['"]$/g, '');
      if (clave && !(clave in process.env)) {
        process.env[clave] = valor;
      }
    }
  } catch {
    // Si corre en contenedor con variables inyectadas, continúa normal
  }
}

function calcularSha256Archivo(rutaArchivo) {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha256');
    const stream = fs.createReadStream(rutaArchivo);
    stream.on('data', chunk => hash.update(chunk));
    stream.on('error', reject);
    stream.on('end', () => resolve(hash.digest('hex')));
  });
}

async function verificarIntegridadGzip(rutaArchivo) {
  return new Promise((resolve, reject) => {
    const gunzip = zlib.createGunzip();
    const input = fs.createReadStream(rutaArchivo);
    let bytesDescomprimidos = 0;

    gunzip.on('data', chunk => {
      bytesDescomprimidos += chunk.length;
    });
    gunzip.on('error', reject);
    input.on('error', reject);
    gunzip.on('end', () => resolve(bytesDescomprimidos));
    input.pipe(gunzip);
  });
}

async function modoVerificacion(rutaArchivoArg) {
  const rutaGz = path.resolve(rutaArchivoArg);
  const rutaManifiesto = `${rutaGz}.sha256`;

  const [manifiestoTxt, shaReal, bytesSql] = await Promise.all([
    fsp.readFile(rutaManifiesto, 'utf8'),
    calcularSha256Archivo(rutaGz),
    verificarIntegridadGzip(rutaGz),
  ]);

  const shaEsperado = manifiestoTxt.trim().split(/\s+/)[0]?.toLowerCase();
  if (!shaEsperado || shaEsperado !== shaReal.toLowerCase()) {
    console.error(`[FALLO CRÍTICO] Hash SHA-256 alterado en ${path.basename(rutaGz)}`);
    console.error(`  Esperado: ${shaEsperado}`);
    console.error(`  Calculado: ${shaReal}`);
    process.exit(1);
  }

  console.log(`[VERIFICADO OK] ${path.basename(rutaGz)}`);
  console.log(`  SHA-256: ${shaReal}`);
  console.log(`  Integridad GZIP: Válida (${(bytesSql / (1024 * 1024)).toFixed(2)} MB SQL)`);
}

async function rotarRespaldosAntiguos(dirRespaldos, diasRetencion, minimoConservar = 3) {
  const archivos = (await fsp.readdir(dirRespaldos))
    .filter(f => f.startsWith('sigah_pg_') && f.endsWith('.sql.gz'))
    .sort()
    .reverse(); // Más recientes primero

  const limiteMs = Date.now() - diasRetencion * 24 * 60 * 60 * 1000;
  let eliminados = 0;

  for (let i = 0; i < archivos.length; i++) {
    // Poka-Yoke: conserva siempre al menos los N respaldos más recientes
    if (i < minimoConservar) continue;

    const rutaGz = path.join(dirRespaldos, archivos[i]);
    const stats = await fsp.stat(rutaGz);
    if (stats.mtimeMs < limiteMs) {
      await fsp.unlink(rutaGz).catch(() => undefined);
      await fsp.unlink(`${rutaGz}.sha256`).catch(() => undefined);
      eliminados += 1;
    }
  }

  return eliminados;
}

async function ejecutarRespaldo() {
  await cargarEnvLocal();

  const dbHost = process.env.DB_HOST;
  const dbPort = process.env.DB_PORT;
  const dbUser = process.env.DB_USER;
  const dbPass = process.env.DB_PASSWORD;
  const dbName = process.env.DB_NAME;
  const contenedorPg = (process.env.PG_BACKUP_DOCKER_CONTAINER || '').trim();
  const dirRespaldos = path.resolve(
    process.cwd(),
    process.env.BACKUP_DIR 
  );
  const diasRetencion = Math.max(1, Number(process.env.BACKUP_RETENTION_DAYS || 14));

  await fsp.mkdir(dirRespaldos, { recursive: true });

  const marcaTiempo = new Date()
    .toISOString()
    .replace(/[:.]/g, '-')
    .replace('T', '_')
    .slice(0, 19);

  const nombreArchivo = `sigah_pg_${dbName}_${marcaTiempo}.sql.gz`;
  const rutaFinal = path.join(dirRespaldos, nombreArchivo);
  const rutaTmp = `${rutaFinal}.tmp`;
  const inicioMs = Date.now();

  console.log(`[SIGAH BACKUP] Iniciando respaldo de "${dbName}" (${contenedorPg ? `Docker: ${contenedorPg}` : `${dbHost}:${dbPort}`})...`);

  const comando = contenedorPg ? 'docker' : 'pg_dump';
  const argumentos = contenedorPg
    ? [
        'exec',
        '-e',
        `PGPASSWORD=${dbPass}`,
        contenedorPg,
        'pg_dump',
        '-U',
        dbUser,
        '-d',
        dbName,
        '--no-owner',
        '--no-acl',
      ]
    : [
        '-h',
        dbHost,
        '-p',
        String(dbPort),
        '-U',
        dbUser,
        '-d',
        dbName,
        '--no-owner',
        '--no-acl',
      ];

  const stderrChunks = [];

  try {
    await new Promise((resolve, reject) => {
      const proceso = spawn(comando, argumentos, {
        env: { ...process.env, PGPASSWORD: dbPass },
        stdio: ['ignore', 'pipe', 'pipe'],
      });

      const gzip = zlib.createGzip({ level: 6 });
      const salida = fs.createWriteStream(rutaTmp);

      proceso.stderr.on('data', d => stderrChunks.push(d.toString()));
      proceso.on('error', reject);
      gzip.on('error', reject);
      salida.on('error', reject);

      let codigoSalida = null;
      let streamCerrado = false;

      const revisarFin = () => {
        if (codigoSalida === null || !streamCerrado) return;
        if (codigoSalida !== 0) {
          reject(
            new Error(
              `pg_dump finalizó con código ${codigoSalida}: ${stderrChunks.join('').trim()}`
            )
          );
        } else {
          resolve();
        }
      };

      proceso.on('close', code => {
        codigoSalida = code;
        revisarFin();
      });

      salida.on('finish', () => {
        streamCerrado = true;
        revisarFin();
      });

      proceso.stdout.pipe(gzip).pipe(salida);
    });

    // Renombrado atómico al completar escritura
    await fsp.rename(rutaTmp, rutaFinal);

    // Autoverificación forense: integridad GZIP + SHA-256 desde disco
    const [stats, sha256, bytesSql] = await Promise.all([
      fsp.stat(rutaFinal),
      calcularSha256Archivo(rutaFinal),
      verificarIntegridadGzip(rutaFinal),
    ]);

    if (stats.size === 0 || bytesSql === 0) {
      throw new Error('El respaldo generado está vacío; se aborta la validación.');
    }

    const rutaManifiesto = `${rutaFinal}.sha256`;
    await fsp.writeFile(rutaManifiesto, `${sha256}  ${nombreArchivo}\n`, 'utf8');

    const eliminados = await rotarRespaldosAntiguos(dirRespaldos, diasRetencion, 3);
    const duracionMs = Date.now() - inicioMs;

    const registroBitacora = {
      fecha: new Date().toISOString(),
      archivo: nombreArchivo,
      baseDatos: dbName,
      tamanoComprimidoBytes: stats.size,
      tamanoSqlBytes: bytesSql,
      sha256,
      verificado: true,
      duracionMs,
      respaldosRotados: eliminados,
    };

    await fsp.appendFile(
      path.join(dirRespaldos, 'bitacora-respaldos.jsonl'),
      JSON.stringify(registroBitacora) + '\n',
      'utf8'
    );

    console.log(`[SIGAH BACKUP OK] ${nombreArchivo}`);
    console.log(`  Tamaño: ${(stats.size / 1024).toFixed(1)} KB comprimido (${(bytesSql / 1024).toFixed(1)} KB SQL)`);
    console.log(`  SHA-256 verificado: ${sha256}`);
    console.log(`  Duración: ${duracionMs} ms | Rotados: ${eliminados}`);
  } catch (err) {
    await fsp.unlink(rutaTmp).catch(() => undefined);
    console.error(`[SIGAH BACKUP ERROR] ${err.message}`);
    process.exit(1);
  }
}

// Punto de entrada CLI
const args = process.argv.slice(2);
if (args[0] === '--verify' && args[1]) {
  modoVerificacion(args[1]).catch(err => {
    console.error(`[ERROR VERIFICACIÓN] ${err.message}`);
    process.exit(1);
  });
} else {
  ejecutarRespaldo();
}