--
-- PostgreSQL database dump
--

\restrict GivG2vvpJgdaqbyysfopeIYfUngRZI0sAOHLaaU67iVqR0kYRlXneXfEB6A91Ss

-- Dumped from database version 18.6
-- Dumped by pg_dump version 18.6

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET transaction_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

ALTER TABLE IF EXISTS ONLY public.tickets_soporte DROP CONSTRAINT IF EXISTS "FK_c98f1d06753ea0421278fd02bc7";
ALTER TABLE IF EXISTS ONLY public.mensajes_soporte DROP CONSTRAINT IF EXISTS "FK_9437e65be121d9bfd882af9f35a";
ALTER TABLE IF EXISTS ONLY public.mensajes_soporte DROP CONSTRAINT IF EXISTS "FK_3f8ee440f41cdb339e7dfe9234d";
ALTER TABLE IF EXISTS ONLY identidad.notificacion_usuario DROP CONSTRAINT IF EXISTS "FK_ed10cdfb81ef2bfdc194d0bc6c3";
ALTER TABLE IF EXISTS ONLY identidad.alerta_seguridad DROP CONSTRAINT IF EXISTS "FK_508fe262c6012b4acccf18e1858";
ALTER TABLE IF EXISTS ONLY identidad.usuario DROP CONSTRAINT IF EXISTS "FK_3628e9894c4b014d61a01cb21dd";
ALTER TABLE IF EXISTS ONLY auditoria.log_actividad DROP CONSTRAINT IF EXISTS fk_log_usuario;
ALTER TABLE IF EXISTS ONLY archivo_fisico.archivo_digital DROP CONSTRAINT IF EXISTS "FK_f4ec725b0320fd82812c72a7397";
ALTER TABLE IF EXISTS ONLY archivo_fisico.prestamo DROP CONSTRAINT IF EXISTS "FK_e950bdb04bcb94f8a82a2e613b6";
ALTER TABLE IF EXISTS ONLY archivo_fisico.ubicacion_topografica DROP CONSTRAINT IF EXISTS "FK_e4ffd667f29b8f5f5cd9fc672f6";
ALTER TABLE IF EXISTS ONLY archivo_fisico.prestamo DROP CONSTRAINT IF EXISTS "FK_e43e69e22a431e03eff2445405c";
ALTER TABLE IF EXISTS ONLY archivo_fisico.prestamo DROP CONSTRAINT IF EXISTS "FK_d925600178996bf0e6c16ec7d53";
ALTER TABLE IF EXISTS ONLY archivo_fisico.archivo_digital DROP CONSTRAINT IF EXISTS "FK_cb8b29b6012cfe5825a264ac9ad";
ALTER TABLE IF EXISTS ONLY archivo_fisico.prestamo DROP CONSTRAINT IF EXISTS "FK_7f4a1d587adcf7a4f44b265dc78";
ALTER TABLE IF EXISTS ONLY archivo_fisico.archivo_digital DROP CONSTRAINT IF EXISTS "FK_7c46a5555170700c0b50ecd6283";
ALTER TABLE IF EXISTS ONLY archivo_fisico.prestamo DROP CONSTRAINT IF EXISTS "FK_77f32897f339e0c0c9e11d5a743";
ALTER TABLE IF EXISTS ONLY archivo_fisico.ubicacion_topografica DROP CONSTRAINT IF EXISTS "FK_5ddcc3133e79b80ba936e33b34a";
ALTER TABLE IF EXISTS ONLY archivo_fisico.prestamo DROP CONSTRAINT IF EXISTS "FK_2ead41c0019dee91af71937ff05";
ALTER TABLE IF EXISTS ONLY academico.expediente DROP CONSTRAINT IF EXISTS "FK_eca77fca5d14ab1e8a9b02f42b2";
ALTER TABLE IF EXISTS ONLY academico.expediente DROP CONSTRAINT IF EXISTS "FK_c42eb49677f4fb5ab3492e9300e";
ALTER TABLE IF EXISTS ONLY academico.expediente_auditoria DROP CONSTRAINT IF EXISTS "FK_bdafc31ae9145f067a1222ad835";
ALTER TABLE IF EXISTS ONLY academico.expediente_auditoria DROP CONSTRAINT IF EXISTS "FK_aa62a843c7c0eb9c903393aa9db";
ALTER TABLE IF EXISTS ONLY academico.firma_sinodal DROP CONSTRAINT IF EXISTS "FK_9fcd4be77ede4728668cd3d0ba0";
ALTER TABLE IF EXISTS ONLY academico.titulacion DROP CONSTRAINT IF EXISTS "FK_8ef3fa08b5b16bb591fe9870a6d";
ALTER TABLE IF EXISTS ONLY academico.tramite_titulacion DROP CONSTRAINT IF EXISTS "FK_7135953632e666ab37add6a4e0a";
ALTER TABLE IF EXISTS ONLY academico.expediente DROP CONSTRAINT IF EXISTS "FK_65a7bf32c00e416b674c5a91654";
ALTER TABLE IF EXISTS ONLY academico.tramite_titulacion DROP CONSTRAINT IF EXISTS "FK_3ab918584aab5de39d792516122";
ALTER TABLE IF EXISTS ONLY academico.expediente DROP CONSTRAINT IF EXISTS "FK_31d5bed2c7d715a60e4e81d8b7a";
ALTER TABLE IF EXISTS ONLY academico.firma_sinodal DROP CONSTRAINT IF EXISTS "FK_263ac42559a622b3b9683ab4120";
DROP TRIGGER IF EXISTS trg_prestamo_actualizacion ON archivo_fisico.prestamo;
DROP TRIGGER IF EXISTS trg_respaldo_expediente ON academico.expediente;
DROP TRIGGER IF EXISTS trg_expediente_actualizacion ON academico.expediente;
DROP TRIGGER IF EXISTS trg_auditoria_expediente ON academico.expediente;
DROP INDEX IF EXISTS auditoria.idx_log_detalles;
DROP INDEX IF EXISTS auditoria.idx_estadisticas_dashboard;
ALTER TABLE IF EXISTS ONLY public.tickets_soporte DROP CONSTRAINT IF EXISTS "UQ_5b3d74ef27a27b7022d6ec5b335";
ALTER TABLE IF EXISTS ONLY public.tickets_soporte DROP CONSTRAINT IF EXISTS "PK_e5dd2f82f1213b4ac0fb5f899de";
ALTER TABLE IF EXISTS ONLY public.mensajes_soporte DROP CONSTRAINT IF EXISTS "PK_63f834949a95f9eb80b92382311";
ALTER TABLE IF EXISTS ONLY identidad.usuario DROP CONSTRAINT IF EXISTS usuario_uid_firebase_key;
ALTER TABLE IF EXISTS ONLY identidad.usuario DROP CONSTRAINT IF EXISTS usuario_pkey;
ALTER TABLE IF EXISTS ONLY identidad.usuario DROP CONSTRAINT IF EXISTS usuario_email_key;
ALTER TABLE IF EXISTS ONLY identidad.persona DROP CONSTRAINT IF EXISTS persona_rfc_key;
ALTER TABLE IF EXISTS ONLY identidad.persona DROP CONSTRAINT IF EXISTS persona_pkey;
ALTER TABLE IF EXISTS ONLY identidad.persona DROP CONSTRAINT IF EXISTS persona_curp_key;
ALTER TABLE IF EXISTS ONLY identidad.alerta_seguridad DROP CONSTRAINT IF EXISTS "PK_bce1c1eb1dda432ccbaee5fad64";
ALTER TABLE IF EXISTS ONLY identidad.notificacion_usuario DROP CONSTRAINT IF EXISTS "PK_84adcc43af27cade00090178959";
ALTER TABLE IF EXISTS ONLY configuracion.rol_permiso DROP CONSTRAINT IF EXISTS rol_permiso_pkey;
ALTER TABLE IF EXISTS ONLY configuracion.catalogo_tipo_archivo DROP CONSTRAINT IF EXISTS catalogo_tipo_archivo_pkey;
ALTER TABLE IF EXISTS ONLY configuracion.catalogo_rol_usuario DROP CONSTRAINT IF EXISTS catalogo_rol_usuario_pkey;
ALTER TABLE IF EXISTS ONLY configuracion.catalogo_permiso DROP CONSTRAINT IF EXISTS catalogo_permiso_pkey;
ALTER TABLE IF EXISTS ONLY configuracion.catalogo_nivel_academico DROP CONSTRAINT IF EXISTS catalogo_nivel_academico_pkey;
ALTER TABLE IF EXISTS ONLY configuracion.catalogo_motivo_prestamo DROP CONSTRAINT IF EXISTS catalogo_motivo_prestamo_pkey;
ALTER TABLE IF EXISTS ONLY configuracion.catalogo_estatus_prestamo DROP CONSTRAINT IF EXISTS catalogo_estatus_prestamo_pkey;
ALTER TABLE IF EXISTS ONLY configuracion.catalogo_estatus_expediente DROP CONSTRAINT IF EXISTS catalogo_estatus_expediente_pkey;
ALTER TABLE IF EXISTS ONLY configuracion.catalogo_estado_conservacion DROP CONSTRAINT IF EXISTS catalogo_estado_conservacion_pkey;
ALTER TABLE IF EXISTS ONLY configuracion.catalogo_carrera DROP CONSTRAINT IF EXISTS catalogo_carrera_pkey;
ALTER TABLE IF EXISTS ONLY configuracion.catalogo_sinodales_itd DROP CONSTRAINT IF EXISTS "PK_1d1b7353f0ef731a480d1680f22";
ALTER TABLE IF EXISTS ONLY auditoria.log_actividad DROP CONSTRAINT IF EXISTS log_actividad_pkey;
ALTER TABLE IF EXISTS ONLY auditoria.historial_expediente DROP CONSTRAINT IF EXISTS historial_expediente_pkey;
ALTER TABLE IF EXISTS ONLY archivo_fisico.ubicacion_topografica DROP CONSTRAINT IF EXISTS ubicacion_topografica_pkey;
ALTER TABLE IF EXISTS ONLY archivo_fisico.ubicacion_topografica DROP CONSTRAINT IF EXISTS ubicacion_topografica_id_expediente_key;
ALTER TABLE IF EXISTS ONLY archivo_fisico.prestamo DROP CONSTRAINT IF EXISTS prestamo_pkey;
ALTER TABLE IF EXISTS ONLY archivo_fisico.prestamo DROP CONSTRAINT IF EXISTS prestamo_folio_key;
ALTER TABLE IF EXISTS ONLY archivo_fisico.archivo_digital DROP CONSTRAINT IF EXISTS archivo_digital_pkey;
ALTER TABLE IF EXISTS ONLY academico.titulacion DROP CONSTRAINT IF EXISTS titulacion_pkey;
ALTER TABLE IF EXISTS ONLY academico.titulacion DROP CONSTRAINT IF EXISTS titulacion_id_expediente_key;
ALTER TABLE IF EXISTS ONLY academico.expediente DROP CONSTRAINT IF EXISTS expediente_pkey;
ALTER TABLE IF EXISTS ONLY academico.tramite_titulacion DROP CONSTRAINT IF EXISTS "UQ_f9bdcec7ef0c00b76df8f991d83";
ALTER TABLE IF EXISTS ONLY academico.convenio_interoperabilidad DROP CONSTRAINT IF EXISTS "UQ_ab56d36cd810a0e5c1893f1d88f";
ALTER TABLE IF EXISTS ONLY academico.convenio_interoperabilidad DROP CONSTRAINT IF EXISTS "UQ_43b6b7984317d90a5e979388238";
ALTER TABLE IF EXISTS ONLY academico.firma_sinodal DROP CONSTRAINT IF EXISTS "UQ_3fea916a559d06bc38e2069c222";
ALTER TABLE IF EXISTS ONLY academico.convenio_interoperabilidad DROP CONSTRAINT IF EXISTS "PK_e3f42b6011b4f461dcde5c9f384";
ALTER TABLE IF EXISTS ONLY academico.expediente_auditoria DROP CONSTRAINT IF EXISTS "PK_d873782ac6248bab17f9fbb0f6a";
ALTER TABLE IF EXISTS ONLY academico.tramite_titulacion DROP CONSTRAINT IF EXISTS "PK_d491ddb80b5b685a0dd8a35c7ef";
ALTER TABLE IF EXISTS ONLY academico.firma_sinodal DROP CONSTRAINT IF EXISTS "PK_0bd0edda30790b64daf02828d1b";
ALTER TABLE IF EXISTS configuracion.catalogo_tipo_archivo ALTER COLUMN id_tipo_archivo DROP DEFAULT;
ALTER TABLE IF EXISTS configuracion.catalogo_rol_usuario ALTER COLUMN id_rol DROP DEFAULT;
ALTER TABLE IF EXISTS configuracion.catalogo_permiso ALTER COLUMN id_permiso DROP DEFAULT;
ALTER TABLE IF EXISTS configuracion.catalogo_nivel_academico ALTER COLUMN id_nivel DROP DEFAULT;
ALTER TABLE IF EXISTS configuracion.catalogo_motivo_prestamo ALTER COLUMN id_motivo DROP DEFAULT;
ALTER TABLE IF EXISTS configuracion.catalogo_estatus_prestamo ALTER COLUMN id_estatus_prestamo DROP DEFAULT;
ALTER TABLE IF EXISTS configuracion.catalogo_estatus_expediente ALTER COLUMN id_estatus DROP DEFAULT;
ALTER TABLE IF EXISTS configuracion.catalogo_estado_conservacion ALTER COLUMN id_estado DROP DEFAULT;
ALTER TABLE IF EXISTS configuracion.catalogo_carrera ALTER COLUMN id_carrera DROP DEFAULT;
DROP TABLE IF EXISTS public.tickets_soporte;
DROP TABLE IF EXISTS public.mensajes_soporte;
DROP TABLE IF EXISTS identidad.persona;
DROP TABLE IF EXISTS identidad.notificacion_usuario;
DROP TABLE IF EXISTS identidad.alerta_seguridad;
DROP TABLE IF EXISTS configuracion.rol_permiso;
DROP SEQUENCE IF EXISTS configuracion.catalogo_tipo_archivo_id_tipo_archivo_seq;
DROP TABLE IF EXISTS configuracion.catalogo_tipo_archivo;
DROP TABLE IF EXISTS configuracion.catalogo_sinodales_itd;
DROP SEQUENCE IF EXISTS configuracion.catalogo_rol_usuario_id_rol_seq;
DROP TABLE IF EXISTS configuracion.catalogo_rol_usuario;
DROP SEQUENCE IF EXISTS configuracion.catalogo_permiso_id_permiso_seq;
DROP TABLE IF EXISTS configuracion.catalogo_permiso;
DROP SEQUENCE IF EXISTS configuracion.catalogo_nivel_academico_id_nivel_seq;
DROP TABLE IF EXISTS configuracion.catalogo_nivel_academico;
DROP SEQUENCE IF EXISTS configuracion.catalogo_motivo_prestamo_id_motivo_seq;
DROP TABLE IF EXISTS configuracion.catalogo_motivo_prestamo;
DROP SEQUENCE IF EXISTS configuracion.catalogo_estatus_prestamo_id_estatus_prestamo_seq;
DROP TABLE IF EXISTS configuracion.catalogo_estatus_prestamo;
DROP SEQUENCE IF EXISTS configuracion.catalogo_estatus_expediente_id_estatus_seq;
DROP TABLE IF EXISTS configuracion.catalogo_estatus_expediente;
DROP SEQUENCE IF EXISTS configuracion.catalogo_estado_conservacion_id_estado_seq;
DROP TABLE IF EXISTS configuracion.catalogo_estado_conservacion;
DROP SEQUENCE IF EXISTS configuracion.catalogo_carrera_id_carrera_seq;
DROP TABLE IF EXISTS configuracion.catalogo_carrera;
DROP MATERIALIZED VIEW IF EXISTS auditoria.vista_estadisticas_dashboard;
DROP TABLE IF EXISTS identidad.usuario;
DROP TABLE IF EXISTS auditoria.log_actividad;
DROP TABLE IF EXISTS auditoria.historial_expediente;
DROP TABLE IF EXISTS archivo_fisico.ubicacion_topografica;
DROP TABLE IF EXISTS archivo_fisico.prestamo;
DROP TABLE IF EXISTS archivo_fisico.archivo_digital;
DROP TABLE IF EXISTS academico.tramite_titulacion;
DROP TABLE IF EXISTS academico.titulacion;
DROP TABLE IF EXISTS academico.firma_sinodal;
DROP TABLE IF EXISTS academico.expediente_auditoria;
DROP TABLE IF EXISTS academico.expediente;
DROP TABLE IF EXISTS academico.convenio_interoperabilidad;
DROP FUNCTION IF EXISTS auditoria.fn_respaldo_historico_expediente();
DROP FUNCTION IF EXISTS auditoria.fn_auditoria_universal();
DROP FUNCTION IF EXISTS auditoria.fn_actualizar_timestamp();
DROP EXTENSION IF EXISTS "uuid-ossp";
DROP EXTENSION IF EXISTS pgcrypto;
DROP SCHEMA IF EXISTS identidad;
DROP SCHEMA IF EXISTS configuracion;
DROP SCHEMA IF EXISTS auditoria;
DROP SCHEMA IF EXISTS archivo_fisico;
DROP SCHEMA IF EXISTS academico;
--
-- Name: academico; Type: SCHEMA; Schema: -; Owner: -
--

CREATE SCHEMA academico;


--
-- Name: archivo_fisico; Type: SCHEMA; Schema: -; Owner: -
--

CREATE SCHEMA archivo_fisico;


--
-- Name: auditoria; Type: SCHEMA; Schema: -; Owner: -
--

CREATE SCHEMA auditoria;


--
-- Name: configuracion; Type: SCHEMA; Schema: -; Owner: -
--

CREATE SCHEMA configuracion;


--
-- Name: identidad; Type: SCHEMA; Schema: -; Owner: -
--

CREATE SCHEMA identidad;


--
-- Name: pgcrypto; Type: EXTENSION; Schema: -; Owner: -
--

CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA public;


--
-- Name: EXTENSION pgcrypto; Type: COMMENT; Schema: -; Owner: -
--

COMMENT ON EXTENSION pgcrypto IS 'cryptographic functions';


--
-- Name: uuid-ossp; Type: EXTENSION; Schema: -; Owner: -
--

CREATE EXTENSION IF NOT EXISTS "uuid-ossp" WITH SCHEMA public;


--
-- Name: EXTENSION "uuid-ossp"; Type: COMMENT; Schema: -; Owner: -
--

COMMENT ON EXTENSION "uuid-ossp" IS 'generate universally unique identifiers (UUIDs)';


--
-- Name: fn_actualizar_timestamp(); Type: FUNCTION; Schema: auditoria; Owner: -
--

CREATE FUNCTION auditoria.fn_actualizar_timestamp() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
    NEW.fecha_actualizacion = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$;


--
-- Name: fn_auditoria_universal(); Type: FUNCTION; Schema: auditoria; Owner: -
--

CREATE FUNCTION auditoria.fn_auditoria_universal() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
DECLARE
    v_diff JSONB;
    v_hash_anterior VARCHAR(256);
    v_nuevo_hash VARCHAR(256);
    v_payload TEXT;
BEGIN
    -- Obtener la £ltima firma criptogr fica de la tabla para mantener la cadena (Blockchain)
    SELECT firma_criptografica INTO v_hash_anterior 
    FROM auditoria.log_actividad 
    ORDER BY fecha DESC LIMIT 1;

    IF v_hash_anterior IS NULL THEN
        v_hash_anterior := 'GENESIS_BLOCK_INSTITUCIONAL';
    END IF;

    -- Construcci¢n del Diffing estructurado
    IF TG_OP = 'INSERT' THEN
        v_diff := jsonb_build_object('estado_nuevo', row_to_json(NEW));
    ELSIF TG_OP = 'UPDATE' THEN
        v_diff := jsonb_build_object(
            'antes', row_to_json(OLD),
            'despues', row_to_json(NEW)
        );
    ELSIF TG_OP = 'DELETE' THEN
        v_diff := jsonb_build_object('estado_eliminado', row_to_json(OLD));
    END IF;

    -- Sello criptogr fico nativo en PostgreSQL (pgcrypto)
    -- Requiere habilitar la extensi¢n pgcrypto: CREATE EXTENSION IF NOT EXISTS pgcrypto;
    v_payload := TG_TABLE_NAME || TG_OP || v_diff::TEXT || v_hash_anterior;
    v_nuevo_hash := encode(digest(v_payload, 'sha256'), 'hex');

    -- Inserci¢n inquebrantable
    INSERT INTO auditoria.log_actividad (
        accion, tabla_afectada, id_registro_afectado, detalles_cambio, hash_anterior, firma_criptografica
    ) VALUES (
        TG_OP, TG_TABLE_NAME, 
        COALESCE(NEW.id_expediente, OLD.id_expediente), -- Asume que se usa en expediente
        v_diff, v_hash_anterior, v_nuevo_hash
    );

    RETURN NULL; -- Los triggers AFTER devuelven NULL
END;
$$;


--
-- Name: fn_respaldo_historico_expediente(); Type: FUNCTION; Schema: auditoria; Owner: -
--

CREATE FUNCTION auditoria.fn_respaldo_historico_expediente() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
    -- Copia id‚ntica de la fila antes de que ocurra la modificaci¢n
    INSERT INTO auditoria.historial_expediente (
        tipo_operacion, id_expediente, num_control, id_persona, 
        id_carrera, id_nivel, id_estatus, folio_digital, 
        generacion, modalidad, fecha_egreso, fecha_baja
    ) VALUES (
        TG_OP, OLD.id_expediente, OLD.num_control, OLD.id_persona, 
        OLD.id_carrera, OLD.id_nivel, OLD.id_estatus, OLD.folio_digital, 
        OLD.generacion, OLD.modalidad, OLD.fecha_egreso, OLD.fecha_baja
    );
    
    RETURN NEW;
END;
$$;


SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: convenio_interoperabilidad; Type: TABLE; Schema: academico; Owner: -
--

