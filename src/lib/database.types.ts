/**
 * Tipos de la base de datos. Se mantienen A MANO, al ritmo de las migraciones
 * de `supabase/migrations/`. Si cambias una tabla, cambia también este archivo.
 */

export type Moneda = "COP" | "USD";
export type PacienteTipo = "individual" | "pareja" | "adolescente" | "nino";
export type PacienteEstado = "activo" | "seguimiento" | "inactivo" | "inactivo_sin_pagar" | "remitido";
export type Modalidad = "online" | "presencial";
export type PlanTrabajo = "si" | "no" | "no_aplica";
export type SesionAsistencia = "realizada" | "pendiente" | "perdida";
export type SesionPago = "pagada" | "paquete" | "sin_pagar" | "no_aplica";
export type SesionOrigen = "excel" | "crm";
export type RelacionEmergencia = "mama" | "papa" | "esposo" | "hijo" | "otro";
export type FacturaEstado = "emitida" | "pagada" | "anulada";
/** Ver la migración `…0011`: cobro pendiente o documento de un pago recibido. */
export type FacturaTipo = "cuenta_cobro" | "factura";
export type HistoriaOrigen = "crm" | "word";
export type NotaEstado = "borrador" | "firmada";
export type ObjetivoEstado = "pendiente" | "en_curso" | "trabajado";
export type NotaFormato = "ser_elemental" | "soap" | "dap";
export type HistoriaEstado = "completa" | "incompleta" | "por_revisar";

type Tabla<Row, Opcionales extends keyof Row = never> = {
  Row: Row;
  Insert: Omit<Row, Opcionales> & Partial<Pick<Row, Opcionales>>;
  Update: Partial<Row>;
  Relationships: [];
};

export type Profile = {
  id: string;
  nombre: string | null;
  activo: boolean;
  created_at: string;
  updated_at: string;
};

export type GrupoWhatsapp = { id: number; nombre: string; activo: boolean };

export type PlanMembresia = {
  id: number;
  nombre: string;
  precio: number;
  moneda: Moneda;
  periodicidad: string | null;
  activo: boolean;
};

export type Paciente = {
  id: string;
  numero: number | null;
  excel_fila: number | null;
  nombre_completo: string;
  tipo: PacienteTipo;
  pais: string | null;
  telefono: string | null;
  email: string | null;
  grupo_whatsapp_id: number | null;
  estado: PacienteEstado;
  modalidad: Modalidad | null;
  fecha_inicio: string | null;
  fecha_inicio_texto: string | null;
  ultima_sesion: string | null;
  plan_trabajo_enviado: PlanTrabajo | null;
  consentimiento: boolean;
  es_miembro: boolean;
  correo_membresia_enviado: boolean;
  plan_membresia_id: number | null;
  flyer_enviado: boolean;
  flyer_enviado_el: string | null;
  no_contactar: boolean;
  no_contactar_motivo: string | null;
  notas: string | null;
  emergencia_nombre: string | null;
  emergencia_telefono: string | null;
  emergencia_relacion: RelacionEmergencia | null;
  emergencia_relacion_otra: string | null;
  documento: string | null;
  busqueda: string;
  created_at: string;
  updated_at: string;
};

export type PacienteTarifa = { paciente_id: string; anio: number; valor: number; moneda: Moneda };

export type Sesion = {
  id: string;
  paciente_id: string;
  numero: number;
  fecha: string | null;
  asistencia: SesionAsistencia;
  pago: SesionPago;
  valor: number | null;
  moneda: Moneda | null;
  nota: string | null;
  origen: SesionOrigen;
  created_at: string;
  updated_at: string;
};

/** Vista `pacientes_listado`: paciente + nombre del grupo + contadores de sesiones. */
export type PacienteListado = Paciente & {
  grupo_whatsapp: string | null;
  sesiones_total: number;
  sesiones_realizadas: number;
  sesiones_por_cobrar: number;
  sesiones_prepagadas: number;
  sesiones_perdidas: number;
};

/** Empresa que factura. `datos` tiene la forma del tipo `Emisor` de `lib/facturas/tipos.ts`. */
export type EmisorFila = { clave: string; datos: unknown; orden: number; activo: boolean; updated_at: string };

