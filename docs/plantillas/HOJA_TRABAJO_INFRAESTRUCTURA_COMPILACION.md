# Hoja de Ruta: Infraestructura, Compilación y Despliegue LAN — SIGAH v3.0

Documento operativo de control para preparar, compilar, transferir y poner en marcha **SIGAH v3.0** en red de área local (Departamento de Servicios Escolares — Instituto Tecnológico de Durango) bajo estándares de excelencia operativa y cero deuda técnica.

---

## 1. Inventario de Infraestructura y Red

| Componente | Especificación Confirmada / Objetivo | Estado |
| :--- | :--- | :---: |
| **Servidor Host (Doble Propósito)** | `DESKTOP-RUE7O9R` (Servidor SIGAH + Ofimática y Diseño de Credenciales) | `[x]` |
| **Procesador y Virtualización** | Intel Pentium G2020 @ 2.90 GHz (2 núcleos / 2 hilos, x64) — Requiere Intel VT-x | `[ ]` |
| **Memoria RAM Física** | 8.00 GB DDR3 Dual Channel (7.90 GB utilizables) | `[x]` |
| **Almacenamiento Local** | SSD Kingston SA400S37480G (447 GB totales / ~395 GB libres) | `[x]` |
| **Sistema Operativo** | Windows 10 Home Single Language 22H2 (Compilación 19045.6466) | `[x]` |
| **Ruta Maestra del Proyecto** | `C:\Users\robot\SIGAH` (Monorepo + Bóvedas + Respaldos locales) | `[ ]` |
| **Adaptador Ethernet y MAC** | Realtek PCIe GbE — MAC `74-D4-35-4B-94-CF` | `[x]` |
| **Router LAN / Doble NAT** | Puerta de enlace `192.168.0.1` · WAN `10.107.1.31` (MAC WAN `6C-4C-BC-9F-BA-07`) | `[x]` |
| **Reserva DHCP del Servidor** | Migrar de DHCP dinámico (`192.168.0.103`, 2 h) → IP fija **`192.168.0.50`** | `[ ]` |
| **Nodo de Respaldos (02:00 AM)** | Raspberry Pi 3 B+ v1.2 (Ethernet, IP fija `192.168.0.51`) + HDD con alimentación propia | `[ ]` |
| **Protección Eléctrica (UPS)** | No-Break conectado a `DESKTOP-RUE7O9R`, Router y Hub/Caja del HDD | `[ ]` |

---

## 2. Presupuesto de Recursos y Aislamiento de Puertos (`docker-compose.prod.yml`)

| Capa / Servicio | Límite Asignado | Exposición de Red | Rotación de Logs / Notas |
| :--- | :---: | :---: | :--- |
| **Windows 10 + Ofimática / Credenciales** | ~4.90 GB libres | N/A | Garantizados por el tope global de WSL 2 |
| **WSL 2 (`.wslconfig`)** | **3.0 GB RAM / 2 CPU / 2 GB Swap** | Interna | `pageReporting=true` libera RAM inactiva a Windows |
| **`sigah-postgres` (`postgres:15-alpine`)** | `512m` | `127.0.0.1:5432` | `10m × 3` · `TZ=America/Monterrey` · Bloqueado en LAN |
| **`sigah-redis` (`redis:7-alpine`)** | `192m` (`maxmemory 128mb`) | `127.0.0.1:6379` | `10m × 3` · AOF + `noeviction` para colas BullMQ |
| **`sigah-backend` (`sigah-backend:v3`)** | `1200m` (`V8 heap 896m`) | `127.0.0.1:3001` | `10m × 3` · `trust proxy`, `THROTTLE_LIMIT=120`, `DB_LOGGING=false` |
| **`sigah-frontend` (`sigah-frontend:v3`)** | `96m` | **`0.0.0.0:80`** | `10m × 3` · **Único puerto expuesto a la LAN** (`^~ /api/` y `^~ /socket.io/`) |

---

## 3. Matriz de Variables de Entorno (`Backend/.env`)

> Rotar credenciales antes de producción y mantener comentada/eliminada cualquier `DATABASE_URL` externa.

