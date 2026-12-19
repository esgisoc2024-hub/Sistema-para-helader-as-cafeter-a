import '@fontsource-variable/fraunces/full.css';
import '@fontsource-variable/fraunces/full-italic.css';
import '@fontsource-variable/inter';
import './estilos.css';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import {
  MODO_DEMO, negocio, hero, fotosTunel, destacados, historia, notasMargen,
  recorrido, categorias, carta, resenas,
} from './contenido.js';

gsap.registerPlugin(ScrollTrigger);

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const ruta = (f) => import.meta.env.BASE_URL + f;

const sinMovimiento = matchMedia('(prefers-reduced-motion: reduce)').matches;
const esEscritorio = () => matchMedia('(min-width: 900px)').matches;
const conPuntero = matchMedia('(hover: hover) and (pointer: fine)').matches;

if (MODO_DEMO) document.documentElement.classList.add('modo-demo');

// ── Datos fijos (links, dirección, horarios) ──────────────────
$$('[data-maps]').forEach((a) => (a.href = negocio.mapsUrl));
$$('[data-instagram], [data-instagram-corto]').forEach((a) => (a.href = negocio.instagramUrl));
$$('[data-instagram]').forEach((a) => (a.textContent = '@' + negocio.instagram));
$('[data-direccion]').innerHTML = `${esc(negocio.direccion)}<br>${esc(negocio.localidad)}`;
$('[data-horarios]').innerHTML = negocio.horarios.map((h) => `<dt>${esc(h.dias)}</dt><dd>${esc(h.horas)}</dd>`).join('');
$('[data-legal]').textContent = `© ${new Date().getFullYear()} ${negocio.razonSocial}`;
$('[data-creditos]').textContent = MODO_DEMO ? 'Demo · Algunas fotos son ilustrativas (Unsplash) hasta tener las del local.' : '';

// ── Hero ──────────────────────────────────────────────────────
const frase = $('[data-frase]');
frase.innerHTML = hero.frase.split(' ').map((p) => `<span class="palabra"><span>${esc(p)}</span></span>`).join(' ');
$('[data-bajada]').textContent = hero.bajada;

// ── Destacados ────────────────────────────────────────────────
const total = String(destacados.length).padStart(2, '0');
$('[data-destacados]').innerHTML = destacados.map((d, i) => `
  <article class="destacado">
    <figure class="destacado__foto">
      ${d.foto
        ? `<img src="${ruta(d.foto)}" alt="${esc(d.nombre)}" loading="lazy" />`
        : `<div class="foto-pendiente"><span class="perezoso" data-perezoso></span><span>Foto real pendiente</span></div>`}
      ${d.ilustrativa ? '<figcaption class="marca-demo">Foto ilustrativa</figcaption>' : ''}
    </figure>
    <div class="destacado__texto">
      <p class="destacado__num">${String(i + 1).padStart(2, '0')} / ${total}</p>
      <h3 class="destacado__nombre">${esc(d.nombre)}</h3>
      <p class="destacado__lineas">${d.lineas.map(esc).join('<br>')}</p>
      ${d.carta
        ? `<a class="boton boton--borde" href="#carta" data-ir-plato="${d.carta}">Ver en la carta</a>`
        : `<a class="boton boton--borde" href="${negocio.mapsUrl}" target="_blank" rel="noopener">Cómo llegar</a>`}
    </div>
  </article>`).join('');

// ── Historia + notas al margen ────────────────────────────────
$('[data-historia-titulo]').textContent = historia.titulo;
$('[data-historia]').innerHTML = historia.parrafos
  .map((p) => `<p class="manifiesto">${p.split(' ').map((w) => `<span>${esc(w)}</span>`).join(' ')}</p>`).join('');
const nota = {
  horario: () => `<p class="nota__titulo">Horario</p>${negocio.horarios.map((h) => `<p>${esc(h.dias)}<br><strong>${esc(h.horas)}</strong></p>`).join('')}`,
  direccion: () => `<p class="nota__titulo">Dónde</p><p><strong>${esc(negocio.direccion)}</strong><br>${esc(negocio.localidad)}</p><a href="${negocio.mapsUrl}" target="_blank" rel="noopener">Abrir en Maps →</a>`,
  resenas: () => `<p class="nota__titulo">Reseñas</p><p><strong class="nota__grande">${esc(negocio.google.nota)}</strong> de 5 en Google<br>${esc(negocio.google.opiniones)} opiniones</p>`,
};
$('[data-margen]').innerHTML = notasMargen.map((n) => `<div class="nota">${nota[n.tipo]()}</div>`).join('');

