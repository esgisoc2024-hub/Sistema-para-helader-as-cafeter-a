// ─────────────────────────────────────────────────────────────
//  CONTENIDO DEL SITIO DE VAGO CAFÉ
//  Todo lo que se lee en la página sale de este archivo.
//  Para cambiar un texto, un horario o un plato: editalo acá y guardá.
//  Las fotos van en public/fotos/ y se nombran con su ruta, por ejemplo "fotos/vago/cartel.webp".
// ─────────────────────────────────────────────────────────────

// Mientras sea una demo, muestra etiquetas como "foto ilustrativa" o "a confirmar".
// Cuando el cliente confirme todo y mande sus fotos, pasalo a false.
export const MODO_DEMO = true;

export const negocio = {
  nombre: 'Vago Café',
  instagram: 'vago.cafe',
  instagramUrl: 'https://www.instagram.com/vago.cafe/',
  direccion: 'Juncal 150',
  localidad: 'Ituzaingó, Buenos Aires',
  mapsUrl: 'https://www.google.com/maps/search/?api=1&query=Vago+Caf%C3%A9+Juncal+150+Ituzaing%C3%B3',
  razonSocial: 'Grupo Vago Cafe SRL',
  google: { nota: '4,7', opiniones: '1.038' },
  // Horarios: un renglón por grupo de días.
  horarios: [
    { dias: 'Lunes a sábados', horas: '8 a 21 h' },
    { dias: 'Domingos y feriados', horas: '9 a 21 h' },
  ],
};

export const hero = {
  // Frase central (opción 1 de las propuestas). Las otras: "Café rico, sin apuro." / "Tomate tu tiempo. Nosotros, el café."
  frase: 'Acá nadie te apura.',
  bajada: 'Café de especialidad y pastelería en Ituzaingó.',
};

// Fotos que vuelan en el túnel del principio.
export const fotosTunel = [
  'fotos/vago/cartel.webp',
  'fotos/vago/viennoiserie.webp',
  'fotos/vago/salon.webp',
  'fotos/ilustrativas/tarta-de-queso.webp',
  'fotos/vago/terraza-rollo.webp',
  'fotos/ilustrativas/latte-barista.webp',
  'fotos/vago/picoteo.webp',
  'fotos/vago/sandwich-y-salon.webp',
  'fotos/ilustrativas/carta-medialunas.webp',
  'fotos/vago/perezoso-san-patricio.webp',
  'fotos/ilustrativas/cafe-biscotti.webp',
  'fotos/ilustrativas/tarta-de-queso-2.webp',
];

// Los 4 destacados. "carta" es el id del plato en la carta (más abajo) al que lleva el botón.
// foto: null muestra una tarjeta de "foto pendiente".
export const destacados = [
  {
    nombre: 'Tarta de queso',
    lineas: ['La que más nombran las reseñas.', 'Porción generosa, para compartir o no.'],
    foto: 'fotos/ilustrativas/tarta-de-queso.webp',
    ilustrativa: true,
    carta: 'tarta-de-queso',
  },
  {
    nombre: 'Scon con jamón y rúcula',
    lineas: ['El salado que piden de nuevo.', 'Para cuando el café pide compañía.'],
    foto: null,
    carta: 'scon-jamon-rucula',
  },
  {
    nombre: 'El salón',
    lineas: ['Amplio, limpio y con luz.', 'Una mesa que te espera sin mirar el reloj.'],
    foto: 'fotos/vago/salon.webp',
    carta: null,
  },
  {
    nombre: 'Viennoiserie con pastelera y frutas',
    lineas: ['Hojaldre, crema pastelera y fruta fresca.', 'Sale de nuestra pastelería.'],
    foto: 'fotos/vago/viennoiserie.webp',
    carta: 'viennoiserie-frutas',
  },
];

// Historia / manifiesto. Cada elemento es un párrafo.
export const historia = {
  titulo: 'Vago, de no apurarse',
  parrafos: [
    'Vago es una invitación a la pausa. A sentarse, pedir un café bien hecho y dejar que el resto espere un rato.',
    'Hacemos café de especialidad y pastelería con porciones que se notan. El salón es amplio, limpio y luminoso, pensado para quedarse.',
    'El perezoso de la taza nos representa: sin apuro, con ganas de disfrutar. Te atendemos como a un vecino, porque casi siempre lo sos.',
  ],
};

// Notas del margen del manifiesto. tipo: "horario" | "direccion" | "resenas"
export const notasMargen = [
  { tipo: 'horario' },
  { tipo: 'direccion' },
  { tipo: 'resenas' },
];

