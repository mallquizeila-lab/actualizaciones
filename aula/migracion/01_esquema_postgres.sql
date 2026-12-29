-- Esquema Postgres de ProfeTok (Fase A). Traducido de SQLite. Booleanos = enteros 0/1 (no toca la logica de la app).

create table ajustes (
  k text primary key,
  v text
);

create table alumnos (
  id bigint generated always as identity primary key,
  aula_id bigint,
  colegio_id bigint,
  nombres text,
  apellidos text,
  foto text,
  nacimiento text,
  dni text,
  notas_salud text,
  consentimiento bigint default 0,
  codigo text,
  creado text default to_char((now() at time zone 'utc'),'YYYY-MM-DD HH24:MI:SS'),
  pago_monto double precision default 0,
  pago_dia bigint default 5,
  pago_vence text,
  pago_baja text,
  pago_color text,
  codigo_inst text,
  turno text,
  especialidad_id bigint
);

create table asist_fam (
  evento_id bigint,
  padre_id bigint,
  alumno_id bigint,
  rsvp text,
  asistio bigint,
  primary key (evento_id, padre_id)
);

create table asist_personal (
  usuario_id bigint,
  colegio_id bigint,
  fecha text,
  estado text,
  hora text,
  salida text,
  unique(usuario_id, fecha)
);

create table asistencia (
  aula_id bigint,
  alumno_id bigint,
  fecha text,
  estado text,
  hora text,
  salida text,
  primary key (alumno_id, fecha)
);

create table asistente (
  id bigint generated always as identity primary key,
  usuario_id bigint,
  rol text,
  texto text,
  creado text default to_char((now() at time zone 'utc'),'YYYY-MM-DD HH24:MI:SS')
);

create table auditoria (
  id bigint generated always as identity primary key,
  usuario_id bigint,
  accion text,
  detalle text,
  fecha text default to_char((now() at time zone 'utc'),'YYYY-MM-DD HH24:MI:SS')
);

create table aulas (
  id bigint generated always as identity primary key,
  colegio_id bigint,
  docente_id bigint,
  nombre text,
  nivel text,
  grado text,
  seccion text,
  escala text default 'letras',
  meet text,
  horario text,
  creado text default to_char((now() at time zone 'utc'),'YYYY-MM-DD HH24:MI:SS'),
  docente_nombre text,
  periodos bigint default 4,
  vacacional bigint default 0,
  contenido_pausado bigint default 0
);

create table auto_envios (
  contacto_id bigint,
  clave text,
  canal text,
  estado text,
  detalle text,
  fecha text default to_char((now() at time zone 'utc'),'YYYY-MM-DD HH24:MI:SS'),
  primary key (contacto_id, clave, canal)
);

create table avisos (
  id bigint generated always as identity primary key,
  padre_id bigint,
  alumno_id bigint,
  tipo text,
  nivel text,
  titulo text,
  cuerpo text,
  detalle text,
  url text,
  clave text unique,
  creado text default to_char((now() at time zone 'utc'),'YYYY-MM-DD HH24:MI:SS'),
  enviado text,
  leido text
);

create table avisos_pref (
  usuario_id bigint primary key,
  prefs text
);

create table campanas (
  id bigint generated always as identity primary key,
  colegio_id bigint,
  aula_id bigint,
  autor_id bigint,
  tipo text,
  asunto text,
  cuerpo text,
  enlace text,
  total bigint default 0,
  enviados bigint default 0,
  fallidos bigint default 0,
  estado text default 'en cola',
  creado text default to_char((now() at time zone 'utc'),'YYYY-MM-DD HH24:MI:SS')
);

create table carnets (
  colegio_id bigint,
  tipo text,
  persona_id bigint,
  estado text default 'pendiente',
  emitido_por bigint,
  emitido_en text,
  impreso_en text,
  actualizado text,
  unique(colegio_id, tipo, persona_id)
);

create table cert_claves (
  colegio_id bigint primary key,
  priv text,
  pub text,
  creado text default to_char((now() at time zone 'utc'),'YYYY-MM-DD HH24:MI:SS')
);

create table certificados (
  id text primary key,
  colegio_id bigint,
  alumno_id bigint,
  emisor_id bigint,
  titulo text,
  horas bigint,
  datos text,
  firma text,
  emitido text default to_char((now() at time zone 'utc'),'YYYY-MM-DD HH24:MI:SS'),
  anulado bigint default 0
);

create table ch_fav (
  usuario_id bigint,
  tool text,
  creado text default to_char((now() at time zone 'utc'),'YYYY-MM-DD HH24:MI:SS'),
  primary key(usuario_id, tool)
);