export type Factura = {
  id: string;
  emisor_clave: string;
  paciente_id: string | null;
  tipo: FacturaTipo;
  /** Cuenta de cobro de la que se generó esta factura. */
  cuenta_cobro_id: string | null;
  numero: string;
  anio: number;
  consecutivo: number;
  fecha: string;
  moneda: Moneda;
  total: number;
  /** «Fotos» del momento de emitir (ver `lib/facturas/tipos.ts`). */
  cliente: unknown;
  emisor: unknown;
  items: unknown;
  notas: string | null;
  estado: FacturaEstado;
  pagada_el: string | null;
  anulada_el: string | null;
  anulada_motivo: string | null;
  creada_por: string | null;
  created_at: string;
  updated_at: string;
};

/** Vista `facturas_listado`. */
export type FacturaListado = Pick<
  Factura,
  | "id" | "numero" | "fecha" | "emisor_clave" | "paciente_id" | "moneda" | "total" | "estado" | "pagada_el" | "created_at"
  | "tipo" | "cuenta_cobro_id"
> & { cliente_nombre: string | null; paciente_nombre: string | null; busqueda: string };

/** Historia clínica: 1:1 con el paciente (ver la migración `…0010`). */
export type Historia = {
  paciente_id: string;
  numero: number;
  fecha_nacimiento: string | null;
  edad_texto: string | null;
  direccion: string | null;
  seguridad_social: string | null;
  estado_civil: string | null;
  escolaridad: string | null;
  ocupacion: string | null;
  remision: string | null;
  enfermedades: string | null;
  profesional: string;
  fecha_consulta: string | null;
  fecha_consulta_texto: string | null;
  motivo_consulta: string | null;
  antecedentes: string | null;
  nucleo_familiar: string | null;
  relaciones_sociales: string | null;
  relaciones_profesionales: string | null;
  metas_personales: string | null;
  metas_laborales: string | null;
  concepto_general: string | null;
  herramientas_apoyo: string | null;
  origen: HistoriaOrigen;
  archivo_origen: string | null;
  /** Párrafos del Word original (`ParrafoOrigen[]` en `lib/importacion/historia-word.ts`). */
  texto_origen: unknown;
  /** Lista de textos: lo que la importación no pudo resolver sola. */
  avisos: unknown;
  revisada_el: string | null;
  created_at: string;
  updated_at: string;
};

export type HistoriaNota = {
  id: string;
  paciente_id: string;
  sesion_id: string | null;
  numero: number;
  fecha: string | null;
  fecha_texto: string | null;
  hora: string | null;
  duracion_min: number | null;
  modalidad: Modalidad | null;
  formato: NotaFormato;
  /** Textos de la nota; las claves dependen del formato (`lib/historias/formatos.ts`). */
  campos: Record<string, string>;
  objetivos: string[];
  estado: NotaEstado;
  firmada_el: string | null;
  firmada_por: string | null;
  firmada_nombre: string | null;
  origen: HistoriaOrigen;
  encabezado_origen: string | null;
  creada_por: string | null;
  created_at: string;
  updated_at: string;
};

export type HistoriaAdenda = {
  id: string;
  nota_id: string;
  texto: string;
  autor: string | null;
  autor_nombre: string | null;
  created_at: string;
};

export type HistoriaObjetivo = {
  id: string;
  paciente_id: string;
  nombre: string;
  estado: ObjetivoEstado;
  orden: number;
  created_at: string;
  updated_at: string;
};

export type HistoriaAdjunto = {
  id: string;
  paciente_id: string;
  nombre: string;
  ruta: string;
  tipo: string | null;
  tamano: number | null;
  subido_por: string | null;
  created_at: string;
};

export type HistoriaCambio = {
  id: number;
  paciente_id: string;
  cuando: string;
  usuario: string | null;
  usuario_nombre: string;
  accion: string;
  campo: string | null;
  detalle: string;
  anterior: string | null;
};

/** Vista `historias_listado`. */
export type HistoriaListado = {
  paciente_id: string;
  numero: number;
  origen: HistoriaOrigen;
  archivo_origen: string | null;
  revisada_el: string | null;
  created_at: string;
  nombre_completo: string;
  documento: string | null;
  paciente_estado: PacienteEstado;
  busqueda: string;
  notas_total: number;
  notas_firmadas: number;
  notas_borrador: number;
  ultima_nota: string | null;
  secciones_vacias: number;
  avisos_total: number;
  estado: HistoriaEstado;
};

