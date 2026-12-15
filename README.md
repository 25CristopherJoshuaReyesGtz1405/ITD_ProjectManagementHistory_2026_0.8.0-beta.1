<div align="center">

# SIGAH v3.0
### Sistema Integral de Gestión de Archivos Históricos
**Instituto Tecnológico de Durango (ITD) · Tecnológico Nacional de México (TecNM)**
*Departamento de Servicios Escolares*

![Angular](https://img.shields.io/badge/Angular-22.1-DD0031?style=for-the-badge&logo=angular&logoColor=white)
![NestJS](https://img.shields.io/badge/NestJS-12.3-E0234E?style=for-the-badge&logo=nestjs&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-6.0-3178C6?style=for-the-badge&logo=typescript&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-15_Alpine-4169E1?style=for-the-badge&logo=postgresql&logoColor=white)
![Redis](https://img.shields.io/badge/Redis-7_BullMQ-DC382D?style=for-the-badge&logo=redis&logoColor=white)
![Nginx](https://img.shields.io/badge/Nginx-1.27_Proxy-009639?style=for-the-badge&logo=nginx&logoColor=white)
![Docker](https://img.shields.io/badge/Docker_Compose-Full--Stack-2496ED?style=for-the-badge&logo=docker&logoColor=white)
![Vitest](https://img.shields.io/badge/Frontend_QA-79%2F79_Passing-6E9F18?style=for-the-badge&logo=vitest&logoColor=white)
![WCAG](https://img.shields.io/badge/Accesibilidad-WCAG_2.1_AA-68123E?style=for-the-badge)

</div>

---

## Tabla de Contenidos

1. [Resumen Ejecutivo](#resumen-ejecutivo)
2. [Arquitectura del Sistema](#arquitectura-del-sistema)
3. [Módulos Funcionales y Roles (RBAC)](#módulos-funcionales-y-roles-rbac)
4. [Seguridad, Integridad Forense y Resiliencia](#seguridad-integridad-forense-y-resiliencia)
5. [Estructura del Monorepo](#estructura-del-monorepo)
6. [Requisitos Previos y Configuración](#requisitos-previos-y-configuración)
7. [Despliegue Full-Stack con Docker Compose](#despliegue-full-stack-con-docker-compose)
8. [Desarrollo Local, QA y Operación](#desarrollo-local-qa-y-operación)
9. [Créditos Institucionales](#créditos-institucionales)

---

## Resumen Ejecutivo

**SIGAH v3.0** es una plataforma institucional Full-Stack diseñada para la transformación digital, preservación documental, trazabilidad física y gobernanza operativa del acervo histórico del **Departamento de Servicios Escolares del Instituto Tecnológico de Durango** (proyectado para administrar más de **60,000 expedientes estudiantiles**).

El sistema sustituye procesos manuales y controles dispersos por una arquitectura auditable de extremo a extremo que combina:

* **Cadena de Custodia con No Repudio OTP:** control criptográfico de préstamos físicos mediante códigos de un solo uso de 6 dígitos validados con `bcrypt`.
* **Bóveda Documental Híbrida y Forense:** sellado automático **SHA-256**, búsqueda de texto completo dentro de PDFs mediante **OCR**, congelamiento en **Bóveda Fría (`.ZIP` ZLIB nivel 9)** y respaldo en Google Drive.
* **Máquina de Estados de Titulación (FSM):** flujo controlado por fases con candados de custodia, validación matemática local de CURP previa a RENAPO (control FinOps) y verificación pública por código QR.
* **Diseño Centrado en el Usuario (UCD):** interfaz accesible conforme a **WCAG 2.1 AA**, modo claro/oscuro, densidad adaptable, prevención de pérdida de cambios y capacitación embebida con **Pola**, la mascota oficial del ITD.

---

## Arquitectura del Sistema

Los 4 servicios se orquestan dentro de una red Docker interna aislada (`sigah_internal_net`). **Nginx** actúa como punto único de entrada en el puerto `80`, sirviendo el SPA compilado de Angular 22 y enrutando en el mismo origen el tráfico REST (`/api/`) y WebSockets (`/socket.io/`) hacia el backend NestJS.

```mermaid
flowchart LR
    Usuario["Navegador / Operador ITD"] -->|"HTTP :80 (SPA + REST + WS)"| Nginx["sigah_web_nginx<br/>Nginx 1.27 Alpine + Angular 22"]

    subgraph Red["Red Interna Docker (sigah_internal_net)"]
        Nginx -->|"Reverse Proxy ^~ /api/ & ^~ /socket.io/"| API["sigah_api_v3<br/>NestJS 12 + TypeORM + Socket.IO"]
        API -->|"SQL / ACID / Event Sourcing"| PG[("sigah_postgres_db<br/>PostgreSQL 15 Alpine")]
        API -->|"Colas BullMQ (OCR, Titulación, Correo)"| Redis[("sigah_redis_queue<br/>Redis 7 Alpine AOF")]
    end

    API -->|"Volúmenes Persistentes"| Vault["Bóveda Caliente / Fría (.ZIP) / Backups"]
    API -.->|"JWT Auth / Drive / RENAPO / SMTP"| Ext["Servicios Externos<br/>Firebase · Google Drive · VerificaMex · Gmail"]
```

### Matriz de Servicios y Contenedores

| Servicio | Contenedor | Imagen / Stack | Puerto | Función Principal |
| :--- | :--- | :--- | :---: | :--- |
| **Frontend & Proxy** | `sigah_web_nginx` | Angular 22 + Nginx 1.27 Alpine | `80` | SPA (Standalone + Signals), compresión Gzip, caché inmutable y Reverse Proxy para `/api/` y `/socket.io/`. |
| **API & Workers** | `sigah_api_v3` | Node 24 Alpine + NestJS 12 + BullMQ | `3000` | Lógica de dominio, Zero-Trust JWT, sellado SHA-256, OCR (`tesseract.js` / `pdf-parse`), WebSockets y Swagger. |
| **Base de Datos** | `sigah_postgres_db` | PostgreSQL 15 Alpine | `5432` | Persistencia transaccional ACID, bitácora forense, catálogos institucionales y control de custodia. |
| **Colas y Caché** | `sigah_redis_queue` | Redis 7 Alpine (`--appendonly yes`) | `6379` | Orquestación de colas asíncronas BullMQ (ingesta masiva 60k, OCR, RPA Titulación y correo transaccional). |

---

## Módulos Funcionales y Roles (RBAC)

| Rol / Acceso | Módulos y Capacidades Clave |
| :--- | :--- |
| **Ventanilla** | Apertura rápida de expedientes (con **Modo Ráfaga 60k** y dictado por voz), evolución UCD en 3 estaciones (`Identidad`, `Trayectoria`, `Titulación`), importador histórico Excel con simulación *Dry-Run*, digitalización con OCR, préstamos físicos con firma OTP y mesa de soporte. |
| **Titulación** | Gestión por máquina de estados (**Fase 1 Fiscalización**, **Fase 2 No Inconveniencia**, **Fase 3 Acto Protocolario / Sínodo y Actas en Libro**), validación CURP ante RENAPO con control de cuota diaria, registro de títulos históricos y cesión urgente de carpetas hacia Ventanilla. |
| **Administrador** | Centro de Mando Ejecutivo con telemetría en vivo, **Torre de Soporte en tiempo real** (chat WebSocket con burbuja flotante estilo Messenger) + **Control FinOps RENAPO**, auditoría criptográfica SHA-256 masiva, gobernanza de operadores, salud de nodos BullMQ/LRU y reportes DMAIC. |
| **Portal Público** | Módulo de **Fe Pública (`/verificacion-qr`)** para validar la autenticidad de constancias, actas y documentos emitidos por SIGAH mediante firma criptográfica. |

---

## Seguridad, Integridad Forense y Resiliencia

* **Autenticación Zero-Trust y RBAC:** verificación de tokens JWT de Firebase (`JwtAuth.guard`, `WsJwt.guard`, `Roles.guard`), cierre de sesión limpio con apagado inmediato de *polling* y WebSockets (cero peticiones `401` residuales) y bloqueo por inactividad.
* **Resiliencia SRE en Cliente y Servidor:**
  * Llaves de idempotencia deterministas **FNV-1a** (`X-Idempotency-Key`) con ventana anti doble clic de 4 segundos en mutaciones JSON.
  * Reintentos automáticos únicamente en lecturas seguras (`GET`/`HEAD`) ante errores transitorios (`0`, `502`, `503`, `504`), nunca en operaciones de escritura.
  * Trazabilidad de incidentes mediante `X-Correlation-ID`, *Circuit Breaker*, *Rate Limiting* (`@nestjs/throttler`) y cabeceras `helmet`.
* **Validación Poka-Yoke y Espejo de Contratos:**
  * Algoritmo matemático local de validación de **CURP (dígito verificador RENAPO)** que frena capturas erróneas antes de consumir tokens FinOps.
  * Validadores tipados espejo en Frontend (`validadores-sigah-zod.util.ts`) para matrículas ITD/foráneas, RFC, generaciones, fechas de egreso, límites de texto y candados de Titulación.
* **Experiencia de Usuario Institucional:** paleta de comandos rápida, borradores automáticos de recuperación en sesión, guardia de prevención de cambios sin guardar (`cambiosSinGuardarGuard`), contraste WCAG 2.1 AA y tutoriales interactivos por rol con **Pola ITD**.

---

## Estructura del Monorepo

```text
ITD_ProjectManagementHistory_2026/
├── Backend/
│   ├── docker/postgres/                    # Scripts SQL de inicialización de esquemas y catálogos
│   ├── scripts/
│   │   ├── benchmark-60k-expedientes.mjs   # Pruebas de estrés sobre volumen de 60,000 registros
│   │   └── respaldo-postgresql-sha256.mjs  # Respaldos automáticos .sql.gz con sello SHA-256
│   ├── src/
│   │   ├── Academico/                      # Expedientes, Ingesta Excel, Titulación FSM e Interoperabilidad
│   │   ├── ArchivoFisico/                  # Préstamos OTP, Digitalización OCR, Drive y Bóveda Fría
│   │   ├── AutenticacionActiva/            # Firebase Admin, Guards JWT/WS/Roles y decoradores
│   │   ├── ConfiguracionActiva/            # Catálogos institucionales y Seeder
│   │   ├── IdentidadActiva/                # Personas, Usuarios, Notificaciones y Gobernanza Admin
│   │   ├── ModuloFePublica/                # Emisión firmada y verificación pública por QR
│   │   ├── ModuloSoporte/                  # Tickets de soporte y Gateway WebSocket (/ws-soporte)
│   │   └── NucleoActivo/                   # Observabilidad, DMAIC, Circuit Breaker, LRU y Correo
│   ├── .env.example                        # Plantilla de variables de entorno (sin secretos)
│   └── dockerFile                          # Build multi-stage Node Alpine endurecido
├── Frontend/
│   ├── public/                             # Activos locales: branding/, mascotas/ (Pola), seasonal/
│   ├── src/
│   │   ├── ConfiguracionesActivas/         # Environments, Guards, Interceptors y Utilidades CURP/Zod
│   │   ├── ModelosActivos/                 # DTOs, interfaces y catálogos compartidos
│   │   ├── ModulosActivos/                 # Autenticación, Ventanilla, Titulación, Admin y Público QR
│   │   └── ServiciosActivos/               # Capa HTTP, Signals UX, WebSockets y PDFMake
│   ├── Dockerfile                          # Multi-stage Angular 22 -> Nginx 1.27 Alpine
│   └── nginx.conf                          # Configuración SPA, Gzip y Reverse Proxy (/api y /socket.io)
├── docker-compose.yml                      # Orquestación Full-Stack de los 4 servicios
├── .gitignore                              # Protección de secretos, bóvedas locales y respaldos
└── README.md
```

---

## Requisitos Previos y Configuración

* **Docker Desktop** (con Compose v2) o **Node.js ≥ 24** para ejecución local fuera de contenedores.

### 1. Variables de Entorno

Crea el archivo de configuración local a partir de la plantilla oficial (este archivo está protegido en `.gitignore` y nunca debe versionarse):

```bash
copy Backend\.env.example Backend\.env
```

| Grupo | Variables Clave | Descripción |
| :--- | :--- | :--- |
| **Servidor y Red** | `PORT`, `CORS_ORIGINS`, `FRONTEND_PUBLIC_URL`, `BACKEND_PUBLIC_URL` | Puerto de API y orígenes permitidos. En despliegue Docker incluir `http://localhost` en `CORS_ORIGINS` y `FRONTEND_PUBLIC_URL`. |
| **Base de Datos y Colas** | `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`, `REDIS_HOST`, `REDIS_PORT` | Credenciales PostgreSQL 15 y Redis 7. *(Docker Compose sobrescribe los hosts internos a `sigah-postgres` y `sigah-redis`.)* |
| **Almacenamiento** | `STORAGE_TEMP_PATH`, `STORAGE_HOT_PATH`, `STORAGE_COLD_PATH`, `GOOGLE_DRIVE_ROOT_FOLDER_ID` | Rutas de bóveda caliente, bóveda fría `.ZIP` y carpeta raíz de respaldo en Google Drive. |
| **Seguridad y APIs** | `SIGAH_CRYPTO_SECRET`, `SIGAH_PRIVATE_KEY`, `PDF_SIGNING_SECRET`, `FIREBASE_WEB_API_KEY`, `VERIFICAMEX_API_KEY` | Semillas criptográficas SHA-256/QR, autenticación Firebase y validación RENAPO. |
| **Correo y SRE** | `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`, `HTTP_SLOW_THRESHOLD_MS`, `BULLMQ_QUEUES_MONITOR` | Notificaciones transaccionales SMTP y umbrales de observabilidad. |
| **Respaldos** | `PG_BACKUP_DOCKER_CONTAINER`, `BACKUP_DIR`, `BACKUP_RETENTION_DAYS` | Automatización y retención de volcados de PostgreSQL. |

### 2. Cuenta de Servicio de Firebase / Google Drive

Coloca el archivo JSON de credenciales (excluido de Git) en la siguiente ruta antes de levantar el contenedor:

```text
Backend/src/AutenticacionActiva/ConfiguracionActiva/FirebaseServiceAccount.json
```

---

## Despliegue Full-Stack con Docker Compose

Desde la raíz del proyecto:

```bash
# 1. Validar sintaxis y variables resueltas (opcional)
docker compose --env-file Backend/.env config --quiet

# 2. Construir imágenes y levantar los 4 servicios en segundo plano
docker compose --env-file Backend/.env up -d --build

# 3. Verificar que los 4 contenedores estén en estado healthy
docker compose ps
```

### Puntos de Acceso en Ejecución

* **Aplicación Web (SIGAH):** `http://localhost`
* **Estado de Salud (Healthcheck):** `http://localhost/api/v3/health`
* **Documentación Interactiva Swagger:** `http://localhost/api/docs`

### Comandos Útiles de Operación Docker

```bash
# Consultar logs en tiempo real del backend o proxy Nginx
docker compose logs -f sigah-backend
docker compose logs -f sigah-frontend

# Detener los servicios conservando los volúmenes de PostgreSQL y Redis
docker compose --env-file Backend/.env down
```

> **Preservación de datos:** Nunca ejecutes `docker compose down -v` en producción, ya que la bandera `-v` elimina los volúmenes persistentes de base de datos y colas.

---

## Desarrollo Local, QA y Operación

### Frontend (Angular 22 + Vitest)

```bash
cd Frontend
npm install

# Ejecutar batería oficial de QA (15 suites · 79 pruebas críticas)
npm run test:sigah

# Compilación de producción (aplica enviroments.prod.ts con rutas relativas)
npm run build

# Servidor de desarrollo local en http://localhost:4200
npm start
```

### Backend (NestJS 12 + Vitest)

```bash
cd Backend
npm install

# Pruebas unitarias, E2E y análisis estático
npm test
npm run test:e2e
npm run lint

# Desarrollo con recarga automática
npm run start:dev

# Operaciones de respaldo criptográfico y benchmark de carga
npm run backup:db
npm run backup:verify
npm run benchmark:60k
```

---

## Créditos Institucionales

* **Institución:** Instituto Tecnológico de Durango (ITD) — Tecnológico Nacional de México (TecNM)
* **Área Usuaria:** Departamento de Servicios Escolares
* **Proyecto:** Residencia Profesional en Ingeniería en Sistemas Computacionales — *Sistema Integral de Gestión de Archivos Históricos (SIGAH v3.0)*
* **Autor:** Cristopher Joshua Reyes Gutiérrez

---

<div align="center">
  <sub>© 2026 Instituto Tecnológico de Durango · Uso institucional reservado al Departamento de Servicios Escolares.</sub>
</div>
