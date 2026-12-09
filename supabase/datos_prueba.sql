-- datos_prueba.sql
-- Turnos y gastos inventados para el modo prueba (npm run dev:prueba) y para
-- las pruebas de la base (npm run probar-base). NUNCA se corre en Supabase.
--
-- Las fechas se calculan desde hoy, asi el modo prueba siempre muestra una
-- agenda con movimiento: dos meses de turnos pasados y algunos de esta semana.

-- Turnos pasados: en cada dia que se atendio, algunos de los horarios de la
-- grilla quedan ocupados (uno si, uno no, con algun hueco al azar fijo).
insert into public.turnos (fecha, hora, duracion_minutos, servicio_id, servicio, precio_ars, cliente, telefono, origen, estado, medio_pago, creado)
select dia.fecha,
       make_time(franja.minuto / 60, franja.minuto % 60, 0),
       servicio.duracion_minutos,
       servicio.id,
       servicio.nombre,
       servicio.precio_ars,
       (array['Lucas Chicharo', 'Román Tello', 'Matías Flores', 'Nahuel Cruz', 'Bruno Vargas',
              'Thiago López', 'Facundo Mamaní', 'Joaquín Ríos', 'Santi Quispe', 'Gonzalo Díaz'])[1 + (dia.n * 7 + franja.minuto) % 10],
       '549388' || lpad(((dia.n * 131 + franja.minuto * 7) % 9000000 + 1000000)::text, 7, '0'),
       case when (dia.n + franja.minuto) % 3 = 0 then 'panel' else 'web' end,
       case when (dia.n * 5 + franja.minuto) % 23 = 0 then 'ausente' else 'reservado' end,
       case when (dia.n + franja.minuto) % 4 = 0 then 'transferencia' else 'efectivo' end,
       now() - interval '1 day' * (dia.n + 2)
  from (
    select (public.ahora_local()::date - n) as fecha, n
      from generate_series(1, 70) as n
  ) dia
  join public.horarios horario on horario.dia_semana = extract(dow from dia.fecha)::integer
 cross join lateral (
    select generate_series(public.minutos(horario.desde), public.minutos(horario.hasta) - 45, 45) as minuto
  ) franja
  join public.servicios servicio
    on servicio.id = (select id from public.servicios order by orden, id offset ((dia.n + franja.minuto / 45) % 2) limit 1)
 where (dia.n * 3 + franja.minuto / 45) % 5 <> 0;

-- Hoy y los proximos dias: algunos turnos reservados (solo en horarios que
-- todavia no pasaron), para ver la agenda y los horarios ocupados.
insert into public.turnos (fecha, hora, duracion_minutos, servicio_id, servicio, precio_ars, cliente, telefono, origen, estado, medio_pago)
select dia.fecha,
       make_time(franja.minuto / 60, franja.minuto % 60, 0),
       servicio.duracion_minutos,
       servicio.id,
       servicio.nombre,
       servicio.precio_ars,
       (array['Ezequiel Sosa', 'Iván Guzmán', 'Franco Toconás', 'Ale Cardozo', 'Dylan Choque', 'Kevin Tolaba', 'Marcos Vilte'])[1 + (dia.n * 3 + franja.minuto / 80) % 7],
       '549388' || lpad(((dia.n * 977 + franja.minuto * 13) % 9000000 + 1000000)::text, 7, '0'),
       case when franja.minuto % 2 = 0 then 'web' else 'panel' end,
       'reservado',
       'efectivo'
  from (
    select (public.ahora_local()::date + n) as fecha, n
      from generate_series(0, 6) as n
  ) dia
  join public.horarios horario on horario.dia_semana = extract(dow from dia.fecha)::integer
 cross join lateral (
    select generate_series(public.minutos(horario.desde), public.minutos(horario.hasta) - 45, 80) as minuto
  ) franja
  join public.servicios servicio
    on servicio.id = (select id from public.servicios order by orden, id offset ((dia.n + franja.minuto / 80) % 2) limit 1)
 where (dia.n + franja.minuto / 80) % 3 <> 1
   and dia.fecha + make_time(franja.minuto / 60, franja.minuto % 60, 0) > public.ahora_local();

-- Gastos e ingresos de los ultimos dos meses.
insert into public.movimientos (fecha, tipo, categoria, detalle, monto_ars, medio_pago)
select public.ahora_local()::date - dias, tipo, categoria, detalle, monto, medio
  from (values
    (3,  'gasto',   'Productos',    'Cera, gel y after shave', 42000, 'transferencia'),
    (8,  'gasto',   'Alquiler',     'Alquiler del local',     180000, 'transferencia'),
    (10, 'gasto',   'Servicios',    'Luz',                     28500, 'efectivo'),
    (12, 'ingreso', 'Venta de productos', 'Cera mate x2',      16000, 'efectivo'),
    (20, 'gasto',   'Herramientas', 'Cuchillas de máquina',    35000, 'efectivo'),
    (38, 'gasto',   'Alquiler',     'Alquiler del local',     180000, 'transferencia'),
    (40, 'gasto',   'Productos',    'Navajas descartables',    15000, 'efectivo'),
    (44, 'gasto',   'Servicios',    'Internet',                22000, 'transferencia'),
    (50, 'ingreso', 'Venta de productos', 'Pomada x3',         24000, 'transferencia')
  ) as movimiento (dias, tipo, categoria, detalle, monto, medio);

-- Un dia cerrado la semana que viene, para ver como se muestra.
insert into public.bloqueos (fecha, motivo)
values (public.ahora_local()::date + 9, 'Capacitación');