/** Vista `pacientes_facetas`: cuántos pacientes hay por valor de cada filtro. */
export type PortadaOrigen = "enlace" | "archivo" | "subida";
export type HerramientaEstado = "sin_empezar" | "en_curso" | "finalizado";

export type Herramienta = {
  id: string;
  titulo: string;
  autores: string[];
  temas: string[];
  tipo: string | null;
  ubicacion: string | null;
  estado: HerramientaEstado | null;
  contenido: string;
  busqueda: string;
  portada_ruta: string | null;
  portada_origen: PortadaOrigen | null;
  portada_archivo_id: string | null;
  creada_por: string | null;
  created_at: string;
  updated_at: string;
};

export type HerramientaArchivo = {
  id: string;
  herramienta_id: string;
  nombre: string;
  ruta: string;
  tipo: string | null;
  tamano: number | null;
  subido_por: string | null;
  created_at: string;
};

export type HerramientaExtracto = {
  id: string;
  herramienta_id: string;
  titulo: string;
  posicion: string | null;
  tipo: string | null;
  contenido: string;
  created_at: string;
  updated_at: string;
};

export type HerramientaListado = Pick<
  Herramienta,
  "id" | "titulo" | "autores" | "temas" | "tipo" | "ubicacion" | "estado" | "busqueda" | "portada_ruta" | "portada_origen" | "created_at" | "updated_at"
> & { archivos_total: number; extractos_total: number; tiene_contenido: boolean };

export type PacienteFaceta = { faceta: string; valor: string | null; total: number };

export type CitaEstado = "programada" | "cancelada" | "realizada" | "no_asistio";
export type CitaOrigen = "crm" | "reserva" | "calendly";

export type Cita = {
  id: string;
  paciente_id: string;
  inicio: string;
  fin: string;
  zona_horaria: string;
  estado: CitaEstado;
  origen: CitaOrigen;
  notas: string | null;
  zoom_reunion_id: string | null;
  zoom_enlace: string | null;
  google_evento_id: string | null;
  recordatorio_enviado_en: string | null;
  cancelada_en: string | null;
  creada_por: string | null;
  created_at: string;
  updated_at: string;
};

export type SuscripcionPush = {
  id: string;
  perfil_id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  dispositivo: string | null;
  created_at: string;
};

/** Vista `citas_agenda`: la cita con el nombre y contacto del paciente. */
export type CitaAgenda = Cita & {
  paciente_nombre: string;
  paciente_email: string | null;
  paciente_telefono: string | null;
  paciente_pais: string | null;
};