| Variable | Fase 1 (Pruebas LAN — HTTP Plano) | Fase 2 (Producción — Base Limpia / QR Móvil) | Listo |
| :--- | :--- | :--- | :---: |
| `DB_NAME` | `itd_archivohistorico_2026` | `itd_archivohistorico_2026` | `[ ]` |
| `DB_USER` / `DB_PASSWORD` | `postgres` / *(clave rotada)* | `postgres` / *(clave rotada)* | `[ ]` |
| `CORS_ORIGINS` | `http://localhost,http://127.0.0.1,http://192.168.0.50` | Añadir subdominio HTTPS institucional | `[ ]` |
| `FRONTEND_PUBLIC_URL` | `http://192.168.0.50` | `https://verificar-sigah.itdurango.edu.mx` | `[ ]` |
| `BACKEND_PUBLIC_URL` | `http://192.168.0.50` | `http://192.168.0.50` | `[ ]` |
| `HTTPS_ENABLED` | `false` | `false` (TLS terminado en Cloudflare) | `[ ]` |
| `DB_SYNCHRONIZE` / `DB_LOGGING` | `true` / `false` | `true` en arranque inicial → `false` tras estabilizar | `[ ]` |
| `THROTTLE_TTL_MS` / `THROTTLE_LIMIT` | `60000` / `120` | `60000` / `120` | `[ ]` |
| `SIGAH_CRYPTO_SECRET` / `PDF_SIGNING_SECRET` | *(Semillas nuevas 64 hex)* | *(No rotar tras emitir constancias reales)* | `[ ]` |
| `FirebaseServiceAccount.json` | Copiado por USB a `Backend/src/AutenticacionActiva/ConfiguracionActiva/` | Montado en `:ro` dentro del contenedor | `[ ]` |

---

## 4. Etapa de Compilación, QA y Empaquetado Offline (Laptop de Desarrollo)

- [x] **Bloque 1 — Endurecimiento Backend:** `trust proxy`, Helmet compatible con HTTP plano, `@SkipThrottle()` en `/api/v3/health`, rate limiting 120 req/min por IP, limpieza de fallback `:4200` y ruta `/login`.
- [x] **QA y Build Backend:** `24/24` suites · **`87/87` pruebas en verde** · `nest build` sin errores.
- [x] **Bloque 2 — Blindaje HTTP Plano Frontend:** `compatibilidad-http.util.ts` (`copiarTextoCompatibleHttp` y `generarUuidCompatibleHttp`) aplicado en los 14 archivos del Frontend (0 llamadas directas residuales).
- [x] **QA y Build Frontend:** `16/16` suites · **`83/83` pruebas en verde** · `ng build` limpio (transferencia inicial `166.83 kB`).
- [x] **Bloque 3 — Orquestación Portable:** `docker-compose.prod.yml` validado (`config --quiet`), eliminación de `Backend/docker-compose.yml` obsoleto y creación de `docs/plantillas/wslconfig.example`.
- [x] **Bloque 4 — Compilación y Paquete USB (`SIGAH_PAQUETE_USB`):**
  - `sigah_v3_imagenes.tar` (`339,683,840 bytes`, 4 imágenes: `sigah-backend:v3`, `sigah-frontend:v3`, `postgres:15-alpine`, `redis:7-alpine`) + sello `.sha256`.
  - `migracion_pruebas_sigah.sql` (`348,788 bytes`, 82 sentencias `CREATE TABLE`) + sello `.sha256`.
  - Bóvedas de prueba (`23` archivos en `boveda_local_itd`, `1` archivo `.zip` en `boveda_fria_itd`), `.wslconfig` y `FirebaseServiceAccount.json`.

---

## 5. Etapa de Instalación en el Servidor LAN (`DESKTOP-RUE7O9R`)

### 5.A — Preparación del Host y Red
- [ ] Verificar **Virtualización: Habilitado** en Administrador de Tareas → Rendimiento → CPU.
- [ ] Configurar Energía de Windows: **Suspender equipo = Nunca**.
- [ ] Crear reserva DHCP en `http://192.168.0.1` (`74-D4-35-4B-94-CF` → `192.168.0.50`) y validar con `ipconfig`.
- [ ] Copiar `.wslconfig` a `C:\Users\robot\.wslconfig`, ejecutar `wsl --shutdown`, activar inicio automático de Docker Desktop y validar `wsl -e free -h` (`~3.0Gi`).
- [ ] Verificar hashes SHA-256 de `sigah_v3_imagenes.tar` y `migracion_pruebas_sigah.sql` desde la USB (`certutil -hashfile ... SHA256`).
- [ ] Abrir puerto `80` en Firewall de Windows (PowerShell Admin):
  ```powershell
  New-NetFirewallRule -DisplayName "SIGAH ITD LAN HTTP" -Direction Inbound -Protocol TCP -LocalPort 80 -Action Allow -Profile Private,Domain
  ```

