// Uso único: pasa la máscara del perezoso a SVG. node scripts/trazar-logo.cjs <entrada.png> <salida.svg>
const potrace = require('potrace');
const fs = require('fs');
potrace.trace(process.argv[2], { turdSize: 20, optTolerance: 0.4, color: 'currentColor', background: 'transparent' }, (err, svg) => {
  if (err) throw err;
  fs.writeFileSync(process.argv[3], svg);
});