create table ch_trabajos (
  id bigint generated always as identity primary key,
  usuario_id bigint,
  colegio_id bigint,
  tool text,
  titulo text,
  datos text,
  creado text default to_char((now() at time zone 'utc'),'YYYY-MM-DD HH24:MI:SS'),
  actualizado text
);

create table ch_uso (
  usuario_id bigint,
  tool text,
  ts text,
  primary key(usuario_id, tool)
);

create table claves_reset (
  token text primary key,
  usuario_id bigint,
  expira bigint,
  usado bigint default 0,
  creado text default to_char((now() at time zone 'utc'),'YYYY-MM-DD HH24:MI:SS')
);

create table cobertura (
  usuario_id bigint,
  aula_id bigint,
  primary key(usuario_id, aula_id)
);

create table colegios (
  id bigint generated always as identity primary key,
  nombre text,
  logo text,
  color text default '#0ea5e9',
  lema text,
  plan text default 'prueba',
  vence text,
  whatsapp text,
  creado text default to_char((now() at time zone 'utc'),'YYYY-MM-DD HH24:MI:SS'),
  tipo text default 'colegio',
  vacacional_manual text,
  referido_por bigint,
  ref_bono bigint default 0,
  ref_contado bigint default 0,
  auto_saldo bigint default 1,
  entrada text default '08:00',
  tolerancia bigint default 10
);

create table comunicados (
  id bigint generated always as identity primary key,
  aula_id bigint,
  colegio_id bigint,
  autor_id bigint,
  titulo text,
  texto text,
  creado text default to_char((now() at time zone 'utc'),'YYYY-MM-DD HH24:MI:SS')
);

create table contactos (
  id bigint generated always as identity primary key,
  email text unique,
  nombre text,
  whatsapp text,
  nivel text,
  region text,
  fuente text default 'directo',
  utm text,
  recurso text,
  ok_correo bigint default 0,
  ok_wa bigint default 0,
  confirmado bigint default 0,
  baja bigint default 0,
  token text unique,
  usuario_id bigint,
  puntos bigint default 0,
  notas text,
  creado text default to_char((now() at time zone 'utc'),'YYYY-MM-DD HH24:MI:SS'),
  actualizado text default to_char((now() at time zone 'utc'),'YYYY-MM-DD HH24:MI:SS')
);

create table contenido_dia (
  aula_id bigint,
  curso_id bigint,
  fecha text,
  primary key (aula_id, curso_id, fecha)
);

create table contenido_sugerido (
  id bigint generated always as identity primary key,
  aula_id bigint,
  curso_id bigint,
  bank_id text,
  item_id bigint,
  ts text default to_char((now() at time zone 'utc'),'YYYY-MM-DD HH24:MI:SS')
);

create table correcciones (
  id bigint generated always as identity primary key,
  examen_id bigint,
  alumno_id bigint,
  fotos text,
  ia text,
  final text,
  puntaje double precision,
  total double precision,
  nota text,
  retro text,
  estado text default 'propuesta',
  coincidencia double precision,
  modo text,
  creado text default to_char((now() at time zone 'utc'),'YYYY-MM-DD HH24:MI:SS'),
  confirmado text,
  borrador text,
  publicado bigint default 0,
  publicado_en text
);

create table cupones (
  codigo text primary key,
  pct bigint,
  plan text,
  vence text,
  usos_max bigint default 0,
  usos bigint default 0,
  contacto_id bigint,
  nota text,
  creado text default to_char((now() at time zone 'utc'),'YYYY-MM-DD HH24:MI:SS')
);

create table cursos (
  id bigint generated always as identity primary key,
  aula_id bigint,
  nombre text,
  color text,
  curso_padre bigint
);

create table cursos_colegio (
  id bigint generated always as identity primary key,
  colegio_id bigint,
  nombre text,
  activo bigint default 1,
  creado text default to_char((now() at time zone 'utc'),'YYYY-MM-DD HH24:MI:SS')
);

create table dominio (
  alumno_id bigint,
  curso_id bigint,
  tema text,
  valor double precision default 50,
  intentos bigint default 0,
  actualizado text,
  primary key(alumno_id, curso_id, tema)
);

create table entregas (
  tarea_id bigint,
  alumno_id bigint,
  estado text,
  primary key (tarea_id, alumno_id)
);

create table envios (
  id bigint generated always as identity primary key,
  campana_id bigint,
  email text,
  nombre text,
  alumno text,
  usuario_id bigint,
  estado text default 'pendiente',
  error text,
  enviado text
);

