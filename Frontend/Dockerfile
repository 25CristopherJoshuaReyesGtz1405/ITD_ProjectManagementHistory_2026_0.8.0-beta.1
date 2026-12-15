# =========================================================================
# ETAPA 1: BUILDER (Compilación Angular 22 con env de producción)
# =========================================================================
FROM node:22-alpine AS builder

WORKDIR /usr/src/app

ENV NODE_OPTIONS="--max-old-space-size=4096"

COPY package*.json ./
RUN npm ci

COPY angular.json tsconfig*.json ./
COPY public ./public
COPY src ./src

# Compila usando enviroments.prod.ts (apiUrl: '') gracias a fileReplacements
RUN npm run build

# =========================================================================
# ETAPA 2: RUNNER (Nginx Alpine ligero + Reverse Proxy)
# =========================================================================
FROM nginx:1.27-alpine AS runner

# Limpia la configuración por defecto e inyecta la de SIGAH
RUN rm -f /etc/nginx/conf.d/default.conf
COPY nginx.conf /etc/nginx/conf.d/default.conf

# Copia el bundle browser generado por @angular/build:application
COPY --from=builder /usr/src/app/dist/Frontend/browser /usr/share/nginx/html

EXPOSE 80

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://127.0.0.1/nginx-health || exit 1

CMD ["nginx", "-g", "daemon off;"]