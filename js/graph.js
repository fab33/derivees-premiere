/**
 * Moteur graphique SVG haute précision pour courbes, tangentes,
 * triangles de pente, tracé interactif et laboratoire sécante -> tangente.
 */
window.DerivApp = window.DerivApp || {};

(function (ns) {
  'use strict';

  const SVG_NS = 'http://www.w3.org/2000/svg';

  function el(tag, attrs = {}, text = null) {
    const node = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v !== undefined && v !== null) node.setAttribute(k, String(v));
    }
    if (text !== null) node.textContent = String(text);
    return node;
  }

  function fmtNum(v) {
    if (Math.abs(v) < 1e-9) return '0';
    if (Math.abs(v - Math.round(v)) < 1e-6) return String(Math.round(v));
    return String(Math.round(v * 100) / 100).replace('.', ',');
  }

  /**
   * Calcule les fonctions de projection coordonnées maths <-> pixels SVG.
   */
  function makeViewport(cfg) {
    const width = cfg.width || 560;
    const height = cfg.height || 360;
    const pad = cfg.pad || 32;
    const xMin = cfg.xMin ?? -6;
    const xMax = cfg.xMax ?? 6;
    const yMin = cfg.yMin ?? -5;
    const yMax = cfg.yMax ?? 5;

    const plotW = width - 2 * pad;
    const plotH = height - 2 * pad;

    const toX = (x) => pad + ((x - xMin) / (xMax - xMin)) * plotW;
    const toY = (y) => pad + ((yMax - y) / (yMax - yMin)) * plotH;
    const fromX = (px) => xMin + ((px - pad) / plotW) * (xMax - xMin);
    const fromY = (py) => yMax - ((py - pad) / plotH) * (yMax - yMin);

    return { width, height, pad, xMin, xMax, yMin, yMax, plotW, plotH, toX, toY, fromX, fromY };
  }

  function niceStep(span, targetTicks = 10) {
    const raw = span / targetTicks;
    if (raw <= 1) return 1;
    if (raw <= 2) return 2;
    if (raw <= 5) return 5;
    return Math.ceil(raw / 5) * 5;
  }

  /**
   * Dessine le fond : quadrillage, axes, graduations et clipPath.
   */
  function buildBaseSVG(vp, cfg, clipId) {
    const svg = el('svg', {
      viewBox: `0 0 ${vp.width} ${vp.height}`,
      class: 'math-svg',
      role: 'img',
      'aria-label': cfg.ariaLabel || 'Graphique de fonction et tangente'
    });

    const defs = el('defs');
    const clip = el('clipPath', { id: clipId });
    clip.appendChild(el('rect', {
      x: vp.pad,
      y: vp.pad,
      width: vp.plotW,
      height: vp.plotH
    }));
    defs.appendChild(clip);

    // Flèche pour les axes
    const marker = el('marker', {
      id: `${clipId}-arrow`,
      viewBox: '0 0 10 10',
      refX: '7',
      refY: '5',
      markerWidth: '6',
      markerHeight: '6',
      orient: 'auto-start-reverse'
    });
    marker.appendChild(el('path', { d: 'M 0 1 L 8 5 L 0 9 z', class: 'svg-axis-arrow' }));
    defs.appendChild(marker);
    svg.appendChild(defs);

    // Cadre de fond
    svg.appendChild(el('rect', {
      x: vp.pad,
      y: vp.pad,
      width: vp.plotW,
      height: vp.plotH,
      rx: 6,
      class: 'svg-plot-bg'
    }));

    const xStep = cfg.xStep || niceStep(vp.xMax - vp.xMin, 12);
    const yStep = cfg.yStep || niceStep(vp.yMax - vp.yMin, 10);

    // Quadrillage
    const gridG = el('g', { class: 'svg-grid' });
    const xStart = Math.ceil(vp.xMin / xStep) * xStep;
    for (let x = xStart; x <= vp.xMax + 1e-6; x += xStep) {
      const px = vp.toX(x);
      gridG.appendChild(el('line', {
        x1: px, y1: vp.pad, x2: px, y2: vp.pad + vp.plotH,
        class: Math.abs(x) < 1e-6 ? 'svg-grid-zero' : 'svg-grid-line'
      }));
    }
    const yStart = Math.ceil(vp.yMin / yStep) * yStep;
    for (let y = yStart; y <= vp.yMax + 1e-6; y += yStep) {
      const py = vp.toY(y);
      gridG.appendChild(el('line', {
        x1: vp.pad, y1: py, x2: vp.pad + vp.plotW, y2: py,
        class: Math.abs(y) < 1e-6 ? 'svg-grid-zero' : 'svg-grid-line'
      }));
    }
    svg.appendChild(gridG);

    // Axes
    const axesG = el('g', { class: 'svg-axes' });
    const zeroX = Math.min(Math.max(vp.toX(0), vp.pad), vp.pad + vp.plotW);
    const zeroY = Math.min(Math.max(vp.toY(0), vp.pad), vp.pad + vp.plotH);

    // Axe des abscisses
    axesG.appendChild(el('line', {
      x1: vp.pad - 4,
      y1: zeroY,
      x2: vp.pad + vp.plotW + 8,
      y2: zeroY,
      class: 'svg-axis',
      'marker-end': `url(#${clipId}-arrow)`
    }));
    axesG.appendChild(el('text', {
      x: vp.pad + vp.plotW + 14,
      y: zeroY + 4,
      class: 'svg-axis-name'
    }, 'x'));

    // Axe des ordonnées
    axesG.appendChild(el('line', {
      x1: zeroX,
      y1: vp.pad + vp.plotH + 4,
      x2: zeroX,
      y2: vp.pad - 8,
      class: 'svg-axis',
      'marker-end': `url(#${clipId}-arrow)`
    }));
    axesG.appendChild(el('text', {
      x: zeroX + 7,
      y: vp.pad - 10,
      class: 'svg-axis-name'
    }, 'y'));

    // Graduations X
    const labelStepX = cfg.labelStepX || xStep;
    for (let x = Math.ceil(vp.xMin / labelStepX) * labelStepX; x <= vp.xMax + 1e-6; x += labelStepX) {
      if (Math.abs(x) < 1e-6) continue;
      const px = vp.toX(x);
      axesG.appendChild(el('line', { x1: px, y1: zeroY - 3, x2: px, y2: zeroY + 3, class: 'svg-tick' }));
      const labelY = zeroY + 15 > vp.height - 6 ? zeroY - 8 : zeroY + 15;
      axesG.appendChild(el('text', {
        x: px,
        y: labelY,
        'text-anchor': 'middle',
        class: 'svg-tick-label'
      }, fmtNum(x)));
    }

    // Graduations Y
    const labelStepY = cfg.labelStepY || yStep;
    for (let y = Math.ceil(vp.yMin / labelStepY) * labelStepY; y <= vp.yMax + 1e-6; y += labelStepY) {
      if (Math.abs(y) < 1e-6) continue;
      const py = vp.toY(y);
      axesG.appendChild(el('line', { x1: zeroX - 3, y1: py, x2: zeroX + 3, y2: py, class: 'svg-tick' }));
      const anchorLeft = zeroX - 8 < vp.pad + 12;
      axesG.appendChild(el('text', {
        x: anchorLeft ? zeroX + 7 : zeroX - 7,
        y: py + 4,
        'text-anchor': anchorLeft ? 'start' : 'end',
        class: 'svg-tick-label'
      }, fmtNum(y)));
    }

    // Origine O
    if (vp.xMin <= 0 && vp.xMax >= 0 && vp.yMin <= 0 && vp.yMax >= 0) {
      axesG.appendChild(el('text', {
        x: zeroX - 6,
        y: zeroY + 14,
        'text-anchor': 'end',
        class: 'svg-tick-label svg-origin'
      }, '0'));
    }

    svg.appendChild(axesG);
    return svg;
  }

  /**
   * Trace une courbe y = fn(x) en gérant les asymptotes et domaines (ex: 1/x, sqrt(x)).
   */
  function drawCurve(layer, vp, fn, color = '#2563eb', samples = 360) {
    if (!fn) return;
    const dx = (vp.xMax - vp.xMin) / samples;
    const ySpan = vp.yMax - vp.yMin;
    let d = '';
    let prevY = null;

    for (let i = 0; i <= samples; i++) {
      const x = vp.xMin + i * dx;
      let y;
      try {
        y = fn(x);
      } catch (e) {
        y = NaN;
      }
      if (!Number.isFinite(y) || y < vp.yMin - ySpan * 2 || y > vp.yMax + ySpan * 2) {
        prevY = null;
        continue;
      }
      // Coupure si saut vertical énorme (asymptote de 1/x)
      if (prevY !== null && Math.abs(y - prevY) > ySpan * 1.2) {
        prevY = null;
      }
      const px = vp.toX(x);
      const py = vp.toY(y);
      d += (prevY === null ? `M ${px.toFixed(2)} ${py.toFixed(2)}` : ` L ${px.toFixed(2)} ${py.toFixed(2)}`);
      prevY = y;
    }

    if (d) {
      layer.appendChild(el('path', {
        d,
        fill: 'none',
        stroke: color,
        'stroke-width': 2.5,
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round'
      }));
    }
  }

  /**
   * Trace une droite y = m*x + p sur tout le viewport.
   */
  function drawLine(layer, vp, m, p, opts = {}) {
    const x1 = vp.xMin - 2;
    const x2 = vp.xMax + 2;
    const y1 = m * x1 + p;
    const y2 = m * x2 + p;
    layer.appendChild(el('line', {
      x1: vp.toX(x1),
      y1: vp.toY(y1),
      x2: vp.toX(x2),
      y2: vp.toY(y2),
      stroke: opts.color || '#e11d48',
      'stroke-width': opts.width || 2.1,
      'stroke-dasharray': opts.dashed ? '7 5' : null,
      'stroke-linecap': 'round'
    }));
  }

  /**
   * Dessine un point marqué avec étiquette lisible (halo blanc).
   */
  function drawPoint(layer, vp, x, y, opts = {}) {
    const px = vp.toX(x);
    const py = vp.toY(y);
    const color = opts.color || '#e11d48';
    const r = opts.r || 4.8;

    if (opts.project) {
      const zeroX = vp.toX(0);
      const zeroY = vp.toY(0);
      layer.appendChild(el('line', {
        x1: px, y1: py, x2: px, y2: zeroY,
        stroke: color, 'stroke-width': 1.1, 'stroke-dasharray': '3 3', opacity: 0.55
      }));
      layer.appendChild(el('line', {
        x1: px, y1: py, x2: zeroX, y2: py,
        stroke: color, 'stroke-width': 1.1, 'stroke-dasharray': '3 3', opacity: 0.55
      }));
    }

    layer.appendChild(el('circle', {
      cx: px,
      cy: py,
      r,
      fill: opts.hollow ? '#ffffff' : color,
      stroke: opts.hollow ? color : '#ffffff',
      'stroke-width': 2
    }));

    if (opts.label) {
      const ox = opts.dx ?? 10;
      const oy = opts.dy ?? -10;
      layer.appendChild(el('text', {
        x: px + ox,
        y: py + oy,
        class: 'svg-point-label',
        fill: color
      }, opts.label));
    }
  }

  /**
   * Dessine un triangle de pente (Δx, Δy) pour expliquer visuellement f'(a) = Δy / Δx.
   */
  function drawSlopeTriangle(layer, vp, x0, y0, dx, dy, color = '#059669') {
    if (!dx) return;
    const x1 = x0 + dx;
    const y1 = y0 + dy;
    const p0x = vp.toX(x0), p0y = vp.toY(y0);
    const pmx = vp.toX(x1), pmy = vp.toY(y0);
    const p1x = vp.toX(x1), p1y = vp.toY(y1);

    // Segment horizontal Δx
    layer.appendChild(el('line', {
      x1: p0x, y1: p0y, x2: pmx, y2: pmy,
      stroke: color, 'stroke-width': 2.2, 'stroke-dasharray': '4 3'
    }));
    // Segment vertical Δy
    layer.appendChild(el('line', {
      x1: pmx, y1: pmy, x2: p1x, y2: p1y,
      stroke: color, 'stroke-width': 2.2, 'stroke-dasharray': '4 3'
    }));

    // Étiquette Δx
    const dxLabelY = dy >= 0 ? p0y + 15 : p0y - 7;
    layer.appendChild(el('text', {
      x: (p0x + pmx) / 2,
      y: dxLabelY,
      'text-anchor': 'middle',
      class: 'svg-slope-label',
      fill: color
    }, dx > 0 ? `+${fmtNum(dx)}` : fmtNum(dx)));

    // Étiquette Δy
    if (Math.abs(dy) > 1e-6) {
      const dyLabelX = dx > 0 ? pmx + 7 : pmx - 7;
      layer.appendChild(el('text', {
        x: dyLabelX,
        y: (pmy + p1y) / 2 + 4,
        'text-anchor': dx > 0 ? 'start' : 'end',
        class: 'svg-slope-label',
        fill: color
      }, dy > 0 ? `+${fmtNum(dy)}` : fmtNum(dy)));
    }

    // Point d'arrivée
    layer.appendChild(el('circle', {
      cx: p1x, cy: p1y, r: 3.6,
      fill: color, stroke: '#ffffff', 'stroke-width': 1.5
    }));
  }

  let clipCounter = 0;

  const GraphEngine = {
    /**
     * Rendu statique d'un graphique complet (courbe, tangentes, sécante, points, triangles de pente).
     */
    renderStatic(container, cfg) {
      container.innerHTML = '';
      const clipId = `clip-${++clipCounter}`;
      const vp = makeViewport(cfg);
      const svg = buildBaseSVG(vp, cfg, clipId);
      const layer = el('g', { 'clip-path': `url(#${clipId})` });

      // Courbe principale Cf
      if (cfg.fn) {
        drawCurve(layer, vp, cfg.fn, cfg.curveColor || '#2563eb');
      }

      // Droites supplémentaires (ex: parallèle, droite tracée par l'élève)
      if (cfg.extraLines) {
        for (const ln of cfg.extraLines) {
          drawLine(layer, vp, ln.m, ln.p, ln);
        }
      }

      // Sécante (pour taux de variation)
      if (cfg.secant) {
        const s = cfg.secant;
        const m = (s.fb - s.fa) / (s.b - s.a);
        const p = s.fa - m * s.a;
        drawLine(layer, vp, m, p, { color: '#f59e0b', width: 2.2, dashed: false });
        drawSlopeTriangle(layer, vp, s.a, s.fa, s.b - s.a, s.fb - s.fa, '#d97706');
        drawPoint(layer, vp, s.a, s.fa, { label: 'A', color: '#2563eb', project: true, dx: -16, dy: -10 });
        drawPoint(layer, vp, s.b, s.fb, { label: 'M', color: '#d97706', project: true, dx: 10, dy: -10 });
      }

      // Tangentes
      if (cfg.tangents) {
        for (const t of cfg.tangents) {
          const p = t.fa - t.slope * t.a;
          const color = t.color || '#e11d48';
          drawLine(layer, vp, t.slope, p, {
            color,
            width: t.width || 2.1,
            dashed: t.dashed !== false
          });
          if (t.showSlopeTriangle && t.dx) {
            const tx = t.triX ?? t.a;
            const ty = t.triY ?? t.fa;
            drawSlopeTriangle(layer, vp, tx, ty, t.dx, t.slope * t.dx, t.triColor || '#059669');
          }
          if (t.guidePoints) {
            for (const gp of t.guidePoints) {
              drawPoint(layer, vp, gp.x, gp.y, {
                color,
                r: 3.8,
                hollow: true,
                label: gp.label || ''
              });
            }
          }
          drawPoint(layer, vp, t.a, t.fa, {
            label: t.label || 'A',
            color,
            project: t.project !== false,
            dx: t.labelDx ?? 10,
            dy: t.labelDy ?? -10
          });
        }
      }

      // Points indépendants
      if (cfg.points) {
        for (const pt of cfg.points) {
          drawPoint(layer, vp, pt.x, pt.y, pt);
        }
      }

      svg.appendChild(layer);

      // Légende éventuelle
      if (cfg.legend && cfg.legend.length) {
        const legendWrap = document.createElement('div');
        legendWrap.className = 'graph-legend';
        for (const item of cfg.legend) {
          const span = document.createElement('span');
          span.className = 'legend-item';
          span.innerHTML = `<span class="legend-swatch ${item.dashed ? 'dashed' : ''}" style="--swatch:${item.color}"></span>${item.label}`;
          legendWrap.appendChild(span);
        }
        container.appendChild(svg);
        container.appendChild(legendWrap);
      } else {
        container.appendChild(svg);
      }
      return svg;
    },

    /**
     * Graphique interactif pour "Tracer la tangente".
     * L'élève clique sur les nœuds du quadrillage pour placer 1 ou 2 points.
     */
    renderInteractiveTangent(container, cfg, onChange) {
      container.innerHTML = '';
      const clipId = `clip-${++clipCounter}`;
      const vp = makeViewport(cfg);
      const svg = buildBaseSVG(vp, cfg, clipId);
      svg.classList.add('math-svg-interactive');

      const baseLayer = el('g', { 'clip-path': `url(#${clipId})` });
      if (cfg.fn) {
        drawCurve(baseLayer, vp, cfg.fn, '#2563eb');
      }
      if (!cfg.needBothPoints && cfg.fixedPoint) {
        drawPoint(baseLayer, vp, cfg.fixedPoint.x, cfg.fixedPoint.y, {
          label: cfg.fixedPoint.label || 'A',
          color: '#e11d48',
          project: true
        });
      }
      svg.appendChild(baseLayer);

      const userLayer = el('g', { 'clip-path': `url(#${clipId})` });
      const hoverLayer = el('g', { 'clip-path': `url(#${clipId})`, style: 'pointer-events:none' });
      const solutionLayer = el('g', { 'clip-path': `url(#${clipId})` });
      svg.appendChild(solutionLayer);
      svg.appendChild(userLayer);
      svg.appendChild(hoverLayer);

      const snap = cfg.snap || 1;
      const maxPts = cfg.needBothPoints ? 2 : 1;
      let userPts = [];
      let locked = false;

      // Barre d'état sous le graphique
      const statusBar = document.createElement('div');
      statusBar.className = 'interactive-graph-bar';

      const coordReadout = document.createElement('span');
      coordReadout.className = 'coord-readout';
      coordReadout.innerHTML = cfg.needBothPoints
        ? 'Clique sur <strong>2 points du quadrillage</strong> appartenant à la tangente.'
        : `Le point <strong>${cfg.fixedPoint.label || 'A'}</strong> est placé. Clique sur un <strong>2<sup>e</sup> point du quadrillage</strong> pour tracer la tangente.`;

      const resetBtn = document.createElement('button');
      resetBtn.type = 'button';
      resetBtn.className = 'btn btn-ghost btn-sm';
      resetBtn.textContent = 'Effacer le tracé';
      resetBtn.addEventListener('click', () => {
        if (locked) return;
        userPts = [];
        redrawUser();
        if (onChange) onChange(getAllPoints());
      });

      statusBar.appendChild(coordReadout);
      statusBar.appendChild(resetBtn);

      function getAllPoints() {
        if (cfg.needBothPoints) return userPts.slice();
        return userPts.length ? [cfg.fixedPoint, userPts[0]] : [];
      }

      function snapCoord(evt) {
        const rect = svg.getBoundingClientRect();
        const px = ((evt.clientX - rect.left) / rect.width) * vp.width;
        const py = ((evt.clientY - rect.top) / rect.height) * vp.height;
        let x = Math.round(vp.fromX(px) / snap) * snap;
        let y = Math.round(vp.fromY(py) / snap) * snap;
        x = Math.max(vp.xMin, Math.min(vp.xMax, x));
        y = Math.max(vp.yMin, Math.min(vp.yMax, y));
        return { x, y };
      }

      function redrawUser(hoverPt = null) {
        userLayer.innerHTML = '';
        hoverLayer.innerHTML = '';

        const pts = getAllPoints();
        if (pts.length === 2) {
          const [p1, p2] = pts;
          if (Math.abs(p2.x - p1.x) > 1e-6) {
            const m = (p2.y - p1.y) / (p2.x - p1.x);
            const p = p1.y - m * p1.x;
            drawLine(userLayer, vp, m, p, { color: '#7c3aed', width: 2.5, dashed: false });
          } else if (Math.abs(p2.y - p1.y) > 1e-6) {
            userLayer.appendChild(el('line', {
              x1: vp.toX(p1.x), y1: vp.pad, x2: vp.toX(p1.x), y2: vp.pad + vp.plotH,
              stroke: '#7c3aed', 'stroke-width': 2.5
            }));
          }
        }

        // Points placés par l'élève
        userPts.forEach((pt, idx) => {
          const lbl = cfg.needBothPoints ? `P${idx + 1}(${fmtNum(pt.x)};${fmtNum(pt.y)})` : `B(${fmtNum(pt.x)};${fmtNum(pt.y)})`;
          drawPoint(userLayer, vp, pt.x, pt.y, { color: '#7c3aed', r: 5.5, label: lbl });
        });

        // Aperçu au survol
        if (hoverPt && !locked) {
          const hpx = vp.toX(hoverPt.x);
          const hpy = vp.toY(hoverPt.y);
          hoverLayer.appendChild(el('circle', {
            cx: hpx, cy: hpy, r: 6,
            fill: 'rgba(124, 58, 237, 0.22)',
            stroke: '#7c3aed', 'stroke-width': 1.8
          }));
          // Ligne fantôme si 1 point existe déjà
          const anchor = !cfg.needBothPoints
            ? cfg.fixedPoint
            : (userPts.length === 1 ? userPts[0] : null);
          if (anchor && (anchor.x !== hoverPt.x || anchor.y !== hoverPt.y) && userPts.length < maxPts) {
            if (Math.abs(hoverPt.x - anchor.x) > 1e-6) {
              const m = (hoverPt.y - anchor.y) / (hoverPt.x - anchor.x);
              const p = anchor.y - m * anchor.x;
              drawLine(hoverLayer, vp, m, p, { color: 'rgba(124, 58, 237, 0.45)', width: 1.8, dashed: true });
            }
          }
        }

        // Mise à jour du texte
        if (pts.length === 2) {
          const [p1, p2] = pts;
          const dx = p2.x - p1.x;
          const dy = p2.y - p1.y;
          const slopeTxt = Math.abs(dx) < 1e-6 ? 'verticale' : fmtNum(dy / dx);
          coordReadout.innerHTML = `Droite tracée par <strong>(${fmtNum(p1.x)} ; ${fmtNum(p1.y)})</strong> et <strong>(${fmtNum(p2.x)} ; ${fmtNum(p2.y)})</strong> — pente : <strong>${slopeTxt}</strong>`;
        } else if (cfg.needBothPoints && userPts.length === 1) {
          coordReadout.innerHTML = `Point 1 placé en <strong>(${fmtNum(userPts[0].x)} ; ${fmtNum(userPts[0].y)})</strong>. Clique sur un <strong>2<sup>e</sup> point</strong>.`;
        } else {
          coordReadout.innerHTML = cfg.needBothPoints
            ? 'Clique sur <strong>2 points du quadrillage</strong> appartenant à la tangente.'
            : `Point <strong>${cfg.fixedPoint.label || 'A'}</strong> fixé. Clique sur un <strong>2<sup>e</sup> point du quadrillage</strong>.`;
        }
      }

      svg.addEventListener('mousemove', (evt) => {
        if (locked) return;
        const pt = snapCoord(evt);
        redrawUser(pt);
      });

      svg.addEventListener('mouseleave', () => {
        if (locked) return;
        redrawUser(null);
      });

      svg.addEventListener('click', (evt) => {
        if (locked) return;
        const pt = snapCoord(evt);
        // Évite de cliquer exactement sur le point fixe ou un point déjà placé
        if (!cfg.needBothPoints && pt.x === cfg.fixedPoint.x && pt.y === cfg.fixedPoint.y) return;
        if (cfg.needBothPoints && userPts.length === 1 && pt.x === userPts[0].x && pt.y === userPts[0].y) return;

        if (userPts.length >= maxPts) {
          userPts = [pt];
        } else {
          userPts.push(pt);
        }
        redrawUser(null);
        if (onChange) onChange(getAllPoints());
      });

      container.appendChild(svg);
      container.appendChild(statusBar);

      return {
        getPoints: getAllPoints,
        revealSolution(solCfg) {
          locked = true;
          svg.classList.remove('math-svg-interactive');
          resetBtn.disabled = true;
          hoverLayer.innerHTML = '';
          solutionLayer.innerHTML = '';
          const p = solCfg.fa - solCfg.slope * solCfg.a;
          drawLine(solutionLayer, vp, solCfg.slope, p, { color: '#059669', width: 2.8, dashed: true });
          if (solCfg.dx) {
            drawSlopeTriangle(solutionLayer, vp, solCfg.a, solCfg.fa, solCfg.dx, solCfg.slope * solCfg.dx, '#059669');
          }
          drawPoint(solutionLayer, vp, solCfg.a, solCfg.fa, {
            label: solCfg.label || 'A',
            color: '#059669',
            project: true
          });
        }
      };
    },

    /**
     * Laboratoire interactif pour la fiche de cours :
     * montre la sécante (AM) qui tend vers la tangente en A quand h -> 0.
     */
    renderSecantLab(container, controls) {
      const fn = (x) => 0.35 * x * x - 0.2 * x + 0.5;
      const a = 1;
      const fa = fn(a); // 0.65
      const fpa = 0.7 * a - 0.2; // 0.5

      const update = () => {
        let h = parseFloat(controls.slider.value);
        if (Math.abs(h) < 0.05) h = h >= 0 ? 0.05 : -0.05;
        const b = a + h;
        const fb = fn(b);
        const taux = (fb - fa) / h;

        controls.hVal.textContent = fmtNum(h);
        controls.tauxVal.textContent = (Math.round(taux * 1000) / 1000).toString().replace('.', ',');
        controls.derivVal.textContent = fmtNum(fpa);

        GraphEngine.renderStatic(container, {
          width: 560,
          height: 310,
          xMin: -3,
          xMax: 5,
          yMin: -1,
          yMax: 6,
          xStep: 1,
          yStep: 1,
          fn,
          tangents: [{
            a, fa, slope: fpa, label: 'A', color: '#059669', dashed: true, project: true, labelDx: -16, labelDy: -10
          }],
          extraLines: [{
            m: taux, p: fa - taux * a, color: '#f59e0b', width: 2.3, dashed: false
          }],
          points: [{
            x: b, y: fb, label: 'M', color: '#f59e0b', r: 5.2, project: true, dx: 10, dy: -10
          }],
          legend: [
            { color: '#2563eb', label: 'Courbe C<sub>f</sub>' },
            { color: '#f59e0b', label: 'Sécante (AM) — pente = taux de variation' },
            { color: '#059669', label: 'Tangente en A — pente = f\'(1) = 0,5', dashed: true }
          ]
        });
      };

      controls.slider.addEventListener('input', update);
      update();
    }
  };

  ns.GraphEngine = GraphEngine;
})(window.DerivApp);