CREATE TABLE academico.convenio_interoperabilidad (
    id_convenio uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    nombre_empresa character varying(150) NOT NULL,
    folio_oficio_legal character varying(100) NOT NULL,
    api_key_hash character varying(255) NOT NULL,
    limite_diario_peticiones integer DEFAULT 100 NOT NULL,
    activo boolean DEFAULT true NOT NULL,
    motivo_bloqueo text,
    fecha_vencimiento timestamp with time zone NOT NULL,
    fecha_creacion timestamp with time zone DEFAULT now() NOT NULL,
    fecha_actualizacion timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: expediente; Type: TABLE; Schema: academico; Owner: -
--

CREATE TABLE academico.expediente (
    id_expediente uuid DEFAULT gen_random_uuid() NOT NULL,
    num_control character varying(20) NOT NULL,
    id_persona uuid,
    id_carrera integer,
    id_nivel integer,
    id_estatus integer,
    folio_digital character varying(50),
    generacion character varying(20),
    modalidad character varying(20),
    fecha_egreso date,
    fecha_creacion timestamp with time zone DEFAULT now() NOT NULL,
    fecha_actualizacion timestamp with time zone DEFAULT now() NOT NULL,
    fecha_baja timestamp with time zone,
    observaciones text
);


--
-- Name: expediente_auditoria; Type: TABLE; Schema: academico; Owner: -
--

CREATE TABLE academico.expediente_auditoria (
    id_auditoria uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    tipo_accion character varying(50) NOT NULL,
    detalles_cambio jsonb,
    ip_origen character varying(45),
    fecha_accion timestamp with time zone DEFAULT now() NOT NULL,
    id_expediente uuid,
    id_usuario_accion uuid
);


--
-- Name: firma_sinodal; Type: TABLE; Schema: academico; Owner: -
--

CREATE TABLE academico.firma_sinodal (
    id_firma uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    rol_sinodal character varying(20) NOT NULL,
    sello_criptografico character varying(255) NOT NULL,
    ip_origen character varying(45) NOT NULL,
    fecha_firma timestamp with time zone DEFAULT now() NOT NULL,
    id_tramite uuid,
    id_usuario_sinodal uuid
);


--
-- Name: titulacion; Type: TABLE; Schema: academico; Owner: -
--

CREATE TABLE academico.titulacion (
    id_titulacion uuid DEFAULT gen_random_uuid() NOT NULL,
    id_expediente uuid,
    tiene_acta_nacimiento boolean DEFAULT false NOT NULL,
    tiene_certificado_prepa boolean DEFAULT false NOT NULL,
    tiene_certificado_licenciatura boolean DEFAULT false NOT NULL,
    tiene_titulo boolean DEFAULT false NOT NULL,
    tiene_cedula boolean DEFAULT false NOT NULL,
    ingles_b1 boolean DEFAULT false NOT NULL,
    actividades_complementarias boolean DEFAULT false NOT NULL,
    servicio_social boolean DEFAULT false NOT NULL,
    residencia_profesional boolean DEFAULT false NOT NULL,
    fecha_titulacion date,
    fecha_actualizacion timestamp with time zone DEFAULT now() NOT NULL,
    fecha_baja timestamp with time zone
);


--
-- Name: tramite_titulacion; Type: TABLE; Schema: academico; Owner: -
--

CREATE TABLE academico.tramite_titulacion (
    id_tramite uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    folio character varying(100) NOT NULL,
    estatus_actual character varying(50) NOT NULL,
    progreso_porcentaje numeric(5,2) DEFAULT '0'::numeric NOT NULL,
    documentos_validados boolean DEFAULT false NOT NULL,
    pagos_conciliados jsonb,
    datos_historicos_sep jsonb,
    fecha_creacion timestamp with time zone DEFAULT now() NOT NULL,
    fecha_actualizacion timestamp with time zone DEFAULT now() NOT NULL,
    version integer NOT NULL,
    id_expediente uuid,
    id_usuario_solicitante uuid
);


--
-- Name: archivo_digital; Type: TABLE; Schema: archivo_fisico; Owner: -
--

CREATE TABLE archivo_fisico.archivo_digital (
    id_archivo uuid DEFAULT gen_random_uuid() NOT NULL,
    id_expediente uuid,
    id_tipo_archivo integer,
    id_usuario_subio uuid,
    nombre_original character varying(255) NOT NULL,
    ruta_local character varying(500) NOT NULL,
    peso_bytes bigint NOT NULL,
    hash_sha256 character varying(64) NOT NULL,
    fecha_creacion timestamp with time zone DEFAULT now() NOT NULL,
    fecha_baja timestamp with time zone,
    contenido_texto text
);


--
-- Name: prestamo; Type: TABLE; Schema: archivo_fisico; Owner: -
--

CREATE TABLE archivo_fisico.prestamo (
    id_prestamo uuid DEFAULT gen_random_uuid() NOT NULL,
    folio character varying(100) NOT NULL,
    id_expediente uuid,
    id_usuario_solicitante uuid,
    id_usuario_autoriza uuid,
    id_motivo integer,
    id_estatus_prestamo integer,
    fecha_salida timestamp with time zone,
    fecha_vencimiento timestamp with time zone,
    fecha_retorno timestamp with time zone,
    observaciones_salida text,
    observaciones_retorno text,
    id_estado_conservacion_retorno integer,
    otp_hashed character varying(255),
    otp_expiracion timestamp with time zone,
    fecha_creacion timestamp with time zone DEFAULT now() NOT NULL,
    fecha_actualizacion timestamp with time zone DEFAULT now() NOT NULL,
    fecha_baja timestamp with time zone
);


--
-- Name: ubicacion_topografica; Type: TABLE; Schema: archivo_fisico; Owner: -
--

CREATE TABLE archivo_fisico.ubicacion_topografica (
    id_ubicacion uuid DEFAULT gen_random_uuid() NOT NULL,
    id_expediente uuid,
    edificio character varying(50),
    estante character varying(50),
    caja character varying(50),
    carpeta character varying(50),
    id_estado_conservacion integer,
    observaciones_fisicas text,
    fecha_actualizacion timestamp with time zone DEFAULT now() NOT NULL,
    fecha_baja timestamp with time zone
);


--
-- Name: historial_expediente; Type: TABLE; Schema: auditoria; Owner: -
--

CREATE TABLE auditoria.historial_expediente (
    id_historial uuid DEFAULT gen_random_uuid() NOT NULL,
    fecha_operacion timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    tipo_operacion character varying(10),
    id_expediente uuid NOT NULL,
    num_control character varying(20) NOT NULL,
    id_persona uuid NOT NULL,
    id_carrera integer NOT NULL,
    id_nivel integer NOT NULL,
    id_estatus integer NOT NULL,
    folio_digital character varying(50) NOT NULL,
    generacion character varying(20) NOT NULL,
    modalidad character varying(20) NOT NULL,
    fecha_egreso date,
    fecha_baja timestamp with time zone,
    CONSTRAINT historial_expediente_tipo_operacion_check CHECK (((tipo_operacion)::text = ANY ((ARRAY['UPDATE'::character varying, 'DELETE'::character varying])::text[])))
);


--
-- Name: log_actividad; Type: TABLE; Schema: auditoria; Owner: -
--

CREATE TABLE auditoria.log_actividad (
    id_log uuid DEFAULT gen_random_uuid() NOT NULL,
    fecha timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    id_usuario uuid,
    accion character varying(100) NOT NULL,
    tabla_afectada character varying(100) NOT NULL,
    id_registro_afectado uuid NOT NULL,
    direccion_ip character varying(45),
    motivo character varying(255),
    detalles_cambio jsonb,
    firma_criptografica character varying(256) NOT NULL,
    hash_anterior character varying(256)
);


--
-- Name: usuario; Type: TABLE; Schema: identidad; Owner: -
--

CREATE TABLE identidad.usuario (
    id_usuario uuid DEFAULT gen_random_uuid() NOT NULL,
    uid_firebase character varying(128) NOT NULL,
    email character varying(150) NOT NULL,
    nombre_completo character varying(150) NOT NULL,
    id_rol integer,
    departamento character varying(150),
    trust_score integer DEFAULT 100 NOT NULL,
    ultimo_acceso timestamp with time zone,
    fecha_creacion timestamp with time zone DEFAULT now() NOT NULL,
    fecha_baja timestamp with time zone
);


--
-- Name: vista_estadisticas_dashboard; Type: MATERIALIZED VIEW; Schema: auditoria; Owner: -
--

CREATE MATERIALIZED VIEW auditoria.vista_estadisticas_dashboard AS
 SELECT 1 AS id_dashboard,
    ( SELECT count(*) AS count
           FROM academico.expediente
          WHERE (expediente.fecha_baja IS NULL)) AS expedientes_activos,
    ( SELECT count(*) AS count
           FROM archivo_fisico.prestamo
          WHERE (prestamo.id_estatus_prestamo = 2)) AS prestamos_vencidos,
    ( SELECT count(*) AS count
           FROM archivo_fisico.archivo_digital
          WHERE (archivo_digital.fecha_baja IS NULL)) AS total_documentos_digitalizados,
    ( SELECT count(*) AS count
           FROM identidad.usuario
          WHERE (usuario.fecha_baja IS NULL)) AS usuarios_operativos
  WITH NO DATA;


--
-- Name: catalogo_carrera; Type: TABLE; Schema: configuracion; Owner: -
--

CREATE TABLE configuracion.catalogo_carrera (
    id_carrera integer NOT NULL,
    clave character varying(20) NOT NULL,
    nombre character varying(150) NOT NULL,
    activo boolean DEFAULT true NOT NULL
);


--
-- Name: catalogo_carrera_id_carrera_seq; Type: SEQUENCE; Schema: configuracion; Owner: -
--

CREATE SEQUENCE configuracion.catalogo_carrera_id_carrera_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: catalogo_carrera_id_carrera_seq; Type: SEQUENCE OWNED BY; Schema: configuracion; Owner: -
--

ALTER SEQUENCE configuracion.catalogo_carrera_id_carrera_seq OWNED BY configuracion.catalogo_carrera.id_carrera;


--
-- Name: catalogo_estado_conservacion; Type: TABLE; Schema: configuracion; Owner: -
--

CREATE TABLE configuracion.catalogo_estado_conservacion (
    id_estado integer NOT NULL,
    nombre character varying(50) NOT NULL
);


--
-- Name: catalogo_estado_conservacion_id_estado_seq; Type: SEQUENCE; Schema: configuracion; Owner: -
--

CREATE SEQUENCE configuracion.catalogo_estado_conservacion_id_estado_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: catalogo_estado_conservacion_id_estado_seq; Type: SEQUENCE OWNED BY; Schema: configuracion; Owner: -
--

ALTER SEQUENCE configuracion.catalogo_estado_conservacion_id_estado_seq OWNED BY configuracion.catalogo_estado_conservacion.id_estado;


--
-- Name: catalogo_estatus_expediente; Type: TABLE; Schema: configuracion; Owner: -
--

CREATE TABLE configuracion.catalogo_estatus_expediente (
    id_estatus integer NOT NULL,
    nombre character varying(150) NOT NULL
);


--
-- Name: catalogo_estatus_expediente_id_estatus_seq; Type: SEQUENCE; Schema: configuracion; Owner: -
--

CREATE SEQUENCE configuracion.catalogo_estatus_expediente_id_estatus_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: catalogo_estatus_expediente_id_estatus_seq; Type: SEQUENCE OWNED BY; Schema: configuracion; Owner: -
--

ALTER SEQUENCE configuracion.catalogo_estatus_expediente_id_estatus_seq OWNED BY configuracion.catalogo_estatus_expediente.id_estatus;


--
-- Name: catalogo_estatus_prestamo; Type: TABLE; Schema: configuracion; Owner: -
--

CREATE TABLE configuracion.catalogo_estatus_prestamo (
    id_estatus_prestamo integer NOT NULL,
    nombre character varying(50) NOT NULL
);


--
-- Name: catalogo_estatus_prestamo_id_estatus_prestamo_seq; Type: SEQUENCE; Schema: configuracion; Owner: -
--

CREATE SEQUENCE configuracion.catalogo_estatus_prestamo_id_estatus_prestamo_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: catalogo_estatus_prestamo_id_estatus_prestamo_seq; Type: SEQUENCE OWNED BY; Schema: configuracion; Owner: -
--

ALTER SEQUENCE configuracion.catalogo_estatus_prestamo_id_estatus_prestamo_seq OWNED BY configuracion.catalogo_estatus_prestamo.id_estatus_prestamo;


--
-- Name: catalogo_motivo_prestamo; Type: TABLE; Schema: configuracion; Owner: -
--

CREATE TABLE configuracion.catalogo_motivo_prestamo (
    id_motivo integer NOT NULL,
    nombre character varying(100) NOT NULL
);


--
-- Name: catalogo_motivo_prestamo_id_motivo_seq; Type: SEQUENCE; Schema: configuracion; Owner: -
--

CREATE SEQUENCE configuracion.catalogo_motivo_prestamo_id_motivo_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: catalogo_motivo_prestamo_id_motivo_seq; Type: SEQUENCE OWNED BY; Schema: configuracion; Owner: -
--

ALTER SEQUENCE configuracion.catalogo_motivo_prestamo_id_motivo_seq OWNED BY configuracion.catalogo_motivo_prestamo.id_motivo;


--
-- Name: catalogo_nivel_academico; Type: TABLE; Schema: configuracion; Owner: -
--

CREATE TABLE configuracion.catalogo_nivel_academico (
    id_nivel integer NOT NULL,
    nombre character varying(50) NOT NULL
);


--
-- Name: catalogo_nivel_academico_id_nivel_seq; Type: SEQUENCE; Schema: configuracion; Owner: -
--

CREATE SEQUENCE configuracion.catalogo_nivel_academico_id_nivel_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: catalogo_nivel_academico_id_nivel_seq; Type: SEQUENCE OWNED BY; Schema: configuracion; Owner: -
--

ALTER SEQUENCE configuracion.catalogo_nivel_academico_id_nivel_seq OWNED BY configuracion.catalogo_nivel_academico.id_nivel;


--
-- Name: catalogo_permiso; Type: TABLE; Schema: configuracion; Owner: -
--

CREATE TABLE configuracion.catalogo_permiso (
    id_permiso integer NOT NULL,
    clave character varying(50) NOT NULL,
    descripcion character varying(255) NOT NULL
);


--
-- Name: catalogo_permiso_id_permiso_seq; Type: SEQUENCE; Schema: configuracion; Owner: -
--

CREATE SEQUENCE configuracion.catalogo_permiso_id_permiso_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: catalogo_permiso_id_permiso_seq; Type: SEQUENCE OWNED BY; Schema: configuracion; Owner: -
--

ALTER SEQUENCE configuracion.catalogo_permiso_id_permiso_seq OWNED BY configuracion.catalogo_permiso.id_permiso;


--
-- Name: catalogo_rol_usuario; Type: TABLE; Schema: configuracion; Owner: -
--

CREATE TABLE configuracion.catalogo_rol_usuario (
    id_rol integer NOT NULL,
    nombre character varying(50) NOT NULL
);


--
-- Name: catalogo_rol_usuario_id_rol_seq; Type: SEQUENCE; Schema: configuracion; Owner: -
--

CREATE SEQUENCE configuracion.catalogo_rol_usuario_id_rol_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: catalogo_rol_usuario_id_rol_seq; Type: SEQUENCE OWNED BY; Schema: configuracion; Owner: -
--

ALTER SEQUENCE configuracion.catalogo_rol_usuario_id_rol_seq OWNED BY configuracion.catalogo_rol_usuario.id_rol;


--
-- Name: catalogo_sinodales_itd; Type: TABLE; Schema: configuracion; Owner: -
--

CREATE TABLE configuracion.catalogo_sinodales_itd (
    "idSinodal" uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    "gradoAcademico" character varying(30) DEFAULT 'M.C.'::character varying NOT NULL,
    "nombreCompleto" character varying(160) NOT NULL,
    departamento character varying(120) DEFAULT 'Sistemas y Computación'::character varying NOT NULL,
    "claveEmpleado" character varying(40),
    activo boolean DEFAULT true NOT NULL,
    "fechaRegistro" timestamp without time zone DEFAULT now() NOT NULL
);


--
-- Name: catalogo_tipo_archivo; Type: TABLE; Schema: configuracion; Owner: -
--

CREATE TABLE configuracion.catalogo_tipo_archivo (
    id_tipo_archivo integer NOT NULL,
    nombre character varying(50) NOT NULL
);


--
-- Name: catalogo_tipo_archivo_id_tipo_archivo_seq; Type: SEQUENCE; Schema: configuracion; Owner: -
--

CREATE SEQUENCE configuracion.catalogo_tipo_archivo_id_tipo_archivo_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: catalogo_tipo_archivo_id_tipo_archivo_seq; Type: SEQUENCE OWNED BY; Schema: configuracion; Owner: -
--

ALTER SEQUENCE configuracion.catalogo_tipo_archivo_id_tipo_archivo_seq OWNED BY configuracion.catalogo_tipo_archivo.id_tipo_archivo;


--
-- Name: rol_permiso; Type: TABLE; Schema: configuracion; Owner: -
--

CREATE TABLE configuracion.rol_permiso (
    id_rol integer NOT NULL,
    id_permiso integer NOT NULL
);


--
-- Name: alerta_seguridad; Type: TABLE; Schema: identidad; Owner: -
--

CREATE TABLE identidad.alerta_seguridad (
    id_alerta uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    ip_origen character varying(45) NOT NULL,
    endpoint_atacado character varying(255) NOT NULL,
    tipo_alerta character varying(50) NOT NULL,
    detalles_tecnicos text,
    fecha_incidente timestamp with time zone DEFAULT now() NOT NULL,
    id_usuario_sospechoso uuid
);


--
-- Name: notificacion_usuario; Type: TABLE; Schema: identidad; Owner: -
--

CREATE TABLE identidad.notificacion_usuario (
    id_notificacion uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    titulo character varying(150) NOT NULL,
    mensaje text NOT NULL,
    tipo_alerta character varying(50) NOT NULL,
    metadata_enlace jsonb,
    leida boolean DEFAULT false NOT NULL,
    fecha_emision timestamp with time zone DEFAULT now() NOT NULL,
    id_usuario_destino uuid
);


--
-- Name: persona; Type: TABLE; Schema: identidad; Owner: -
--

CREATE TABLE identidad.persona (
    id_persona uuid DEFAULT gen_random_uuid() NOT NULL,
    curp character varying(18) NOT NULL,
    rfc character varying(13),
    nombre character varying(100) DEFAULT 'N/A'::character varying NOT NULL,
    version integer DEFAULT 1 NOT NULL,
    primer_apellido character varying(50) DEFAULT 'N/A'::character varying NOT NULL,
    segundo_apellido character varying(50) DEFAULT 'N/A'::character varying,
    fecha_creacion timestamp without time zone DEFAULT now() NOT NULL,
    fecha_actualizacion timestamp without time zone DEFAULT now() NOT NULL,
    fecha_baja timestamp without time zone
);


--
-- Name: mensajes_soporte; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.mensajes_soporte (
    id_mensaje uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    autor character varying(25) NOT NULL,
    nombre_autor character varying(120) NOT NULL,
    texto text NOT NULL,
    fecha_envio timestamp without time zone DEFAULT now() NOT NULL,
    id_ticket uuid,
    id_usuario_emisor uuid
);


--
-- Name: tickets_soporte; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.tickets_soporte (
    id_ticket uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    folio character varying(30) NOT NULL,
    categoria character varying(40) NOT NULL,
    prioridad character varying(20) DEFAULT 'MEDIA'::character varying NOT NULL,
    asunto character varying(180) NOT NULL,
    descripcion text NOT NULL,
    estado character varying(25) DEFAULT 'ABIERTO'::character varying NOT NULL,
    telemetria_estacion jsonb,
    fecha_creacion timestamp without time zone DEFAULT now() NOT NULL,
    fecha_actualizacion timestamp without time zone DEFAULT now() NOT NULL,
    id_usuario_reporta uuid
);


--
-- Name: catalogo_carrera id_carrera; Type: DEFAULT; Schema: configuracion; Owner: -
--

ALTER TABLE ONLY configuracion.catalogo_carrera ALTER COLUMN id_carrera SET DEFAULT nextval('configuracion.catalogo_carrera_id_carrera_seq'::regclass);


--
-- Name: catalogo_estado_conservacion id_estado; Type: DEFAULT; Schema: configuracion; Owner: -
--

ALTER TABLE ONLY configuracion.catalogo_estado_conservacion ALTER COLUMN id_estado SET DEFAULT nextval('configuracion.catalogo_estado_conservacion_id_estado_seq'::regclass);


--
-- Name: catalogo_estatus_expediente id_estatus; Type: DEFAULT; Schema: configuracion; Owner: -
--

ALTER TABLE ONLY configuracion.catalogo_estatus_expediente ALTER COLUMN id_estatus SET DEFAULT nextval('configuracion.catalogo_estatus_expediente_id_estatus_seq'::regclass);


--
-- Name: catalogo_estatus_prestamo id_estatus_prestamo; Type: DEFAULT; Schema: configuracion; Owner: -
--

ALTER TABLE ONLY configuracion.catalogo_estatus_prestamo ALTER COLUMN id_estatus_prestamo SET DEFAULT nextval('configuracion.catalogo_estatus_prestamo_id_estatus_prestamo_seq'::regclass);


--
-- Name: catalogo_motivo_prestamo id_motivo; Type: DEFAULT; Schema: configuracion; Owner: -
--

ALTER TABLE ONLY configuracion.catalogo_motivo_prestamo ALTER COLUMN id_motivo SET DEFAULT nextval('configuracion.catalogo_motivo_prestamo_id_motivo_seq'::regclass);


--
-- Name: catalogo_nivel_academico id_nivel; Type: DEFAULT; Schema: configuracion; Owner: -
--

ALTER TABLE ONLY configuracion.catalogo_nivel_academico ALTER COLUMN id_nivel SET DEFAULT nextval('configuracion.catalogo_nivel_academico_id_nivel_seq'::regclass);


--
-- Name: catalogo_permiso id_permiso; Type: DEFAULT; Schema: configuracion; Owner: -
--

ALTER TABLE ONLY configuracion.catalogo_permiso ALTER COLUMN id_permiso SET DEFAULT nextval('configuracion.catalogo_permiso_id_permiso_seq'::regclass);


--
-- Name: catalogo_rol_usuario id_rol; Type: DEFAULT; Schema: configuracion; Owner: -
--

ALTER TABLE ONLY configuracion.catalogo_rol_usuario ALTER COLUMN id_rol SET DEFAULT nextval('configuracion.catalogo_rol_usuario_id_rol_seq'::regclass);


--
-- Name: catalogo_tipo_archivo id_tipo_archivo; Type: DEFAULT; Schema: configuracion; Owner: -
--

ALTER TABLE ONLY configuracion.catalogo_tipo_archivo ALTER COLUMN id_tipo_archivo SET DEFAULT nextval('configuracion.catalogo_tipo_archivo_id_tipo_archivo_seq'::regclass);


--
-- Data for Name: convenio_interoperabilidad; Type: TABLE DATA; Schema: academico; Owner: -
--

COPY academico.convenio_interoperabilidad (id_convenio, nombre_empresa, folio_oficio_legal, api_key_hash, limite_diario_peticiones, activo, motivo_bloqueo, fecha_vencimiento, fecha_creacion, fecha_actualizacion) FROM stdin;
\.


--
-- Data for Name: expediente; Type: TABLE DATA; Schema: academico; Owner: -
--

COPY academico.expediente (id_expediente, num_control, id_persona, id_carrera, id_nivel, id_estatus, folio_digital, generacion, modalidad, fecha_egreso, fecha_creacion, fecha_actualizacion, fecha_baja, observaciones) FROM stdin;
c6e8afe2-fe3b-4c3c-bf8c-5e212977929c	22040000	b53422d6-ecc0-447a-b3e6-6bc9fe7af015	1	1	2	FOLIO-DIG-001	2022-2026	PRESENCIAL	\N	2026-09-10 18:10:28.301005-06	2026-09-10 18:11:01.076239-06	\N	\N
eeb15e24-c285-497a-a468-7422fac2ff5c	22040123	b53422d6-ecc0-447a-b3e6-6bc9fe7af015	1	1	1	FD-2026-0001	2022-2026	Presencial	\N	2026-09-21 15:36:20.540926-06	2026-09-21 15:36:20.540926-06	\N	\N
450ff278-488a-41d7-82ba-71b8749b003f	22041117	304a6f06-19f7-409d-8a28-2dac442d6af8	1	2	1	FD-22041117	2022-2026	PRESENCIAL	\N	2026-10-27 08:11:12.827259-06	2026-10-27 08:11:12.827259-06	\N	\N
f2cb1466-9085-4b9d-a276-208cf71bde08	22041117	304a6f06-19f7-409d-8a28-2dac442d6af8	1	2	1	FD-22041117	2022-2026	PRESENCIAL	\N	2026-10-27 08:11:16.347304-06	2026-10-27 08:11:16.347304-06	\N	\N
8642a9ba-a97a-4fe4-a0ea-d8d335803979	22041117	304a6f06-19f7-409d-8a28-2dac442d6af8	1	2	1	FD-22041117	2022-2026	PRESENCIAL	\N	2026-10-27 08:11:32.836134-06	2026-10-27 08:11:32.836134-06	\N	\N
89fd3465-7120-4233-bde3-a0bc53e57e6e	22041234	9de74eca-a9e3-4589-88f1-ed1b905f239e	1	2	1	FD-22041234	2022-2026	PRESENCIAL	\N	2026-10-27 08:13:44.380374-06	2026-10-27 08:13:44.380374-06	\N	\N
c52bfc11-3371-498b-8dd1-2bb0581c7810	21041234	11c7bd9b-68f4-439a-8201-426ffb73ce5d	1	2	1	FD-21041234	2021-2025	PRESENCIAL	\N	2026-10-27 08:42:22.580917-06	2026-10-27 08:42:22.580917-06	\N	\N
d2beb912-ecfc-4942-8209-4eb6a90a8e6f	21041234	11c7bd9b-68f4-439a-8201-426ffb73ce5d	1	2	1	FD-21041234	2021-2025	PRESENCIAL	\N	2026-10-27 08:43:09.34457-06	2026-10-27 08:43:09.34457-06	\N	\N
dcf4eb4b-2fd2-4d9c-9ec8-4139e7a00ad8	220010001	23df2c66-e772-4a34-9691-2720351c941c	1	2	1	FD-220010001	2022-2026	PRESENCIAL	\N	2026-10-27 12:32:08.396919-06	2026-10-27 12:32:08.396919-06	\N	\N
1a482422-faab-4284-b0ff-e5054b8a881d	220010002	ae24723d-79c5-4d6b-9c2e-c07ff2865677	1	2	1	FD-220010002	2022-2026	PRESENCIAL	\N	2026-10-27 12:32:23.316178-06	2026-10-27 12:32:23.316178-06	\N	\N
f748da61-b271-4b15-acae-85b2c6464817	220010003	9e08fa1e-5bbf-4bad-9286-ee3cb2ae5bfd	1	2	1	FD-220010003	2022-2026	PRESENCIAL	\N	2026-10-27 12:32:48.785576-06	2026-10-27 12:32:48.785576-06	\N	\N
4f857ccb-5260-4174-95a8-59bc485b1b69	220010004	da164d74-ad75-4cf9-9ea0-517860e2f2b1	1	2	1	FD-220010004	2022-2026	PRESENCIAL	\N	2026-10-27 12:34:01.367298-06	2026-10-27 12:34:01.367298-06	\N	\N
0fd7a4d3-8bb9-4b55-8a25-5712a3162be5	220010004	da164d74-ad75-4cf9-9ea0-517860e2f2b1	1	2	1	FD-220010004	2022-2026	PRESENCIAL	\N	2026-10-27 12:34:09.07225-06	2026-10-27 12:34:09.07225-06	\N	\N
07fe31b1-a77d-463a-ae06-edbaa3bb63e0	22010005	cfa30092-a7bc-4cce-b424-6ff3106ed4f4	1	2	1	FD-22010005	2022-2026	PRESENCIAL	\N	2026-10-27 12:34:26.279307-06	2026-10-27 12:34:26.279307-06	\N	\N
ae0f2b6b-41e2-44d8-aa6e-468e532d9311	22010007	0709951d-25ed-412f-9b64-c3a7a2178d1f	1	2	1	FD-22010007	2022-2026	PRESENCIAL	\N	2026-10-27 12:35:37.85991-06	2026-10-27 12:35:37.85991-06	\N	\N
0c456989-0663-4216-a276-eabbb26a90a7	22010008	b281448c-8889-451f-83ce-d33806ecf06b	1	2	1	FD-22010008	2022-2026	PRESENCIAL	\N	2026-10-27 12:37:03.824495-06	2026-10-27 12:37:03.824495-06	\N	\N
8502be3e-be8f-4c07-9bf7-e517923d3042	22010010	ef2b2775-5158-43f4-bda3-15214bc315b2	1	2	1	FD-22010010	2022-2026	PRESENCIAL	\N	2026-10-27 12:39:54.461795-06	2026-10-27 12:39:54.461795-06	\N	\N
5a8f567c-6c09-4f58-999a-28e4a5775656	C22040000	4eae6384-5ca2-4a6e-b0a1-25786501f09b	1	2	1	FOLIO-DIG-CONVAL	2022-2026	VIRTUAL	\N	2026-09-11 07:33:50.343265-06	2026-10-27 12:58:03.623655-06	\N	\N
2d93b325-d0c5-4ea9-9b4c-2965defab0c7	22040101	ffdebc26-a512-40b4-b4b6-874d6e0c4979	1	2	1	FD-22040101	2022-2026	PRESENCIAL	\N	2026-10-27 15:27:03.36253-06	2026-10-27 15:27:03.36253-06	\N	\N
8b625103-cd7f-428f-9e03-c845cf3a9425	22041117	304a6f06-19f7-409d-8a28-2dac442d6af8	1	2	1	FD-22041117.P	2022-2026	PRESENCIAL	\N	2026-10-27 08:11:01.939749-06	2026-10-28 19:48:55.461627-06	\N	\N
8e9ae549-df86-4092-95f0-a0c09572647c	22041112	b33a8340-f509-4aa8-b242-dd78120582bd	18	2	1	FD-22041112-C	2022-2026	PRESENCIAL	\N	2026-10-28 14:33:31.354674-06	2026-11-02 12:08:42.168879-06	\N	\N
c6f99e51-ab24-4c18-961c-eb151798f5ad	26040001	e03369b0-da81-4b25-acd7-46e23292864b	5	2	1	FD-26040001-C	2026-2030	PRESENCIAL	2026-12-01	2026-11-04 08:50:44.598699-06	2026-11-04 08:51:26.918444-06	\N	\N
\.


--
-- Data for Name: expediente_auditoria; Type: TABLE DATA; Schema: academico; Owner: -
--

COPY academico.expediente_auditoria (id_auditoria, tipo_accion, detalles_cambio, ip_origen, fecha_accion, id_expediente, id_usuario_accion) FROM stdin;
3f12bcfa-b144-47b1-8295-6f31a6c76390	MIGRACION_BOVEDA_FRIA	{"bytesLiberados": 780515, "archivosCongelados": 1, "nuevaUbicacionFria": "C:\\\\Users\\\\robot\\\\Documents\\\\ITD_ProjectManagementHistory_2026\\\\Backend\\\\boveda_fria_itd\\\\EXP_FRIO_C22040000_1792687512358.zip"}	::1	2026-10-22 10:45:12.575232-06	5a8f567c-6c09-4f58-999a-28e4a5775656	8eb28f46-f954-4ddb-b3a0-450f0a8f7063
fe23bbb3-aa3c-477d-80da-1f6b8b52de02	EVOLUCION_ACADEMICA	{"antes": {"idEstatus": 1, "fechaEgreso": null, "folioDigital": "FOLIO-DIG-CONVAL", "idNivelAcademico": 1}, "despues": {"idEstatus": 1, "folioDigital": "FOLIO-DIG-CONVAL", "idNivelAcademico": 2}}	::1	2026-10-27 12:58:03.623655-06	5a8f567c-6c09-4f58-999a-28e4a5775656	91824198-9cbe-4829-9dd4-fd9ae756c8d7
86c90e71-b210-4f30-8ead-889d737315b3	EVOLUCION_ACADEMICA	{"antes": {"idEstatus": 1, "fechaEgreso": null, "folioDigital": "FOLIO-DIG-CONVAL", "idNivelAcademico": 2}, "despues": {"idEstatus": 1, "folioDigital": "FOLIO-DIG-CONVAL", "idNivelAcademico": 2}}	::1	2026-10-27 15:36:09.297104-06	5a8f567c-6c09-4f58-999a-28e4a5775656	91824198-9cbe-4829-9dd4-fd9ae756c8d7
bb0391e7-c493-4c0c-8523-2aa9676322d8	EVOLUCION_ACADEMICA	{"antes": {"idEstatus": 1, "fechaEgreso": null, "folioDigital": "FD-22041117", "idNivelAcademico": 2}, "despues": {"idEstatus": 1, "folioDigital": "FD-22041117", "idNivelAcademico": 2}}	::1	2026-10-28 10:51:10.299878-06	8b625103-cd7f-428f-9e03-c845cf3a9425	91824198-9cbe-4829-9dd4-fd9ae756c8d7
7245bead-2539-4e1b-a368-205b6c41646c	EVOLUCION_ACADEMICA	{"antes": {"idEstatus": 1, "fechaEgreso": null, "folioDigital": "FD-22041117", "idNivelAcademico": 2}, "despues": {"idEstatus": 1, "folioDigital": "FD-22041117", "idNivelAcademico": 2}}	::1	2026-10-28 10:51:37.947445-06	8b625103-cd7f-428f-9e03-c845cf3a9425	91824198-9cbe-4829-9dd4-fd9ae756c8d7
d9e1e2b9-f23e-4007-8ff3-cac01286ceed	EVOLUCION_ACADEMICA	{"antes": {"idEstatus": 1, "fechaEgreso": null, "folioDigital": "FD-22041112", "idNivelAcademico": 2}, "despues": {"idEstatus": 2, "folioDigital": "FD-22041112", "idNivelAcademico": 2}}	::1	2026-10-28 14:34:19.91573-06	8e9ae549-df86-4092-95f0-a0c09572647c	91824198-9cbe-4829-9dd4-fd9ae756c8d7
2f310ee6-8110-497b-8a88-12c8a893d1fa	EVOLUCION_ACADEMICA	{"antes": {"idEstatus": 1, "fechaEgreso": null, "folioDigital": "FD-22041117", "idNivelAcademico": 2}, "despues": {"idEstatus": 1, "folioDigital": "FD-22041117.P", "idNivelAcademico": 2}}	::1	2026-10-28 19:48:55.461627-06	8b625103-cd7f-428f-9e03-c845cf3a9425	91824198-9cbe-4829-9dd4-fd9ae756c8d7
5bd9652e-6eaf-4b88-a0fa-ee4ce54661fe	EVOLUCION_ACADEMICA	{"antes": {"idEstatus": 2, "fechaEgreso": null, "folioDigital": "FD-22041112", "idNivelAcademico": 2}, "despues": {"idEstatus": 1, "folioDigital": "FD-22041112", "idNivelAcademico": 2}}	::1	2026-10-29 09:23:30.014903-06	8e9ae549-df86-4092-95f0-a0c09572647c	91824198-9cbe-4829-9dd4-fd9ae756c8d7
01ee4fb8-c2ca-4df3-a140-5e0046a8bfc8	EVOLUCION_ACADEMICA	{"antes": {"idEstatus": 1, "fechaEgreso": null, "folioDigital": "FD-22010005", "idNivelAcademico": 2}, "despues": {"idEstatus": 1, "folioDigital": "FD-22010005", "idNivelAcademico": 2}}	::1	2026-11-02 12:08:29.627646-06	07fe31b1-a77d-463a-ae06-edbaa3bb63e0	91824198-9cbe-4829-9dd4-fd9ae756c8d7
f29427e9-1107-4047-9560-b070f1c732db	EVOLUCION_ACADEMICA	{"antes": {"idEstatus": 1, "fechaEgreso": null, "folioDigital": "FD-22041112", "idNivelAcademico": 2}, "despues": {"idEstatus": 1, "folioDigital": "FD-22041112-C", "idNivelAcademico": 2}}	::1	2026-11-02 12:08:42.168879-06	8e9ae549-df86-4092-95f0-a0c09572647c	91824198-9cbe-4829-9dd4-fd9ae756c8d7
3763a967-3feb-4292-8cf8-930132fa1f49	EVOLUCION_ACADEMICA	{"antes": {"idEstatus": 1, "fechaEgreso": null, "folioDigital": "FD-26040001", "idNivelAcademico": 2}, "despues": {"idEstatus": 1, "fechaEgreso": "2026-12-02T00:00:00.000Z", "folioDigital": "FD-26040001-C", "idNivelAcademico": 2}}	::1	2026-11-04 08:51:26.918444-06	c6f99e51-ab24-4c18-961c-eb151798f5ad	91824198-9cbe-4829-9dd4-fd9ae756c8d7
d3bfe57c-9497-4850-a70f-a9e26de45873	BARRIDO_MASIVO_SHA256_ADMIN	{"selladosNuevos": 6, "detalleAnomalias": [{"problema": "TAMPERING_HASH_MISMATCH", "numControl": "C22040000", "nombreOriginal": "Cristopher Joshua Reyes Gutierrez CBTISNO89_REGC040514HDGYTRA7.pdf"}], "anomaliasCriticas": 1, "totalInspeccionados": 9, "verificadosIntactos": 2}	::1	2026-11-12 15:38:18.878728-06	5a8f567c-6c09-4f58-999a-28e4a5775656	8eb28f46-f954-4ddb-b3a0-450f0a8f7063
71ec3a0a-fc30-46a0-a426-cc1275587240	BARRIDO_MASIVO_SHA256_ADMIN	{"selladosNuevos": 0, "detalleAnomalias": [{"problema": "TAMPERING_HASH_MISMATCH", "numControl": "C22040000", "nombreOriginal": "Cristopher Joshua Reyes Gutierrez CBTISNO89_REGC040514HDGYTRA7.pdf"}], "anomaliasCriticas": 1, "totalInspeccionados": 9, "verificadosIntactos": 8}	::1	2026-11-12 15:38:26.208585-06	5a8f567c-6c09-4f58-999a-28e4a5775656	8eb28f46-f954-4ddb-b3a0-450f0a8f7063
3c722930-a00f-48ee-a53d-b3d77d3bc882	LIBERACION_CANDADO_FINOPS_RENAPO	{"numControl": "22040123", "folioTramite": "TIT_22040123_1794358720464", "autorizadoPor": "administrador@itdurango.edu.mx"}	::1	2026-11-12 15:39:20.805654-06	eeb15e24-c285-497a-a468-7422fac2ff5c	8eb28f46-f954-4ddb-b3a0-450f0a8f7063
da688443-816b-45ce-861e-ef31417a2dc8	BARRIDO_MASIVO_SHA256_ADMIN	{"selladosNuevos": 0, "detalleAnomalias": [{"problema": "TAMPERING_HASH_MISMATCH", "numControl": "C22040000", "nombreOriginal": "Cristopher Joshua Reyes Gutierrez CBTISNO89_REGC040514HDGYTRA7.pdf"}], "anomaliasCriticas": 1, "totalInspeccionados": 9, "verificadosIntactos": 8}	::1	2026-11-12 15:40:36.471345-06	5a8f567c-6c09-4f58-999a-28e4a5775656	8eb28f46-f954-4ddb-b3a0-450f0a8f7063
17c3514f-d8f0-47b8-8089-38c08676a765	BARRIDO_MASIVO_SHA256_ADMIN	{"selladosNuevos": 0, "detalleAnomalias": [{"problema": "TAMPERING_HASH_MISMATCH", "numControl": "C22040000", "nombreOriginal": "Cristopher Joshua Reyes Gutierrez CBTISNO89_REGC040514HDGYTRA7.pdf"}], "anomaliasCriticas": 1, "totalInspeccionados": 9, "verificadosIntactos": 8}	::1	2026-11-12 15:40:38.583815-06	5a8f567c-6c09-4f58-999a-28e4a5775656	8eb28f46-f954-4ddb-b3a0-450f0a8f7063
a175322f-4f7b-43c0-91d3-f36c087da050	BARRIDO_MASIVO_SHA256_ADMIN	{"selladosNuevos": 0, "detalleAnomalias": [{"problema": "TAMPERING_HASH_MISMATCH", "numControl": "C22040000", "nombreOriginal": "Cristopher Joshua Reyes Gutierrez CBTISNO89_REGC040514HDGYTRA7.pdf"}], "anomaliasCriticas": 1, "totalInspeccionados": 9, "verificadosIntactos": 8}	::1	2026-11-12 15:40:41.678935-06	5a8f567c-6c09-4f58-999a-28e4a5775656	8eb28f46-f954-4ddb-b3a0-450f0a8f7063
dfca9de4-cf0c-4b10-b521-672788f77920	BARRIDO_MASIVO_SHA256_ADMIN	{"selladosNuevos": 0, "detalleAnomalias": [{"problema": "TAMPERING_HASH_MISMATCH", "numControl": "C22040000", "nombreOriginal": "Cristopher Joshua Reyes Gutierrez CBTISNO89_REGC040514HDGYTRA7.pdf"}], "anomaliasCriticas": 1, "totalInspeccionados": 9, "verificadosIntactos": 8}	::1	2026-11-12 16:45:51.500587-06	5a8f567c-6c09-4f58-999a-28e4a5775656	8eb28f46-f954-4ddb-b3a0-450f0a8f7063
6f4787aa-7a6a-4564-bb54-3453b644612f	BARRIDO_MASIVO_SHA256_ADMIN	{"selladosNuevos": 0, "detalleAnomalias": [{"problema": "TAMPERING_HASH_MISMATCH", "numControl": "C22040000", "nombreOriginal": "Cristopher Joshua Reyes Gutierrez CBTISNO89_REGC040514HDGYTRA7.pdf"}], "anomaliasCriticas": 1, "totalInspeccionados": 9, "verificadosIntactos": 8}	::1	2026-11-12 17:37:37.744238-06	5a8f567c-6c09-4f58-999a-28e4a5775656	8eb28f46-f954-4ddb-b3a0-450f0a8f7063
d8ebf9f7-4ed7-4a89-95a5-53b15559e32e	BARRIDO_MASIVO_SHA256_ADMIN	{"selladosNuevos": 0, "detalleAnomalias": [{"problema": "TAMPERING_HASH_MISMATCH", "numControl": "C22040000", "nombreOriginal": "Cristopher Joshua Reyes Gutierrez CBTISNO89_REGC040514HDGYTRA7.pdf"}], "anomaliasCriticas": 1, "totalInspeccionados": 9, "verificadosIntactos": 8}	::1	2026-11-12 17:37:53.140436-06	5a8f567c-6c09-4f58-999a-28e4a5775656	8eb28f46-f954-4ddb-b3a0-450f0a8f7063
6c43b940-73de-4603-924e-ccb13eaa1b44	BARRIDO_MASIVO_SHA256_ADMIN	{"selladosNuevos": 0, "detalleAnomalias": [{"problema": "TAMPERING_HASH_MISMATCH", "numControl": "C22040000", "nombreOriginal": "Cristopher Joshua Reyes Gutierrez CBTISNO89_REGC040514HDGYTRA7.pdf"}], "anomaliasCriticas": 1, "totalInspeccionados": 9, "verificadosIntactos": 8}	::1	2026-11-12 17:51:46.912036-06	5a8f567c-6c09-4f58-999a-28e4a5775656	8eb28f46-f954-4ddb-b3a0-450f0a8f7063
f8698357-3347-4ffe-aac7-53adc4bc6f74	LIBERACION_CANDADO_FINOPS_RENAPO	{"numControl": "22040123", "folioTramite": "TIT_22040123_1794358720464", "autorizadoPor": "administrador@itdurango.edu.mx"}	::1	2026-11-12 17:55:59.940927-06	eeb15e24-c285-497a-a468-7422fac2ff5c	8eb28f46-f954-4ddb-b3a0-450f0a8f7063
4c9ad6e4-4fa0-4372-9430-cea606da5c74	LIBERACION_CANDADO_FINOPS_RENAPO	{"numControl": "22041117", "folioTramite": "TIT_22041117_1793991692529", "autorizadoPor": "administrador@itdurango.edu.mx"}	::1	2026-11-12 19:03:43.082815-06	450ff278-488a-41d7-82ba-71b8749b003f	8eb28f46-f954-4ddb-b3a0-450f0a8f7063
bfbecefe-224f-48da-a173-cb0b77e265d9	BARRIDO_MASIVO_SHA256_ADMIN	{"selladosNuevos": 0, "detalleAnomalias": [{"problema": "TAMPERING_HASH_MISMATCH", "numControl": "C22040000", "nombreOriginal": "Cristopher Joshua Reyes Gutierrez CBTISNO89_REGC040514HDGYTRA7.pdf"}], "anomaliasCriticas": 1, "totalInspeccionados": 9, "verificadosIntactos": 8}	::1	2026-11-12 19:04:28.741851-06	5a8f567c-6c09-4f58-999a-28e4a5775656	8eb28f46-f954-4ddb-b3a0-450f0a8f7063
0badfdb5-0950-4ade-90c8-f78e0f70e799	RELEVO_CUSTODIA_DEVOLVER_BOVEDA	{"folioPrestamo": "PR-TIT-2026-7492", "motivoForense": "Liberación momentánea de carpeta física autorizada por Jefatura para atención en Ventanilla.", "nuevoCustodio": "BOVEDA_CENTRAL", "custodioAnterior": "titulacion01@itdurango.edu.mx"}	::1	2026-11-13 15:45:58.918573-06	5a8f567c-6c09-4f58-999a-28e4a5775656	8eb28f46-f954-4ddb-b3a0-450f0a8f7063
\.


--
-- Data for Name: firma_sinodal; Type: TABLE DATA; Schema: academico; Owner: -
--

COPY academico.firma_sinodal (id_firma, rol_sinodal, sello_criptografico, ip_origen, fecha_firma, id_tramite, id_usuario_sinodal) FROM stdin;
2aa77717-782b-401a-b289-73c9cb88c717	PRESIDENTE	32ffa6d8baca8b7d084c0431549c768d93bb49a4de0a1957785bbc6d8af5cd5f	::1	2026-11-13 16:18:13.650603-06	e8a2e9ab-92e7-4b90-9d0e-146d39210a2e	35a19224-4671-4902-a3b3-732683c2629f
f0e34b75-a671-489b-bf68-306b3e09fb0f	SECRETARIO	df67d956845a40903ef3dd585ff4cc9eb051e1a9fd04e906bfd8a047f8088420	::1	2026-11-13 16:18:16.468038-06	e8a2e9ab-92e7-4b90-9d0e-146d39210a2e	e82722c9-f742-45ab-bdbb-0790ab306161
e9d2113a-3fde-4e94-b1f8-a6bcd7798b66	VOCAL	ad5cca0c02617089775efd7efcad57b92f05665d778ffbf417bae0362183660c	::1	2026-11-13 16:18:18.076958-06	e8a2e9ab-92e7-4b90-9d0e-146d39210a2e	010b5b21-101c-414c-ae0b-eaa581b6ccc2
\.


--
-- Data for Name: titulacion; Type: TABLE DATA; Schema: academico; Owner: -
--

COPY academico.titulacion (id_titulacion, id_expediente, tiene_acta_nacimiento, tiene_certificado_prepa, tiene_certificado_licenciatura, tiene_titulo, tiene_cedula, ingles_b1, actividades_complementarias, servicio_social, residencia_profesional, fecha_titulacion, fecha_actualizacion, fecha_baja) FROM stdin;
b18fbe54-5fc6-473a-bedc-8a2b7b33996f	c6f99e51-ab24-4c18-961c-eb151798f5ad	t	t	t	f	f	t	t	t	t	\N	2026-11-13 15:52:56.033629-06	\N
\.


--
-- Data for Name: tramite_titulacion; Type: TABLE DATA; Schema: academico; Owner: -
--

COPY academico.tramite_titulacion (id_tramite, folio, estatus_actual, progreso_porcentaje, documentos_validados, pagos_conciliados, datos_historicos_sep, fecha_creacion, fecha_actualizacion, version, id_expediente, id_usuario_solicitante) FROM stdin;
e8a2e9ab-92e7-4b90-9d0e-146d39210a2e	TIT_26040001_1794606771555	9_TITULO_ENTREGADO	100.00	t	{"vocalId": "010b5b21-101c-414c-ae0b-eaa581b6ccc2", "ipApertura": "::1", "salaExamen": "Sala de Titulación A • Edificio Central", "suplenteId": "9450b50e-2102-4c29-b759-3e3474cb6326", "vocalNombre": "Dr. Marco Antonio Gurrola", "presidenteId": "35a19224-4671-4902-a3b3-732683c2629f", "secretarioId": "e82722c9-f742-45ab-bdbb-0790ab306161", "fojaActaNumero": "FJ-0001", "suplenteNombre": "Dra. Mayela Lechuga Nevárez", "tituloProyecto": "Proyecto de Titulación Integral — 26040001", "derechosPagados": true, "fechaIngresoItd": "2021-08-16", "promedioGeneral": 100, "cicloLegalValido": true, "libroActasNumero": "L-2026-IV", "noAdeudoFinanzas": true, "presidenteNombre": "M.C. cris", "secretarioNombre": "M.I. Fernando Hernández", "egelSobresaliente": false, "noAdeudoBiblioteca": true, "claveInformeTecnico": "ITD-DEP-2026-26040001", "modalidadTitulacion": "RESIDENCIA_PROFESIONAL", "folioSolicitud006_01": "TecNM-AC-PO-006-01/26040001/2026", "noAdeudoLaboratorios": true, "folioLiberacion006_04": "TecNM-AC-PO-006-04/26040001/2026", "horaExamenProtocolario": "11:00", "fechaExamenProtocolario": "2026-11-18", "folioPrestamoAutomatico": "PR-TIT-2026-3346", "ultimaActualizacionFase": "2026-11-13T22:18:11.184Z", "fechaTerminoBachillerato": "2021-06-30", "folioAvisoSinodales006_03": "TecNM-006-03/26040001/2026", "candidatoMencionHonorifica": true, "custodiaFisicaEnTitulacion": true, "folioNoInconveniencia006_02": "TecNM-AC-PO-006-02/26040001/2026"}	\N	2026-11-13 15:52:51.542987-06	2026-11-13 16:18:19.344848-06	9	c6f99e51-ab24-4c18-961c-eb151798f5ad	3167cc31-232f-4dd3-b9bc-73667882aaec
\.


--
-- Data for Name: archivo_digital; Type: TABLE DATA; Schema: archivo_fisico; Owner: -
--

COPY archivo_fisico.archivo_digital (id_archivo, id_expediente, id_tipo_archivo, id_usuario_subio, nombre_original, ruta_local, peso_bytes, hash_sha256, fecha_creacion, fecha_baja, contenido_texto) FROM stdin;
55d9e4ef-7ac4-4993-a1bd-4062fe5c6a34	5a8f567c-6c09-4f58-999a-28e4a5775656	1	91824198-9cbe-4829-9dd4-fd9ae756c8d7	SCAN_C22040000_ACTA_DE_NACIMIENTO_1793315044286.pdf	C:\\Users\\robot\\Documents\\ITD_ProjectManagementHistory_2026\\Backend\\boveda_local_itd\\5a8f567c-6c09-4f58-999a-28e4a5775656\\SCAN_C22040000_ACTA_DE_NACIMIENTO_1793315044286.pdf	160502	bed113e5c05a930628b9309f781f281bc45b881416b1717b199615008b1bc06a	2026-10-29 17:04:04.58-06	\N	\N
ddf1a3f5-0dac-4f74-979b-779b4e11a2a3	8e9ae549-df86-4092-95f0-a0c09572647c	1	91824198-9cbe-4829-9dd4-fd9ae756c8d7	SCAN_22041112_ACTA_DE_NACIMIENTO_1793643019232.pdf	C:\\Users\\robot\\Documents\\ITD_ProjectManagementHistory_2026\\Backend\\boveda_local_itd\\8e9ae549-df86-4092-95f0-a0c09572647c\\SCAN_22041112_ACTA_DE_NACIMIENTO_1793643019232.pdf	205062	77b3e2e370b30cb76c6af912c8f7bbbc0bf9c8fc6ea430b620cd992ac787798d	2026-11-02 12:10:19.609-06	\N	\N
9a15229e-2be5-48ed-9eda-30d68b2a0cea	5a8f567c-6c09-4f58-999a-28e4a5775656	1	8eb28f46-f954-4ddb-b3a0-450f0a8f7063	Cristopher Joshua Reyes Gutierrez CBTISNO89_REGC040514HDGYTRA7.pdf	C:\\Users\\robot\\Documents\\ITD_ProjectManagementHistory_2026\\Backend\\boveda_fria_itd\\EXP_FRIO_C22040000_1792687512358.zip	780515	51a49269c18e0698ecbaf634b6fed54ed0ffc930608f1d1adc9f545a5526abce	2026-10-22 10:40:09.464-06	\N	\N
f1ce6902-266a-4839-afa3-ffbcbbb05b91	5a8f567c-6c09-4f58-999a-28e4a5775656	1	91824198-9cbe-4829-9dd4-fd9ae756c8d7	SCAN_C22040000_ACTA_DE_NACIMIENTO_1794357592858.pdf	C:\\Users\\robot\\Documents\\ITD_ProjectManagementHistory_2026\\Backend\\boveda_local_itd\\5a8f567c-6c09-4f58-999a-28e4a5775656\\SCAN_C22040000_ACTA_DE_NACIMIENTO_1794357592858.pdf	136118	4e9b80c4fafc405e03fe8bca9262c6bb01ce672e17d956d459da7fde81c844ec	2026-11-10 18:39:53.412-06	\N	\N
04088a92-ad6a-4c70-b51e-196e6bb934de	eeb15e24-c285-497a-a468-7422fac2ff5c	1	91824198-9cbe-4829-9dd4-fd9ae756c8d7	ACT_EVALUACIOÌN 4_UVA.pdf	C:\\Users\\robot\\Documents\\ITD_ProjectManagementHistory_2026\\Backend\\boveda_local_itd\\eeb15e24-c285-497a-a468-7422fac2ff5c\\ACT_EVALUACIOÌN 4_UVA.pdf	76280	d48935d909c6a45054d2fa72cdd1cbf5fd0a97e9c2486aa1331d1af48acfeaaf	2026-11-03 16:01:16.5-06	\N	\N
5cc85403-90e1-42ba-87a7-4826726bbd4f	eeb15e24-c285-497a-a468-7422fac2ff5c	2	91824198-9cbe-4829-9dd4-fd9ae756c8d7	TrÃ­ptico Zazil 2026 (1).pdf	C:\\Users\\robot\\Documents\\ITD_ProjectManagementHistory_2026\\Backend\\boveda_local_itd\\eeb15e24-c285-497a-a468-7422fac2ff5c\\TrÃ­ptico Zazil 2026 (1).pdf	5380006	9a1f21e71fecad93ebf9139cb5313f7637a80dfeae27ac5f9b50e8b99e71f024	2026-10-30 10:31:32.821-06	\N	\N
4d54cce4-608d-46ba-9cdf-30b4b032bf19	eeb15e24-c285-497a-a468-7422fac2ff5c	1	91824198-9cbe-4829-9dd4-fd9ae756c8d7	SCAN_22040123_ACTA_DE_NACIMIENTO_1793318481340.pdf	C:\\Users\\robot\\Documents\\ITD_ProjectManagementHistory_2026\\Backend\\boveda_local_itd\\eeb15e24-c285-497a-a468-7422fac2ff5c\\SCAN_22040123_ACTA_DE_NACIMIENTO_1793318481340.pdf	310787	1461dce78bac17158e61fe9d43c6a8884f5d07aa30600879df9cc83c2582bb48	2026-10-29 18:01:21.746-06	\N	\N
b8b2e159-282d-423a-a893-bca6d1da60fe	eeb15e24-c285-497a-a468-7422fac2ff5c	1	91824198-9cbe-4829-9dd4-fd9ae756c8d7	SCAN_22040123_ACTA_DE_NACIMIENTO_1793316447120.pdf	C:\\Users\\robot\\Documents\\ITD_ProjectManagementHistory_2026\\Backend\\boveda_local_itd\\eeb15e24-c285-497a-a468-7422fac2ff5c\\SCAN_22040123_ACTA_DE_NACIMIENTO_1793316447120.pdf	330553	9afb87fffcb6a740a31208f46d7f66e2bfa34e703156229452b7954a5bb6591d	2026-10-29 17:27:27.978-06	\N	\N
289d6d1c-e63d-4312-aa15-edefbb7f7c97	eeb15e24-c285-497a-a468-7422fac2ff5c	2	91824198-9cbe-4829-9dd4-fd9ae756c8d7	IITD-VI-PO-02-06 AutoevaluaciÃ³n Cualitativa del Prestador de Servicio Social_Rev 1.pdf	C:\\Users\\robot\\Documents\\ITD_ProjectManagementHistory_2026\\Backend\\boveda_local_itd\\eeb15e24-c285-497a-a468-7422fac2ff5c\\IITD-VI-PO-02-06 AutoevaluaciÃ³n Cualitativa del Prestador de Servicio Social_Rev 1.pdf	278488	154e1871a3efb750da0c957d462b3e43edce233987d8c1b589a264d710b0774b	2026-10-29 16:56:39.88-06	\N	\N
\.


--
-- Data for Name: prestamo; Type: TABLE DATA; Schema: archivo_fisico; Owner: -
--

COPY archivo_fisico.prestamo (id_prestamo, folio, id_expediente, id_usuario_solicitante, id_usuario_autoriza, id_motivo, id_estatus_prestamo, fecha_salida, fecha_vencimiento, fecha_retorno, observaciones_salida, observaciones_retorno, id_estado_conservacion_retorno, otp_hashed, otp_expiracion, fecha_creacion, fecha_actualizacion, fecha_baja) FROM stdin;
05c3b16c-a500-4d65-b466-4959c9f039e0	PR-2026-4343	5a8f567c-6c09-4f58-999a-28e4a5775656	91824198-9cbe-4829-9dd4-fd9ae756c8d7	91824198-9cbe-4829-9dd4-fd9ae756c8d7	3	5	2026-10-29 15:00:04.826-06	\N	2026-10-29 15:16:03.024-06	\N	\N	4	\N	\N	2026-10-29 14:59:56.182679-06	2026-10-29 15:16:03.008166-06	\N
80612b53-0aa7-4247-8f99-2e4b60b5eb7f	PR-2026-5743	5a8f567c-6c09-4f58-999a-28e4a5775656	91824198-9cbe-4829-9dd4-fd9ae756c8d7	91824198-9cbe-4829-9dd4-fd9ae756c8d7	2	5	2026-10-27 07:46:49.691-06	\N	2026-10-27 07:52:02.564-06	\N	\N	1	\N	\N	2026-10-27 07:46:39.106607-06	2026-10-27 07:52:02.543577-06	\N
3dcce59e-af84-4287-b09d-bed3faa4e18b	PR-2026-7936	8e9ae549-df86-4092-95f0-a0c09572647c	91824198-9cbe-4829-9dd4-fd9ae756c8d7	91824198-9cbe-4829-9dd4-fd9ae756c8d7	1	5	2026-11-03 16:12:09.594-06	\N	2026-11-04 08:49:12.926-06	\N	\N	1	\N	\N	2026-11-03 16:12:04.5364-06	2026-11-04 08:49:12.922162-06	\N
7571e62c-3cd2-490f-8f25-a8a1ae81075a	PR-2026-3914	5a8f567c-6c09-4f58-999a-28e4a5775656	91824198-9cbe-4829-9dd4-fd9ae756c8d7	91824198-9cbe-4829-9dd4-fd9ae756c8d7	2	5	2026-10-27 07:56:20.586-06	\N	2026-10-27 09:57:13.663-06	\N	\N	1	\N	\N	2026-10-27 07:52:21.174144-06	2026-10-27 09:57:13.595444-06	\N
19c6b995-59ad-482d-bbe9-5669f24c4779	PR-2026-8635	8642a9ba-a97a-4fe4-a0ea-d8d335803979	91824198-9cbe-4829-9dd4-fd9ae756c8d7	91824198-9cbe-4829-9dd4-fd9ae756c8d7	1	5	2026-10-27 08:28:08.029-06	\N	2026-10-27 09:57:16.909-06	\N	\N	1	\N	\N	2026-10-27 08:28:02.594321-06	2026-10-27 09:57:16.896469-06	\N
61378b71-8850-4b67-b22e-3ce566e68361	PR-2026-1685	5a8f567c-6c09-4f58-999a-28e4a5775656	91824198-9cbe-4829-9dd4-fd9ae756c8d7	91824198-9cbe-4829-9dd4-fd9ae756c8d7	2	5	2026-10-26 18:59:27.523-06	\N	2026-10-26 19:00:04.95-06	Préstamo requerido para auditoría interna de acreditación CACEI.	\N	1	\N	\N	2026-10-26 16:36:43.294658-06	2026-10-26 19:00:04.928616-06	\N
013629b7-aa2a-4a8a-90d3-f36bc2578e20	PR-2026-2445	5a8f567c-6c09-4f58-999a-28e4a5775656	91824198-9cbe-4829-9dd4-fd9ae756c8d7	91824198-9cbe-4829-9dd4-fd9ae756c8d7	1	5	2026-10-27 09:58:53.21-06	\N	2026-10-27 10:00:32.523-06	Sale normal el expediente	\N	1	\N	\N	2026-10-27 09:57:36.614883-06	2026-10-27 10:00:32.50328-06	\N
4ea3d0ca-f829-44be-8b1b-6756dcf4eec8	PR-2026-4417	5a8f567c-6c09-4f58-999a-28e4a5775656	91824198-9cbe-4829-9dd4-fd9ae756c8d7	91824198-9cbe-4829-9dd4-fd9ae756c8d7	1	5	2026-10-26 19:01:17.873-06	\N	2026-10-26 19:05:31.913-06	\N	\N	1	\N	\N	2026-10-26 19:01:10.531962-06	2026-10-26 19:05:31.901536-06	\N
70e2731d-546f-4249-b7fe-048ca0e854f1	PR-2026-8832	5a8f567c-6c09-4f58-999a-28e4a5775656	91824198-9cbe-4829-9dd4-fd9ae756c8d7	91824198-9cbe-4829-9dd4-fd9ae756c8d7	1	5	2026-10-26 19:06:07.031-06	\N	2026-10-26 19:08:17.234-06	\N	\N	1	\N	\N	2026-10-26 19:05:52.734285-06	2026-10-26 19:08:17.227296-06	\N
2fb6aaa7-ae02-4608-8fa9-cacf15d3db99	PR-2026-3057	5a8f567c-6c09-4f58-999a-28e4a5775656	91824198-9cbe-4829-9dd4-fd9ae756c8d7	91824198-9cbe-4829-9dd4-fd9ae756c8d7	1	5	2026-10-30 13:23:52.218-06	\N	2026-10-30 13:41:03.501-06	\N	\N	1	\N	\N	2026-10-30 12:58:55.88421-06	2026-10-30 13:40:59.651072-06	\N
f214ebcd-b054-4a1b-9f2d-71ca0c0bcb89	PR-2026-2706	5a8f567c-6c09-4f58-999a-28e4a5775656	91824198-9cbe-4829-9dd4-fd9ae756c8d7	91824198-9cbe-4829-9dd4-fd9ae756c8d7	1	5	2026-10-27 10:05:09.731-06	\N	2026-10-27 10:07:36.251-06	\N	\N	1	\N	\N	2026-10-27 10:04:54.363515-06	2026-10-27 10:07:36.239731-06	\N
8e35025c-1de6-4027-aad6-3e9ea66580a0	PR-2026-4829	eeb15e24-c285-497a-a468-7422fac2ff5c	91824198-9cbe-4829-9dd4-fd9ae756c8d7	91824198-9cbe-4829-9dd4-fd9ae756c8d7	1	5	2026-10-26 19:50:11.039-06	\N	2026-10-26 19:51:49.527-06	\N	\N	1	\N	\N	2026-10-26 19:49:49.627815-06	2026-10-26 19:51:49.516526-06	\N
6e2af016-9fb3-4643-ace0-f8a2ea157c88	PR-2026-9257	5a8f567c-6c09-4f58-999a-28e4a5775656	91824198-9cbe-4829-9dd4-fd9ae756c8d7	91824198-9cbe-4829-9dd4-fd9ae756c8d7	2	5	2026-10-26 19:08:59.042-06	\N	2026-10-26 19:53:52.889-06	\N	\N	1	\N	\N	2026-10-26 19:08:49.230088-06	2026-10-26 19:53:52.877578-06	\N
0a282356-0734-4c8d-a2b2-49a48d77fb8a	PR-2026-2695	eeb15e24-c285-497a-a468-7422fac2ff5c	91824198-9cbe-4829-9dd4-fd9ae756c8d7	91824198-9cbe-4829-9dd4-fd9ae756c8d7	1	5	2026-10-30 07:45:26.56-06	\N	2026-10-30 12:27:13.431-06	\N	\N	1	\N	\N	2026-10-30 07:43:39.856956-06	2026-10-30 12:27:13.344892-06	\N
d2907dd1-5456-4587-ac00-1ed843b567ba	PR-2026-5129	5a8f567c-6c09-4f58-999a-28e4a5775656	91824198-9cbe-4829-9dd4-fd9ae756c8d7	91824198-9cbe-4829-9dd4-fd9ae756c8d7	1	5	2026-10-30 13:44:45.882-06	\N	2026-10-30 13:46:55.487-06	\N	\N	2	\N	\N	2026-10-30 13:42:32.289721-06	2026-10-30 13:46:55.470824-06	\N
4f5e1e49-527e-4d07-8d97-454852e16cd9	PR-2026-8435	eeb15e24-c285-497a-a468-7422fac2ff5c	91824198-9cbe-4829-9dd4-fd9ae756c8d7	91824198-9cbe-4829-9dd4-fd9ae756c8d7	1	5	2026-10-30 12:42:26.664-06	\N	2026-10-30 12:42:41.211-06	\N	\N	1	\N	\N	2026-10-30 12:27:37.890524-06	2026-10-30 12:42:41.204765-06	\N
de27e582-c22b-42f1-8154-432c9b7ef0e3	PR-2026-9781	eeb15e24-c285-497a-a468-7422fac2ff5c	91824198-9cbe-4829-9dd4-fd9ae756c8d7	91824198-9cbe-4829-9dd4-fd9ae756c8d7	1	5	2026-11-04 16:16:40.243-06	\N	2026-11-04 16:19:23.004-06	\N	\N	1	\N	\N	2026-11-04 16:16:31.884562-06	2026-11-04 16:19:22.995635-06	\N
8105f452-692b-4fb8-9f95-21b1e354eac2	PR-2026-3931	8642a9ba-a97a-4fe4-a0ea-d8d335803979	91824198-9cbe-4829-9dd4-fd9ae756c8d7	91824198-9cbe-4829-9dd4-fd9ae756c8d7	1	5	2026-10-28 10:52:02.551-06	\N	2026-10-29 12:25:31.991-06	\N	\N	1	\N	\N	2026-10-28 10:51:52.3602-06	2026-10-29 12:25:31.966824-06	\N
2cbb36d9-6f89-4a1f-b3b1-0c7f0a65d4f7	PR-2026-6871	eeb15e24-c285-497a-a468-7422fac2ff5c	91824198-9cbe-4829-9dd4-fd9ae756c8d7	91824198-9cbe-4829-9dd4-fd9ae756c8d7	1	5	2026-10-28 11:37:42.225-06	\N	2026-10-29 13:10:27.564-06	\N	\N	1	\N	\N	2026-10-28 11:37:38.426465-06	2026-10-29 13:10:26.887214-06	\N
4c091142-9bcf-4b72-8d16-b3caafd7b465	PR-2026-8758	5a8f567c-6c09-4f58-999a-28e4a5775656	91824198-9cbe-4829-9dd4-fd9ae756c8d7	91824198-9cbe-4829-9dd4-fd9ae756c8d7	1	5	2026-10-28 11:30:43.392-06	\N	2026-10-29 13:25:17.26-06	\N	Retorno masivo verificado en estado íntegro desde consola de Ventanilla.	1	\N	\N	2026-10-28 11:29:51.944184-06	2026-10-29 13:25:17.245886-06	\N
dbb89c72-d186-483e-84ac-13edaa7a0e36	PR-2026-4204	8502be3e-be8f-4c07-9bf7-e517923d3042	91824198-9cbe-4829-9dd4-fd9ae756c8d7	91824198-9cbe-4829-9dd4-fd9ae756c8d7	1	5	2026-10-28 13:09:24.263-06	\N	2026-10-29 14:55:50.165-06	\N	\N	1	\N	\N	2026-10-28 11:41:24.520205-06	2026-10-29 14:55:50.150079-06	\N
d422f744-805a-49fe-972f-2313b9bef1cb	PR-2026-8021	2d93b325-d0c5-4ea9-9b4c-2965defab0c7	91824198-9cbe-4829-9dd4-fd9ae756c8d7	91824198-9cbe-4829-9dd4-fd9ae756c8d7	1	5	2026-10-28 19:13:47.565-06	\N	2026-10-29 14:55:50.431-06	\N	\N	1	\N	\N	2026-10-28 19:13:41.872649-06	2026-10-29 14:55:50.354188-06	\N
65a835a2-972b-47ca-9f22-d8e2483786ac	PR-2026-1365	8e9ae549-df86-4092-95f0-a0c09572647c	91824198-9cbe-4829-9dd4-fd9ae756c8d7	91824198-9cbe-4829-9dd4-fd9ae756c8d7	1	5	2026-11-02 12:11:03.18-06	\N	2026-11-02 12:11:14.304-06	\N	\N	1	\N	\N	2026-11-02 12:11:00.375256-06	2026-11-02 12:11:14.294748-06	\N
028de529-e360-44a4-9417-6f08aaf59c2e	PR-2026-1078	5a8f567c-6c09-4f58-999a-28e4a5775656	91824198-9cbe-4829-9dd4-fd9ae756c8d7	91824198-9cbe-4829-9dd4-fd9ae756c8d7	1	5	2026-10-29 18:00:11.841-06	\N	2026-10-30 12:42:46.826-06	\N	\N	1	\N	\N	2026-10-29 18:00:08.852423-06	2026-10-30 12:42:46.821184-06	\N
3e17c823-bc0e-404a-8c78-2e5a2857475c	PR-2026-5103	5a8f567c-6c09-4f58-999a-28e4a5775656	3167cc31-232f-4dd3-b9bc-73667882aaec	3167cc31-232f-4dd3-b9bc-73667882aaec	1	5	2026-11-05 16:12:40.303-06	\N	2026-11-12 11:37:57.322-06	\N	\N	1	\N	\N	2026-11-05 16:12:29.051484-06	2026-11-12 11:37:57.308027-06	\N
329df87f-a484-452f-aef6-e38c039ee51a	PR-2026-7088	8e9ae549-df86-4092-95f0-a0c09572647c	91824198-9cbe-4829-9dd4-fd9ae756c8d7	91824198-9cbe-4829-9dd4-fd9ae756c8d7	1	5	2026-11-02 12:11:57.542-06	\N	2026-11-03 15:59:18.161-06	\N	\N	1	\N	\N	2026-11-02 12:11:22.814081-06	2026-11-03 15:59:18.130711-06	\N
60f188ea-d4d4-4596-9377-59378220b65e	PR-2026-9917	f2cb1466-9085-4b9d-a276-208cf71bde08	91824198-9cbe-4829-9dd4-fd9ae756c8d7	91824198-9cbe-4829-9dd4-fd9ae756c8d7	1	5	2026-10-30 12:58:14.253-06	\N	2026-10-30 12:58:17.858-06	\N	\N	1	\N	\N	2026-10-30 10:32:10.416342-06	2026-10-30 12:58:17.843205-06	\N
f1b16bd3-9a36-43b4-a405-08e0516a0e61	PR-2026-1661	5a8f567c-6c09-4f58-999a-28e4a5775656	91824198-9cbe-4829-9dd4-fd9ae756c8d7	91824198-9cbe-4829-9dd4-fd9ae756c8d7	1	5	2026-10-30 12:58:04.4-06	\N	2026-10-30 12:58:20.208-06	\N	\N	1	\N	\N	2026-10-30 12:42:59.132967-06	2026-10-30 12:58:20.135813-06	\N
fc00fd34-a628-4bf5-ad45-3e19919472ea	PR-2026-2191	07fe31b1-a77d-463a-ae06-edbaa3bb63e0	91824198-9cbe-4829-9dd4-fd9ae756c8d7	91824198-9cbe-4829-9dd4-fd9ae756c8d7	1	5	2026-11-02 22:28:30.458-06	\N	2026-11-03 15:59:54.989-06	\N	Retorno masivo verificado en estado íntegro desde consola de Ventanilla.	1	\N	\N	2026-11-02 22:28:15.583772-06	2026-11-03 15:59:54.979187-06	\N
4a65f6ca-52b6-45a8-843e-febda18b30dc	PR-2026-6351	c6e8afe2-fe3b-4c3c-bf8c-5e212977929c	91824198-9cbe-4829-9dd4-fd9ae756c8d7	91824198-9cbe-4829-9dd4-fd9ae756c8d7	1	5	2026-11-05 13:22:05.989-06	\N	2026-11-05 13:27:29.562-06	\N	\N	1	\N	\N	2026-11-05 13:21:53.62468-06	2026-11-05 13:27:29.557039-06	\N
418eeab4-4386-4d2e-8751-2fe338e477cc	PR-2026-9499	eeb15e24-c285-497a-a468-7422fac2ff5c	91824198-9cbe-4829-9dd4-fd9ae756c8d7	91824198-9cbe-4829-9dd4-fd9ae756c8d7	1	5	2026-11-03 16:03:57.387-06	\N	2026-11-03 16:04:10.097-06	\N	\N	4	\N	\N	2026-11-03 16:03:17.235165-06	2026-11-03 16:04:10.083664-06	\N
67964136-bf62-4b41-9314-380ba6ec0e98	PR-2026-1009	8642a9ba-a97a-4fe4-a0ea-d8d335803979	91824198-9cbe-4829-9dd4-fd9ae756c8d7	91824198-9cbe-4829-9dd4-fd9ae756c8d7	3	5	2026-11-05 17:34:21.66-06	\N	2026-11-09 13:38:33.42-06	\N	\N	1	\N	\N	2026-11-05 17:33:57.885449-06	2026-11-09 13:38:33.429363-06	\N
6cf8147d-2c3c-4921-8f3f-3491cde2f1c0	PR-2026-5439	c6e8afe2-fe3b-4c3c-bf8c-5e212977929c	91824198-9cbe-4829-9dd4-fd9ae756c8d7	91824198-9cbe-4829-9dd4-fd9ae756c8d7	2	5	2026-11-05 13:28:15.787-06	\N	2026-11-05 15:41:38.92-06	\N	\N	1	\N	\N	2026-11-05 13:27:58.69579-06	2026-11-05 15:41:38.907154-06	\N
6827d9be-5dda-48f0-b6df-b61131d9e1bf	PR-2026-4905	c6e8afe2-fe3b-4c3c-bf8c-5e212977929c	91824198-9cbe-4829-9dd4-fd9ae756c8d7	91824198-9cbe-4829-9dd4-fd9ae756c8d7	1	5	2026-11-05 15:41:56.849-06	\N	2026-11-05 17:33:26.661-06	\N	\N	1	\N	\N	2026-11-05 15:41:53.940738-06	2026-11-05 17:33:26.624885-06	\N
5c2576fb-5301-42bb-a6fe-86315582c404	PR-2026-2501	c6e8afe2-fe3b-4c3c-bf8c-5e212977929c	91824198-9cbe-4829-9dd4-fd9ae756c8d7	91824198-9cbe-4829-9dd4-fd9ae756c8d7	1	5	2026-11-09 14:02:55.177-06	\N	2026-11-09 14:03:28.39-06	\N	\N	1	\N	\N	2026-11-09 14:02:18.50087-06	2026-11-09 14:03:28.38097-06	\N
661c6cda-8cf1-4c7d-a3d6-9fb01d7da789	PR-TIT-2026-7492	5a8f567c-6c09-4f58-999a-28e4a5775656	3167cc31-232f-4dd3-b9bc-73667882aaec	3167cc31-232f-4dd3-b9bc-73667882aaec	2	5	2026-11-13 08:33:46.797-06	\N	2026-11-13 15:45:58.924-06	Custodia asignada automáticamente por apertura de Trámite de Titulación (TIT_C22040000_1794580426779). Puede liberarse momentáneamente si Ventanilla requiere el expediente físico.	[CHECK-IN FORZOSO JEFATURA] Liberación momentánea de carpeta física autorizada por Jefatura para atención en Ventanilla.	1	\N	\N	2026-11-13 08:33:46.775917-06	2026-11-13 15:45:58.918573-06	\N
718cb58f-9b6a-42e0-8156-6032dd2db209	PR-TIT-2026-3346	c6f99e51-ab24-4c18-961c-eb151798f5ad	3167cc31-232f-4dd3-b9bc-73667882aaec	3167cc31-232f-4dd3-b9bc-73667882aaec	2	5	2026-11-13 15:52:51.565-06	\N	2026-11-13 16:26:38.719-06	Custodia asignada automáticamente por apertura de Trámite de Titulación (TIT_26040001_1794606771555). Puede liberarse momentáneamente si Ventanilla requiere el expediente físico.	\N	1	\N	\N	2026-11-13 15:52:51.542987-06	2026-11-13 16:26:38.706488-06	\N
906b1fb1-3a10-4c7a-998a-1c3fa39e2fa0	PR-TIT-2026-9493	5a8f567c-6c09-4f58-999a-28e4a5775656	3167cc31-232f-4dd3-b9bc-73667882aaec	3167cc31-232f-4dd3-b9bc-73667882aaec	2	5	2026-11-13 15:46:49.436-06	\N	2026-11-13 16:26:38.748-06	Custodia asignada automáticamente por apertura de Trámite de Titulación (TIT_C22040000_1794606409420). Puede liberarse momentáneamente si Ventanilla requiere el expediente físico.	\N	1	\N	\N	2026-11-13 15:46:49.40572-06	2026-11-13 16:26:38.708599-06	\N
\.


--
-- Data for Name: ubicacion_topografica; Type: TABLE DATA; Schema: archivo_fisico; Owner: -
--

COPY archivo_fisico.ubicacion_topografica (id_ubicacion, id_expediente, edificio, estante, caja, carpeta, id_estado_conservacion, observaciones_fisicas, fecha_actualizacion, fecha_baja) FROM stdin;
eaa25680-c9c0-46f5-b556-52d3332553d2	5a8f567c-6c09-4f58-999a-28e4a5775656	\N	\N	Caja-05	Carpeta-12	1	\N	2026-09-11 07:33:51.103164-06	\N
\.


--
-- Data for Name: historial_expediente; Type: TABLE DATA; Schema: auditoria; Owner: -
--

COPY auditoria.historial_expediente (id_historial, fecha_operacion, tipo_operacion, id_expediente, num_control, id_persona, id_carrera, id_nivel, id_estatus, folio_digital, generacion, modalidad, fecha_egreso, fecha_baja) FROM stdin;
99a801b9-fc33-4541-9fab-0571f009192d	2026-09-10 18:11:01.076239-06	UPDATE	c6e8afe2-fe3b-4c3c-bf8c-5e212977929c	22040000	b53422d6-ecc0-447a-b3e6-6bc9fe7af015	1	1	1	FOLIO-DIG-001	2022-2026	PRESENCIAL	\N	\N
03ccddd0-797e-4d6a-8164-875449994946	2026-09-11 07:33:58.366326-06	UPDATE	5a8f567c-6c09-4f58-999a-28e4a5775656	C22040000	4eae6384-5ca2-4a6e-b0a1-25786501f09b	1	1	1	FOLIO-DIG-CONVAL	2022-2026	PRESENCIAL	\N	\N
ceed74ef-d09d-4d51-a4de-f38cb87cbb81	2026-09-11 07:33:58.722279-06	UPDATE	5a8f567c-6c09-4f58-999a-28e4a5775656	C22040000	4eae6384-5ca2-4a6e-b0a1-25786501f09b	1	1	1	FOLIO-DIG-CONVAL	2022-2026	VIRTUAL	\N	\N
ca35895e-9d3d-40d6-a5b4-774ab0e2518c	2026-09-21 18:15:31.534254-06	UPDATE	5a8f567c-6c09-4f58-999a-28e4a5775656	C22040000	4eae6384-5ca2-4a6e-b0a1-25786501f09b	1	1	1	FOLIO-DIG-CONVAL	2022-2026	VIRTUAL	\N	2026-09-11 07:33:58.722279-06
d33ba9e8-d81f-4229-be6c-0c9b14c2ea02	2026-09-21 18:15:32.618811-06	UPDATE	5a8f567c-6c09-4f58-999a-28e4a5775656	C22040000	4eae6384-5ca2-4a6e-b0a1-25786501f09b	1	1	1	FOLIO-DIG-CONVAL	2022-2026	VIRTUAL	\N	2026-09-11 07:33:58.722279-06
5de582fe-1e2d-4ff6-ad5e-e1e1132c937d	2026-09-21 18:16:30.767861-06	UPDATE	5a8f567c-6c09-4f58-999a-28e4a5775656	C22040000	4eae6384-5ca2-4a6e-b0a1-25786501f09b	1	1	1	FOLIO-DIG-CONVAL	2022-2026	VIRTUAL	\N	2026-09-21 18:15:32.618811-06
2c1121c0-3bec-4c8b-8e4a-4ba8501a7d21	2026-09-21 18:16:31.483033-06	UPDATE	5a8f567c-6c09-4f58-999a-28e4a5775656	C22040000	4eae6384-5ca2-4a6e-b0a1-25786501f09b	1	1	1	FOLIO-DIG-CONVAL	2022-2026	VIRTUAL	\N	2026-09-21 18:15:32.618811-06
9d52c777-7fd4-4aa9-92d8-50d64c2314b1	2026-09-21 18:53:09.732663-06	UPDATE	5a8f567c-6c09-4f58-999a-28e4a5775656	C22040000	4eae6384-5ca2-4a6e-b0a1-25786501f09b	1	1	1	FOLIO-DIG-CONVAL	2022-2026	VIRTUAL	\N	2026-09-21 18:16:31.483033-06
bc9c7f01-601c-453e-9a6b-77a8783a321f	2026-10-27 12:58:03.623655-06	UPDATE	5a8f567c-6c09-4f58-999a-28e4a5775656	C22040000	4eae6384-5ca2-4a6e-b0a1-25786501f09b	1	1	1	FOLIO-DIG-CONVAL	2022-2026	VIRTUAL	\N	\N
0848d553-f18c-4c31-87a2-57d887b5da5e	2026-10-28 14:34:19.91573-06	UPDATE	8e9ae549-df86-4092-95f0-a0c09572647c	22041112	b33a8340-f509-4aa8-b242-dd78120582bd	18	2	1	FD-22041112	2022-2026	PRESENCIAL	\N	\N
e03c6e79-cdcb-438e-a2eb-e2a12ee270b2	2026-10-28 19:48:55.461627-06	UPDATE	8b625103-cd7f-428f-9e03-c845cf3a9425	22041117	304a6f06-19f7-409d-8a28-2dac442d6af8	1	2	1	FD-22041117	2022-2026	PRESENCIAL	\N	\N
c5786909-ab03-492a-bf5a-d57206e6f203	2026-10-29 09:23:30.014903-06	UPDATE	8e9ae549-df86-4092-95f0-a0c09572647c	22041112	b33a8340-f509-4aa8-b242-dd78120582bd	18	2	2	FD-22041112	2022-2026	PRESENCIAL	\N	\N
3e36e588-402a-4a5b-a632-e52e0c959ed3	2026-11-02 12:08:42.168879-06	UPDATE	8e9ae549-df86-4092-95f0-a0c09572647c	22041112	b33a8340-f509-4aa8-b242-dd78120582bd	18	2	1	FD-22041112	2022-2026	PRESENCIAL	\N	\N
c7b27559-5130-476b-a574-f423a9599c60	2026-11-04 08:51:26.918444-06	UPDATE	c6f99e51-ab24-4c18-961c-eb151798f5ad	26040001	e03369b0-da81-4b25-acd7-46e23292864b	5	2	1	FD-26040001	2026-2030	PRESENCIAL	\N	\N
\.


--
-- Data for Name: log_actividad; Type: TABLE DATA; Schema: auditoria; Owner: -
--

COPY auditoria.log_actividad (id_log, fecha, id_usuario, accion, tabla_afectada, id_registro_afectado, direccion_ip, motivo, detalles_cambio, firma_criptografica, hash_anterior) FROM stdin;
4eba77e4-f3f0-4955-91e1-4dee190ca085	2026-09-10 18:10:28.301005-06	\N	INSERT	expediente	c6e8afe2-fe3b-4c3c-bf8c-5e212977929c	\N	\N	{"estado_nuevo": {"id_nivel": 1, "modalidad": "PRESENCIAL", "fecha_baja": null, "generacion": "2022-2026", "id_carrera": 1, "id_estatus": 1, "id_persona": "b53422d6-ecc0-447a-b3e6-6bc9fe7af015", "num_control": "22040000", "fecha_egreso": null, "folio_digital": "FOLIO-DIG-001", "id_expediente": "c6e8afe2-fe3b-4c3c-bf8c-5e212977929c", "fecha_creacion": "2026-09-10T18:10:28.301005-06:00", "fecha_actualizacion": "2026-09-10T18:10:28.301005-06:00"}}	e875463ac57d7f3ae21311fd7e6720cb1a37ab513649d7b6738e91dda55f5ed4	GENESIS_BLOCK_INSTITUCIONAL
f9c03799-74c3-44b9-bd70-f212a369c254	2026-09-10 18:11:01.076239-06	\N	UPDATE	expediente	c6e8afe2-fe3b-4c3c-bf8c-5e212977929c	\N	\N	{"antes": {"id_nivel": 1, "modalidad": "PRESENCIAL", "fecha_baja": null, "generacion": "2022-2026", "id_carrera": 1, "id_estatus": 1, "id_persona": "b53422d6-ecc0-447a-b3e6-6bc9fe7af015", "num_control": "22040000", "fecha_egreso": null, "folio_digital": "FOLIO-DIG-001", "id_expediente": "c6e8afe2-fe3b-4c3c-bf8c-5e212977929c", "fecha_creacion": "2026-09-10T18:10:28.301005-06:00", "fecha_actualizacion": "2026-09-10T18:10:28.301005-06:00"}, "despues": {"id_nivel": 1, "modalidad": "PRESENCIAL", "fecha_baja": null, "generacion": "2022-2026", "id_carrera": 1, "id_estatus": 2, "id_persona": "b53422d6-ecc0-447a-b3e6-6bc9fe7af015", "num_control": "22040000", "fecha_egreso": null, "folio_digital": "FOLIO-DIG-001", "id_expediente": "c6e8afe2-fe3b-4c3c-bf8c-5e212977929c", "fecha_creacion": "2026-09-10T18:10:28.301005-06:00", "fecha_actualizacion": "2026-09-10T18:11:01.076239-06:00"}}	623bbe31a6e3e8bc6904a9841d47b3a6104674abe6e9a6572f3869dbdf134fd5	e875463ac57d7f3ae21311fd7e6720cb1a37ab513649d7b6738e91dda55f5ed4
ea77f930-d8c1-4af5-8642-31ab4f8feb47	2026-09-11 07:33:50.343265-06	\N	INSERT	expediente	5a8f567c-6c09-4f58-999a-28e4a5775656	\N	\N	{"estado_nuevo": {"id_nivel": 1, "modalidad": "PRESENCIAL", "fecha_baja": null, "generacion": "2022-2026", "id_carrera": 1, "id_estatus": 1, "id_persona": "4eae6384-5ca2-4a6e-b0a1-25786501f09b", "num_control": "C22040000", "fecha_egreso": null, "folio_digital": "FOLIO-DIG-CONVAL", "id_expediente": "5a8f567c-6c09-4f58-999a-28e4a5775656", "fecha_creacion": "2026-09-11T07:33:50.343265-06:00", "fecha_actualizacion": "2026-09-11T07:33:50.343265-06:00"}}	3b70f11c05f9227fbde15b0308c5994f6e9703c178704e881c12ad5165fce9ea	623bbe31a6e3e8bc6904a9841d47b3a6104674abe6e9a6572f3869dbdf134fd5
eaa84b94-abe8-40af-b33e-b4970fba9055	2026-09-11 07:33:58.366326-06	\N	UPDATE	expediente	5a8f567c-6c09-4f58-999a-28e4a5775656	\N	\N	{"antes": {"id_nivel": 1, "modalidad": "PRESENCIAL", "fecha_baja": null, "generacion": "2022-2026", "id_carrera": 1, "id_estatus": 1, "id_persona": "4eae6384-5ca2-4a6e-b0a1-25786501f09b", "num_control": "C22040000", "fecha_egreso": null, "folio_digital": "FOLIO-DIG-CONVAL", "id_expediente": "5a8f567c-6c09-4f58-999a-28e4a5775656", "fecha_creacion": "2026-09-11T07:33:50.343265-06:00", "fecha_actualizacion": "2026-09-11T07:33:50.343265-06:00"}, "despues": {"id_nivel": 1, "modalidad": "VIRTUAL", "fecha_baja": null, "generacion": "2022-2026", "id_carrera": 1, "id_estatus": 1, "id_persona": "4eae6384-5ca2-4a6e-b0a1-25786501f09b", "num_control": "C22040000", "fecha_egreso": null, "folio_digital": "FOLIO-DIG-CONVAL", "id_expediente": "5a8f567c-6c09-4f58-999a-28e4a5775656", "fecha_creacion": "2026-09-11T07:33:50.343265-06:00", "fecha_actualizacion": "2026-09-11T07:33:58.366326-06:00"}}	5194bcc809187d07c8dbc191e219f74724a2b06fea81934130d891b58a690330	3b70f11c05f9227fbde15b0308c5994f6e9703c178704e881c12ad5165fce9ea
3e77feb9-ff1f-44ac-a849-3156da9aa204	2026-09-11 07:33:58.722279-06	\N	UPDATE	expediente	5a8f567c-6c09-4f58-999a-28e4a5775656	\N	\N	{"antes": {"id_nivel": 1, "modalidad": "VIRTUAL", "fecha_baja": null, "generacion": "2022-2026", "id_carrera": 1, "id_estatus": 1, "id_persona": "4eae6384-5ca2-4a6e-b0a1-25786501f09b", "num_control": "C22040000", "fecha_egreso": null, "folio_digital": "FOLIO-DIG-CONVAL", "id_expediente": "5a8f567c-6c09-4f58-999a-28e4a5775656", "fecha_creacion": "2026-09-11T07:33:50.343265-06:00", "fecha_actualizacion": "2026-09-11T07:33:58.366326-06:00"}, "despues": {"id_nivel": 1, "modalidad": "VIRTUAL", "fecha_baja": "2026-09-11T07:33:58.722279-06:00", "generacion": "2022-2026", "id_carrera": 1, "id_estatus": 1, "id_persona": "4eae6384-5ca2-4a6e-b0a1-25786501f09b", "num_control": "C22040000", "fecha_egreso": null, "folio_digital": "FOLIO-DIG-CONVAL", "id_expediente": "5a8f567c-6c09-4f58-999a-28e4a5775656", "fecha_creacion": "2026-09-11T07:33:50.343265-06:00", "fecha_actualizacion": "2026-09-11T07:33:58.722279-06:00"}}	edb05fce03ba079ea19ef89e17cdb23f615960f8f384d007f9d721843fa5497b	5194bcc809187d07c8dbc191e219f74724a2b06fea81934130d891b58a690330
360fea14-0929-4f7a-96e0-405138fd23e2	2026-09-21 15:36:20.540926-06	\N	INSERT	expediente	eeb15e24-c285-497a-a468-7422fac2ff5c	\N	\N	{"estado_nuevo": {"id_nivel": 1, "modalidad": "Presencial", "fecha_baja": null, "generacion": "2022-2026", "id_carrera": 1, "id_estatus": 1, "id_persona": "b53422d6-ecc0-447a-b3e6-6bc9fe7af015", "num_control": "22040123", "fecha_egreso": null, "folio_digital": "FD-2026-0001", "id_expediente": "eeb15e24-c285-497a-a468-7422fac2ff5c", "fecha_creacion": "2026-09-21T15:36:20.540926-06:00", "fecha_actualizacion": "2026-09-21T15:36:20.540926-06:00"}}	d76bf8efafa05556f9bf15045b7b5fca79374dde12f968dc47a69189a788b261	edb05fce03ba079ea19ef89e17cdb23f615960f8f384d007f9d721843fa5497b
e7489068-da69-4b75-a733-b87ecae858a5	2026-09-21 18:15:31.534254-06	\N	UPDATE	expediente	5a8f567c-6c09-4f58-999a-28e4a5775656	\N	\N	{"antes": {"id_nivel": 1, "modalidad": "VIRTUAL", "fecha_baja": "2026-09-11T07:33:58.722279-06:00", "generacion": "2022-2026", "id_carrera": 1, "id_estatus": 1, "id_persona": "4eae6384-5ca2-4a6e-b0a1-25786501f09b", "num_control": "C22040000", "fecha_egreso": null, "folio_digital": "FOLIO-DIG-CONVAL", "id_expediente": "5a8f567c-6c09-4f58-999a-28e4a5775656", "fecha_creacion": "2026-09-11T07:33:50.343265-06:00", "fecha_actualizacion": "2026-09-11T07:33:58.722279-06:00"}, "despues": {"id_nivel": 1, "modalidad": "VIRTUAL", "fecha_baja": "2026-09-11T07:33:58.722279-06:00", "generacion": "2022-2026", "id_carrera": 1, "id_estatus": 1, "id_persona": "4eae6384-5ca2-4a6e-b0a1-25786501f09b", "num_control": "C22040000", "fecha_egreso": null, "folio_digital": "FOLIO-DIG-CONVAL", "id_expediente": "5a8f567c-6c09-4f58-999a-28e4a5775656", "fecha_creacion": "2026-09-11T07:33:50.343265-06:00", "fecha_actualizacion": "2026-09-21T18:15:31.534254-06:00"}}	0c3045e3c25632aff1ef5c7c7c619830d884d3679821a12b9724c9f08e210a05	d76bf8efafa05556f9bf15045b7b5fca79374dde12f968dc47a69189a788b261
e1919916-a382-4c02-a738-560a9c4f640e	2026-10-27 08:13:44.380374-06	\N	INSERT	expediente	89fd3465-7120-4233-bde3-a0bc53e57e6e	\N	\N	{"estado_nuevo": {"id_nivel": 2, "modalidad": "PRESENCIAL", "fecha_baja": null, "generacion": "2022-2026", "id_carrera": 1, "id_estatus": 1, "id_persona": "9de74eca-a9e3-4589-88f1-ed1b905f239e", "num_control": "22041234", "fecha_egreso": null, "folio_digital": "FD-22041234", "id_expediente": "89fd3465-7120-4233-bde3-a0bc53e57e6e", "fecha_creacion": "2026-10-27T08:13:44.380374-06:00", "fecha_actualizacion": "2026-10-27T08:13:44.380374-06:00"}}	07ad005ae85696018a7580ff8d4041608c4acc647b6477362d6210a5c7e8d64a	d8a0d633b109f7b631192e3a9fd74e7fa39a000af053570b6e3256fb351331e6
c467cee7-1022-408a-9468-5ff8f39fce08	2026-09-21 18:15:32.618811-06	\N	UPDATE	expediente	5a8f567c-6c09-4f58-999a-28e4a5775656	\N	\N	{"antes": {"id_nivel": 1, "modalidad": "VIRTUAL", "fecha_baja": "2026-09-11T07:33:58.722279-06:00", "generacion": "2022-2026", "id_carrera": 1, "id_estatus": 1, "id_persona": "4eae6384-5ca2-4a6e-b0a1-25786501f09b", "num_control": "C22040000", "fecha_egreso": null, "folio_digital": "FOLIO-DIG-CONVAL", "id_expediente": "5a8f567c-6c09-4f58-999a-28e4a5775656", "fecha_creacion": "2026-09-11T07:33:50.343265-06:00", "fecha_actualizacion": "2026-09-21T18:15:31.534254-06:00"}, "despues": {"id_nivel": 1, "modalidad": "VIRTUAL", "fecha_baja": "2026-09-21T18:15:32.618811-06:00", "generacion": "2022-2026", "id_carrera": 1, "id_estatus": 1, "id_persona": "4eae6384-5ca2-4a6e-b0a1-25786501f09b", "num_control": "C22040000", "fecha_egreso": null, "folio_digital": "FOLIO-DIG-CONVAL", "id_expediente": "5a8f567c-6c09-4f58-999a-28e4a5775656", "fecha_creacion": "2026-09-11T07:33:50.343265-06:00", "fecha_actualizacion": "2026-09-21T18:15:32.618811-06:00"}}	231473ee4a34dbff1486f64e1456aee25a2ca10814dc1e1f626da1457eb88aa4	0c3045e3c25632aff1ef5c7c7c619830d884d3679821a12b9724c9f08e210a05
5cd3b0ce-1796-4886-85ef-ba9abfaf0929	2026-09-21 18:16:30.767861-06	\N	UPDATE	expediente	5a8f567c-6c09-4f58-999a-28e4a5775656	\N	\N	{"antes": {"id_nivel": 1, "modalidad": "VIRTUAL", "fecha_baja": "2026-09-21T18:15:32.618811-06:00", "generacion": "2022-2026", "id_carrera": 1, "id_estatus": 1, "id_persona": "4eae6384-5ca2-4a6e-b0a1-25786501f09b", "num_control": "C22040000", "fecha_egreso": null, "folio_digital": "FOLIO-DIG-CONVAL", "id_expediente": "5a8f567c-6c09-4f58-999a-28e4a5775656", "fecha_creacion": "2026-09-11T07:33:50.343265-06:00", "fecha_actualizacion": "2026-09-21T18:15:32.618811-06:00"}, "despues": {"id_nivel": 1, "modalidad": "VIRTUAL", "fecha_baja": "2026-09-21T18:15:32.618811-06:00", "generacion": "2022-2026", "id_carrera": 1, "id_estatus": 1, "id_persona": "4eae6384-5ca2-4a6e-b0a1-25786501f09b", "num_control": "C22040000", "fecha_egreso": null, "folio_digital": "FOLIO-DIG-CONVAL", "id_expediente": "5a8f567c-6c09-4f58-999a-28e4a5775656", "fecha_creacion": "2026-09-11T07:33:50.343265-06:00", "fecha_actualizacion": "2026-09-21T18:16:30.767861-06:00"}}	bbc7086e7f3bed560c27261c2a931d5c1604a208f754db006db50d0dca5b29d6	231473ee4a34dbff1486f64e1456aee25a2ca10814dc1e1f626da1457eb88aa4
ef6e4476-37ec-46bc-8b26-05729234627f	2026-09-21 18:16:31.483033-06	\N	UPDATE	expediente	5a8f567c-6c09-4f58-999a-28e4a5775656	\N	\N	{"antes": {"id_nivel": 1, "modalidad": "VIRTUAL", "fecha_baja": "2026-09-21T18:15:32.618811-06:00", "generacion": "2022-2026", "id_carrera": 1, "id_estatus": 1, "id_persona": "4eae6384-5ca2-4a6e-b0a1-25786501f09b", "num_control": "C22040000", "fecha_egreso": null, "folio_digital": "FOLIO-DIG-CONVAL", "id_expediente": "5a8f567c-6c09-4f58-999a-28e4a5775656", "fecha_creacion": "2026-09-11T07:33:50.343265-06:00", "fecha_actualizacion": "2026-09-21T18:16:30.767861-06:00"}, "despues": {"id_nivel": 1, "modalidad": "VIRTUAL", "fecha_baja": "2026-09-21T18:16:31.483033-06:00", "generacion": "2022-2026", "id_carrera": 1, "id_estatus": 1, "id_persona": "4eae6384-5ca2-4a6e-b0a1-25786501f09b", "num_control": "C22040000", "fecha_egreso": null, "folio_digital": "FOLIO-DIG-CONVAL", "id_expediente": "5a8f567c-6c09-4f58-999a-28e4a5775656", "fecha_creacion": "2026-09-11T07:33:50.343265-06:00", "fecha_actualizacion": "2026-09-21T18:16:31.483033-06:00"}}	262f182fd173ba6d33b0eb05ac07e6009fb0e67b50342b67f7d66cf7c8a345f4	bbc7086e7f3bed560c27261c2a931d5c1604a208f754db006db50d0dca5b29d6
d6c21005-4c78-42fe-b9b8-4870c8ac261f	2026-09-21 18:53:09.732663-06	\N	UPDATE	expediente	5a8f567c-6c09-4f58-999a-28e4a5775656	\N	\N	{"antes": {"id_nivel": 1, "modalidad": "VIRTUAL", "fecha_baja": "2026-09-21T18:16:31.483033-06:00", "generacion": "2022-2026", "id_carrera": 1, "id_estatus": 1, "id_persona": "4eae6384-5ca2-4a6e-b0a1-25786501f09b", "num_control": "C22040000", "fecha_egreso": null, "folio_digital": "FOLIO-DIG-CONVAL", "id_expediente": "5a8f567c-6c09-4f58-999a-28e4a5775656", "fecha_creacion": "2026-09-11T07:33:50.343265-06:00", "fecha_actualizacion": "2026-09-21T18:16:31.483033-06:00"}, "despues": {"id_nivel": 1, "modalidad": "VIRTUAL", "fecha_baja": null, "generacion": "2022-2026", "id_carrera": 1, "id_estatus": 1, "id_persona": "4eae6384-5ca2-4a6e-b0a1-25786501f09b", "num_control": "C22040000", "fecha_egreso": null, "folio_digital": "FOLIO-DIG-CONVAL", "id_expediente": "5a8f567c-6c09-4f58-999a-28e4a5775656", "fecha_creacion": "2026-09-11T07:33:50.343265-06:00", "fecha_actualizacion": "2026-09-21T18:53:09.732663-06:00"}}	21e49fd87623a2bd4431f70c9f6f7649779731a5e1f7adaac3358902a99df448	262f182fd173ba6d33b0eb05ac07e6009fb0e67b50342b67f7d66cf7c8a345f4
e9d06958-e071-4bb4-8cf5-66b8b83c7932	2026-10-27 08:11:01.939749-06	\N	INSERT	expediente	8b625103-cd7f-428f-9e03-c845cf3a9425	\N	\N	{"estado_nuevo": {"id_nivel": 2, "modalidad": "PRESENCIAL", "fecha_baja": null, "generacion": "2022-2026", "id_carrera": 1, "id_estatus": 1, "id_persona": "304a6f06-19f7-409d-8a28-2dac442d6af8", "num_control": "22041117", "fecha_egreso": null, "folio_digital": "FD-22041117", "id_expediente": "8b625103-cd7f-428f-9e03-c845cf3a9425", "fecha_creacion": "2026-10-27T08:11:01.939749-06:00", "fecha_actualizacion": "2026-10-27T08:11:01.939749-06:00"}}	cbea3b1978e5fc59413ca4b8eb2341719026b4e61735f3a007a0770af34abaad	21e49fd87623a2bd4431f70c9f6f7649779731a5e1f7adaac3358902a99df448
c820bea1-ab73-445a-b24e-15b4aaca3243	2026-10-27 08:11:12.827259-06	\N	INSERT	expediente	450ff278-488a-41d7-82ba-71b8749b003f	\N	\N	{"estado_nuevo": {"id_nivel": 2, "modalidad": "PRESENCIAL", "fecha_baja": null, "generacion": "2022-2026", "id_carrera": 1, "id_estatus": 1, "id_persona": "304a6f06-19f7-409d-8a28-2dac442d6af8", "num_control": "22041117", "fecha_egreso": null, "folio_digital": "FD-22041117", "id_expediente": "450ff278-488a-41d7-82ba-71b8749b003f", "fecha_creacion": "2026-10-27T08:11:12.827259-06:00", "fecha_actualizacion": "2026-10-27T08:11:12.827259-06:00"}}	e9bfffda8785a7064f37bad773891b0f47510f0463804bd63691db6cdd2ec047	cbea3b1978e5fc59413ca4b8eb2341719026b4e61735f3a007a0770af34abaad
8f733c80-2150-4a24-a820-fc81a9380754	2026-10-27 08:11:16.347304-06	\N	INSERT	expediente	f2cb1466-9085-4b9d-a276-208cf71bde08	\N	\N	{"estado_nuevo": {"id_nivel": 2, "modalidad": "PRESENCIAL", "fecha_baja": null, "generacion": "2022-2026", "id_carrera": 1, "id_estatus": 1, "id_persona": "304a6f06-19f7-409d-8a28-2dac442d6af8", "num_control": "22041117", "fecha_egreso": null, "folio_digital": "FD-22041117", "id_expediente": "f2cb1466-9085-4b9d-a276-208cf71bde08", "fecha_creacion": "2026-10-27T08:11:16.347304-06:00", "fecha_actualizacion": "2026-10-27T08:11:16.347304-06:00"}}	2e65aa5fe219ab14872b5df7d7e8ef69e0f8bb28c664bb03120d0da036fe4109	e9bfffda8785a7064f37bad773891b0f47510f0463804bd63691db6cdd2ec047
e048aeba-fcb0-4c9c-8e49-d8f11677d25e	2026-10-27 08:11:32.836134-06	\N	INSERT	expediente	8642a9ba-a97a-4fe4-a0ea-d8d335803979	\N	\N	{"estado_nuevo": {"id_nivel": 2, "modalidad": "PRESENCIAL", "fecha_baja": null, "generacion": "2022-2026", "id_carrera": 1, "id_estatus": 1, "id_persona": "304a6f06-19f7-409d-8a28-2dac442d6af8", "num_control": "22041117", "fecha_egreso": null, "folio_digital": "FD-22041117", "id_expediente": "8642a9ba-a97a-4fe4-a0ea-d8d335803979", "fecha_creacion": "2026-10-27T08:11:32.836134-06:00", "fecha_actualizacion": "2026-10-27T08:11:32.836134-06:00"}}	d8a0d633b109f7b631192e3a9fd74e7fa39a000af053570b6e3256fb351331e6	2e65aa5fe219ab14872b5df7d7e8ef69e0f8bb28c664bb03120d0da036fe4109
c6b0eff4-7535-466f-8021-b0cbd67ee75a	2026-10-27 08:42:22.580917-06	\N	INSERT	expediente	c52bfc11-3371-498b-8dd1-2bb0581c7810	\N	\N	{"estado_nuevo": {"id_nivel": 2, "modalidad": "PRESENCIAL", "fecha_baja": null, "generacion": "2021-2025", "id_carrera": 1, "id_estatus": 1, "id_persona": "11c7bd9b-68f4-439a-8201-426ffb73ce5d", "num_control": "21041234", "fecha_egreso": null, "folio_digital": "FD-21041234", "id_expediente": "c52bfc11-3371-498b-8dd1-2bb0581c7810", "fecha_creacion": "2026-10-27T08:42:22.580917-06:00", "fecha_actualizacion": "2026-10-27T08:42:22.580917-06:00"}}	a3b34af4cb023e93ac447521dd893f2063a0a701033ac286a95a6430c33bdc9d	07ad005ae85696018a7580ff8d4041608c4acc647b6477362d6210a5c7e8d64a
8e985c3f-de09-4b6f-b85b-35b8b6d91091	2026-10-27 08:43:09.34457-06	\N	INSERT	expediente	d2beb912-ecfc-4942-8209-4eb6a90a8e6f	\N	\N	{"estado_nuevo": {"id_nivel": 2, "modalidad": "PRESENCIAL", "fecha_baja": null, "generacion": "2021-2025", "id_carrera": 1, "id_estatus": 1, "id_persona": "11c7bd9b-68f4-439a-8201-426ffb73ce5d", "num_control": "21041234", "fecha_egreso": null, "folio_digital": "FD-21041234", "id_expediente": "d2beb912-ecfc-4942-8209-4eb6a90a8e6f", "fecha_creacion": "2026-10-27T08:43:09.34457-06:00", "fecha_actualizacion": "2026-10-27T08:43:09.34457-06:00"}}	be676240fabb9f2a33eb73f9de882a85e6009239aa31092c7e980a388d9a2897	a3b34af4cb023e93ac447521dd893f2063a0a701033ac286a95a6430c33bdc9d
8a1d339e-d566-4ba8-9e81-95214b7c9906	2026-10-27 12:32:08.396919-06	\N	INSERT	expediente	dcf4eb4b-2fd2-4d9c-9ec8-4139e7a00ad8	\N	\N	{"estado_nuevo": {"id_nivel": 2, "modalidad": "PRESENCIAL", "fecha_baja": null, "generacion": "2022-2026", "id_carrera": 1, "id_estatus": 1, "id_persona": "23df2c66-e772-4a34-9691-2720351c941c", "num_control": "220010001", "fecha_egreso": null, "folio_digital": "FD-220010001", "id_expediente": "dcf4eb4b-2fd2-4d9c-9ec8-4139e7a00ad8", "fecha_creacion": "2026-10-27T12:32:08.396919-06:00", "fecha_actualizacion": "2026-10-27T12:32:08.396919-06:00"}}	7f4be748de97fce9b7f6d59234610806e933ab3f7c8ab9087554fd5dccc8031c	be676240fabb9f2a33eb73f9de882a85e6009239aa31092c7e980a388d9a2897
7594eacd-6e61-40de-8c69-67b03c163733	2026-10-27 12:32:23.316178-06	\N	INSERT	expediente	1a482422-faab-4284-b0ff-e5054b8a881d	\N	\N	{"estado_nuevo": {"id_nivel": 2, "modalidad": "PRESENCIAL", "fecha_baja": null, "generacion": "2022-2026", "id_carrera": 1, "id_estatus": 1, "id_persona": "ae24723d-79c5-4d6b-9c2e-c07ff2865677", "num_control": "220010002", "fecha_egreso": null, "folio_digital": "FD-220010002", "id_expediente": "1a482422-faab-4284-b0ff-e5054b8a881d", "fecha_creacion": "2026-10-27T12:32:23.316178-06:00", "fecha_actualizacion": "2026-10-27T12:32:23.316178-06:00"}}	0ee4d104f5e1c7f80d9764435a4ffdb92ba1001d3dfb3f1b3e7caa99dbaad963	7f4be748de97fce9b7f6d59234610806e933ab3f7c8ab9087554fd5dccc8031c
6ca4b3b2-2f26-46f7-ba64-948f13bbd82c	2026-10-27 12:32:48.785576-06	\N	INSERT	expediente	f748da61-b271-4b15-acae-85b2c6464817	\N	\N	{"estado_nuevo": {"id_nivel": 2, "modalidad": "PRESENCIAL", "fecha_baja": null, "generacion": "2022-2026", "id_carrera": 1, "id_estatus": 1, "id_persona": "9e08fa1e-5bbf-4bad-9286-ee3cb2ae5bfd", "num_control": "220010003", "fecha_egreso": null, "folio_digital": "FD-220010003", "id_expediente": "f748da61-b271-4b15-acae-85b2c6464817", "fecha_creacion": "2026-10-27T12:32:48.785576-06:00", "fecha_actualizacion": "2026-10-27T12:32:48.785576-06:00"}}	542d4154b8c7a64245faf29f82c4462e6dfefb7ee08d886d90c1adfadbde77f5	0ee4d104f5e1c7f80d9764435a4ffdb92ba1001d3dfb3f1b3e7caa99dbaad963
3c94b5ee-50ce-49a9-8475-ab505f5a0bf3	2026-10-27 12:34:01.367298-06	\N	INSERT	expediente	4f857ccb-5260-4174-95a8-59bc485b1b69	\N	\N	{"estado_nuevo": {"id_nivel": 2, "modalidad": "PRESENCIAL", "fecha_baja": null, "generacion": "2022-2026", "id_carrera": 1, "id_estatus": 1, "id_persona": "da164d74-ad75-4cf9-9ea0-517860e2f2b1", "num_control": "220010004", "fecha_egreso": null, "folio_digital": "FD-220010004", "id_expediente": "4f857ccb-5260-4174-95a8-59bc485b1b69", "fecha_creacion": "2026-10-27T12:34:01.367298-06:00", "fecha_actualizacion": "2026-10-27T12:34:01.367298-06:00"}}	846677efad5ecf939c2ef264478fc153fa0f96d0538bdbcf463f45cb37d18675	542d4154b8c7a64245faf29f82c4462e6dfefb7ee08d886d90c1adfadbde77f5
fc7a82ee-3df6-485d-b04a-57a2f206da27	2026-10-27 12:34:09.07225-06	\N	INSERT	expediente	0fd7a4d3-8bb9-4b55-8a25-5712a3162be5	\N	\N	{"estado_nuevo": {"id_nivel": 2, "modalidad": "PRESENCIAL", "fecha_baja": null, "generacion": "2022-2026", "id_carrera": 1, "id_estatus": 1, "id_persona": "da164d74-ad75-4cf9-9ea0-517860e2f2b1", "num_control": "220010004", "fecha_egreso": null, "folio_digital": "FD-220010004", "id_expediente": "0fd7a4d3-8bb9-4b55-8a25-5712a3162be5", "fecha_creacion": "2026-10-27T12:34:09.07225-06:00", "fecha_actualizacion": "2026-10-27T12:34:09.07225-06:00"}}	df3ca46f91308a2c1c1307ebc524218857b8e17f20a1339601929a5c65be3a45	846677efad5ecf939c2ef264478fc153fa0f96d0538bdbcf463f45cb37d18675
ca60e7fe-e8d6-4da0-a190-6a6798ea6259	2026-10-27 12:34:26.279307-06	\N	INSERT	expediente	07fe31b1-a77d-463a-ae06-edbaa3bb63e0	\N	\N	{"estado_nuevo": {"id_nivel": 2, "modalidad": "PRESENCIAL", "fecha_baja": null, "generacion": "2022-2026", "id_carrera": 1, "id_estatus": 1, "id_persona": "cfa30092-a7bc-4cce-b424-6ff3106ed4f4", "num_control": "22010005", "fecha_egreso": null, "folio_digital": "FD-22010005", "id_expediente": "07fe31b1-a77d-463a-ae06-edbaa3bb63e0", "fecha_creacion": "2026-10-27T12:34:26.279307-06:00", "fecha_actualizacion": "2026-10-27T12:34:26.279307-06:00"}}	ddb65539a2d70678344336f4dd4d82ccd66506427f91c13cd0cc18f2d2ca4fcf	df3ca46f91308a2c1c1307ebc524218857b8e17f20a1339601929a5c65be3a45
28c98775-f864-4140-9a06-a062aa1a7e85	2026-10-27 12:35:37.85991-06	\N	INSERT	expediente	ae0f2b6b-41e2-44d8-aa6e-468e532d9311	\N	\N	{"estado_nuevo": {"id_nivel": 2, "modalidad": "PRESENCIAL", "fecha_baja": null, "generacion": "2022-2026", "id_carrera": 1, "id_estatus": 1, "id_persona": "0709951d-25ed-412f-9b64-c3a7a2178d1f", "num_control": "22010007", "fecha_egreso": null, "folio_digital": "FD-22010007", "id_expediente": "ae0f2b6b-41e2-44d8-aa6e-468e532d9311", "fecha_creacion": "2026-10-27T12:35:37.85991-06:00", "fecha_actualizacion": "2026-10-27T12:35:37.85991-06:00"}}	da91a259c1b3dec678c740617fb6ab771617bc238fc3f4660c0b348600e712e2	ddb65539a2d70678344336f4dd4d82ccd66506427f91c13cd0cc18f2d2ca4fcf
8d98c125-4805-4502-ae11-176959e9c6e2	2026-10-27 12:37:03.824495-06	\N	INSERT	expediente	0c456989-0663-4216-a276-eabbb26a90a7	\N	\N	{"estado_nuevo": {"id_nivel": 2, "modalidad": "PRESENCIAL", "fecha_baja": null, "generacion": "2022-2026", "id_carrera": 1, "id_estatus": 1, "id_persona": "b281448c-8889-451f-83ce-d33806ecf06b", "num_control": "22010008", "fecha_egreso": null, "folio_digital": "FD-22010008", "id_expediente": "0c456989-0663-4216-a276-eabbb26a90a7", "fecha_creacion": "2026-10-27T12:37:03.824495-06:00", "fecha_actualizacion": "2026-10-27T12:37:03.824495-06:00"}}	6f8a12e371519c4c6ffcd48004922065c1895aabc204f25edbe768c954c185ad	da91a259c1b3dec678c740617fb6ab771617bc238fc3f4660c0b348600e712e2
4d540408-f377-412b-aaf3-458c00830981	2026-10-27 12:39:54.461795-06	\N	INSERT	expediente	8502be3e-be8f-4c07-9bf7-e517923d3042	\N	\N	{"estado_nuevo": {"id_nivel": 2, "modalidad": "PRESENCIAL", "fecha_baja": null, "generacion": "2022-2026", "id_carrera": 1, "id_estatus": 1, "id_persona": "ef2b2775-5158-43f4-bda3-15214bc315b2", "num_control": "22010010", "fecha_egreso": null, "folio_digital": "FD-22010010", "id_expediente": "8502be3e-be8f-4c07-9bf7-e517923d3042", "fecha_creacion": "2026-10-27T12:39:54.461795-06:00", "fecha_actualizacion": "2026-10-27T12:39:54.461795-06:00"}}	bce35ea5854b3019be9daa095df71aacbb9c634c97039ee63c7c4f241bf8839b	6f8a12e371519c4c6ffcd48004922065c1895aabc204f25edbe768c954c185ad
e966a14a-9439-416d-bd9b-62f0a9d743b3	2026-10-27 12:58:03.623655-06	\N	UPDATE	expediente	5a8f567c-6c09-4f58-999a-28e4a5775656	\N	\N	{"antes": {"id_nivel": 1, "modalidad": "VIRTUAL", "fecha_baja": null, "generacion": "2022-2026", "id_carrera": 1, "id_estatus": 1, "id_persona": "4eae6384-5ca2-4a6e-b0a1-25786501f09b", "num_control": "C22040000", "fecha_egreso": null, "folio_digital": "FOLIO-DIG-CONVAL", "id_expediente": "5a8f567c-6c09-4f58-999a-28e4a5775656", "observaciones": null, "fecha_creacion": "2026-09-11T07:33:50.343265-06:00", "fecha_actualizacion": "2026-09-21T18:53:09.732663-06:00"}, "despues": {"id_nivel": 2, "modalidad": "VIRTUAL", "fecha_baja": null, "generacion": "2022-2026", "id_carrera": 1, "id_estatus": 1, "id_persona": "4eae6384-5ca2-4a6e-b0a1-25786501f09b", "num_control": "C22040000", "fecha_egreso": null, "folio_digital": "FOLIO-DIG-CONVAL", "id_expediente": "5a8f567c-6c09-4f58-999a-28e4a5775656", "observaciones": null, "fecha_creacion": "2026-09-11T07:33:50.343265-06:00", "fecha_actualizacion": "2026-10-27T12:58:03.623655-06:00"}}	a27f46fdb624f1ff0104029948c35f3364906c2c48acaa9b9e842d9673f4cbe5	bce35ea5854b3019be9daa095df71aacbb9c634c97039ee63c7c4f241bf8839b
25b3b66e-e9e2-4af2-9ec8-c7340aa8e7fb	2026-10-27 15:27:03.36253-06	\N	INSERT	expediente	2d93b325-d0c5-4ea9-9b4c-2965defab0c7	\N	\N	{"estado_nuevo": {"id_nivel": 2, "modalidad": "PRESENCIAL", "fecha_baja": null, "generacion": "2022-2026", "id_carrera": 1, "id_estatus": 1, "id_persona": "ffdebc26-a512-40b4-b4b6-874d6e0c4979", "num_control": "22040101", "fecha_egreso": null, "folio_digital": "FD-22040101", "id_expediente": "2d93b325-d0c5-4ea9-9b4c-2965defab0c7", "observaciones": null, "fecha_creacion": "2026-10-27T15:27:03.36253-06:00", "fecha_actualizacion": "2026-10-27T15:27:03.36253-06:00"}}	15ace36ffbf8fcae32c844224b2f71f6a2e47be77b78d6a6ff995e20e0aa5fe7	a27f46fdb624f1ff0104029948c35f3364906c2c48acaa9b9e842d9673f4cbe5
27afa02e-2391-4e61-9c2b-59a8299b944f	2026-10-28 14:33:31.354674-06	\N	INSERT	expediente	8e9ae549-df86-4092-95f0-a0c09572647c	\N	\N	{"estado_nuevo": {"id_nivel": 2, "modalidad": "PRESENCIAL", "fecha_baja": null, "generacion": "2022-2026", "id_carrera": 18, "id_estatus": 1, "id_persona": "b33a8340-f509-4aa8-b242-dd78120582bd", "num_control": "22041112", "fecha_egreso": null, "folio_digital": "FD-22041112", "id_expediente": "8e9ae549-df86-4092-95f0-a0c09572647c", "observaciones": null, "fecha_creacion": "2026-10-28T14:33:31.354674-06:00", "fecha_actualizacion": "2026-10-28T14:33:31.354674-06:00"}}	9cae4c092fde2b0ebfef8a6e526fc0b1030a815560f2ed699e8226a443cfd458	15ace36ffbf8fcae32c844224b2f71f6a2e47be77b78d6a6ff995e20e0aa5fe7
6f1b9ab4-e8db-4070-9232-cb6ef12c2e0d	2026-10-28 14:34:19.91573-06	\N	UPDATE	expediente	8e9ae549-df86-4092-95f0-a0c09572647c	\N	\N	{"antes": {"id_nivel": 2, "modalidad": "PRESENCIAL", "fecha_baja": null, "generacion": "2022-2026", "id_carrera": 18, "id_estatus": 1, "id_persona": "b33a8340-f509-4aa8-b242-dd78120582bd", "num_control": "22041112", "fecha_egreso": null, "folio_digital": "FD-22041112", "id_expediente": "8e9ae549-df86-4092-95f0-a0c09572647c", "observaciones": null, "fecha_creacion": "2026-10-28T14:33:31.354674-06:00", "fecha_actualizacion": "2026-10-28T14:33:31.354674-06:00"}, "despues": {"id_nivel": 2, "modalidad": "PRESENCIAL", "fecha_baja": null, "generacion": "2022-2026", "id_carrera": 18, "id_estatus": 2, "id_persona": "b33a8340-f509-4aa8-b242-dd78120582bd", "num_control": "22041112", "fecha_egreso": null, "folio_digital": "FD-22041112", "id_expediente": "8e9ae549-df86-4092-95f0-a0c09572647c", "observaciones": null, "fecha_creacion": "2026-10-28T14:33:31.354674-06:00", "fecha_actualizacion": "2026-10-28T14:34:19.91573-06:00"}}	abebbfbad2c6d76eccddc6120fc21e52f4cf35c6fe5ce3bd1589b182df10aac1	9cae4c092fde2b0ebfef8a6e526fc0b1030a815560f2ed699e8226a443cfd458
1c1aed1e-df52-4ade-9296-1a2ef6f24c8c	2026-10-28 19:48:55.461627-06	\N	UPDATE	expediente	8b625103-cd7f-428f-9e03-c845cf3a9425	\N	\N	{"antes": {"id_nivel": 2, "modalidad": "PRESENCIAL", "fecha_baja": null, "generacion": "2022-2026", "id_carrera": 1, "id_estatus": 1, "id_persona": "304a6f06-19f7-409d-8a28-2dac442d6af8", "num_control": "22041117", "fecha_egreso": null, "folio_digital": "FD-22041117", "id_expediente": "8b625103-cd7f-428f-9e03-c845cf3a9425", "observaciones": null, "fecha_creacion": "2026-10-27T08:11:01.939749-06:00", "fecha_actualizacion": "2026-10-27T08:11:01.939749-06:00"}, "despues": {"id_nivel": 2, "modalidad": "PRESENCIAL", "fecha_baja": null, "generacion": "2022-2026", "id_carrera": 1, "id_estatus": 1, "id_persona": "304a6f06-19f7-409d-8a28-2dac442d6af8", "num_control": "22041117", "fecha_egreso": null, "folio_digital": "FD-22041117.P", "id_expediente": "8b625103-cd7f-428f-9e03-c845cf3a9425", "observaciones": null, "fecha_creacion": "2026-10-27T08:11:01.939749-06:00", "fecha_actualizacion": "2026-10-28T19:48:55.461627-06:00"}}	b949ca28c5ca65a2d2afd0dd8ed2c38e79d03243d3352fa844b7198987fa232d	abebbfbad2c6d76eccddc6120fc21e52f4cf35c6fe5ce3bd1589b182df10aac1
455e62e5-699a-4d4c-8979-8d937afb02c4	2026-10-29 09:23:30.014903-06	\N	UPDATE	expediente	8e9ae549-df86-4092-95f0-a0c09572647c	\N	\N	{"antes": {"id_nivel": 2, "modalidad": "PRESENCIAL", "fecha_baja": null, "generacion": "2022-2026", "id_carrera": 18, "id_estatus": 2, "id_persona": "b33a8340-f509-4aa8-b242-dd78120582bd", "num_control": "22041112", "fecha_egreso": null, "folio_digital": "FD-22041112", "id_expediente": "8e9ae549-df86-4092-95f0-a0c09572647c", "observaciones": null, "fecha_creacion": "2026-10-28T14:33:31.354674-06:00", "fecha_actualizacion": "2026-10-28T14:34:19.91573-06:00"}, "despues": {"id_nivel": 2, "modalidad": "PRESENCIAL", "fecha_baja": null, "generacion": "2022-2026", "id_carrera": 18, "id_estatus": 1, "id_persona": "b33a8340-f509-4aa8-b242-dd78120582bd", "num_control": "22041112", "fecha_egreso": null, "folio_digital": "FD-22041112", "id_expediente": "8e9ae549-df86-4092-95f0-a0c09572647c", "observaciones": null, "fecha_creacion": "2026-10-28T14:33:31.354674-06:00", "fecha_actualizacion": "2026-10-29T09:23:30.014903-06:00"}}	27f94480465b4619050f2c132e6b3a4d16c6180931622a04c35fdde600506277	b949ca28c5ca65a2d2afd0dd8ed2c38e79d03243d3352fa844b7198987fa232d
696f53ff-0ad3-47e0-819e-e84919777c4c	2026-11-02 12:08:42.168879-06	\N	UPDATE	expediente	8e9ae549-df86-4092-95f0-a0c09572647c	\N	\N	{"antes": {"id_nivel": 2, "modalidad": "PRESENCIAL", "fecha_baja": null, "generacion": "2022-2026", "id_carrera": 18, "id_estatus": 1, "id_persona": "b33a8340-f509-4aa8-b242-dd78120582bd", "num_control": "22041112", "fecha_egreso": null, "folio_digital": "FD-22041112", "id_expediente": "8e9ae549-df86-4092-95f0-a0c09572647c", "observaciones": null, "fecha_creacion": "2026-10-28T14:33:31.354674-06:00", "fecha_actualizacion": "2026-10-29T09:23:30.014903-06:00"}, "despues": {"id_nivel": 2, "modalidad": "PRESENCIAL", "fecha_baja": null, "generacion": "2022-2026", "id_carrera": 18, "id_estatus": 1, "id_persona": "b33a8340-f509-4aa8-b242-dd78120582bd", "num_control": "22041112", "fecha_egreso": null, "folio_digital": "FD-22041112-C", "id_expediente": "8e9ae549-df86-4092-95f0-a0c09572647c", "observaciones": null, "fecha_creacion": "2026-10-28T14:33:31.354674-06:00", "fecha_actualizacion": "2026-11-02T12:08:42.168879-06:00"}}	16ac4939cee637ba65406325182ad61f52b8b5bd42c8f351b6ef9b1b6b566da4	27f94480465b4619050f2c132e6b3a4d16c6180931622a04c35fdde600506277
3b62e1fe-68fb-482d-9c92-e503eaa2f69e	2026-11-04 08:50:44.598699-06	\N	INSERT	expediente	c6f99e51-ab24-4c18-961c-eb151798f5ad	\N	\N	{"estado_nuevo": {"id_nivel": 2, "modalidad": "PRESENCIAL", "fecha_baja": null, "generacion": "2026-2030", "id_carrera": 5, "id_estatus": 1, "id_persona": "e03369b0-da81-4b25-acd7-46e23292864b", "num_control": "26040001", "fecha_egreso": null, "folio_digital": "FD-26040001", "id_expediente": "c6f99e51-ab24-4c18-961c-eb151798f5ad", "observaciones": null, "fecha_creacion": "2026-11-04T08:50:44.598699-06:00", "fecha_actualizacion": "2026-11-04T08:50:44.598699-06:00"}}	2d5455ac6cac41022fdd899dc31e784c403528195f488c5c17252bb98fefbc5a	16ac4939cee637ba65406325182ad61f52b8b5bd42c8f351b6ef9b1b6b566da4
237cda78-b9de-4d30-a611-d22c2189551d	2026-11-04 08:51:26.918444-06	\N	UPDATE	expediente	c6f99e51-ab24-4c18-961c-eb151798f5ad	\N	\N	{"antes": {"id_nivel": 2, "modalidad": "PRESENCIAL", "fecha_baja": null, "generacion": "2026-2030", "id_carrera": 5, "id_estatus": 1, "id_persona": "e03369b0-da81-4b25-acd7-46e23292864b", "num_control": "26040001", "fecha_egreso": null, "folio_digital": "FD-26040001", "id_expediente": "c6f99e51-ab24-4c18-961c-eb151798f5ad", "observaciones": null, "fecha_creacion": "2026-11-04T08:50:44.598699-06:00", "fecha_actualizacion": "2026-11-04T08:50:44.598699-06:00"}, "despues": {"id_nivel": 2, "modalidad": "PRESENCIAL", "fecha_baja": null, "generacion": "2026-2030", "id_carrera": 5, "id_estatus": 1, "id_persona": "e03369b0-da81-4b25-acd7-46e23292864b", "num_control": "26040001", "fecha_egreso": "2026-12-01", "folio_digital": "FD-26040001-C", "id_expediente": "c6f99e51-ab24-4c18-961c-eb151798f5ad", "observaciones": null, "fecha_creacion": "2026-11-04T08:50:44.598699-06:00", "fecha_actualizacion": "2026-11-04T08:51:26.918444-06:00"}}	4f80fc7f7ebf1a488edf58a6ef3f5b098c623e538983aa7075a926d0ce0dc3ad	2d5455ac6cac41022fdd899dc31e784c403528195f488c5c17252bb98fefbc5a
\.


--
-- Data for Name: catalogo_carrera; Type: TABLE DATA; Schema: configuracion; Owner: -
--

COPY configuracion.catalogo_carrera (id_carrera, clave, nombre, activo) FROM stdin;
2	IIA	Ingeniería en Inteligencia Artificial	t
3	II	Ingeniería en Informática	t
4	TICS	Ingeniería en Tecnologías De La Información y Comunicación	t
5	IBQ	Ingeniería en Bioquímica	t
6	IQ	Ingeniería en Química	t
7	IE	Ingeniería en Eléctrica	t
8	IEC	Ingeniería en Electrónica	t
9	IBM	Ingeniería en Biomédica	t
10	IS	Ingeniería en Semiconductores	t
11	IIND	Ingeniería en Industrial	t
12	IM	Ingeniería en Mecánica	t
13	IMC	Ingeniería en Mecatrónica	t
14	ARQ	Arquitectura	t
15	IC	Ingeniería Civil	t
16	LA	Licenciatura en Administración	t
17	IGE	Ingeniería en Gestión Empresarial	t
18	IL	Ingeniería en Logística	t
1	ISC	Ingeniería en Sistemas Computacionales	t
\.


--
-- Data for Name: catalogo_estado_conservacion; Type: TABLE DATA; Schema: configuracion; Owner: -
--

COPY configuracion.catalogo_estado_conservacion (id_estado, nombre) FROM stdin;
1	BUENO
2	DETERIORADO
3	BUENO
4	DETERIORADO
\.


--
-- Data for Name: catalogo_estatus_expediente; Type: TABLE DATA; Schema: configuracion; Owner: -
--

COPY configuracion.catalogo_estatus_expediente (id_estatus, nombre) FROM stdin;
1	ACTIVO
2	HISTORICO
\.


--
-- Data for Name: catalogo_estatus_prestamo; Type: TABLE DATA; Schema: configuracion; Owner: -
--

COPY configuracion.catalogo_estatus_prestamo (id_estatus_prestamo, nombre) FROM stdin;
1	SOLICITADO
2	AUTORIZADO
3	RECHAZADO
4	EN_CUSTODIA
5	DEVUELTO
6	VENCIDO
\.


--
-- Data for Name: catalogo_motivo_prestamo; Type: TABLE DATA; Schema: configuracion; Owner: -
--

COPY configuracion.catalogo_motivo_prestamo (id_motivo, nombre) FROM stdin;
1	AUDITORIA
2	CONSULTA_RAPIDA
3	TRAMITE_TITULACION
\.


--
-- Data for Name: catalogo_nivel_academico; Type: TABLE DATA; Schema: configuracion; Owner: -
--

COPY configuracion.catalogo_nivel_academico (id_nivel, nombre) FROM stdin;
1	Preparatoria
2	Licenciatura
3	Maestria
4	Doctorado
\.


--
-- Data for Name: catalogo_permiso; Type: TABLE DATA; Schema: configuracion; Owner: -
--

COPY configuracion.catalogo_permiso (id_permiso, clave, descripcion) FROM stdin;
1	EXPEDIENTE_CREAR	Dar de alta nuevos expedientes
2	PRESTAMO_AUTORIZAR	Aprobar salida de documentos
\.


--
-- Data for Name: catalogo_rol_usuario; Type: TABLE DATA; Schema: configuracion; Owner: -
--

COPY configuracion.catalogo_rol_usuario (id_rol, nombre) FROM stdin;
1	Administrador
2	Ventanilla
3	Titulacion
\.


--
-- Data for Name: catalogo_sinodales_itd; Type: TABLE DATA; Schema: configuracion; Owner: -
--

COPY configuracion.catalogo_sinodales_itd ("idSinodal", "gradoAcademico", "nombreCompleto", departamento, "claveEmpleado", activo, "fechaRegistro") FROM stdin;
010b5b21-101c-414c-ae0b-eaa581b6ccc2	Dr.	Marco Antonio Gurrola	Sistemas y Computación	\N	t	2026-11-13 08:54:09.691367
df66ddd4-a4be-490f-bbce-4ee5065a088c	M.C.	Claudia Elena Vázquez	Sistemas y Computación	\N	t	2026-11-13 08:54:09.691367
8e19f7d2-2236-411b-96cf-bbf93c212442	Ing.	Roberto Carlos Salinas	Ingeniería Industrial	\N	t	2026-11-13 08:54:09.691367
e82722c9-f742-45ab-bdbb-0790ab306161	M.I.	Fernando Hernández	Sistemas y Computación	\N	t	2026-11-13 08:54:09.691367
30d9e6e5-2ac2-4a12-8c0e-dcf4abc3ea98	Dra.	Niltza Iracema González García	División de Estudios Profesionales	\N	t	2026-11-13 08:54:09.691367
9450b50e-2102-4c29-b759-3e3474cb6326	Dra.	Mayela Lechuga Nevárez	Ciencias Económico-Administrativas	\N	t	2026-11-13 08:54:09.691367
35a19224-4671-4902-a3b3-732683c2629f	M.C.	cris	Sistemas y Computación	\N	t	2026-11-13 14:16:04.338819
\.


--
-- Data for Name: catalogo_tipo_archivo; Type: TABLE DATA; Schema: configuracion; Owner: -
--

COPY configuracion.catalogo_tipo_archivo (id_tipo_archivo, nombre) FROM stdin;
1	pdf
2	jpeg
\.


--
-- Data for Name: rol_permiso; Type: TABLE DATA; Schema: configuracion; Owner: -
--

COPY configuracion.rol_permiso (id_rol, id_permiso) FROM stdin;
1	1
1	2
\.


--
-- Data for Name: alerta_seguridad; Type: TABLE DATA; Schema: identidad; Owner: -
--

COPY identidad.alerta_seguridad (id_alerta, ip_origen, endpoint_atacado, tipo_alerta, detalles_tecnicos, fecha_incidente, id_usuario_sospechoso) FROM stdin;
\.


--
-- Data for Name: notificacion_usuario; Type: TABLE DATA; Schema: identidad; Owner: -
--

COPY identidad.notificacion_usuario (id_notificacion, titulo, mensaje, tipo_alerta, metadata_enlace, leida, fecha_emision, id_usuario_destino) FROM stdin;
c0365cc4-eb97-4eed-abe7-e7ea736d66f2	Nuevo Mensaje en SOP-2026-0103	Francisco Ramiro Reyes Ibarra: "fjvdjfvf"	SOPORTE_ADMIN	{"folio": "SOP-2026-0103", "idTicket": "4f63f5a3-69bd-492f-ad92-fdabacebbee5", "operador": "ventanillase06@itdurango.edu.mx"}	f	2026-10-30 09:23:09.409992-06	b973d902-c2e9-4088-b862-a2842e6215eb
ccd51ed5-223d-4082-a2be-3ece0a71126d	Ticket RESUELTO • SOP-2026-0103	El ticket "Apoyo con cámara o escáner PDF en mi estación" cambió su estado a RESUELTO.	SOPORTE_ESTADO	{"folio": "SOP-2026-0103", "estado": "RESUELTO", "idTicket": "4f63f5a3-69bd-492f-ad92-fdabacebbee5"}	t	2026-10-30 09:23:26.143746-06	91824198-9cbe-4829-9dd4-fd9ae756c8d7
2b6cde7e-727a-4543-938c-cfab5aba4956	Nuevo Ticket MEDIA • SOP-2026-0104	Francisco Ramiro Reyes Ibarra reportó: "Propuesta de mejora para agilizar nuestro trabajo en ventanilla"	SOPORTE_ADMIN	{"folio": "SOP-2026-0104", "idTicket": "168e2552-9e4d-46a5-977f-93c6f162314c", "operador": "ventanillase06@itdurango.edu.mx"}	f	2026-10-30 12:14:42.030338-06	b973d902-c2e9-4088-b862-a2842e6215eb
557bd7f3-d657-4722-9d60-e290ee788e41	Ticket Registrado • SOP-2026-0104	Tu reporte "Propuesta de mejora para agilizar nuestro trabajo en ventanilla" (MEDIA) está activo en la Mesa de Ingeniería.	SOPORTE_TECNICO	{"ruta": "/ventanilla/soporte", "folio": "SOP-2026-0104", "idTicket": "168e2552-9e4d-46a5-977f-93c6f162314c", "prioridad": "MEDIA"}	t	2026-10-30 12:14:42.003698-06	91824198-9cbe-4829-9dd4-fd9ae756c8d7
52369d36-a475-4d21-9c1c-9ba3a0cf2daf	Nuevo Mensaje en SOP-2026-0104	Francisco Ramiro Reyes Ibarra: "Hola"	SOPORTE_ADMIN	{"folio": "SOP-2026-0104", "idTicket": "168e2552-9e4d-46a5-977f-93c6f162314c", "operador": "ventanillase06@itdurango.edu.mx"}	f	2026-11-03 16:13:00.16706-06	b973d902-c2e9-4088-b862-a2842e6215eb
904b9759-8087-46f5-9668-33bfaacb6c78	Nuevo Mensaje en SOP-2026-0104	Francisco Ramiro Reyes Ibarra: "hola"	SOPORTE_ADMIN	{"folio": "SOP-2026-0104", "idTicket": "168e2552-9e4d-46a5-977f-93c6f162314c", "operador": "ventanillase06@itdurango.edu.mx"}	f	2026-11-03 16:13:10.247195-06	b973d902-c2e9-4088-b862-a2842e6215eb
399a177c-bd10-43d1-8714-879a2ce421c3	Ticket RESUELTO • SOP-2026-0104	El ticket "Propuesta de mejora para agilizar nuestro trabajo en ventanilla" cambió su estado a RESUELTO.	SOPORTE_ESTADO	{"folio": "SOP-2026-0104", "estado": "RESUELTO", "idTicket": "168e2552-9e4d-46a5-977f-93c6f162314c"}	t	2026-11-03 16:13:23.720421-06	91824198-9cbe-4829-9dd4-fd9ae756c8d7
f01fcf9d-cf75-4b54-a37d-f4e57fb061de	Nuevo Ticket MEDIA • SOP-2026-0105	Francisco Ramiro Reyes Ibarra reportó: "Apoyo con cámara o escáner PDF en mi estación"	SOPORTE_ADMIN	{"folio": "SOP-2026-0105", "idTicket": "5808fcf3-66de-4e7b-8b93-195eeb1ea870", "operador": "ventanillase06@itdurango.edu.mx"}	f	2026-11-03 16:13:50.926058-06	b973d902-c2e9-4088-b862-a2842e6215eb
9c47c678-7e70-4cd8-a652-8fd3ae167f4b	Ticket Registrado • SOP-2026-0105	Tu reporte "Apoyo con cámara o escáner PDF en mi estación" (MEDIA) está activo en la Mesa de Ingeniería.	SOPORTE_TECNICO	{"ruta": "/ventanilla/soporte", "folio": "SOP-2026-0105", "idTicket": "5808fcf3-66de-4e7b-8b93-195eeb1ea870", "prioridad": "MEDIA"}	t	2026-11-03 16:13:50.913444-06	91824198-9cbe-4829-9dd4-fd9ae756c8d7
021cb04f-40f5-4c6e-8dd5-5c52e15d07ec	Ticket RESUELTO • SOP-2026-0105	El ticket "Apoyo con cámara o escáner PDF en mi estación" cambió su estado a RESUELTO.	SOPORTE_ESTADO	{"folio": "SOP-2026-0105", "estado": "RESUELTO", "idTicket": "5808fcf3-66de-4e7b-8b93-195eeb1ea870"}	t	2026-11-09 14:17:38.491098-06	91824198-9cbe-4829-9dd4-fd9ae756c8d7
8cca76c6-5202-44a4-98f1-5204bfa7df4a	Nuevo Ticket URGENTE • SOP-2026-0106	Xochilt reportó: "[TITULACIÓN] Apoyo con validación de CURP en RENAPO o corrección de nombres"	SOPORTE_ADMIN	{"folio": "SOP-2026-0106", "idTicket": "00e410e6-ba53-4f48-b4a3-dfe03033c309", "operador": "titulacion01@itdurango.edu.mx"}	f	2026-11-11 18:36:13.677018-06	b973d902-c2e9-4088-b862-a2842e6215eb
05393011-90d6-49fc-b127-8ac1b8b25139	Ticket Registrado • SOP-2026-0106	Tu reporte "[TITULACIÓN] Apoyo con validación de CURP en RENAPO o corrección de nombres" (URGENTE) está activo en la Mesa de Ingeniería.	SOPORTE_TECNICO	{"ruta": "/ventanilla/soporte", "folio": "SOP-2026-0106", "idTicket": "00e410e6-ba53-4f48-b4a3-dfe03033c309", "prioridad": "URGENTE"}	t	2026-11-11 18:36:13.662533-06	3167cc31-232f-4dd3-b9bc-73667882aaec
3271775d-22bc-4992-a0bf-323467187d00	Nuevo Ticket ALTA • SOP-2026-0107	Xochilt reportó: "[TITULACIÓN] Corrección de Foja, Libro de Actas o asignación de Jurado Sinodal"	SOPORTE_ADMIN	{"folio": "SOP-2026-0107", "idTicket": "61557b1a-74d3-4cdd-a15c-7717974e672f", "operador": "titulacion01@itdurango.edu.mx"}	f	2026-11-11 19:01:26.153401-06	b973d902-c2e9-4088-b862-a2842e6215eb
2d3fd58f-2a1b-4b02-a235-737b75574f13	Ticket Registrado • SOP-2026-0107	Tu reporte "[TITULACIÓN] Corrección de Foja, Libro de Actas o asignación de Jurado Sinodal" (ALTA) está activo en la Mesa de Ingeniería.	SOPORTE_TECNICO	{"ruta": "/ventanilla/soporte", "folio": "SOP-2026-0107", "idTicket": "61557b1a-74d3-4cdd-a15c-7717974e672f", "prioridad": "ALTA"}	t	2026-11-11 19:01:26.146422-06	3167cc31-232f-4dd3-b9bc-73667882aaec
5116955e-07ee-448d-9ec5-8f1bf5c002a7	Ticket RESUELTO • SOP-2026-0106	El ticket "[TITULACIÓN] Apoyo con validación de CURP en RENAPO o corrección de nombres" cambió su estado a RESUELTO.	SOPORTE_ESTADO	{"folio": "SOP-2026-0106", "estado": "RESUELTO", "idTicket": "00e410e6-ba53-4f48-b4a3-dfe03033c309"}	t	2026-11-11 19:02:43.340525-06	3167cc31-232f-4dd3-b9bc-73667882aaec
0cd92fc4-6a40-4d72-a6a6-b5d0ace75894	Nuevo Ticket ALTA • SOP-2026-0107	Xochilt reportó: "[TITULACIÓN] Corrección de Foja, Libro de Actas o asignación de Jurado Sinodal"	SOPORTE_ADMIN	{"folio": "SOP-2026-0107", "idTicket": "61557b1a-74d3-4cdd-a15c-7717974e672f", "operador": "titulacion01@itdurango.edu.mx"}	t	2026-11-11 19:01:26.156117-06	8eb28f46-f954-4ddb-b3a0-450f0a8f7063
c7b54c2c-29ef-4f4a-b830-9217fb404941	Nuevo Mensaje en SOP-2026-0103	Francisco Ramiro Reyes Ibarra: "fjvdjfvf"	SOPORTE_ADMIN	{"folio": "SOP-2026-0103", "idTicket": "4f63f5a3-69bd-492f-ad92-fdabacebbee5", "operador": "ventanillase06@itdurango.edu.mx"}	t	2026-10-30 09:23:09.41915-06	8eb28f46-f954-4ddb-b3a0-450f0a8f7063
18d7df93-586f-4bda-81f1-bd871e4ec211	Nuevo Ticket MEDIA • SOP-2026-0105	Francisco Ramiro Reyes Ibarra reportó: "Apoyo con cámara o escáner PDF en mi estación"	SOPORTE_ADMIN	{"folio": "SOP-2026-0105", "idTicket": "5808fcf3-66de-4e7b-8b93-195eeb1ea870", "operador": "ventanillase06@itdurango.edu.mx"}	t	2026-11-03 16:13:50.93116-06	8eb28f46-f954-4ddb-b3a0-450f0a8f7063
b2270ae6-891e-45e0-b54b-b0a0d90041f7	Nuevo Mensaje en SOP-2026-0104	Francisco Ramiro Reyes Ibarra: "hola"	SOPORTE_ADMIN	{"folio": "SOP-2026-0104", "idTicket": "168e2552-9e4d-46a5-977f-93c6f162314c", "operador": "ventanillase06@itdurango.edu.mx"}	t	2026-11-03 16:13:10.251797-06	8eb28f46-f954-4ddb-b3a0-450f0a8f7063
8ffb5e42-1549-4f79-a8c1-041bb9a4a8ca	Nuevo Mensaje en SOP-2026-0104	Francisco Ramiro Reyes Ibarra: "Hola"	SOPORTE_ADMIN	{"folio": "SOP-2026-0104", "idTicket": "168e2552-9e4d-46a5-977f-93c6f162314c", "operador": "ventanillase06@itdurango.edu.mx"}	t	2026-11-03 16:13:00.190547-06	8eb28f46-f954-4ddb-b3a0-450f0a8f7063
938bb7d9-5d73-47ea-ab65-63723c20c6c6	Nuevo Ticket MEDIA • SOP-2026-0104	Francisco Ramiro Reyes Ibarra reportó: "Propuesta de mejora para agilizar nuestro trabajo en ventanilla"	SOPORTE_ADMIN	{"folio": "SOP-2026-0104", "idTicket": "168e2552-9e4d-46a5-977f-93c6f162314c", "operador": "ventanillase06@itdurango.edu.mx"}	t	2026-10-30 12:14:42.032418-06	8eb28f46-f954-4ddb-b3a0-450f0a8f7063
afd2666b-ca2f-4fe5-9a52-299dad44adb8	Ticket RESUELTO • SOP-2026-0106	El ticket "[TITULACIÓN] Apoyo con validación de CURP en RENAPO o corrección de nombres" cambió su estado a RESUELTO.	SOPORTE_ESTADO	{"folio": "SOP-2026-0106", "estado": "RESUELTO", "idTicket": "00e410e6-ba53-4f48-b4a3-dfe03033c309"}	t	2026-11-11 19:02:43.351203-06	3167cc31-232f-4dd3-b9bc-73667882aaec
5f75e62d-98f8-40e4-8481-2592e93b06e0	Ticket RESUELTO • SOP-2026-0107	El ticket "[TITULACIÓN] Corrección de Foja, Libro de Actas o asignación de Jurado Sinodal" cambió su estado a RESUELTO.	SOPORTE_ESTADO	{"folio": "SOP-2026-0107", "estado": "RESUELTO", "idTicket": "61557b1a-74d3-4cdd-a15c-7717974e672f"}	t	2026-11-11 19:02:50.546884-06	3167cc31-232f-4dd3-b9bc-73667882aaec
a12e5d01-242f-4693-9aa9-d6dd47e61b55	Nuevo Ticket URGENTE • SOP-2026-0106	Xochilt reportó: "[TITULACIÓN] Apoyo con validación de CURP en RENAPO o corrección de nombres"	SOPORTE_ADMIN	{"folio": "SOP-2026-0106", "idTicket": "00e410e6-ba53-4f48-b4a3-dfe03033c309", "operador": "titulacion01@itdurango.edu.mx"}	t	2026-11-11 18:36:13.684365-06	8eb28f46-f954-4ddb-b3a0-450f0a8f7063
\.


--
-- Data for Name: persona; Type: TABLE DATA; Schema: identidad; Owner: -
--

COPY identidad.persona (id_persona, curp, rfc, nombre, version, primer_apellido, segundo_apellido, fecha_creacion, fecha_actualizacion, fecha_baja) FROM stdin;
ef1ad65b-67d5-4b65-ae81-e5f54630dc13	ABCD990101HDFXXX01	ABCD990101XXX	Cristopher Joshua	1	Reyes	Gutiérrez	2026-09-15 18:32:55.911452	2026-09-15 18:32:55.911452	\N
9de74eca-a9e3-4589-88f1-ed1b905f239e	PRXP220101HDGEBC34	\N	prueba	1	prueba	N/A	2026-10-27 08:13:44.016503	2026-10-27 08:13:44.016503	\N
11c7bd9b-68f4-439a-8201-426ffb73ce5d	PRXP210101HDGEBC34	\N	Prueba	1	Prueba	N/A	2026-10-27 08:42:21.550067	2026-10-27 08:42:21.550067	\N
23df2c66-e772-4a34-9691-2720351c941c	PRXP220101HDGBAA01	\N	Prueba	1	Prueba	N/A	2026-10-27 12:32:08.167849	2026-10-27 12:32:08.167849	\N
ae24723d-79c5-4d6b-9c2e-c07ff2865677	PRXP220101HDGBAA02	\N	Prueba	1	Prueba	N/A	2026-10-27 12:32:23.249781	2026-10-27 12:32:23.249781	\N
9e08fa1e-5bbf-4bad-9286-ee3cb2ae5bfd	PRXP220101HDGBAA03	\N	Prueba	1	Prueba	N/A	2026-10-27 12:32:48.746024	2026-10-27 12:32:48.746024	\N
da164d74-ad75-4cf9-9ea0-517860e2f2b1	PRXP220101HDGBAA04	\N	Prueba	1	Prueba	N/A	2026-10-27 12:34:01.304558	2026-10-27 12:34:01.304558	\N
cfa30092-a7bc-4cce-b424-6ff3106ed4f4	PRXP220101HDGBAA05	\N	Prueba	1	Prueba	N/A	2026-10-27 12:34:26.24595	2026-10-27 12:34:26.24595	\N
0709951d-25ed-412f-9b64-c3a7a2178d1f	PRXP220101HDGBAA07	\N	prueba	1	prueba	N/A	2026-10-27 12:35:37.805833	2026-10-27 12:35:37.805833	\N
b281448c-8889-451f-83ce-d33806ecf06b	PRXP220101HDGBAA08	\N	prueba	1	prueba	N/A	2026-10-27 12:37:03.741861	2026-10-27 12:37:03.741861	\N
ef2b2775-5158-43f4-bda3-15214bc315b2	PRXP220101HDGBAA10	\N	prueba	1	prueba	N/A	2026-10-27 12:39:54.331983	2026-10-27 12:39:54.331983	\N
ffdebc26-a512-40b4-b4b6-874d6e0c4979	PRPP220101HDGEAB01	\N	Prueba	1	Prueba	Prueba	2026-10-27 15:27:02.736631	2026-10-27 15:27:02.736631	\N
e03369b0-da81-4b25-acd7-46e23292864b	SARL260101HDGEAA01	\N	LIA ROMINA	1	SANCHEZ	REYES	2026-11-04 08:50:44.448216	2026-11-04 08:50:44.448216	\N
b33a8340-f509-4aa8-b242-dd78120582bd	REGC040514HAGYTRA7	\N	Saul	2	prueba	prueba	2026-10-28 14:33:28.404186	2026-11-06 13:04:22.700838	\N
4eae6384-5ca2-4a6e-b0a1-25786501f09b	FGFG334434HDGYTEA6	TEST040514XXX	Alumno Dual	4	N/A	N/A	2026-09-15 18:02:45.073779	2026-11-10 19:44:49.494303	\N
b53422d6-ecc0-447a-b3e6-6bc9fe7af015	CRIS140504HDGRTYA1	REGC040514XXX	CRISTOPHER JOSHUA	2	REYES	GUTIÉRREZ	2026-09-15 18:02:45.073779	2026-11-10 20:07:04.630988	\N
304a6f06-19f7-409d-8a28-2dac442d6af8	DAMS010101HDGYTRA3	\N	SAMUEL	3	DAMAS	MONTES	2026-10-27 08:11:01.621068	2026-11-10 20:15:43.422487	\N
\.


--
-- Data for Name: usuario; Type: TABLE DATA; Schema: identidad; Owner: -
--

COPY identidad.usuario (id_usuario, uid_firebase, email, nombre_completo, id_rol, departamento, trust_score, ultimo_acceso, fecha_creacion, fecha_baja) FROM stdin;
b973d902-c2e9-4088-b862-a2842e6215eb	firebase_uid_test_999	admin.archivo@itd.edu.mx	Capturista de Prueba	1	Servicios Escolares	100	\N	2026-09-11 07:33:42.08373-06	\N
8eb28f46-f954-4ddb-b3a0-450f0a8f7063	3xmlFR9liCgtKzIofG08Xb7Z9bn1	administrador@itdurango.edu.mx	Cristopher Joshua Reyes - Administrador Global	1	Departamento de Servicios Escolares	100	\N	2026-09-15 18:27:28.42218-06	\N
91824198-9cbe-4829-9dd4-fd9ae756c8d7	XwC3ARZvOsM8GM1j050eZiBVovp1	ventanillase06@itdurango.edu.mx	Francisco Ramiro Reyes Ibarra	2	Departamento de Servicios Escolares	100	\N	2026-10-23 15:16:21.105328-06	\N
3167cc31-232f-4dd3-b9bc-73667882aaec	VUeBE17AJ9bq2B9QEFqxpMjstmg2	titulacion01@itdurango.edu.mx	Xochilt	3	Departamento de Servicios Escolares	100	\N	2026-10-30 14:52:24.769225-06	\N
\.


--
-- Data for Name: mensajes_soporte; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.mensajes_soporte (id_mensaje, autor, nombre_autor, texto, fecha_envio, id_ticket, id_usuario_emisor) FROM stdin;
552e2081-bdf9-40dd-aeaa-e8d2b7dc42d3	OPERADOR	Francisco Ramiro Reyes Ibarra	prueba	2026-10-29 19:14:15.436741	d8cb2009-5936-4252-94d7-4ca80fec72d9	91824198-9cbe-4829-9dd4-fd9ae756c8d7
4bc79d41-235a-4d69-a32d-2d717c84ee15	ADMIN_SISTEMA	Mesa de Ingeniería SIGAH ITD	Recibimos tu reporte con folio SOP-2026-0101 (Prioridad: MEDIA). El Administrador del Sistema ha sido notificado en tiempo real.	2026-10-29 19:14:15.436741	d8cb2009-5936-4252-94d7-4ca80fec72d9	\N
d6fd5d32-5487-4922-a9ea-535eab0130b8	OPERADOR	Francisco Ramiro Reyes Ibarra	jjjbbj	2026-10-29 19:17:10.965401	61b85d59-b09e-4401-9839-9eaf7e5530a1	91824198-9cbe-4829-9dd4-fd9ae756c8d7
69fc5bf4-59c0-4479-884f-e9b08866f749	ADMIN_SISTEMA	Mesa de Ingeniería SIGAH ITD	Recibimos tu reporte con folio SOP-2026-0102 (Prioridad: MEDIA). El Administrador del Sistema ha sido notificado en tiempo real.	2026-10-29 19:17:10.965401	61b85d59-b09e-4401-9839-9eaf7e5530a1	\N
1a785eca-8e41-4a0a-b43c-c6fdb989d2ad	OPERADOR	Francisco Ramiro Reyes Ibarra	ngbdfbiofgbifggbfgbifgbifgbijgfbj	2026-10-30 07:47:00.558926	4f63f5a3-69bd-492f-ad92-fdabacebbee5	91824198-9cbe-4829-9dd4-fd9ae756c8d7
b6d1b3f3-fad1-467d-a28e-77254f373ee4	ADMIN_SISTEMA	Mesa de Ingeniería SIGAH ITD	Recibimos tu reporte con folio SOP-2026-0103 (Prioridad: URGENTE). El Administrador del Sistema ha sido notificado en tiempo real.	2026-10-30 07:47:00.558926	4f63f5a3-69bd-492f-ad92-fdabacebbee5	\N
8b0d5091-683c-4936-b87e-97977681943c	OPERADOR	Francisco Ramiro Reyes Ibarra	fjvdjfvf	2026-10-30 09:23:09.347683	4f63f5a3-69bd-492f-ad92-fdabacebbee5	91824198-9cbe-4829-9dd4-fd9ae756c8d7
c70ac696-5160-4ba9-bae2-c5fdae68283e	OPERADOR	Francisco Ramiro Reyes Ibarra	Propagan mejor visibilidad al Usuario	2026-10-30 12:14:41.988566	168e2552-9e4d-46a5-977f-93c6f162314c	91824198-9cbe-4829-9dd4-fd9ae756c8d7
c171a76d-a9de-45ef-a074-4f3827193136	ADMIN_SISTEMA	Mesa de Ingeniería SIGAH ITD	Recibimos tu reporte con folio SOP-2026-0104 (Prioridad: MEDIA). El Administrador del Sistema ha sido notificado en tiempo real.	2026-10-30 12:14:41.988566	168e2552-9e4d-46a5-977f-93c6f162314c	\N
2f299da3-a119-4377-960d-2bc00535691c	OPERADOR	Francisco Ramiro Reyes Ibarra	Hola	2026-11-03 16:13:00.081526	168e2552-9e4d-46a5-977f-93c6f162314c	91824198-9cbe-4829-9dd4-fd9ae756c8d7
a3b6976a-abdf-4156-9874-bfaaca50fb0f	OPERADOR	Francisco Ramiro Reyes Ibarra	hola	2026-11-03 16:13:10.22493	168e2552-9e4d-46a5-977f-93c6f162314c	91824198-9cbe-4829-9dd4-fd9ae756c8d7
cdbaf480-d9ec-443c-a273-7385412cc3cc	OPERADOR	Francisco Ramiro Reyes Ibarra	dvzfdjivf	2026-11-03 16:13:50.897426	5808fcf3-66de-4e7b-8b93-195eeb1ea870	91824198-9cbe-4829-9dd4-fd9ae756c8d7
22ef46d3-1316-4ec1-bc40-29df3f5f58e3	ADMIN_SISTEMA	Mesa de Ingeniería SIGAH ITD	Recibimos tu reporte con folio SOP-2026-0105 (Prioridad: MEDIA). El Administrador del Sistema ha sido notificado en tiempo real.	2026-11-03 16:13:50.897426	5808fcf3-66de-4e7b-8b93-195eeb1ea870	\N
d36bb327-2c50-40fd-aa2e-3fe18d18b17b	OPERADOR	Xochilt	kfgdkfb	2026-11-11 18:36:13.640934	00e410e6-ba53-4f48-b4a3-dfe03033c309	3167cc31-232f-4dd3-b9bc-73667882aaec
b1a36153-21a9-4e1a-8d51-0eea19fa6c00	ADMIN_SISTEMA	Mesa de Ingeniería SIGAH ITD	Recibimos tu reporte con folio SOP-2026-0106 (Prioridad: URGENTE). El Administrador del Sistema ha sido notificado en tiempo real.	2026-11-11 18:36:13.640934	00e410e6-ba53-4f48-b4a3-dfe03033c309	\N
4b8a7fee-0ed8-4a62-867f-a94f5adff297	OPERADOR	Xochilt	tfyyyrtyru	2026-11-11 19:01:26.133315	61557b1a-74d3-4cdd-a15c-7717974e672f	3167cc31-232f-4dd3-b9bc-73667882aaec
b3af03f8-2c67-49f4-8220-3a92f0aad4de	ADMIN_SISTEMA	Mesa de Ingeniería SIGAH ITD	Recibimos tu reporte con folio SOP-2026-0107 (Prioridad: ALTA). El Administrador del Sistema ha sido notificado en tiempo real.	2026-11-11 19:01:26.133315	61557b1a-74d3-4cdd-a15c-7717974e672f	\N
\.


--
-- Data for Name: tickets_soporte; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.tickets_soporte (id_ticket, folio, categoria, prioridad, asunto, descripcion, estado, telemetria_estacion, fecha_creacion, fecha_actualizacion, id_usuario_reporta) FROM stdin;
61b85d59-b09e-4401-9839-9eaf7e5530a1	SOP-2026-0102	PADRON_EXPEDIENTES	MEDIA	Corrección de datos o CURP bloqueada en expediente	jjjbbj	RESUELTO	{"navegador": "Google Chrome • WebRTC OK", "latenciaMs": 14, "resolucion": "658x546"}	2026-10-29 19:17:10.919297	2026-10-29 19:20:10.611328	91824198-9cbe-4829-9dd4-fd9ae756c8d7
d8cb2009-5936-4252-94d7-4ca80fec72d9	SOP-2026-0101	SUGERENCIA_MEJora	MEDIA	Propuesta de mejora para agilizar nuestro trabajo en ventanilla	prueba	RESUELTO	{"navegador": "Google Chrome • WebRTC OK", "latenciaMs": 14, "resolucion": "2400x1181"}	2026-10-29 19:14:13.240703	2026-10-29 19:20:13.471589	91824198-9cbe-4829-9dd4-fd9ae756c8d7
4f63f5a3-69bd-492f-ad92-fdabacebbee5	SOP-2026-0103	ESCANER_OCR	URGENTE	Apoyo con cámara o escáner PDF en mi estación	ngbdfbiofgbifggbfgbifgbifgbijgfbj	RESUELTO	{"navegador": "Google Chrome • WebRTC OK", "latenciaMs": 14, "resolucion": "1745x859"}	2026-10-30 07:47:00.507905	2026-10-30 09:23:25.898006	91824198-9cbe-4829-9dd4-fd9ae756c8d7
168e2552-9e4d-46a5-977f-93c6f162314c	SOP-2026-0104	SUGERENCIA_MEJora	MEDIA	Propuesta de mejora para agilizar nuestro trabajo en ventanilla	Propagan mejor visibilidad al Usuario	RESUELTO	{"navegador": "Google Chrome • WebRTC OK", "latenciaMs": 14, "resolucion": "1745x859"}	2026-10-30 12:14:41.931502	2026-11-03 16:13:23.705135	91824198-9cbe-4829-9dd4-fd9ae756c8d7
5808fcf3-66de-4e7b-8b93-195eeb1ea870	SOP-2026-0105	ESCANER_OCR	MEDIA	Apoyo con cámara o escáner PDF en mi estación	dvzfdjivf	RESUELTO	{"navegador": "Google Chrome • WebRTC OK", "latenciaMs": 14, "resolucion": "1707x791"}	2026-11-03 16:13:50.880317	2026-11-09 14:17:38.463098	91824198-9cbe-4829-9dd4-fd9ae756c8d7
00e410e6-ba53-4f48-b4a3-dfe03033c309	SOP-2026-0106	PADRON_EXPEDIENTES	URGENTE	[TITULACIÓN] Apoyo con validación de CURP en RENAPO o corrección de nombres	kfgdkfb	RESUELTO	{"navegador": "Google Chrome • WebRTC OK", "latenciaMs": 14, "resolucion": "1707x791"}	2026-11-11 18:36:13.570561	2026-11-11 19:02:43.326916	3167cc31-232f-4dd3-b9bc-73667882aaec
61557b1a-74d3-4cdd-a15c-7717974e672f	SOP-2026-0107	PRESTAMOS_OTP	ALTA	[TITULACIÓN] Corrección de Foja, Libro de Actas o asignación de Jurado Sinodal	tfyyyrtyru	RESUELTO	{"navegador": "Google Chrome • WebRTC OK", "latenciaMs": 14, "resolucion": "1707x791"}	2026-11-11 19:01:26.103098	2026-11-11 19:02:50.541707	3167cc31-232f-4dd3-b9bc-73667882aaec
\.


--
-- Name: catalogo_carrera_id_carrera_seq; Type: SEQUENCE SET; Schema: configuracion; Owner: -
--

SELECT pg_catalog.setval('configuracion.catalogo_carrera_id_carrera_seq', 1, true);


--
-- Name: catalogo_estado_conservacion_id_estado_seq; Type: SEQUENCE SET; Schema: configuracion; Owner: -
--

SELECT pg_catalog.setval('configuracion.catalogo_estado_conservacion_id_estado_seq', 4, true);


--
-- Name: catalogo_estatus_expediente_id_estatus_seq; Type: SEQUENCE SET; Schema: configuracion; Owner: -
--

SELECT pg_catalog.setval('configuracion.catalogo_estatus_expediente_id_estatus_seq', 2, true);


--
-- Name: catalogo_estatus_prestamo_id_estatus_prestamo_seq; Type: SEQUENCE SET; Schema: configuracion; Owner: -
--

SELECT pg_catalog.setval('configuracion.catalogo_estatus_prestamo_id_estatus_prestamo_seq', 4, true);


--
-- Name: catalogo_motivo_prestamo_id_motivo_seq; Type: SEQUENCE SET; Schema: configuracion; Owner: -
--

SELECT pg_catalog.setval('configuracion.catalogo_motivo_prestamo_id_motivo_seq', 4, true);


--
-- Name: catalogo_nivel_academico_id_nivel_seq; Type: SEQUENCE SET; Schema: configuracion; Owner: -
--

SELECT pg_catalog.setval('configuracion.catalogo_nivel_academico_id_nivel_seq', 1, true);


--
-- Name: catalogo_permiso_id_permiso_seq; Type: SEQUENCE SET; Schema: configuracion; Owner: -
--

SELECT pg_catalog.setval('configuracion.catalogo_permiso_id_permiso_seq', 2, true);


--
-- Name: catalogo_rol_usuario_id_rol_seq; Type: SEQUENCE SET; Schema: configuracion; Owner: -
--

SELECT pg_catalog.setval('configuracion.catalogo_rol_usuario_id_rol_seq', 1, true);


--
-- Name: catalogo_tipo_archivo_id_tipo_archivo_seq; Type: SEQUENCE SET; Schema: configuracion; Owner: -
--

SELECT pg_catalog.setval('configuracion.catalogo_tipo_archivo_id_tipo_archivo_seq', 1, false);


--
-- Name: firma_sinodal PK_0bd0edda30790b64daf02828d1b; Type: CONSTRAINT; Schema: academico; Owner: -
--

ALTER TABLE ONLY academico.firma_sinodal
    ADD CONSTRAINT "PK_0bd0edda30790b64daf02828d1b" PRIMARY KEY (id_firma);


--
-- Name: tramite_titulacion PK_d491ddb80b5b685a0dd8a35c7ef; Type: CONSTRAINT; Schema: academico; Owner: -
--

ALTER TABLE ONLY academico.tramite_titulacion
    ADD CONSTRAINT "PK_d491ddb80b5b685a0dd8a35c7ef" PRIMARY KEY (id_tramite);


--
-- Name: expediente_auditoria PK_d873782ac6248bab17f9fbb0f6a; Type: CONSTRAINT; Schema: academico; Owner: -
--

ALTER TABLE ONLY academico.expediente_auditoria
    ADD CONSTRAINT "PK_d873782ac6248bab17f9fbb0f6a" PRIMARY KEY (id_auditoria);


--
-- Name: convenio_interoperabilidad PK_e3f42b6011b4f461dcde5c9f384; Type: CONSTRAINT; Schema: academico; Owner: -
--

ALTER TABLE ONLY academico.convenio_interoperabilidad
    ADD CONSTRAINT "PK_e3f42b6011b4f461dcde5c9f384" PRIMARY KEY (id_convenio);


--
-- Name: firma_sinodal UQ_3fea916a559d06bc38e2069c222; Type: CONSTRAINT; Schema: academico; Owner: -
--

ALTER TABLE ONLY academico.firma_sinodal
    ADD CONSTRAINT "UQ_3fea916a559d06bc38e2069c222" UNIQUE (sello_criptografico);


--
-- Name: convenio_interoperabilidad UQ_43b6b7984317d90a5e979388238; Type: CONSTRAINT; Schema: academico; Owner: -
--

ALTER TABLE ONLY academico.convenio_interoperabilidad
    ADD CONSTRAINT "UQ_43b6b7984317d90a5e979388238" UNIQUE (folio_oficio_legal);


--
-- Name: convenio_interoperabilidad UQ_ab56d36cd810a0e5c1893f1d88f; Type: CONSTRAINT; Schema: academico; Owner: -
--

ALTER TABLE ONLY academico.convenio_interoperabilidad
    ADD CONSTRAINT "UQ_ab56d36cd810a0e5c1893f1d88f" UNIQUE (api_key_hash);


--
-- Name: tramite_titulacion UQ_f9bdcec7ef0c00b76df8f991d83; Type: CONSTRAINT; Schema: academico; Owner: -
--

ALTER TABLE ONLY academico.tramite_titulacion
    ADD CONSTRAINT "UQ_f9bdcec7ef0c00b76df8f991d83" UNIQUE (folio);


--
-- Name: expediente expediente_pkey; Type: CONSTRAINT; Schema: academico; Owner: -
--

ALTER TABLE ONLY academico.expediente
    ADD CONSTRAINT expediente_pkey PRIMARY KEY (id_expediente);


--
-- Name: titulacion titulacion_id_expediente_key; Type: CONSTRAINT; Schema: academico; Owner: -
--

ALTER TABLE ONLY academico.titulacion
    ADD CONSTRAINT titulacion_id_expediente_key UNIQUE (id_expediente);


--
-- Name: titulacion titulacion_pkey; Type: CONSTRAINT; Schema: academico; Owner: -
--

ALTER TABLE ONLY academico.titulacion
    ADD CONSTRAINT titulacion_pkey PRIMARY KEY (id_titulacion);


--
-- Name: archivo_digital archivo_digital_pkey; Type: CONSTRAINT; Schema: archivo_fisico; Owner: -
--

ALTER TABLE ONLY archivo_fisico.archivo_digital
    ADD CONSTRAINT archivo_digital_pkey PRIMARY KEY (id_archivo);


--
-- Name: prestamo prestamo_folio_key; Type: CONSTRAINT; Schema: archivo_fisico; Owner: -
--

ALTER TABLE ONLY archivo_fisico.prestamo
    ADD CONSTRAINT prestamo_folio_key UNIQUE (folio);


--
-- Name: prestamo prestamo_pkey; Type: CONSTRAINT; Schema: archivo_fisico; Owner: -
--

ALTER TABLE ONLY archivo_fisico.prestamo
    ADD CONSTRAINT prestamo_pkey PRIMARY KEY (id_prestamo);


--
-- Name: ubicacion_topografica ubicacion_topografica_id_expediente_key; Type: CONSTRAINT; Schema: archivo_fisico; Owner: -
--

ALTER TABLE ONLY archivo_fisico.ubicacion_topografica
    ADD CONSTRAINT ubicacion_topografica_id_expediente_key UNIQUE (id_expediente);


--
-- Name: ubicacion_topografica ubicacion_topografica_pkey; Type: CONSTRAINT; Schema: archivo_fisico; Owner: -
--

ALTER TABLE ONLY archivo_fisico.ubicacion_topografica
    ADD CONSTRAINT ubicacion_topografica_pkey PRIMARY KEY (id_ubicacion);


--
-- Name: historial_expediente historial_expediente_pkey; Type: CONSTRAINT; Schema: auditoria; Owner: -
--

ALTER TABLE ONLY auditoria.historial_expediente
    ADD CONSTRAINT historial_expediente_pkey PRIMARY KEY (id_historial);


--
-- Name: log_actividad log_actividad_pkey; Type: CONSTRAINT; Schema: auditoria; Owner: -
--

ALTER TABLE ONLY auditoria.log_actividad
    ADD CONSTRAINT log_actividad_pkey PRIMARY KEY (id_log);


--
-- Name: catalogo_sinodales_itd PK_1d1b7353f0ef731a480d1680f22; Type: CONSTRAINT; Schema: configuracion; Owner: -
--

ALTER TABLE ONLY configuracion.catalogo_sinodales_itd
    ADD CONSTRAINT "PK_1d1b7353f0ef731a480d1680f22" PRIMARY KEY ("idSinodal");


--
-- Name: catalogo_carrera catalogo_carrera_pkey; Type: CONSTRAINT; Schema: configuracion; Owner: -
--

ALTER TABLE ONLY configuracion.catalogo_carrera
    ADD CONSTRAINT catalogo_carrera_pkey PRIMARY KEY (id_carrera);


--
-- Name: catalogo_estado_conservacion catalogo_estado_conservacion_pkey; Type: CONSTRAINT; Schema: configuracion; Owner: -
--

ALTER TABLE ONLY configuracion.catalogo_estado_conservacion
    ADD CONSTRAINT catalogo_estado_conservacion_pkey PRIMARY KEY (id_estado);


--
-- Name: catalogo_estatus_expediente catalogo_estatus_expediente_pkey; Type: CONSTRAINT; Schema: configuracion; Owner: -
--

ALTER TABLE ONLY configuracion.catalogo_estatus_expediente
    ADD CONSTRAINT catalogo_estatus_expediente_pkey PRIMARY KEY (id_estatus);


--
-- Name: catalogo_estatus_prestamo catalogo_estatus_prestamo_pkey; Type: CONSTRAINT; Schema: configuracion; Owner: -
--

ALTER TABLE ONLY configuracion.catalogo_estatus_prestamo
    ADD CONSTRAINT catalogo_estatus_prestamo_pkey PRIMARY KEY (id_estatus_prestamo);


--
-- Name: catalogo_motivo_prestamo catalogo_motivo_prestamo_pkey; Type: CONSTRAINT; Schema: configuracion; Owner: -
--

ALTER TABLE ONLY configuracion.catalogo_motivo_prestamo
    ADD CONSTRAINT catalogo_motivo_prestamo_pkey PRIMARY KEY (id_motivo);


--
-- Name: catalogo_nivel_academico catalogo_nivel_academico_pkey; Type: CONSTRAINT; Schema: configuracion; Owner: -
--

ALTER TABLE ONLY configuracion.catalogo_nivel_academico
    ADD CONSTRAINT catalogo_nivel_academico_pkey PRIMARY KEY (id_nivel);


--
-- Name: catalogo_permiso catalogo_permiso_pkey; Type: CONSTRAINT; Schema: configuracion; Owner: -
--

ALTER TABLE ONLY configuracion.catalogo_permiso
    ADD CONSTRAINT catalogo_permiso_pkey PRIMARY KEY (id_permiso);


--
-- Name: catalogo_rol_usuario catalogo_rol_usuario_pkey; Type: CONSTRAINT; Schema: configuracion; Owner: -
--

ALTER TABLE ONLY configuracion.catalogo_rol_usuario
    ADD CONSTRAINT catalogo_rol_usuario_pkey PRIMARY KEY (id_rol);


--
-- Name: catalogo_tipo_archivo catalogo_tipo_archivo_pkey; Type: CONSTRAINT; Schema: configuracion; Owner: -
--

ALTER TABLE ONLY configuracion.catalogo_tipo_archivo
    ADD CONSTRAINT catalogo_tipo_archivo_pkey PRIMARY KEY (id_tipo_archivo);


--
-- Name: rol_permiso rol_permiso_pkey; Type: CONSTRAINT; Schema: configuracion; Owner: -
--

ALTER TABLE ONLY configuracion.rol_permiso
    ADD CONSTRAINT rol_permiso_pkey PRIMARY KEY (id_rol, id_permiso);


--
-- Name: notificacion_usuario PK_84adcc43af27cade00090178959; Type: CONSTRAINT; Schema: identidad; Owner: -
--

ALTER TABLE ONLY identidad.notificacion_usuario
    ADD CONSTRAINT "PK_84adcc43af27cade00090178959" PRIMARY KEY (id_notificacion);


--
-- Name: alerta_seguridad PK_bce1c1eb1dda432ccbaee5fad64; Type: CONSTRAINT; Schema: identidad; Owner: -
--

ALTER TABLE ONLY identidad.alerta_seguridad
    ADD CONSTRAINT "PK_bce1c1eb1dda432ccbaee5fad64" PRIMARY KEY (id_alerta);


--
-- Name: persona persona_curp_key; Type: CONSTRAINT; Schema: identidad; Owner: -
--

ALTER TABLE ONLY identidad.persona
    ADD CONSTRAINT persona_curp_key UNIQUE (curp);


--
-- Name: persona persona_pkey; Type: CONSTRAINT; Schema: identidad; Owner: -
--

ALTER TABLE ONLY identidad.persona
    ADD CONSTRAINT persona_pkey PRIMARY KEY (id_persona);


--
-- Name: persona persona_rfc_key; Type: CONSTRAINT; Schema: identidad; Owner: -
--

ALTER TABLE ONLY identidad.persona
    ADD CONSTRAINT persona_rfc_key UNIQUE (rfc);


--
-- Name: usuario usuario_email_key; Type: CONSTRAINT; Schema: identidad; Owner: -
--

ALTER TABLE ONLY identidad.usuario
    ADD CONSTRAINT usuario_email_key UNIQUE (email);


--
-- Name: usuario usuario_pkey; Type: CONSTRAINT; Schema: identidad; Owner: -
--

ALTER TABLE ONLY identidad.usuario
    ADD CONSTRAINT usuario_pkey PRIMARY KEY (id_usuario);


--
-- Name: usuario usuario_uid_firebase_key; Type: CONSTRAINT; Schema: identidad; Owner: -
--

ALTER TABLE ONLY identidad.usuario
    ADD CONSTRAINT usuario_uid_firebase_key UNIQUE (uid_firebase);


--
-- Name: mensajes_soporte PK_63f834949a95f9eb80b92382311; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mensajes_soporte
    ADD CONSTRAINT "PK_63f834949a95f9eb80b92382311" PRIMARY KEY (id_mensaje);


--
-- Name: tickets_soporte PK_e5dd2f82f1213b4ac0fb5f899de; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tickets_soporte
    ADD CONSTRAINT "PK_e5dd2f82f1213b4ac0fb5f899de" PRIMARY KEY (id_ticket);


--
-- Name: tickets_soporte UQ_5b3d74ef27a27b7022d6ec5b335; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tickets_soporte
    ADD CONSTRAINT "UQ_5b3d74ef27a27b7022d6ec5b335" UNIQUE (folio);


--
-- Name: idx_estadisticas_dashboard; Type: INDEX; Schema: auditoria; Owner: -
--

CREATE UNIQUE INDEX idx_estadisticas_dashboard ON auditoria.vista_estadisticas_dashboard USING btree (id_dashboard);


--
-- Name: idx_log_detalles; Type: INDEX; Schema: auditoria; Owner: -
--

CREATE INDEX idx_log_detalles ON auditoria.log_actividad USING gin (detalles_cambio);


--
-- Name: expediente trg_auditoria_expediente; Type: TRIGGER; Schema: academico; Owner: -
--

CREATE TRIGGER trg_auditoria_expediente AFTER INSERT OR DELETE OR UPDATE ON academico.expediente FOR EACH ROW EXECUTE FUNCTION auditoria.fn_auditoria_universal();


--
-- Name: expediente trg_expediente_actualizacion; Type: TRIGGER; Schema: academico; Owner: -
--

CREATE TRIGGER trg_expediente_actualizacion BEFORE UPDATE ON academico.expediente FOR EACH ROW EXECUTE FUNCTION auditoria.fn_actualizar_timestamp();


--
-- Name: expediente trg_respaldo_expediente; Type: TRIGGER; Schema: academico; Owner: -
--

CREATE TRIGGER trg_respaldo_expediente AFTER DELETE OR UPDATE ON academico.expediente FOR EACH ROW EXECUTE FUNCTION auditoria.fn_respaldo_historico_expediente();


--
-- Name: prestamo trg_prestamo_actualizacion; Type: TRIGGER; Schema: archivo_fisico; Owner: -
--

CREATE TRIGGER trg_prestamo_actualizacion BEFORE UPDATE ON archivo_fisico.prestamo FOR EACH ROW EXECUTE FUNCTION auditoria.fn_actualizar_timestamp();


--
-- Name: firma_sinodal FK_263ac42559a622b3b9683ab4120; Type: FK CONSTRAINT; Schema: academico; Owner: -
--

ALTER TABLE ONLY academico.firma_sinodal
    ADD CONSTRAINT "FK_263ac42559a622b3b9683ab4120" FOREIGN KEY (id_usuario_sinodal) REFERENCES configuracion.catalogo_sinodales_itd("idSinodal");


--
-- Name: expediente FK_31d5bed2c7d715a60e4e81d8b7a; Type: FK CONSTRAINT; Schema: academico; Owner: -
--

ALTER TABLE ONLY academico.expediente
    ADD CONSTRAINT "FK_31d5bed2c7d715a60e4e81d8b7a" FOREIGN KEY (id_nivel) REFERENCES configuracion.catalogo_nivel_academico(id_nivel);


--
-- Name: tramite_titulacion FK_3ab918584aab5de39d792516122; Type: FK CONSTRAINT; Schema: academico; Owner: -
--

ALTER TABLE ONLY academico.tramite_titulacion
    ADD CONSTRAINT "FK_3ab918584aab5de39d792516122" FOREIGN KEY (id_usuario_solicitante) REFERENCES identidad.usuario(id_usuario);


--
-- Name: expediente FK_65a7bf32c00e416b674c5a91654; Type: FK CONSTRAINT; Schema: academico; Owner: -
--

ALTER TABLE ONLY academico.expediente
    ADD CONSTRAINT "FK_65a7bf32c00e416b674c5a91654" FOREIGN KEY (id_estatus) REFERENCES configuracion.catalogo_estatus_expediente(id_estatus);


--
-- Name: tramite_titulacion FK_7135953632e666ab37add6a4e0a; Type: FK CONSTRAINT; Schema: academico; Owner: -
--

ALTER TABLE ONLY academico.tramite_titulacion
    ADD CONSTRAINT "FK_7135953632e666ab37add6a4e0a" FOREIGN KEY (id_expediente) REFERENCES academico.expediente(id_expediente);


--
-- Name: titulacion FK_8ef3fa08b5b16bb591fe9870a6d; Type: FK CONSTRAINT; Schema: academico; Owner: -
--

ALTER TABLE ONLY academico.titulacion
    ADD CONSTRAINT "FK_8ef3fa08b5b16bb591fe9870a6d" FOREIGN KEY (id_expediente) REFERENCES academico.expediente(id_expediente);


--
-- Name: firma_sinodal FK_9fcd4be77ede4728668cd3d0ba0; Type: FK CONSTRAINT; Schema: academico; Owner: -
--

ALTER TABLE ONLY academico.firma_sinodal
    ADD CONSTRAINT "FK_9fcd4be77ede4728668cd3d0ba0" FOREIGN KEY (id_tramite) REFERENCES academico.tramite_titulacion(id_tramite);


--
-- Name: expediente_auditoria FK_aa62a843c7c0eb9c903393aa9db; Type: FK CONSTRAINT; Schema: academico; Owner: -
--

ALTER TABLE ONLY academico.expediente_auditoria
    ADD CONSTRAINT "FK_aa62a843c7c0eb9c903393aa9db" FOREIGN KEY (id_usuario_accion) REFERENCES identidad.usuario(id_usuario);


--
-- Name: expediente_auditoria FK_bdafc31ae9145f067a1222ad835; Type: FK CONSTRAINT; Schema: academico; Owner: -
--

ALTER TABLE ONLY academico.expediente_auditoria
    ADD CONSTRAINT "FK_bdafc31ae9145f067a1222ad835" FOREIGN KEY (id_expediente) REFERENCES academico.expediente(id_expediente);


--
-- Name: expediente FK_c42eb49677f4fb5ab3492e9300e; Type: FK CONSTRAINT; Schema: academico; Owner: -
--

ALTER TABLE ONLY academico.expediente
    ADD CONSTRAINT "FK_c42eb49677f4fb5ab3492e9300e" FOREIGN KEY (id_persona) REFERENCES identidad.persona(id_persona);


--
-- Name: expediente FK_eca77fca5d14ab1e8a9b02f42b2; Type: FK CONSTRAINT; Schema: academico; Owner: -
--

ALTER TABLE ONLY academico.expediente
    ADD CONSTRAINT "FK_eca77fca5d14ab1e8a9b02f42b2" FOREIGN KEY (id_carrera) REFERENCES configuracion.catalogo_carrera(id_carrera);


--
-- Name: prestamo FK_2ead41c0019dee91af71937ff05; Type: FK CONSTRAINT; Schema: archivo_fisico; Owner: -
--

ALTER TABLE ONLY archivo_fisico.prestamo
    ADD CONSTRAINT "FK_2ead41c0019dee91af71937ff05" FOREIGN KEY (id_estatus_prestamo) REFERENCES configuracion.catalogo_estatus_prestamo(id_estatus_prestamo);


--
-- Name: ubicacion_topografica FK_5ddcc3133e79b80ba936e33b34a; Type: FK CONSTRAINT; Schema: archivo_fisico; Owner: -
--

ALTER TABLE ONLY archivo_fisico.ubicacion_topografica
    ADD CONSTRAINT "FK_5ddcc3133e79b80ba936e33b34a" FOREIGN KEY (id_expediente) REFERENCES academico.expediente(id_expediente);


--
-- Name: prestamo FK_77f32897f339e0c0c9e11d5a743; Type: FK CONSTRAINT; Schema: archivo_fisico; Owner: -
--

ALTER TABLE ONLY archivo_fisico.prestamo
    ADD CONSTRAINT "FK_77f32897f339e0c0c9e11d5a743" FOREIGN KEY (id_usuario_solicitante) REFERENCES identidad.usuario(id_usuario);


--
-- Name: archivo_digital FK_7c46a5555170700c0b50ecd6283; Type: FK CONSTRAINT; Schema: archivo_fisico; Owner: -
--

ALTER TABLE ONLY archivo_fisico.archivo_digital
    ADD CONSTRAINT "FK_7c46a5555170700c0b50ecd6283" FOREIGN KEY (id_usuario_subio) REFERENCES identidad.usuario(id_usuario);


--
-- Name: prestamo FK_7f4a1d587adcf7a4f44b265dc78; Type: FK CONSTRAINT; Schema: archivo_fisico; Owner: -
--

ALTER TABLE ONLY archivo_fisico.prestamo
    ADD CONSTRAINT "FK_7f4a1d587adcf7a4f44b265dc78" FOREIGN KEY (id_expediente) REFERENCES academico.expediente(id_expediente);


--
-- Name: archivo_digital FK_cb8b29b6012cfe5825a264ac9ad; Type: FK CONSTRAINT; Schema: archivo_fisico; Owner: -
--

ALTER TABLE ONLY archivo_fisico.archivo_digital
    ADD CONSTRAINT "FK_cb8b29b6012cfe5825a264ac9ad" FOREIGN KEY (id_expediente) REFERENCES academico.expediente(id_expediente);


--
-- Name: prestamo FK_d925600178996bf0e6c16ec7d53; Type: FK CONSTRAINT; Schema: archivo_fisico; Owner: -
--

ALTER TABLE ONLY archivo_fisico.prestamo
    ADD CONSTRAINT "FK_d925600178996bf0e6c16ec7d53" FOREIGN KEY (id_estado_conservacion_retorno) REFERENCES configuracion.catalogo_estado_conservacion(id_estado);


--
-- Name: prestamo FK_e43e69e22a431e03eff2445405c; Type: FK CONSTRAINT; Schema: archivo_fisico; Owner: -
--

ALTER TABLE ONLY archivo_fisico.prestamo
    ADD CONSTRAINT "FK_e43e69e22a431e03eff2445405c" FOREIGN KEY (id_motivo) REFERENCES configuracion.catalogo_motivo_prestamo(id_motivo);


--
-- Name: ubicacion_topografica FK_e4ffd667f29b8f5f5cd9fc672f6; Type: FK CONSTRAINT; Schema: archivo_fisico; Owner: -
--

ALTER TABLE ONLY archivo_fisico.ubicacion_topografica
    ADD CONSTRAINT "FK_e4ffd667f29b8f5f5cd9fc672f6" FOREIGN KEY (id_estado_conservacion) REFERENCES configuracion.catalogo_estado_conservacion(id_estado);


--
-- Name: prestamo FK_e950bdb04bcb94f8a82a2e613b6; Type: FK CONSTRAINT; Schema: archivo_fisico; Owner: -
--

ALTER TABLE ONLY archivo_fisico.prestamo
    ADD CONSTRAINT "FK_e950bdb04bcb94f8a82a2e613b6" FOREIGN KEY (id_usuario_autoriza) REFERENCES identidad.usuario(id_usuario);


--
-- Name: archivo_digital FK_f4ec725b0320fd82812c72a7397; Type: FK CONSTRAINT; Schema: archivo_fisico; Owner: -
--

ALTER TABLE ONLY archivo_fisico.archivo_digital
    ADD CONSTRAINT "FK_f4ec725b0320fd82812c72a7397" FOREIGN KEY (id_tipo_archivo) REFERENCES configuracion.catalogo_tipo_archivo(id_tipo_archivo);


--
-- Name: log_actividad fk_log_usuario; Type: FK CONSTRAINT; Schema: auditoria; Owner: -
--

ALTER TABLE ONLY auditoria.log_actividad
    ADD CONSTRAINT fk_log_usuario FOREIGN KEY (id_usuario) REFERENCES identidad.usuario(id_usuario) ON DELETE SET NULL;


--
-- Name: usuario FK_3628e9894c4b014d61a01cb21dd; Type: FK CONSTRAINT; Schema: identidad; Owner: -
--

ALTER TABLE ONLY identidad.usuario
    ADD CONSTRAINT "FK_3628e9894c4b014d61a01cb21dd" FOREIGN KEY (id_rol) REFERENCES configuracion.catalogo_rol_usuario(id_rol);


--
-- Name: alerta_seguridad FK_508fe262c6012b4acccf18e1858; Type: FK CONSTRAINT; Schema: identidad; Owner: -
--

ALTER TABLE ONLY identidad.alerta_seguridad
    ADD CONSTRAINT "FK_508fe262c6012b4acccf18e1858" FOREIGN KEY (id_usuario_sospechoso) REFERENCES identidad.usuario(id_usuario);


--
-- Name: notificacion_usuario FK_ed10cdfb81ef2bfdc194d0bc6c3; Type: FK CONSTRAINT; Schema: identidad; Owner: -
--

ALTER TABLE ONLY identidad.notificacion_usuario
    ADD CONSTRAINT "FK_ed10cdfb81ef2bfdc194d0bc6c3" FOREIGN KEY (id_usuario_destino) REFERENCES identidad.usuario(id_usuario);


--
-- Name: mensajes_soporte FK_3f8ee440f41cdb339e7dfe9234d; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mensajes_soporte
    ADD CONSTRAINT "FK_3f8ee440f41cdb339e7dfe9234d" FOREIGN KEY (id_ticket) REFERENCES public.tickets_soporte(id_ticket) ON DELETE CASCADE;


--
-- Name: mensajes_soporte FK_9437e65be121d9bfd882af9f35a; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mensajes_soporte
    ADD CONSTRAINT "FK_9437e65be121d9bfd882af9f35a" FOREIGN KEY (id_usuario_emisor) REFERENCES identidad.usuario(id_usuario);


--
-- Name: tickets_soporte FK_c98f1d06753ea0421278fd02bc7; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tickets_soporte
    ADD CONSTRAINT "FK_c98f1d06753ea0421278fd02bc7" FOREIGN KEY (id_usuario_reporta) REFERENCES identidad.usuario(id_usuario);


--
-- Name: vista_estadisticas_dashboard; Type: MATERIALIZED VIEW DATA; Schema: auditoria; Owner: -
--

REFRESH MATERIALIZED VIEW auditoria.vista_estadisticas_dashboard;


--
-- PostgreSQL database dump complete
--

\unrestrict GivG2vvpJgdaqbyysfopeIYfUngRZI0sAOHLaaU67iVqR0kYRlXneXfEB6A91Ss

