export type Rol = "duenio" | "mozo" | "barra";
export type EstadoPedido = "nuevo" | "preparando" | "listo" | "entregado" | "cancelado";
export type EstadoMesa = "libre" | "ocupada" | "pide_cuenta";
export type MedioPago = "efectivo" | "qr" | "tarjeta" | "transferencia";
export type Entrega = "aca" | "llevar" | "delivery";

export interface Usuario { id: string; negocio_id: string; nombre: string; rol: Rol; usuario?: string | null }
export interface Negocio { id: string; nombre: string; direccion: string | null; codigo_equipo: string; logo_url: string | null; color: string;
  portada_url: string | null; portada_tipo: "imagen" | "video" | null;
  estado: "prueba" | "activo" | "suspendido"; plan: "inicial" | "basico" | "premium"; rubro: string; margen_minimo?: number }
export type FormaMesa = "cuadrada" | "redonda";
export interface Mesa { id: string; negocio_id: string; numero: number; codigo: string; estado: EstadoMesa; llamado_at: string | null; activa: boolean;
  sector_id: string | null; pos_x: number | null; pos_y: number | null; forma: FormaMesa; nombre: string | null }
export interface Sector { id: string; negocio_id: string; nombre: string; orden: number }
export interface Categoria { id: string; nombre: string; orden: number; estacion?: Estacion; minutos?: number | null }
export type Estacion = "cocina" | "barra";
export interface Producto {
  id: string; categoria_id: string; nombre: string; descripcion: string | null; precio: number;
  foto_url: string | null; disponible: boolean; orden: number; minutos?: number | null;
}
export interface GrupoOpciones { id: string; nombre: string; orden: number }
export interface Opcion { id: string; grupo_id: string; nombre: string; precio_extra: number; disponible: boolean; orden: number }
export interface ProductoGrupo { producto_id: string; grupo_id: string; minimo: number; maximo: number; orden: number }
export interface OpcionElegida { grupo: string; nombre: string; extra: number }
export interface ItemPedido { id: string; nombre_producto: string; cantidad: number; precio_unitario: number; opciones: OpcionElegida[]; nota: string | null; estacion?: Estacion | null }
export interface Pedido {
  // Un pedido de mostrador no tiene mesa: tiene número de ticket del día.
  id: string; mesa_id: string | null; cuenta_id: string; numero_mesa: number | null; numero_ticket: number | null;
  estado: EstadoPedido; origen: "qr" | "mozo" | "mostrador";
  total: number; creado_at: string; preparando_at: string | null; listo_at: string | null; entregado_at: string | null;
  // Cocina con tiempos (PRO): tiempo objetivo y estaciones que ya terminaron.
  minutos_objetivo?: number | null; estaciones_listas?: Estacion[];
  // Solo mostrador: cómo se lo lleva, datos del cliente (delivery) y descuento.
  entrega?: Entrega | null; cliente_nombre?: string | null; cliente_telefono?: string | null; cliente_direccion?: string | null;
  salio_at?: string | null; descuento?: number; descuento_motivo?: string | null;
  items_pedido?: ItemPedido[];
}

// Lo que devuelve carta_mesa() para el cliente
export interface GrupoPublico {
  id: string; nombre: string; minimo: number; maximo: number;
  opciones: { id: string; nombre: string; precio_extra: number }[];
}
export interface ProductoPublico {
  id: string; nombre: string; descripcion: string | null; precio: number; foto_url: string | null; grupos: GrupoPublico[];
}
export interface CartaPublica {
  suspendido?: boolean; solo_mirar?: boolean;
  negocio: string; mesa: number; logo_url: string | null; color: string | null;
  portada_url: string | null; portada_tipo: "imagen" | "video" | null;
  categorias: { id: string; nombre: string; productos: ProductoPublico[] }[];
}
export interface EstadoMesaPublico {
  mesa: number; estado_mesa: EstadoMesa; llamado: boolean; total: number;
  pedidos: { id: string; estado: EstadoPedido; creado_at: string; total: number; items: { nombre: string; cantidad: number; opciones: OpcionElegida[] }[] }[];
}

// Lo que devuelve carta_mostrador() para el personal: la misma carta, sin mesa.
export interface CartaMostrador {
  negocio: string; logo_url: string | null; color: string | null;
  // Llegan con la migración 20261211000029; antes de aplicarla no vienen.
  usa_caja?: boolean; caja_abierta?: boolean; club?: boolean; mas_vendidos?: string[];
  categorias: { id: string; nombre: string; productos: ProductoPublico[] }[];
}
