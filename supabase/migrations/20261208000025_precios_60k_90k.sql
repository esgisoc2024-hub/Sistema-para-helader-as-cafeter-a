-- Nuevos precios de la suscripción: Básico $60.000 y Premium $90.000 por mes.
-- Valen para las suscripciones nuevas; las de Mercado Pago ya creadas siguen con su precio.
alter table plataforma_config alter column precio_basico set default 60000;
alter table plataforma_config alter column precio_premium set default 90000;
update plataforma_config set precio_basico = 60000, precio_premium = 90000 where id = 1;
