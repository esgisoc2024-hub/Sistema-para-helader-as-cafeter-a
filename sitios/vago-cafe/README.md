# Vago Café · sitio web (demo)

Sitio de una sola página para Vago Café (Juncal 150, Ituzaingó).
Hecho con Vite (sin framework), three.js (túnel de fotos), GSAP (animaciones al bajar) y Lenis (scroll suave).

## Cómo verlo

```bash
cd sitios/vago-cafe
npm install
npm run dev      # abre http://localhost:5173
npm run build    # deja el sitio listo para subir en la carpeta dist/
```

## Cómo se edita

| Qué | Dónde |
|---|---|
| Textos, frase central, destacados, historia, recorrido, reseñas | `src/contenido.js` |
| Carta (platos, categorías, fotos de cada plato) | `src/contenido.js`, lista `carta` y `categorias` |
| Horarios, dirección, Instagram, nota de Google | `src/contenido.js`, bloque `negocio` |
| Fotos | `public/fotos/vago/` (reales) y `public/fotos/ilustrativas/` (de relleno) |
| Colores y tipografías | arriba de todo en `src/estilos.css` |
| Etiquetas "foto ilustrativa" / "a confirmar" | `MODO_DEMO` en `src/contenido.js` (poner `false` al entregar) |

Para cambiar una foto: copiá la nueva en `public/fotos/vago/` (mejor en .webp o .jpg, de unos 1600 px de ancho)
y escribí su nombre en `src/contenido.js` donde estaba la anterior.

## Estado de la demo

- **Fotos reales de Vago** (sacadas de su Instagram): cartel, salón, sándwich, rollo en la terraza, viennoiserie, picoteo, perezoso de San Patricio.
- **Fotos ilustrativas** (Unsplash, no son del local): tarta de queso, café, medialunas y otras del túnel. Ver `CREDITOS.md`.
- **Scon con jamón y rúcula**: sin foto, se muestra la tarjeta "Foto real pendiente".
- **Logo**: el perezoso está trazado a vector desde una foto del cartel (`public/perezoso.svg`). Es provisorio: reemplazar por el archivo original.
- **Reseñas**: dos reseñas reales de Google (Iris G. y Yamila N.), copiadas tal cual, en `resenas` de `src/contenido.js`.
- **Carta**: sin precios. Los platos marcados "a confirmar" salen de sus fotos y hay que validarlos con el cliente.