create table esp_curso (
  id bigint generated always as identity primary key,
  colegio_id bigint,
  modulo_id bigint,
  nombre text,
  orden bigint default 0,
  estado text default 'publicado',
  activo bigint default 1,
  creado text default to_char((now() at time zone 'utc'),'YYYY-MM-DD HH24:MI:SS')
);

create table esp_especialidad (
  id bigint generated always as identity primary key,
  colegio_id bigint,
  nombre text,
  descripcion text,
  orden bigint default 0,
  estado text default 'publicado',
  creador_id bigint,
  activo bigint default 1,
  creado text default to_char((now() at time zone 'utc'),'YYYY-MM-DD HH24:MI:SS'),
  actualizado text default to_char((now() at time zone 'utc'),'YYYY-MM-DD HH24:MI:SS')
);

create table esp_modulo (
  id bigint generated always as identity primary key,
  colegio_id bigint,
  especialidad_id bigint,
  nombre text,
  orden bigint default 0,
  estado text default 'publicado',
  activo bigint default 1,
  creado text default to_char((now() at time zone 'utc'),'YYYY-MM-DD HH24:MI:SS')
);

create table esp_progreso (
  alumno_id bigint,
  curso_id bigint,
  estado text default 'pendiente',
  inicio text,
  fin text,
  actualizado text default to_char((now() at time zone 'utc'),'YYYY-MM-DD HH24:MI:SS'),
  primary key (alumno_id, curso_id)
);

create table evaluaciones (
  id bigint generated always as identity primary key,
  curso_id bigint,
  aula_id bigint,
  titulo text,
  fecha text,
  tipo text default 'evaluación',
  bimestre bigint default 1
);

create table eventos (
  id bigint generated always as identity primary key,
  contacto_id bigint,
  tipo text,
  detalle text,
  fecha text default to_char((now() at time zone 'utc'),'YYYY-MM-DD HH24:MI:SS')
);

create table eventos_fam (
  id bigint generated always as identity primary key,
  aula_id bigint,
  autor_id bigint,
  titulo text,
  detalle text,
  fecha text,
  hora text,
  lugar text,
  creado text default to_char((now() at time zone 'utc'),'YYYY-MM-DD HH24:MI:SS')
);

create table examenes (
  id bigint generated always as identity primary key,
  aula_id bigint,
  curso_id bigint,
  docente_id bigint,
  titulo text,
  clave text,
  perfil text,
  calibrar bigint default 6,
  creado text default to_char((now() at time zone 'utc'),'YYYY-MM-DD HH24:MI:SS')
);

create table familia (
  padre_id bigint,
  alumno_id bigint,
  parentesco text,
  primary key (padre_id, alumno_id)
);

create table horario (
  id bigint generated always as identity primary key,
  colegio_id bigint,
  aula_id bigint,
  dia bigint,
  ini text,
  fin text,
  curso text,
  nota text,
  creado text default to_char((now() at time zone 'utc'),'YYYY-MM-DD HH24:MI:SS')
);

create table incidencias (
  id bigint generated always as identity primary key,
  alumno_id bigint,
  aula_id bigint,
  docente_id bigint,
  fecha text,
  tipo text,
  descripcion text,
  visible_padre bigint default 1,
  creado text default to_char((now() at time zone 'utc'),'YYYY-MM-DD HH24:MI:SS')
);

create table int_iakey (
  usuario_id bigint primary key,
  proveedor text not null default 'gemini',
  datos text not null,
  modelo text not null default 'gemini-2.0-flash',
  cola text default '',
  creado text,
  actualizado text
);

create table int_marcakit (
  usuario_id bigint primary key,
  datos text not null default '{}',
  creado text,
  actualizado text
);

create table int_muros (
  id bigint generated always as identity primary key,
  usuario_id bigint not null,
  token text not null,
  titulo text not null default 'Mi muro',
  descripcion text default '',
  fondo text default 'grad1',
  creado text,
  actualizado text
);

create table int_piz_ops (
  id bigint generated always as identity primary key,
  pizarra_id bigint not null,
  rev bigint not null,
  op text not null,
  creado bigint
);

create table int_pizarras (
  id bigint generated always as identity primary key,
  usuario_id bigint not null,
  tipo text not null default 'pizarra',
  titulo text not null default 'Sin título',
  datos text not null default '{}',
  creado text,
  actualizado text,
  token text,
  rev bigint not null default 0
);

create table int_posts (
  id bigint generated always as identity primary key,
  muro_id bigint not null,
  autor text default '',
  texto text default '',
  img text default '',
  color text default '#fde68a',
  creado text
);