### 5.B — Despliegue en `C:\Users\robot\SIGAH`
- [ ] Clonar rama estable en `C:\Users\robot\SIGAH` (con token o Deploy Key de solo lectura):
  ```cmd
  cd C:\Users\robot
  git clone --branch release/sigah-v3-fullstack --single-branch [https://github.com/25CristopherJoshuaReyesGtz1405/NUEVO_NOMBRE_DEL_REPO.git](https://github.com/25CristopherJoshuaReyesGtz1405/NUEVO_NOMBRE_DEL_REPO.git) SIGAH
  cd C:\Users\robot\SIGAH
  ```
- [ ] Crear carpetas locales (`Backend\boveda_local_itd`, `Backend\boveda_fria_itd`, `Backend\temp_uploads`, `Backend\respaldos_postgresql`) y copiar las bóvedas de prueba si aplica.
- [ ] Cargar imágenes offline sin compilar en el servidor:
  ```cmd
  docker load -i E:\SIGAH_PAQUETE_USB\sigah_v3_imagenes.tar
  ```
- [ ] Crear `Backend\.env` con los valores de la Sección 3 y copiar `FirebaseServiceAccount.json` en `Backend\src\AutenticacionActiva\ConfiguracionActiva\`.
- [ ] Levantar los 4 contenedores con `--no-build`:
  ```cmd
  docker compose -f docker-compose.prod.yml --env-file Backend/.env up -d --no-build
  ```
- [ ] Importar base de datos de pruebas (Fase 1):
  ```cmd
  docker exec -i sigah_postgres_db psql -U postgres -d itd_archivohistorico_2026 < E:\SIGAH_PAQUETE_USB\migracion_pruebas_sigah.sql
  ```

---

## 6. Respaldos Automatizados (01:45 / 02:00 AM) y Paso a Producción

- [ ] **01:45 AM (Windows — Programador de Tareas):** ejecutar `docs\scripts_operacion\respaldo-windows-0145.ps1` (volcado `.sql.gz` + sello `.sha256` en formato Linux, retención local 14 días).
- [ ] **02:00 AM (Raspberry Pi 3 B+ en `192.168.0.51` — `crontab`):** ejecutar `respaldo-raspberry-0200.sh` (modelo Pull con `rsync`, candado `mountpoint` anti-llenado de microSD, verificación `sha256sum -c` y retención 30 días en HDD externo).
- [ ] **Transición Pruebas → Producción (Base Limpia):**
  ```cmd
  docker compose -f docker-compose.prod.yml down -v
  rmdir /s /q Backend\boveda_local_itd Backend\boveda_fria_itd Backend\temp_uploads
  mkdir Backend\boveda_local_itd Backend\boveda_fria_itd Backend\temp_uploads
  docker compose -f docker-compose.prod.yml --env-file Backend/.env up -d --no-build
  ```
- [ ] **Fase 2 — QR Público con Datos Móviles (Cloudflare Tunnel):** añadir bloque Nginx interno `:8081` restringido exclusivamente a `/verificar/` + activos Angular + `GET /api/v3/publico/verificar/*`, conectar contenedor `cloudflared` (~25 MB RAM) al subdominio institucional y actualizar `FRONTEND_PUBLIC_URL`.

---

## 7. Acta de Validación y Pruebas de Humo (Criterio de Aceptación)

Validar desde **otra computadora de la LAN** antes de liberar el sistema:

| # | Prueba de Humo | Criterio de Éxito | Estado |
| :-: | :--- | :--- | :---: |
| 1 | `docker compose -f docker-compose.prod.yml ps` | Los 4 contenedores en estado `Up (healthy)` | `[ ]` |
| 2 | `docker stats --no-stream` + Admin. de Tareas | Contenedores dentro de `mem_limit` y `Vmmem ≤ 3 GB` | `[ ]` |
| 3 | `http://192.168.0.50/api/v3/health` | HTTP `200 OK` con JSON saludable | `[ ]` |
| 4 | `http://192.168.0.50/api/docs` | Swagger UI completo sin errores de consola ni `upgrade-insecure-requests` | `[ ]` |
| 5 | `http://192.168.0.50/login` + Chat en Vivo | Acceso RBAC correcto y WebSocket `/socket.io/` en `101 Switching Protocols` | `[ ]` |
| 6 | Copiar código OTP + Auditoría SHA-256 (HTTP plano) | Portapapeles copia el OTP sin error y el reporte forense carga sin fallo `randomUUID` | `[ ]` |
| 7 | Emisión de constancia + escaneo QR en Wi-Fi LAN | El QR abre `http://192.168.0.50/verificar/...` (cero referencias a `:4200`) | `[ ]` |
| 8 | Aislamiento de puertos (`Test-NetConnection 192.168.0.50 -Port 5432`) | Rechazado en `5432`, `6379` y `3001`; permitido únicamente en `80` | `[ ]` |