// Recorrido "Un día en Vago": 4 momentos con foto real.
export const recorrido = {
  titulo: 'Un día en Vago',
  etapas: [
    { hora: 'Desde las 8', titulo: 'Se prende el cartel', texto: 'El perezoso te saluda desde la vereda de Juncal 150.', foto: 'fotos/vago/cartel.webp' },
    { hora: 'Media mañana', titulo: 'Afuera, al sol', texto: 'Mesas de madera, un jugo y algo rico en el plato.', foto: 'fotos/vago/terraza-rollo.webp' },
    { hora: 'Mediodía', titulo: 'Algo salado', texto: 'Platos abundantes para seguir el día sin hambre.', foto: 'fotos/vago/sandwich-y-salon.webp' },
    { hora: 'Hasta las 21', titulo: 'La tarde se estira', texto: 'Amigos, picoteo y nadie que te apure a levantarte.', foto: 'fotos/vago/picoteo.webp' },
  ],
};

// Categorías de la carta (el orden es el de los botones de filtro).
export const categorias = ['Café', 'Pastelería', 'Salado', 'Bebidas'];

// La carta. Sin precios hasta que el cliente los confirme.
// aConfirmar: true = lo vimos en sus fotos o redes pero falta que el cliente lo confirme.
export const carta = [
  { id: 'cafe-especialidad', nombre: 'Café de especialidad', detalle: 'Espresso, cortado, con leche y más.', categoria: 'Café', foto: 'fotos/ilustrativas/carta-latte.webp', ilustrativa: true },
  { id: 'cold-brew', nombre: 'Cold brew', detalle: 'Café frío, ideal para los días de calor.', categoria: 'Café', foto: 'fotos/ilustrativas/carta-cold-brew.webp', ilustrativa: true, aConfirmar: true },
  { id: 'tarta-de-queso', nombre: 'Tarta de queso', detalle: 'La favorita de las reseñas.', categoria: 'Pastelería', foto: 'fotos/ilustrativas/tarta-de-queso.webp', ilustrativa: true },
  { id: 'viennoiserie-frutas', nombre: 'Viennoiserie con pastelera y frutas', detalle: 'Hojaldre, crema pastelera, kiwi, frutilla y arándanos.', categoria: 'Pastelería', foto: 'fotos/vago/viennoiserie.webp', aConfirmar: true },
  { id: 'tostado-completo', nombre: 'Tostado completo', detalle: 'Abundante, para compartir.', categoria: 'Salado', foto: 'fotos/ilustrativas/carta-tostado.webp', ilustrativa: true, aConfirmar: true },
  { id: 'scon-jamon-rucula', nombre: 'Scon con jamón y rúcula', detalle: 'El salado más pedido.', categoria: 'Salado', foto: null },
  { id: 'sandwich-carne', nombre: 'Sándwich de carne y queso con papas', detalle: 'Con lechuga, tomate y papas rústicas.', categoria: 'Salado', foto: 'fotos/vago/sandwich-y-salon.webp', aConfirmar: true },
  { id: 'rollo-verduras', nombre: 'Rollo de verduras con papas', detalle: 'Relleno salteado y papas rústicas.', categoria: 'Salado', foto: 'fotos/vago/terraza-rollo.webp', aConfirmar: true },
  { id: 'jugos', nombre: 'Jugos y licuados', detalle: 'Frutales, del día.', categoria: 'Bebidas', foto: 'fotos/vago/terraza-rollo.webp', aConfirmar: true },
  { id: 'cervezas', nombre: 'Cervezas', detalle: 'Para el picoteo de la tarde.', categoria: 'Bebidas', foto: 'fotos/vago/picoteo.webp', aConfirmar: true },
];

// Reseñas reales de Google, copiadas tal cual (solo se unieron los renglones).
// Para cambiar una: copiá el texto exacto de Google y el nombre como figura ahí (nombre e inicial del apellido).
export const resenas = [
  {
    texto: 'Lugar que me encanta venir cada vez que puedo. La atención de NATI un 10. Sobre todo rico café, el cold brew una bebida fría ideal para los días de calor. Cómo barista es un golazo encontrar lugares como este en la zona',
    autor: 'Iris G.',
    estrellas: 5,
  },
  {
    texto: 'El lugar súper lindo. Todo riquísimo, porciones abundantes, el tostado completo espectacular, lo compartimos y comimos re bien. Muy buena atención de las chicas!! Muy recomendable y sin dudas vamos a volver!!',
    autor: 'Yamila N.',
    estrellas: 5,
  },
];