create table intentos_item (
  id bigint generated always as identity primary key,
  alumno_id bigint,
  item_id bigint,
  correcto bigint,
  ts text default to_char((now() at time zone 'utc'),'YYYY-MM-DD HH24:MI:SS'),
  ms bigint default 0
);

create table invitaciones (
  token text primary key,
  alumno_id bigint,
  rol text,
  creado bigint,
  usado bigint default 0
);

create table items (
  id bigint generated always as identity primary key,
  curso_id bigint,
  tema text,
  dificultad bigint default 3,
  enunciado text,
  opciones text,
  correcta bigint default 0,
  creado text default to_char((now() at time zone 'utc'),'YYYY-MM-DD HH24:MI:SS'),
  tipo text default 'multiple',
  unidad text,
  pista text,
  explicacion text,
  respuesta text
);

create table juego_resultados (
  id bigint generated always as identity primary key,
  alumno_id bigint,
  juego text,
  curso_id bigint,
  puntaje bigint default 0,
  aciertos bigint default 0,
  total bigint default 0,
  ms bigint default 0,
  ts text default to_char((now() at time zone 'utc'),'YYYY-MM-DD HH24:MI:SS')
);

create table juego_ronda (
  id text primary key,
  alumno_id bigint,
  juego text,
  datos text,
  ts text default to_char((now() at time zone 'utc'),'YYYY-MM-DD HH24:MI:SS')
);

create table justificaciones (
  id bigint generated always as identity primary key,
  alumno_id bigint,
  padre_id bigint,
  fecha text,
  motivo text,
  estado text default 'pendiente',
  creado text default to_char((now() at time zone 'utc'),'YYYY-MM-DD HH24:MI:SS'),
  revisado text
);

create table leidos (
  comunicado_id bigint,
  usuario_id bigint,
  primary key (comunicado_id, usuario_id)
);

create table matricula (
  curso_id bigint,
  alumno_id bigint,
  creado text default to_char((now() at time zone 'utc'),'YYYY-MM-DD HH24:MI:SS'),
  cohorte text,
  primary key (curso_id, alumno_id)
);

create table mensajes (
  id bigint generated always as identity primary key,
  alumno_id bigint,
  padre_id bigint,
  docente_id bigint,
  tipo text,
  texto text,
  respuesta text,
  creado text default to_char((now() at time zone 'utc'),'YYYY-MM-DD HH24:MI:SS'),
  respondido text,
  leido_docente text
);

create table mensualidades (
  id bigint generated always as identity primary key,
  alumno_id bigint,
  colegio_id bigint,
  periodo text,
  monto double precision,
  metodo text,
  nota text,
  registrado_por bigint,
  creado text default to_char((now() at time zone 'utc'),'YYYY-MM-DD HH24:MI:SS')
);

create table notas (
  evaluacion_id bigint,
  alumno_id bigint,
  valor text,
  comentario text,
  primary key (evaluacion_id, alumno_id)
);

create table notas_voz (
  id bigint generated always as identity primary key,
  alumno_id bigint,
  autor_id bigint,
  audio text,
  duracion bigint,
  transcripcion text,
  idioma text default 'es-PE',
  traduccion text,
  idioma_traduccion text,
  publicado bigint default 0,
  publicado_en text,
  creado text default to_char((now() at time zone 'utc'),'YYYY-MM-DD HH24:MI:SS')
);

create table opiniones (
  id bigint generated always as identity primary key,
  usuario_id bigint,
  colegio_id bigint,
  nombre text,
  rol text,
  puntaje bigint default 0,
  texto text,
  pantalla text,
  visto bigint default 0,
  creado text default to_char((now() at time zone 'utc'),'YYYY-MM-DD HH24:MI:SS')
);

create table pagos (
  id bigint generated always as identity primary key,
  colegio_id bigint,
  plan text,
  monto double precision,
  metodo text,
  operacion text,
  estado text default 'pendiente',
  creado text default to_char((now() at time zone 'utc'),'YYYY-MM-DD HH24:MI:SS'),
  revisado text,
  mp_pref text,
  mp_id text,
  cupon text,
  meses bigint default 1,
  comprobante text,
  provisional bigint default 0,
  vence_antes text,
  bono bigint default 0,
  iz_orden text,
  iz_trx text
);

create table push_subs (
  id bigint generated always as identity primary key,
  endpoint text unique,
  p256dh text,
  auth text,
  contacto_id bigint,
  usuario_id bigint,
  creado text default to_char((now() at time zone 'utc'),'YYYY-MM-DD HH24:MI:SS')
);