export type Database = {
  public: {
    Tables: {
      profiles: Tabla<Profile, "nombre" | "activo" | "created_at" | "updated_at">;
      grupos_whatsapp: Tabla<GrupoWhatsapp, "id" | "activo">;
      planes_membresia: Tabla<PlanMembresia, "id" | "moneda" | "periodicidad" | "activo">;
      pacientes: Tabla<Paciente, Exclude<keyof Paciente, "nombre_completo">>;
      paciente_tarifas: Tabla<PacienteTarifa, "moneda">;
      emisores: Tabla<EmisorFila, "orden" | "activo" | "updated_at">;
      facturas: { Row: Factura; Insert: never; Update: never; Relationships: [] };
      factura_sesiones: {
        Row: { factura_id: string; sesion_id: string };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      sesiones: Tabla<
        Sesion,
        "id" | "fecha" | "valor" | "moneda" | "nota" | "origen" | "created_at" | "updated_at"
      >;
      historias: Tabla<Historia, Exclude<keyof Historia, "paciente_id">>;
      historia_notas: Tabla<HistoriaNota, Exclude<keyof HistoriaNota, "paciente_id" | "numero">>;
      historia_adendas: Tabla<HistoriaAdenda, "id" | "autor" | "autor_nombre" | "created_at">;
      historia_objetivos: Tabla<HistoriaObjetivo, "id" | "estado" | "orden" | "created_at" | "updated_at">;
      historia_adjuntos: Tabla<HistoriaAdjunto, "id" | "tipo" | "tamano" | "subido_por" | "created_at">;
      historia_cambios: { Row: HistoriaCambio; Insert: never; Update: never; Relationships: [] };
      herramientas: Tabla<
        Herramienta,
        "id" | "autores" | "temas" | "tipo" | "ubicacion" | "estado" | "contenido" | "busqueda" | "creada_por" | "created_at" | "updated_at"
        | "portada_ruta" | "portada_origen" | "portada_archivo_id"
      >;
      herramienta_archivos: Tabla<HerramientaArchivo, "id" | "tipo" | "tamano" | "subido_por" | "created_at">;
      herramienta_extractos: Tabla<HerramientaExtracto, "id" | "posicion" | "tipo" | "contenido" | "created_at" | "updated_at">;
      citas: Tabla<Cita, Exclude<keyof Cita, "paciente_id" | "inicio" | "fin">>;
      suscripciones_push: Tabla<SuscripcionPush, "id" | "perfil_id" | "dispositivo" | "created_at">;
    };
    Views: {
      pacientes_listado: { Row: PacienteListado; Relationships: [] };
      pacientes_facetas: { Row: PacienteFaceta; Relationships: [] };
      facturas_listado: { Row: FacturaListado; Relationships: [] };
      sesiones_por_facturar: { Row: Sesion; Relationships: [] };
      historias_listado: { Row: HistoriaListado; Relationships: [] };
      herramientas_listado: { Row: HerramientaListado; Relationships: [] };
      herramientas_temas: { Row: { tema: string; total: number }; Relationships: [] };
      citas_agenda: { Row: CitaAgenda; Relationships: [] };
    };
    Functions: {
      registrar_sesion: {
        Args: {
          p_paciente: string;
          p_fecha: string;
          p_asistencia: SesionAsistencia;
          p_pago: SesionPago;
          p_nota?: string | null;
        };
        Returns: string;
      };
      emitir_factura: {
        Args: {
          p_emisor: string;
          p_paciente: string | null;
          p_fecha: string;
          p_cliente: unknown;
          p_items: unknown;
          p_notas?: string | null;
          p_sesiones?: string[];
          p_tipo?: FacturaTipo;
          p_pagada_el?: string | null;
        };
        Returns: string;
      };
      facturar_cuenta_cobro: { Args: { p_cuenta: string; p_fecha?: string | null }; Returns: string };
      marcar_factura_pagada: { Args: { p_factura: string; p_fecha?: string }; Returns: undefined };
      reabrir_factura: { Args: { p_factura: string }; Returns: undefined };
      anular_factura: { Args: { p_factura: string; p_motivo: string }; Returns: undefined };
      facturas_totales: {
        Args: {
          p_desde?: string | null;
          p_hasta?: string | null;
          p_emisor?: string | null;
          p_estado?: FacturaEstado | null;
          p_busqueda?: string | null;
          p_paciente?: string | null;
          p_tipo?: FacturaTipo | null;
        };
        Returns: { moneda: Moneda; cantidad: number; total: number }[];
      };
      registrar_paquete: {
        Args: { p_paciente: string; p_cantidad: number; p_nota?: string | null };
        Returns: number;
      };
      crear_nota: { Args: { p_paciente: string; p_fecha: string }; Returns: string };
      firmar_nota: { Args: { p_nota: string; p_pago?: SesionPago | null }; Returns: undefined };
      confirmar_importacion: { Args: { p_paciente: string }; Returns: undefined };
      registrar_exportacion: { Args: { p_paciente: string; p_detalle: string }; Returns: undefined };
      suscripciones_push_destino: {
        Args: Record<string, never>;
        Returns: { endpoint: string; p256dh: string; auth: string }[];
      };
      eliminar_suscripcion_push: { Args: { p_endpoint: string }; Returns: undefined };
    };
    Enums: {
      moneda: Moneda;
      paciente_tipo: PacienteTipo;
      paciente_estado: PacienteEstado;
      modalidad: Modalidad;
      plan_trabajo: PlanTrabajo;
      sesion_asistencia: SesionAsistencia;
      sesion_pago: SesionPago;
      sesion_origen: SesionOrigen;
      factura_estado: FacturaEstado;
      factura_tipo: FacturaTipo;
      historia_origen: HistoriaOrigen;
      nota_estado: NotaEstado;
      objetivo_estado: ObjetivoEstado;
      herramienta_estado: HerramientaEstado;
      cita_estado: CitaEstado;
      cita_origen: CitaOrigen;
    };
    CompositeTypes: Record<string, never>;
  };
};
