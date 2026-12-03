-- Límites contra abuso (parte compatible con la app actual).
-- 1) Los locales nuevos reciben un código de equipo de 10 caracteres (antes 6). Los códigos que ya existen NO se tocan:
--    forman parte del email de acceso de las cuentas del equipo (usuario.codigo@equipo…), cambiarlos las rompería.
-- 2) "Llamar al mozo" desde el QR público: se ignora si ya se llamó hace menos de 15 segundos.
-- (El límite de pedidos por QR ya existía en crear_pedido_interno: 5 cada 2 minutos por mesa.)
-- El tope de intentos al código del equipo está en la migración siguiente: necesita que la app nueva ya esté publicada.

-- ── Código más largo para locales nuevos ──
alter table public.negocios alter column codigo_equipo set default upper(substr(md5(gen_random_uuid()::text), 1, 10));

-- ── Llamado al mozo desde el QR ──
create or replace function public.llamar_desde_mesa(p_codigo text, p_motivo text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_motivo = 'cuenta' then
    update mesas set estado = 'pide_cuenta', llamado_at = coalesce(llamado_at, now())
      where codigo = p_codigo and activa and estado <> 'libre';
  elsif p_motivo = 'mozo' then
    update mesas set llamado_at = now()
      where codigo = p_codigo and activa and (llamado_at is null or llamado_at < now() - interval '15 seconds');
  else
    raise exception 'motivo_invalido';
  end if;
end $$;
