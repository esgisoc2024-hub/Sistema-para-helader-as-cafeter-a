#!/bin/bash
# Dos personas del equipo asignan la MISMA mesa al MISMO horario a la vez: entra una sola.
# Uso: PSQL="psql -h localhost -U postgres" DB=prueba bash supabase/tests/reservas_simultaneas.sh
# (DB tiene que tener el stub + todas las migraciones, sin datos; crea un local de prueba).
set -e
PSQL=${PSQL:-psql}; DB=${DB:-prueba}
$PSQL -d "$DB" -q <<'SQL'
insert into auth.users values ('00000000-0000-0000-0000-0000000000f1') on conflict do nothing;
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000f1', false);
select public.crear_negocio('Simultáneo', 'Sim', true, '1155551234', 'premium', 'cafeteria');
SQL
PRE="set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000f1',false);"
INS="insert into reservas (negocio_id, inicio, personas, nombre, mesa_id) select negocio_id, now() + interval '5 days', 2, 'NOMBRE', id from mesas where numero = 5 and negocio_id = (select negocio_id from usuarios where id = '00000000-0000-0000-0000-0000000000f1');"
$PSQL -d "$DB" -q -c "$PRE" -c "begin; ${INS/NOMBRE/Primera} select pg_sleep(2); commit;" >/dev/null &
sleep 0.5
if $PSQL -d "$DB" -q -c "$PRE" -c "${INS/NOMBRE/Segunda}" >/dev/null 2>/tmp/simultanea.err; then
  echo "FALLÓ: entraron las dos"; exit 1
fi
wait
grep -q mesa_ya_reservada /tmp/simultanea.err && echo "reservas simultáneas: OK (la segunda recibió mesa_ya_reservada)"
SQL_N=$($PSQL -d "$DB" -At -c "select count(*) from reservas r join negocios n on n.id = r.negocio_id where n.nombre = 'Simultáneo'")
[ "$SQL_N" = "1" ] || { echo "FALLÓ: hay $SQL_N reservas"; exit 1; }
