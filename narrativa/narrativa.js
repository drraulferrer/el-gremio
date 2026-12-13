// El movimiento de la pagina: revelado por secciones, contadores y barra de
// lectura.
//
// Va en su propio fichero y no en linea porque la politica de seguridad del
// sitio (`script-src 'self'`, en vercel.json) bloquea los scripts en linea.
// Hasta la 2.46.0 estaba dentro del HTML, el navegador no lo ejecutaba y en
// produccion solo se veia la portada. Lo vigila tests/paginas.test.js.
(function () {
  document.documentElement.classList.add('con-js');

  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* Revelado por seccion + contadores + barras */
  var io = new IntersectionObserver(function (entradas) {
    entradas.forEach(function (e) {
      if (!e.isIntersecting) return;
      e.target.classList.add('visible');
      e.target.querySelectorAll('.contar').forEach(contar);
      io.unobserve(e.target);
    });
    /* threshold 0, no una fraccion: una seccion mas alta que la ventana
       nunca llega a mostrar un 16 % de si misma y se quedaba oculta para
       siempre. El margen inferior es el que retrasa la entrada. */
  }, { threshold: 0, rootMargin: '0px 0px -12% 0px' });

  document.querySelectorAll('section').forEach(function (s) { io.observe(s); });

  function contar(el) {
    var destino = parseInt(el.dataset.a, 10);
    if (reduce) { el.textContent = destino.toLocaleString('es-ES'); return; }
    var t0 = null, dur = 1100;
    function paso(t) {
      if (t0 === null) t0 = t;
      var p = Math.min((t - t0) / dur, 1);
      var e = 1 - Math.pow(1 - p, 3);
      el.textContent = Math.round(destino * e).toLocaleString('es-ES');
      if (p < 1) requestAnimationFrame(paso);
    }
    requestAnimationFrame(paso);
  }

  /* Rail de XP: se llena con el avance de lectura y nombra el acto */
  var rail = document.getElementById('rail');
  var lleno = document.getElementById('railLleno');
  var acto = document.getElementById('railActo');
  var secciones = Array.prototype.slice.call(document.querySelectorAll('section[data-acto]'));
  var estrecho = window.matchMedia('(max-width:1180px)');
  var pendiente = false;

  function pintar() {
    pendiente = false;
    var alto = document.documentElement.scrollHeight - window.innerHeight;
    var pct = alto > 0 ? Math.min(Math.max(window.scrollY / alto, 0), 1) * 100 : 0;
    var f = (pct / 100).toFixed(4);
    lleno.style.transform = estrecho.matches ? 'scaleX(' + f + ')' : 'scaleY(' + f + ')';

    var medio = window.innerHeight * 0.45, nombre = null;
    for (var i = 0; i < secciones.length; i++) {
      if (secciones[i].getBoundingClientRect().top <= medio) nombre = secciones[i].dataset.acto;
    }
    if (nombre) { acto.textContent = nombre; rail.classList.add('activo'); }
    else { acto.textContent = 'Qué es'; rail.classList.remove('activo'); }
  }

  function alScroll() {
    if (pendiente) return;
    pendiente = true;
    requestAnimationFrame(pintar);
  }

  window.addEventListener('scroll', alScroll, { passive: true });
  window.addEventListener('resize', alScroll);
  pintar();

  /* Los elogios de la maqueta se comportan como el control real: validan */
  document.querySelectorAll('.elogio').forEach(function (b) {
    b.addEventListener('click', function () {
      var caja = b.closest('.maqueta');
      caja.querySelectorAll('.elogio').forEach(function (o) { o.disabled = true; o.style.opacity = '.35'; });
      b.style.opacity = '1';
      b.style.background = '#c5ffca';
      b.querySelector('small').textContent = 'Validada · +15 XP · +8 Talis · elogio enviado';
    });
  });
})();
