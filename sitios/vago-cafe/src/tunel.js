// Túnel de fotos del inicio: las fotos flotan alrededor del centro
// y la cámara avanza entre ellas a medida que bajás.
import * as THREE from 'three';

export function crearTunel(canvas, fotos, { movil = false } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !movil, alpha: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, movil ? 1.5 : 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const crema = new THREE.Color('#F7E9DE');
  const escena = new THREE.Scene();
  escena.fog = new THREE.Fog(crema, 6, 22);

  const camara = new THREE.PerspectiveCamera(movil ? 70 : 55, 1, 0.1, 60);
  camara.position.z = 6;

  const cantidad = movil ? 14 : 22;
  const separacion = 2.6;
  const largo = cantidad * separacion;
  const loader = new THREE.TextureLoader();
  const texturas = new Map();
  const cargar = (url) => {
    if (!texturas.has(url)) {
      texturas.set(url, new Promise((ok) => loader.load(url, (t) => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; ok(t); }, undefined, () => ok(null))));
    }
    return texturas.get(url);
  };

  const geometria = new THREE.PlaneGeometry(1, 1);
  const planos = [];
  for (let i = 0; i < cantidad; i++) {
    const material = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, side: THREE.DoubleSide });
    const plano = new THREE.Mesh(geometria, material);
    // Repartidas en espiral, sin tapar el centro (donde va la frase).
    const angulo = i * 2.4 + 0.6;
    const radio = (movil ? 2.3 : 2.8) + (i % 3) * 0.35;
    if (movil) {
      // En el celu la frase ocupa todo el ancho: las fotos van en franjas arriba y abajo.
      plano.position.set(Math.cos(angulo) * 1.1, (i % 2 ? 1 : -1) * (2.5 + (i % 3) * 0.35), -i * separacion);
    } else {
      plano.position.set(Math.cos(angulo) * radio * 1.35, Math.sin(angulo) * radio * 0.85, -i * separacion);
    }
    plano.rotation.z = (Math.random() - 0.5) * 0.12;
    plano.rotation.y = -Math.cos(angulo) * 0.25;
    const alto = movil ? 1.3 : 1.9;
    plano.scale.set(alto * 0.8, alto, 1);
    cargar(fotos[i % fotos.length]).then((t) => {
      if (!t) return;
      material.map = t;
      material.needsUpdate = true;
      const proporcion = t.image.width / t.image.height;
      plano.scale.set(alto * proporcion, alto, 1);
    });
    escena.add(plano);
    planos.push(plano);
  }

  const progreso = { valor: 0 };
  const mouse = { x: 0, y: 0 };
  let suave = 0;
  let visible = true;

  window.addEventListener('pointermove', (e) => {
    mouse.x = (e.clientX / window.innerWidth - 0.5) * 2;
    mouse.y = (e.clientY / window.innerHeight - 0.5) * 2;
  }, { passive: true });

  function medir() {
    const { clientWidth: w, clientHeight: h } = canvas;
    renderer.setSize(w, h, false);
    camara.aspect = w / h;
    camara.updateProjectionMatrix();
  }
  new ResizeObserver(medir).observe(canvas);
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; }).observe(canvas);
  medir();

  const reloj = new THREE.Clock();
  renderer.setAnimationLoop(() => {
    if (!visible) return;
    const t = reloj.getElapsedTime();
    suave += (progreso.valor - suave) * 0.08;
    // Avance de la cámara + un pequeño movimiento continuo para que nunca esté quieta.
    camara.position.z = 6 - suave * (largo * 0.62);
    camara.position.x += (mouse.x * 0.35 - camara.position.x) * 0.05;
    camara.position.y += (-mouse.y * 0.25 - camara.position.y) * 0.05;
    camara.lookAt(camara.position.x * 0.3, camara.position.y * 0.3, camara.position.z - 10);

    for (const p of planos) {
      const d = camara.position.z - p.position.z; // distancia hacia adelante
      // Aparecen desde la niebla y se desvanecen al pasar cerca.
      const cerca = movil ? 2.2 : 0.8; // en el celu se van antes para no tapar la frase
      const o = d < cerca ? 0 : Math.min(1, (d - cerca) / 1.8);
      p.material.opacity += (o - p.material.opacity) * 0.15;
      p.position.y += Math.sin(t * 0.6 + p.id) * 0.0015;
    }
    renderer.render(escena, camara);
  });

  return { progreso };
}
