# SIGAH v3.0 — Sistema Integral de Gestión de Archivos Históricos (ITD)

Plataforma institucional Full-Stack desarrollada para el **Departamento de Servicios Escolares del Instituto Tecnológico de Durango (ITD)**, orientada a la digitalización, resguardo criptográfico, control de custodia física (No Repudio OTP) y seguimiento de trámites de titulación del acervo histórico (+60,000 expedientes).

---

## Arquitectura del Sistema

El sistema opera sobre una arquitectura contenerizada en red interna aislada (`sigah_internal_net`) con **Nginx como Reverse Proxy** en el mismo origen para API REST y WebSockets:

| Servicio | Contenedor | Tecnología | Puerto | Responsabilidad |
| :--- | :--- | :--- | :---: | :--- |
| **Frontend & Proxy** | `sigah_web_nginx` | Angular 22 + Nginx 1.27 Alpine | `80` | SPA (Standalone Components + Signals), compresión Gzip y Reverse Proxy hacia `/api/` y `/socket.io/`. |
| **Backend API** | `sigah_api_v3` | NestJS 12 + TypeORM + BullMQ | `3000` | Lógica de negocio, autenticación Zero-Trust, sellado SHA-256, OCR, bóveda fría `.ZIP` y WebSockets. |
| **Base de Datos** | `sigah_postgres_db` | PostgreSQL 15 Alpine | `5432` | Persistencia transaccional ACID, bitácora forense e integridad referencial. |
| **Colas y Caché** | `sigah_redis_queue` | Redis 7 Alpine (AOF) | `6379` | Orquestación de trabajos asíncronos BullMQ (OCR, ingesta masiva y correos transaccionales). |

---

## Estructura del Proyecto

```text
ITD_ProjectManagementHistory_2026/
├── Backend/                  # API NestJS, TypeORM, BullMQ, scripts de respaldo y benchmark
│   ├── docker/postgres/      # Scripts de inicialización SQL
│   ├── src/                  # Módulos de dominio, seguridad y autenticacion
│   ├── .env.example          # Plantilla de variables de entorno (sin secretos)
│   └── dockerFile            # Build multi-stage endurecido para producción
├── Frontend/                 # Aplicación Angular 22 + Vitest + SCSS (WCAG 2.1 AA)
│   ├── public/               # Activos locales: branding/, mascotas/ (Pola ITD), seasonal/
│   ├── src/                  # Módulos Ventanilla, Titulación, Administrador y Autenticación
│   ├── Dockerfile            # Compilación Angular + runner Nginx Alpine
│   └── nginx.conf            # Reglas SPA, caché inmutable y Reverse Proxy (/api y /socket.io)
├── docker-compose.yml        # Orquestación Full-Stack unificada
└── README.md