create table racha_escudo (
  alumno_id bigint,
  dia text,
  ts text default to_char((now() at time zone 'utc'),'YYYY-MM-DD HH24:MI:SS'),
  primary key (alumno_id, dia)
);

create table recado_leido (
  recado_id bigint,
  usuario_id bigint,
  visto text default to_char((now() at time zone 'utc'),'YYYY-MM-DD HH24:MI:SS'),
  primary key(recado_id, usuario_id)
);

create table recados (
  id bigint generated always as identity primary key,
  colegio_id bigint,
  hilo bigint,
  de_id bigint,
  para_id bigint,
  texto text,
  hecho bigint default 0,
  hecho_por bigint,
  hecho_ts text,
  creado text default to_char((now() at time zone 'utc'),'YYYY-MM-DD HH24:MI:SS')
);

create table recompensas (
  id bigint generated always as identity primary key,
  alumno_id bigint,
  tipo text,
  clave text unique,
  valor bigint default 1,
  ts text default to_char((now() at time zone 'utc'),'YYYY-MM-DD HH24:MI:SS')
);

create table recurso_visto (
  recurso_id bigint,
  alumno_id bigint,
  fecha text,
  pos bigint default 0,
  dur bigint default 0,
  completo bigint default 0,
  iniciado text,
  actualizado text,
  primary key(recurso_id, alumno_id)
);

create table recursos (
  slug text primary key,
  emoji text,
  titulo text,
  descripcion text,
  tipo text default 'interno',
  contenido text,
  archivo text,
  activo bigint default 1,
  descargas bigint default 0,
  orden bigint default 0,
  creado text default to_char((now() at time zone 'utc'),'YYYY-MM-DD HH24:MI:SS')
);

create table recursos_interactivos (
  id bigint generated always as identity primary key,
  aula_id bigint,
  curso_id bigint,
  autor_id bigint,
  titulo text,
  proveedor text,
  url text,
  embed text,
  descripcion text,
  creado text default to_char((now() at time zone 'utc'),'YYYY-MM-DD HH24:MI:SS'),
  tipo text default 'recurso',
  unidad text,
  tema text,
  duracion bigint default 0
);

create table riesgo_estado (
  alumno_id bigint primary key,
  nivel text,
  puntos bigint,
  avisado text
);

create table saldo_mov (
  id bigint generated always as identity primary key,
  colegio_id bigint,
  monto double precision,
  tipo text,
  detalle text,
  pago_id bigint,
  creado text default to_char((now() at time zone 'utc'),'YYYY-MM-DD HH24:MI:SS')
);

create table seguimiento (
  id bigint generated always as identity primary key,
  alumno_id bigint,
  autor_id bigint,
  fecha text,
  categoria text,
  nota_cifrada text,
  plan_cifrado text,
  creado text default to_char((now() at time zone 'utc'),'YYYY-MM-DD HH24:MI:SS')
);

create table sesiones (
  token text primary key,
  usuario_id bigint,
  expira bigint
);

create table suscripciones (
  id bigint generated always as identity primary key,
  colegio_id bigint,
  usuario_id bigint,
  plan text,
  monto double precision,
  mp_id text unique,
  estado text default 'pendiente',
  creado text default to_char((now() at time zone 'utc'),'YYYY-MM-DD HH24:MI:SS'),
  ultimo_cobro text
);

create table sync_ops (
  op_id text primary key,
  recibido_utc text
);

create table tareas (
  id bigint generated always as identity primary key,
  aula_id bigint,
  curso_id bigint,
  titulo text,
  descripcion text,
  entrega text,
  creado text default to_char((now() at time zone 'utc'),'YYYY-MM-DD HH24:MI:SS')
);

create table testimonios (
  id bigint generated always as identity primary key,
  nombre text,
  cargo text,
  texto text,
  permiso bigint default 0,
  visible bigint default 1,
  creado text default to_char((now() at time zone 'utc'),'YYYY-MM-DD HH24:MI:SS')
);

create table usuarios (
  id bigint generated always as identity primary key,
  email text unique,
  nombre text,
  hash text,
  rol text,
  colegio_id bigint,
  telefono text,
  activo bigint default 1,
  creado text default to_char((now() at time zone 'utc'),'YYYY-MM-DD HH24:MI:SS'),
  ultimo text,
  carrera text,
  usuario text,
  terminos bigint default 1,
  alcance text,
  especialidad text,
  no_correo bigint default 0,
  ref text,
  codigo text,
  foto text
);

create table visitas (
  dia text,
  fuente text,
  n bigint default 0,
  primary key (dia, fuente)
);

