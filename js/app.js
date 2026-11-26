/**
 * Contrôleur principal de l'application Dérivées Studio.
 * Gère les modes (Libre / Série), la validation avec explication systématique
 * (en cas d'erreur comme en cas de bonne réponse), le clavier mathématique rapide,
 * la fiche de cours interactive et la persistance locale des statistiques.
 */
(function (ns) {
  'use strict';

  const STORAGE_KEY = 'derivees_studio_stats_v1';
  const THEME_KEY = 'derivees_studio_theme';

  const state = {
    view: 'practice',
    difficulty: 'facile',
    category: 'all',
    mode: 'free', // 'free' | 'serie5' | 'serie10'
    serie: null,  // { total, index, score, results: [] }
    currentEx: null,
    validated: false,
    interactiveCtrl: null,
    drawnPoints: [],
    choiceValues: {},
    lastInput: null,
    labInitialized: false,
    stats: loadStats()
  };

  function defaultStats() {
    return {
      total: 0,
      correct: 0,
      streak: 0,
      bestStreak: 0,
      byCat: {},
      byDiff: {},
      history: []
    };
  }

  function loadStats() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaultStats();
      return Object.assign(defaultStats(), JSON.parse(raw));
    } catch (e) {
      return defaultStats();
    }
  }

  function saveStats() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state.stats));
    } catch (e) { /* mode privé ou quota */ }
  }

  function recordResult(ex, isCorrect) {
    const s = state.stats;
    s.total += 1;
    if (isCorrect) {
      s.correct += 1;
      s.streak += 1;
      if (s.streak > s.bestStreak) s.bestStreak = s.streak;
    } else {
      s.streak = 0;
    }

    s.byCat[ex.category] = s.byCat[ex.category] || { total: 0, correct: 0 };
    s.byCat[ex.category].total += 1;
    if (isCorrect) s.byCat[ex.category].correct += 1;

    s.byDiff[ex.difficulty] = s.byDiff[ex.difficulty] || { total: 0, correct: 0 };
    s.byDiff[ex.difficulty].total += 1;
    if (isCorrect) s.byDiff[ex.difficulty].correct += 1;

    s.history.unshift({
      title: ex.title,
      categoryLabel: ex.categoryLabel,
      difficulty: ex.difficulty,
      ok: isCorrect,
      ts: Date.now()
    });
    if (s.history.length > 30) s.history.length = 30;

    saveStats();
    updateStreakUI();
  }

  function updateStreakUI() {
    const el = document.getElementById('streakCount');
    if (el) el.textContent = String(state.stats.streak);
  }

  /* ---------- Initialisation des contrôles ---------- */
  function initUI() {
    // Thème clair / sombre
    const savedTheme = localStorage.getItem(THEME_KEY);
    if (savedTheme === 'dark') {
      document.documentElement.setAttribute('data-theme', 'dark');
      document.getElementById('themeToggle').textContent = '☀️';
    }
    document.getElementById('themeToggle').addEventListener('click', () => {
      const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
      if (isDark) {
        document.documentElement.removeAttribute('data-theme');
        localStorage.setItem(THEME_KEY, 'light');
        document.getElementById('themeToggle').textContent = '🌙';
      } else {
        document.documentElement.setAttribute('data-theme', 'dark');
        localStorage.setItem(THEME_KEY, 'dark');
        document.getElementById('themeToggle').textContent = '☀️';
      }
    });

    // Onglets de navigation
    document.querySelectorAll('.nav-tab').forEach((btn) => {
      btn.addEventListener('click', () => switchView(btn.dataset.view));
    });

    // Injecter les boutons de catégories
    const catGroup = document.getElementById('categoryGroup');
    for (const cat of ns.CATEGORIES) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'pill-btn';
      btn.dataset.cat = cat.id;
      btn.innerHTML = `<span aria-hidden="true">${cat.icon}</span> ${cat.short}`;
      catGroup.appendChild(btn);
    }

    // Écouteurs Difficulté
    document.querySelectorAll('[data-diff]').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('[data-diff]').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        state.difficulty = btn.dataset.diff;
        if (!state.serie) loadNextExercise();
      });
    });

    // Écouteurs Catégorie
    document.querySelectorAll('[data-cat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('[data-cat]').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        state.category = btn.dataset.cat;
        if (!state.serie) loadNextExercise();
      });
    });

    // Écouteurs Mode (Libre / Série 5 / Série 10)
    document.querySelectorAll('[data-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('[data-mode]').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        state.mode = btn.dataset.mode;
        if (state.mode === 'free') {
          endSerieToFree();
        } else {
          const n = state.mode === 'serie5' ? 5 : 10;
          startSerie(n);
        }
      });
    });

    document.getElementById('quitSerieBtn').addEventListener('click', () => {
      document.querySelectorAll('[data-mode]').forEach(b => b.classList.toggle('active', b.dataset.mode === 'free'));
      state.mode = 'free';
      endSerieToFree();
    });

    document.getElementById('resetStatsBtn').addEventListener('click', () => {
      if (confirm('Réinitialiser tout ton historique et tes statistiques locales ?')) {
        state.stats = defaultStats();
        saveStats();
        updateStreakUI();
        renderStatsView();
      }
    });

    // Raccourci clavier Entrée pour valider ou passer au suivant
    document.addEventListener('keydown', (e) => {
      if (state.view !== 'practice' || !state.currentEx) return;
      if (e.key === 'Enter' && !e.shiftKey) {
        const tag = document.activeElement?.tagName;
        if (tag === 'BUTTON') return;
        e.preventDefault();
        if (!state.validated) handleValidate(false);
        else handleNext();
      }
    });

    updateStreakUI();
    loadNextExercise();
  }

  function switchView(viewName) {
    state.view = viewName;
    document.querySelectorAll('.nav-tab').forEach(t => t.classList.toggle('active', t.dataset.view === viewName));
    document.querySelectorAll('.view').forEach(v => v.classList.toggle('active', v.id === `view-${viewName}`));
    if (viewName === 'course' && !state.labInitialized) {
      state.labInitialized = true;
      ns.GraphEngine.renderSecantLab(document.getElementById('secantLabGraph'), {
        slider: document.getElementById('labHSlider'),
        hVal: document.getElementById('labHVal'),
        tauxVal: document.getElementById('labTauxVal'),
        derivVal: document.getElementById('labDerivVal')
      });
    }
    if (viewName === 'stats') {
      renderStatsView();
    }
  }

  /* ---------- Gestion des Séries ---------- */
  function startSerie(total) {
    state.serie = { total, index: 0, score: 0, results: [] };
    document.getElementById('serieSummaryMount').style.display = 'none';
    document.getElementById('exerciseMount').style.display = 'block';
    updateSerieBar();
    loadNextExercise();
  }

  function endSerieToFree() {
    state.serie = null;
    document.getElementById('serieBar').classList.remove('active');
    document.getElementById('serieSummaryMount').style.display = 'none';
    document.getElementById('exerciseMount').style.display = 'block';
    loadNextExercise();
  }

  function updateSerieBar() {
    const bar = document.getElementById('serieBar');
    if (!state.serie) {
      bar.classList.remove('active');
      return;
    }
    bar.classList.add('active');
    const cur = Math.min(state.serie.index + 1, state.serie.total);
    document.getElementById('serieLabel').textContent = `Exercice ${cur} / ${state.serie.total}`;
    const pct = Math.round((state.serie.results.length / state.serie.total) * 100);
    document.getElementById('serieFill').style.width = `${pct}%`;
    document.getElementById('serieScoreLive').textContent = `Score : ${state.serie.score} / ${state.serie.results.length}`;
  }

  function renderSerieSummary() {
    const mount = document.getElementById('serieSummaryMount');
    const s = state.serie;
    const pct = Math.round((s.score / s.total) * 100);
    let msg = 'Continue de t\'entraîner, chaque erreur corrigée te fait progresser !';
    if (pct === 100) msg = 'Score parfait ! Tu maîtrises ce niveau haut la main !';
    else if (pct >= 80) msg = 'Très beau résultat ! Encore quelques petits réflexes et ce sera parfait.';
    else if (pct >= 50) msg = 'Bon début ! Relis bien les étapes des exercices manqués et relance une série.';

    document.getElementById('exerciseMount').style.display = 'none';
    mount.style.display = 'block';
    mount.innerHTML = `
      <div class="summary-card">
        <h2>🏁 Bilan de la série (${s.total} exercices)</h2>
        <div class="summary-score">${s.score} / ${s.total} <span style="font-size:1.2rem;color:var(--text-soft)">(${pct}%)</span></div>
        <p style="color:var(--text-muted);max-width:520px;margin:0 auto 1.4rem">${msg}</p>
        <div class="history-list" style="max-width:620px;margin:0 auto 1.5rem;text-align:left">
          ${s.results.map((r, i) => `
            <div class="history-item">
              <span><strong>#${i + 1}</strong> · ${r.title} <span class="badge badge-${r.difficulty}" style="margin-left:0.35rem">${ns.DIFF_LABELS[r.difficulty]}</span></span>
              <span style="font-weight:700;color:${r.ok ? 'var(--success)' : 'var(--error)'}">${r.ok ? '✓ Juste' : '✗ À revoir'}</span>
            </div>
          `).join('')}
        </div>
        <div style="display:flex;justify-content:center;gap:0.75rem;flex-wrap:wrap">
          <button type="button" id="restartSerieBtn" class="btn btn-primary">Refaire une série de ${s.total}</button>
          <button type="button" id="backFreeBtn" class="btn btn-ghost">Retour en mode libre</button>
        </div>
      </div>
    `;

    document.getElementById('restartSerieBtn').addEventListener('click', () => startSerie(s.total));
    document.getElementById('backFreeBtn').addEventListener('click', () => {
      document.querySelectorAll('[data-mode]').forEach(b => b.classList.toggle('active', b.dataset.mode === 'free'));
      state.mode = 'free';
      endSerieToFree();
    });
  }

  /* ---------- Chargement & Rendu d'un exercice ---------- */
  function loadNextExercise() {
    const ex = ns.generateExercise(state.category, state.difficulty);
    state.currentEx = ex;
    state.validated = false;
    state.interactiveCtrl = null;
    state.drawnPoints = [];
    state.choiceValues = {};
    state.lastInput = null;
    renderExercise(ex);
    if (state.serie) updateSerieBar();
  }

  function renderExercise(ex) {
    const mount = document.getElementById('exerciseMount');
    const diffLabel = ns.DIFF_LABELS[ex.difficulty] || ex.difficulty;

    const fieldsHTML = ex.inputs.map((inp) => {
      if (inp.type === 'choice') {
        return `
          <div class="field-row">
            <div class="field-label">${inp.labelHTML}</div>
            <div class="choice-group" data-choice-field="${inp.id}">
              ${inp.choices.map(c => `<button type="button" class="choice-btn" data-val="${c.value}">${c.labelHTML}</button>`).join('')}
            </div>
          </div>
        `;
      }
      return `
        <div class="field-row">
          <label class="field-label" for="inp-${inp.id}">${inp.labelHTML}</label>
          <input id="inp-${inp.id}" data-field-id="${inp.id}" class="math-input" type="text" autocomplete="off" spellcheck="false" placeholder="${inp.placeholder || ''}" />
        </div>
      `;
    }).join('');

    const hasTextInputs = ex.inputs.some(i => i.type !== 'choice');
    const quickKeysHTML = hasTextInputs ? `
      <div class="quick-keys">
        <span class="quick-keys-label">Insertion rapide :</span>
        <button type="button" class="key-chip" data-insert="y = ">y =</button>
        <button type="button" class="key-chip" data-insert="x">x</button>
        <button type="button" class="key-chip" data-insert="h">h</button>
        <button type="button" class="key-chip" data-insert="/">/</button>
        <button type="button" class="key-chip" data-insert="-">−</button>
        <button type="button" class="key-chip" data-insert="+">+</button>
        <button type="button" class="key-chip" data-insert=" ; ">;</button>
      </div>
    ` : '';

    mount.innerHTML = `
      <article class="exercise-card">
        <div class="exercise-header">
          <div class="exercise-badges">
            <span class="badge badge-cat">${ex.categoryLabel}</span>
            <span class="badge badge-${ex.difficulty}">${diffLabel}</span>
          </div>
          <h2 class="exercise-title">${ex.title}</h2>
        </div>

        <div class="exercise-body">
          <div class="statement">${ex.statementHTML}</div>

          ${ex.graphConfig ? '<div id="statementGraph" class="graph-box"></div>' : ''}
          ${ex.interactiveGraph ? '<div id="interactiveGraph" class="graph-box"></div>' : ''}

          <div class="answer-zone">
            <div class="answer-fields">${fieldsHTML}</div>
            ${quickKeysHTML}
          </div>

          <div id="hintBox" class="hint-box"><strong>💡 Indice :</strong> ${ex.hintHTML}</div>

          <div class="actions-row">
            <div class="actions-left">
              <button type="button" id="validateBtn" class="btn btn-primary">Valider ma réponse</button>
              <button type="button" id="hintBtn" class="btn btn-warn-soft">Besoin d'un indice ?</button>
              <button type="button" id="giveUpBtn" class="btn btn-ghost">Voir la correction</button>
            </div>
            <div class="actions-right">
              <button type="button" id="nextBtn" class="btn btn-success" style="display:none">
                ${state.serie && state.serie.index + 1 >= state.serie.total ? 'Voir le bilan →' : 'Exercice suivant →'}
              </button>
              ${!state.serie ? '<button type="button" id="skipBtn" class="btn btn-ghost btn-sm">Autre exercice ↻</button>' : ''}
            </div>
          </div>

          <div id="feedbackPanel" class="feedback-panel" aria-live="polite"></div>
        </div>
      </article>
    `;

    // Graphique statique d'énoncé (Lecture graphique)
    if (ex.graphConfig) {
      ns.GraphEngine.renderStatic(document.getElementById('statementGraph'), ex.graphConfig);
    }

    // Graphique interactif (Tracer la tangente)
    if (ex.interactiveGraph) {
      state.interactiveCtrl = ns.GraphEngine.renderInteractiveTangent(
        document.getElementById('interactiveGraph'),
        ex.interactiveGraph,
        (pts) => { state.drawnPoints = pts; }
      );
    }

    // Focus et clavier rapide
    const inputs = mount.querySelectorAll('.math-input');
    if (inputs.length) {
      state.lastInput = inputs[0];
      inputs.forEach((inp) => {
        inp.addEventListener('focus', () => { state.lastInput = inp; });
      });
    }

    mount.querySelectorAll('.key-chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        const target = state.lastInput || mount.querySelector('.math-input');
        if (!target || target.disabled) return;
        const text = chip.dataset.insert;
        const start = target.selectionStart ?? target.value.length;
        const end = target.selectionEnd ?? target.value.length;
        target.value = target.value.slice(0, start) + text + target.value.slice(end);
        target.focus();
        target.setSelectionRange(start + text.length, start + text.length);
      });
    });

    // Boutons de choix multiples (Oui / Non)
    mount.querySelectorAll('.choice-group').forEach((grp) => {
      const fid = grp.dataset.choiceField;
      grp.querySelectorAll('.choice-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          if (state.validated) return;
          grp.querySelectorAll('.choice-btn').forEach(b => b.classList.remove('selected'));
          btn.classList.add('selected');
          state.choiceValues[fid] = btn.dataset.val;
        });
      });
    });

    // Boutons d'action
    document.getElementById('validateBtn').addEventListener('click', () => handleValidate(false));
    document.getElementById('giveUpBtn').addEventListener('click', () => handleValidate(true));
    document.getElementById('hintBtn').addEventListener('click', () => {
      document.getElementById('hintBox').classList.add('visible');
    });
    document.getElementById('nextBtn').addEventListener('click', handleNext);
    const skipBtn = document.getElementById('skipBtn');
    if (skipBtn) skipBtn.addEventListener('click', loadNextExercise);
  }

  /* ---------- Validation & Explication systématique ---------- */
  function handleValidate(gaveUp) {
    if (state.validated || !state.currentEx) return;
    const ex = state.currentEx;

    const userVals = {};
    for (const inp of ex.inputs) {
      if (inp.type === 'choice') {
        userVals[inp.id] = state.choiceValues[inp.id] || '';
      } else {
        const el = document.getElementById(`inp-${inp.id}`);
        userVals[inp.id] = el ? el.value : '';
      }
    }

    const drawnPts = state.interactiveCtrl ? state.interactiveCtrl.getPoints() : [];
    const res = ex.validate(userVals, drawnPts);
    const isCorrect = gaveUp ? false : res.isCorrect;

    state.validated = true;

    // Coloration et verrouillage des champs
    for (const inp of ex.inputs) {
      const el = document.getElementById(`inp-${inp.id}`);
      if (el) {
        el.disabled = true;
        const fr = res.fieldResults[inp.id];
        if (fr) el.classList.add(fr.ok && !gaveUp ? 'is-ok' : 'is-err');
      }
    }

    // Si graphique interactif, révéler la vraie tangente en vert pointillé + triangle de pente !
    if (state.interactiveCtrl && ex.interactiveGraph?.solution) {
      state.interactiveCtrl.revealSolution(ex.interactiveGraph.solution);
    }

    // Boutons
    document.getElementById('validateBtn').disabled = true;
    document.getElementById('giveUpBtn').style.display = 'none';
    document.getElementById('nextBtn').style.display = 'inline-flex';

    // Enregistrer les stats
    recordResult(ex, isCorrect);
    if (state.serie) {
      if (isCorrect) state.serie.score += 1;
      state.serie.results.push({ title: ex.title, difficulty: ex.difficulty, ok: isCorrect });
      updateSerieBar();
    }

    // Construire le panneau de correction & explication (TOUJOURS affiché, juste ou faux !)
    renderFeedback(ex, res, isCorrect, gaveUp);
  }

  function renderFeedback(ex, res, isCorrect, gaveUp) {
    const panel = document.getElementById('feedbackPanel');
    panel.className = `feedback-panel visible ${isCorrect ? 'is-correct' : 'is-wrong'}`;

    const headline = isCorrect
      ? '✅ Bravo ! Réponse exacte !'
      : (gaveUp ? '📘 Voici la correction détaillée' : '❌ Pas tout à fait — regardons pourquoi');

    const subtitle = isCorrect
      ? 'Lis tout de même le rappel de méthode ci-dessous pour ancrer le raisonnement et vérifier ta rédaction.'
      : 'Compare tes résultats étape par étape avec la méthode détaillée ci-dessous.';

    const diagHTML = (!isCorrect && !gaveUp && res.diagnosticHTML)
      ? `<div class="diagnostic-box"><strong>🔍 Diagnostic :</strong> ${res.diagnosticHTML}</div>`
      : '';

    const recapEntries = Object.entries(res.fieldResults || {});
    const recapHTML = recapEntries.length ? `
      <div class="recap-grid">
        ${recapEntries.map(([key, fr]) => {
          const inpDef = ex.inputs.find(i => i.id === key);
          const lbl = inpDef ? inpDef.labelHTML : (key === 'graph' ? 'Tracé sur le graphique' : key);
          const ok = fr.ok && !gaveUp;
          return `
            <div class="recap-item ${ok ? 'ok' : 'err'}">
              <div style="font-weight:700;margin-bottom:0.2rem">${ok ? '✓' : '✗'} ${lbl}</div>
              <div>Ta réponse : ${fr.userDisplay}</div>
              ${!ok ? `<div style="margin-top:0.15rem"><strong>Attendu :</strong> ${fr.expectedDisplay}</div>` : ''}
            </div>
          `;
        }).join('')}
      </div>
    ` : '';

    const exp = ex.explanation;
    const stepsHTML = exp.stepsHTML.map((st, idx) => `
      <li><span class="step-num">${idx + 1}</span><div>${st}</div></li>
    `).join('');

    panel.innerHTML = `
      <div class="feedback-banner">
        <div>
          <h3 class="feedback-headline">${headline}</h3>
          <p class="feedback-sub">${subtitle}</p>
        </div>
      </div>
      ${diagHTML}
      ${recapHTML}
      <div class="correction-body">
        <div class="correction-heading">Explication &amp; Méthode complète</div>
        <div class="formula-pill"><strong>📌 À retenir :</strong> ${exp.formulaHTML}</div>
        <ol class="steps-list">${stepsHTML}</ol>
        ${exp.tipHTML ? `<div class="tip-box"><strong>💡 Astuce DS :</strong> ${exp.tipHTML}</div>` : ''}
        ${exp.graphConfig ? '<div id="correctionGraph" class="graph-box" style="margin-top:1.1rem;margin-bottom:0"></div>' : ''}
      </div>
    `;

    if (exp.graphConfig) {
      ns.GraphEngine.renderStatic(document.getElementById('correctionGraph'), exp.graphConfig);
    }

    panel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  function handleNext() {
    if (state.serie) {
      state.serie.index += 1;
      if (state.serie.index >= state.serie.total) {
        renderSerieSummary();
        return;
      }
    }
    loadNextExercise();
  }

  /* ---------- Vue Statistiques ---------- */
  function renderStatsView() {
    const s = state.stats;
    const pct = s.total ? Math.round((s.correct / s.total) * 100) : 0;

    document.getElementById('statsKpis').innerHTML = `
      <div class="kpi-card"><div class="kpi-value">${s.total}</div><div class="kpi-label">Exercices effectués</div></div>
      <div class="kpi-card"><div class="kpi-value">${s.correct}</div><div class="kpi-label">Bonnes réponses</div></div>
      <div class="kpi-card"><div class="kpi-value">${pct}%</div><div class="kpi-label">Taux de réussite</div></div>
      <div class="kpi-card"><div class="kpi-value">🔥 ${s.bestStreak}</div><div class="kpi-label">Meilleure série</div></div>
    `;

    const catEl = document.getElementById('statsByCat');
    catEl.innerHTML = ns.CATEGORIES.map((cat) => {
      const d = s.byCat[cat.id] || { total: 0, correct: 0 };
      const p = d.total ? Math.round((d.correct / d.total) * 100) : 0;
      return `
        <div class="progress-row">
          <div class="progress-name">${cat.icon} ${cat.short}</div>
          <div class="progress-bar-bg"><div class="progress-bar-fg" style="width:${p}%"></div></div>
          <div class="progress-pct">${d.total ? `${d.correct}/${d.total} (${p}%)` : '—'}</div>
        </div>
      `;
    }).join('');

    const diffEl = document.getElementById('statsByDiff');
    diffEl.innerHTML = ['facile', 'moyen', 'difficile'].map((df) => {
      const d = s.byDiff[df] || { total: 0, correct: 0 };
      const p = d.total ? Math.round((d.correct / d.total) * 100) : 0;
      return `
        <div class="progress-row">
          <div class="progress-name"><span class="badge badge-${df}">${ns.DIFF_LABELS[df]}</span></div>
          <div class="progress-bar-bg"><div class="progress-bar-fg" style="width:${p}%"></div></div>
          <div class="progress-pct">${d.total ? `${d.correct}/${d.total} (${p}%)` : '—'}</div>
        </div>
      `;
    }).join('');

    const histEl = document.getElementById('statsHistory');
    if (!s.history.length) {
      histEl.innerHTML = '<p style="color:var(--text-soft)">Aucun exercice enregistré pour le moment. Lance-toi dans l\'onglet S\'entraîner !</p>';
    } else {
      histEl.innerHTML = s.history.map((h) => `
        <div class="history-item">
          <div>
            <strong>${h.title}</strong>
            <span class="badge badge-cat" style="margin-left:0.4rem">${h.categoryLabel}</span>
            <span class="badge badge-${h.difficulty}" style="margin-left:0.25rem">${ns.DIFF_LABELS[h.difficulty]}</span>
          </div>
          <span style="font-weight:700;color:${h.ok ? 'var(--success)' : 'var(--error)'}">${h.ok ? '✓ Réussi' : '✗ À revoir'}</span>
        </div>
      `).join('');
    }
  }

  document.addEventListener('DOMContentLoaded', initUI);
})(window.DerivApp);