// ── Recorrido ─────────────────────────────────────────────────
$('[data-recorrido-titulo]').textContent = recorrido.titulo;
$('[data-recorrido]').innerHTML = recorrido.etapas.map((e, i) => `
  <li class="etapa">
    <img src="${ruta(e.foto)}" alt="${esc(e.titulo)}" loading="lazy" />
    <div class="etapa__texto">
      <p class="etapa__hora">${String(i + 1).padStart(2, '0')} · ${esc(e.hora)}</p>
      <h3>${esc(e.titulo)}</h3>
      <p>${esc(e.texto)}</p>
    </div>
  </li>`).join('');

// ── Carta ─────────────────────────────────────────────────────
const filtros = $('[data-filtros]');
filtros.innerHTML = ['Todo', ...categorias]
  .map((c, i) => `<button type="button" aria-pressed="${i === 0}" data-cat="${esc(c)}">${esc(c)}</button>`).join('');
$('[data-carta]').innerHTML = carta.map((p) => `
  <li class="plato" id="plato-${p.id}" data-cat="${esc(p.categoria)}" data-foto="${p.foto ? ruta(p.foto) : ''}">
    <span class="plato__cat">${esc(p.categoria)}</span>
    <span class="plato__nombre">${esc(p.nombre)}${p.aConfirmar ? ' <em class="marca-demo">a confirmar</em>' : ''}</span>
    <span class="plato__detalle">${esc(p.detalle)}</span>
    ${p.foto ? `<img class="plato__miniatura" src="${ruta(p.foto)}" alt="" loading="lazy" />` : '<span class="plato__miniatura plato__miniatura--vacia"></span>'}
  </li>`).join('');

function filtrar(cat) {
  $$('button', filtros).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.cat === cat)));
  $$('.plato').forEach((li) => (li.hidden = !(cat === 'Todo' || li.dataset.cat === cat)));
  ScrollTrigger.refresh();
}
filtros.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (b) filtrar(b.dataset.cat);
});

// "Ver en la carta": filtra, baja y resalta el plato.
document.addEventListener('click', (e) => {
  const a = e.target.closest('[data-ir-plato]');
  if (!a) return;
  e.preventDefault();
  const li = $('#plato-' + a.dataset.irPlato);
  filtrar(li.dataset.cat);
  const resaltar = () => { li.classList.remove('plato--resaltado'); void li.offsetWidth; li.classList.add('plato--resaltado'); };
  if (lenis) lenis.scrollTo(li, { offset: -window.innerHeight / 3, onComplete: resaltar });
  else { li.scrollIntoView({ block: 'center' }); resaltar(); }
});

// Foto que sigue al cursor (solo con mouse).
if (conPuntero) {
  const caja = $('.carta__cursor');
  const img = $('img', caja);
  const x = gsap.quickTo(caja, 'x', { duration: 0.5, ease: 'power3' });
  const y = gsap.quickTo(caja, 'y', { duration: 0.5, ease: 'power3' });
  const lista = $('[data-carta]');
  lista.addEventListener('pointermove', (e) => { x(e.clientX); y(e.clientY); });
  lista.addEventListener('pointerover', (e) => {
    const li = e.target.closest('.plato');
    if (!li || !li.dataset.foto) { caja.classList.remove('visible'); return; }
    if (img.getAttribute('src') !== li.dataset.foto) img.src = li.dataset.foto;
    caja.classList.add('visible');
  });
  lista.addEventListener('pointerleave', () => caja.classList.remove('visible'));
}

// ── Testimonio ────────────────────────────────────────────────
$('[data-nota]').textContent = negocio.google.nota;
$('[data-opiniones]').textContent = `${negocio.google.opiniones} opiniones en Google`;
$('[data-testimonio]').innerHTML = resenas.map((r) => `
  <blockquote class="resena">
    <span class="resena__estrellas" aria-label="${r.estrellas} de 5 estrellas">${'★'.repeat(r.estrellas)}</span>
    <p>“${esc(r.texto)}”</p>
    <footer>${esc(r.autor)} · Reseña de Google</footer>
  </blockquote>`).join('');

// ── Perezoso (logo) en todos los lugares marcados ─────────────
$$('[data-perezoso]').forEach((el) => el.style.setProperty('--logo', `url(${ruta('perezoso.svg')})`));

// ── Movimiento ────────────────────────────────────────────────
let lenis = null;

if (sinMovimiento) {
  document.documentElement.classList.add('sin-movimiento');
  armarCollage();
} else {
  lenis = new Lenis({ lerp: 0.09 });
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add((t) => lenis.raf(t * 1000));
  gsap.ticker.lagSmoothing(0);

  // Links internos con scroll suave.
  $$('a[href^="#"]:not([data-ir-plato])').forEach((a) => a.addEventListener('click', (e) => {
    const destino = $(a.getAttribute('href'));
    if (!destino) return;
    e.preventDefault();
    lenis.scrollTo(destino, { offset: a.getAttribute('href') === '#inicio' ? 0 : -60 });
  }));

  animarHero();
  animarDestacados();
  animarHistoria();
  animarRecorrido();
  animarRevelados();
}

