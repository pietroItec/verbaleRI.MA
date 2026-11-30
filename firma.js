'use strict';
// Riquadro per firmare col dito. Restituisce la firma come PNG (data URL) ritagliato sul tratto.
const Firma = (() => {
  const COLORE = '#14286e';

  function crea(contenitore, valoreIniziale, onCambia) {
    const tela = document.createElement('canvas');
    tela.className = 'firma-tela';
    const cancella = document.createElement('button');
    cancella.type = 'button';
    cancella.className = 'piccolo';
    cancella.textContent = 'Cancella firma';
    const suggerimento = document.createElement('span');
    suggerimento.className = 'firma-vuota';
    suggerimento.textContent = 'Firma qui col dito';
    const area = document.createElement('div');
    area.className = 'firma-area';
    area.append(tela, suggerimento);
    contenitore.append(area, cancella);

    const ctx = tela.getContext('2d');
    let dpr = 1;
    let box = null; // ingombro del tratto in pixel della tela
    let ultimo = null;
    let valore = valoreIniziale || '';

    function dimensiona() {
      const larg = area.clientWidth;
      if (!larg) return;
      dpr = window.devicePixelRatio || 1;
      const alt = Math.round(larg / 2.4);
      tela.width = Math.round(larg * dpr);
      tela.height = Math.round(alt * dpr);
      tela.style.height = alt + 'px';
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = COLORE;
      ctx.lineWidth = 2.4 * dpr;
      box = null;
      if (valore) disegnaImmagine(valore);
      aggiornaSuggerimento();
    }

    function disegnaImmagine(url) {
      const img = new Image();
      img.onload = () => {
        const s = Math.min((tela.width * 0.9) / img.width, (tela.height * 0.9) / img.height, 1.5 * dpr);
        const w = img.width * s, h = img.height * s;
        const x = (tela.width - w) / 2, y = (tela.height - h) / 2;
        ctx.drawImage(img, x, y, w, h);
        estendi(x, y);
        estendi(x + w, y + h);
      };
      img.src = url;
    }

    function estendi(x, y) {
      if (!box) box = { x0: x, y0: y, x1: x, y1: y };
      else {
        box.x0 = Math.min(box.x0, x); box.y0 = Math.min(box.y0, y);
        box.x1 = Math.max(box.x1, x); box.y1 = Math.max(box.y1, y);
      }
    }

    function punto(e) {
      const r = tela.getBoundingClientRect();
      return { x: (e.clientX - r.left) * dpr, y: (e.clientY - r.top) * dpr };
    }

    function esporta() {
      if (!box) return '';
      const pad = 4 * dpr;
      const x0 = Math.max(0, Math.floor(box.x0 - pad)), y0 = Math.max(0, Math.floor(box.y0 - pad));
      const x1 = Math.min(tela.width, Math.ceil(box.x1 + pad)), y1 = Math.min(tela.height, Math.ceil(box.y1 + pad));
      const t = document.createElement('canvas');
      t.width = x1 - x0;
      t.height = y1 - y0;
      t.getContext('2d').drawImage(tela, x0, y0, t.width, t.height, 0, 0, t.width, t.height);
      return t.toDataURL('image/png');
    }

    function aggiornaSuggerimento() {
      suggerimento.hidden = !!valore;
      cancella.hidden = !valore;
    }

    tela.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      tela.setPointerCapture(e.pointerId);
      ultimo = punto(e);
      ctx.beginPath();
      ctx.arc(ultimo.x, ultimo.y, ctx.lineWidth / 2, 0, Math.PI * 2);
      ctx.fillStyle = COLORE;
      ctx.fill();
      estendi(ultimo.x, ultimo.y);
      suggerimento.hidden = true;
    });
    tela.addEventListener('pointermove', (e) => {
      if (!ultimo) return;
      e.preventDefault();
      const p = punto(e);
      ctx.beginPath();
      ctx.moveTo(ultimo.x, ultimo.y);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
      estendi(p.x, p.y);
      ultimo = p;
    });
    const fine = () => {
      if (!ultimo) return;
      ultimo = null;
      valore = esporta();
      aggiornaSuggerimento();
      onCambia(valore);
    };
    tela.addEventListener('pointerup', fine);
    tela.addEventListener('pointercancel', fine);

    cancella.addEventListener('click', () => {
      ctx.clearRect(0, 0, tela.width, tela.height);
      box = null;
      valore = '';
      aggiornaSuggerimento();
      onCambia('');
    });

    // La tela prende le misure quando diventa visibile (sezioni nascoste) e se cambia larghezza.
    let larghezza = 0;
    new ResizeObserver(() => {
      if (area.clientWidth && area.clientWidth !== larghezza) {
        larghezza = area.clientWidth;
        dimensiona();
      }
    }).observe(area);
  }

  return { crea };
})();