function armarCollage() {
  $('.hero__collage').innerHTML = fotosTunel.slice(0, 5).map((f) => `<img src="${ruta(f)}" alt="" />`).join('');
}

async function animarHero() {
  gsap.from('.hero__frase .palabra > span', { yPercent: 110, duration: 1.2, ease: 'power4.out', stagger: 0.08, delay: 0.2 });
  gsap.from('.hero__marca, .hero__bajada, .hero__botones, .hero__scroll', { opacity: 0, y: 16, duration: 1, delay: 0.7, stagger: 0.1 });

  let progreso = { valor: 0 };
  try {
    const { crearTunel } = await import('./tunel.js');
    const tunel = crearTunel($('.hero__tunel'), fotosTunel.map(ruta), { movil: !esEscritorio() });
    progreso = tunel.progreso;
  } catch (err) {
    console.warn('Sin WebGL, uso collage', err);
    armarCollage();
  }

  ScrollTrigger.create({
    trigger: '.hero',
    start: 'top top',
    end: 'bottom bottom',
    scrub: true,
    onUpdate: (st) => { progreso.valor = st.progress; },
  });
  gsap.to('.hero__texto', {
    scrollTrigger: { trigger: '.hero', start: '55% bottom', end: 'bottom bottom', scrub: true },
    opacity: 0, y: -40, ease: 'none',
  });
}

function animarDestacados() {
  const tarjetas = $$('.destacado');
  ScrollTrigger.matchMedia({
    '(min-width: 900px)': () => {
      // Escritorio: la sección queda fija y los 4 casos pasan uno sobre otro.
      gsap.set(tarjetas.slice(1), { yPercent: 100 });
      const tl = gsap.timeline({
        scrollTrigger: { trigger: '.destacados', start: 'top top', end: () => '+=' + window.innerHeight * (tarjetas.length - 1), pin: '.destacados__pin', scrub: 0.6 },
      });
      tarjetas.slice(1).forEach((t, i) => {
        tl.to(t, { yPercent: 0, ease: 'none' }, i)
          .to($('.destacado__foto img', tarjetas[i]), { scale: 1.08, ease: 'none' }, i);
      });
    },
    '(max-width: 899px)': () => {
      tarjetas.forEach((t) => gsap.from(t, { scrollTrigger: { trigger: t, start: 'top 85%' }, opacity: 0, y: 40, duration: 0.8 }));
    },
  });
}

function animarHistoria() {
  // Las palabras del manifiesto se "encienden" al bajar.
  $$('.manifiesto').forEach((p) => {
    gsap.fromTo($$('span', p), { opacity: 0.18 }, {
      opacity: 1, stagger: 0.05, ease: 'none',
      scrollTrigger: { trigger: p, start: 'top 80%', end: 'bottom 55%', scrub: true },
    });
  });
  $$('.nota').forEach((n) => gsap.from(n, { scrollTrigger: { trigger: n, start: 'top 85%' }, opacity: 0, x: 20, duration: 0.8 }));
}

function animarRecorrido() {
  ScrollTrigger.matchMedia({
    '(min-width: 900px)': () => {
      // Escritorio: recorrido horizontal mientras bajás.
      const pista = $('.recorrido__pista');
      gsap.to(pista, {
        x: () => -(pista.scrollWidth - window.innerWidth + 64),
        ease: 'none',
        scrollTrigger: { trigger: '.recorrido', start: 'top top', end: () => '+=' + pista.scrollWidth, pin: '.recorrido__pin', scrub: 0.6, invalidateOnRefresh: true },
      });
    },
    '(max-width: 899px)': () => {
      $$('.etapa').forEach((e) => gsap.from(e, { scrollTrigger: { trigger: e, start: 'top 85%' }, opacity: 0, y: 40, duration: 0.8 }));
    },
  });
}

function animarRevelados() {
  $$('.plato').forEach((li, i) => gsap.from(li, { scrollTrigger: { trigger: li, start: 'top 92%' }, opacity: 0, y: 20, duration: 0.6, delay: (i % 4) * 0.04 }));
  gsap.from('.pie__wordmark span:first-child', {
    scrollTrigger: { trigger: '.pie__wordmark', start: 'top bottom', end: 'bottom bottom', scrub: true },
    yPercent: 40, ease: 'none',
  });
}

window.addEventListener('load', () => ScrollTrigger.refresh());
