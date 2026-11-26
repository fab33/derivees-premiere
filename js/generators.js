/**
 * Générateurs dynamiques d'exercices de Première Spécialité Mathématiques :
 * Chapitre Dérivation (Taux de variation, Nombre dérivé, Lecture graphique,
 * Équation réduite de tangente, Tracé interactif de tangente, Défis).
 */
window.DerivApp = window.DerivApp || {};

(function (ns) {
  'use strict';

  const { Frac, Poly, MathFmt: M, AnswerParser: AP, Rand: R } = ns;

  const CATEGORIES = [
    { id: 'taux', label: 'Taux de variation', short: 'Taux de variation', icon: 'Δ' },
    { id: 'nombre_derive', label: 'Nombre dérivé f\'(a)', short: 'Nombre dérivé', icon: 'f′' },
    { id: 'lecture_graphique', label: 'Lecture graphique', short: 'Lecture graphique', icon: '📈' },
    { id: 'equation_tangente', label: 'Équation de tangente', short: 'Équation tangente', icon: 'y=' },
    { id: 'tracer_tangente', label: 'Tracer la tangente', short: 'Tracer tangente', icon: '✏️' },
    { id: 'problemes', label: 'Défis & Problèmes', short: 'Défis', icon: '★' }
  ];

  const DIFF_LABELS = {
    facile: 'Facile',
    moyen: 'Moyen',
    difficile: 'Difficile'
  };

  let exSeq = 0;
  function nextId(cat, diff) {
    return `${cat}-${diff}-${Date.now()}-${++exSeq}`;
  }

  /** Utilitaire : calcule une fenêtre d'affichage propre autour d'un point d'intérêt */
  function autoWindow(cx, cy, slope = 0, halfW = 5) {
    const xMin = Math.floor(cx - halfW);
    const xMax = Math.ceil(cx + halfW);
    const spanY = Math.max(5, Math.min(12, Math.ceil(Math.abs(slope) * 2.5 + 3)));
    let yMin = Math.floor(cy - spanY);
    let yMax = Math.ceil(cy + spanY);
    // Garantir que 0 est visible si proche
    if (yMin > 0 && yMin <= 3) yMin = -1;
    if (yMax < 0 && yMax >= -3) yMax = 1;
    return { xMin, xMax, yMin, yMax };
  }

  /** Helper pour valider un champ Frac */
  function checkFracField(raw, expectedFrac, preferDecimal = false) {
    const parsed = AP.parseFrac(raw);
    const ok = parsed !== null && parsed.eq(expectedFrac);
    return {
      ok,
      parsed,
      userDisplay: parsed ? M.inline(parsed.toHTML({ preferDecimal })) : (raw ? `« ${raw} » (format non reconnu)` : '<em>vide</em>'),
      expectedDisplay: M.inline(M.numWithAlt(expectedFrac, preferDecimal))
    };
  }

  /** Helper pour valider une droite y = mx + p */
  function checkLineField(raw, expectedM, expectedP, preferDecimal = false) {
    const parsed = AP.parseLinear(raw, 'x', true);
    const ok = parsed !== null && parsed.m.eq(expectedM) && parsed.p.eq(expectedP);
    return {
      ok,
      parsed,
      userDisplay: parsed ? M.inline(M.lineEq(parsed.m, parsed.p, preferDecimal)) : (raw ? `« ${raw} » (format non reconnu)` : '<em>vide</em>'),
      expectedDisplay: M.inline(M.lineEq(expectedM, expectedP, preferDecimal))
    };
  }

  /** Helper pour valider une expression linéaire en h : m*h + p */
  function checkLinearHField(raw, expectedM, expectedP) {
    const parsed = AP.parseLinear(raw, 'h', false);
    const ok = parsed !== null && parsed.m.eq(expectedM) && parsed.p.eq(expectedP);
    return {
      ok,
      parsed,
      userDisplay: parsed ? M.inline(M.poly([parsed.p, parsed.m], 'h')) : (raw ? `« ${raw} » (format non reconnu)` : '<em>vide</em>'),
      expectedDisplay: M.inline(M.poly([expectedP, expectedM], 'h'))
    };
  }

  /** Diagnostic ciblé sur les erreurs classiques d'équation de tangente */
  function diagnoseTangentError(parsed, a, fa, fpa, rawInput = '') {
    if (!parsed) {
      if (rawInput && rawInput.includes('(') && /x/i.test(rawInput)) {
        return `Pense à <strong>développer et réduire</strong> ton expression pour obtenir l'équation réduite sous la forme <strong>y = mx + p</strong> !`;
      }
      return 'Pense à écrire l\'équation sous la forme réduite <strong>y = mx + p</strong> (par exemple <code>y = 2x - 3</code> ou <code>y = -1/2 x + 4</code>).';
    }
    const expectedP = fa.sub(fpa.mul(a));
    if (parsed.m.eq(fpa) && !parsed.p.eq(expectedP)) {
      // Erreur de signe dans (x - a) -> f'(a)(x + a) + f(a)
      const wrongSignP = fa.add(fpa.mul(a));
      if (!a.isZero() && parsed.p.eq(wrongSignP)) {
        return `Ton coefficient directeur ${M.inline(fpa.toHTML())} est <strong>juste</strong> ! En revanche, attention au signe dans ${M.inline(`(<i>x</i> − <i>a</i>)`)} : avec ${M.inline(`<i>a</i> = ${a.toHTML()}`)}, on a ${M.inline(M.xMinusA(a))}.`;
      }
      // Oubli d'ajouter f(a)
      if (parsed.p.eq(fpa.mul(a).neg())) {
        return `Ton coefficient directeur est juste, mais tu as oublié d'ajouter ${M.inline(`<i>f</i>(${a.toHTML()}) = ${fa.toHTML()}`)} à la fin de la formule ${M.inline('<i>y</i> = <i>f</i>′(<i>a</i>)(<i>x</i> − <i>a</i>) + <i>f</i>(<i>a</i>)')} !`;
      }
      // Soustraction de f(a) au lieu d'addition
      if (!fa.isZero() && parsed.p.eq(fpa.mul(a).neg().sub(fa))) {
        return `Ton coefficient directeur est juste ! Attention au signe devant ${M.inline('<i>f</i>(<i>a</i>)')} : dans la formule, c'est bien <strong>+</strong> ${M.inline('<i>f</i>(<i>a</i>)')}.`;
      }
      return `Ton coefficient directeur ${M.inline(fpa.toHTML())} est <strong>exact</strong> ! L'erreur vient uniquement du calcul de l'ordonnée à l'origine lors du développement de ${M.inline(`${fpa.toHTML({ parensIfNeg: true })}${M.xMinusA(a)} + ${fa.toHTML({ parensIfNeg: true })}`)}.`;
    }
    if (parsed.m.eq(fa) && !fa.eq(fpa)) {
      return `Attention à ne pas confondre ${M.inline('<i>f</i>(<i>a</i>)')} (l'ordonnée du point) et ${M.inline('<i>f</i>′(<i>a</i>)')} (le coefficient directeur de la tangente) !`;
    }
    if (parsed.m.eq(fpa.neg()) && !fpa.isZero()) {
      return `Attention au signe du coefficient directeur : tu as mis ${M.inline(parsed.m.toHTML())} au lieu de ${M.inline(fpa.toHTML())}.`;
    }
    return '';
  }

  /**
   * =========================================================================
   * 1. TAUX DE VARIATION (Cours I.1)
   * =========================================================================
   */
  function genTaux(diff) {
    if (diff === 'facile') {
      // Calcul numérique du taux de variation pour un trinôme simple
      const c2 = R.pick([1, 1, 2, -1]);
      const c1 = R.int(-3, 3);
      const c0 = R.int(-4, 4);
      const coeffs = [Frac.of(c0), Frac.of(c1), Frac.of(c2)];
      const a = Frac.of(R.int(-2, 3));
      const h = Frac.of(R.pick([1, 2, 3, -1, -2]));
      const ah = a.add(h);
      const fa = Poly.evalFrac(coeffs, a);
      const fah = Poly.evalFrac(coeffs, ah);
      const taux = fah.sub(fa).div(h);

      const xMin = Math.min(a.toNumber(), ah.toNumber()) - 3;
      const xMax = Math.max(a.toNumber(), ah.toNumber()) + 3;
      const yMin = Math.min(fa.toNumber(), fah.toNumber(), 0) - 3;
      const yMax = Math.max(fa.toNumber(), fah.toNumber(), 0) + 3;

      return {
        id: nextId('taux', diff),
        category: 'taux',
        categoryLabel: 'Taux de variation',
        difficulty: diff,
        title: 'Calcul numérique d\'un taux de variation',
        statementHTML: `
          <p>Soit ${M.inline('<i>f</i>')} la fonction définie sur ${M.inline('ℝ')} par :</p>
          ${M.block(`<i>f</i>(<i>x</i>) = ${M.poly(coeffs)}`)}
          <p>Calculer le <strong>taux de variation</strong> de ${M.inline('<i>f</i>')} entre ${M.inline(`<i>a</i> = ${a.toHTML()}`)} et ${M.inline(`<i>a</i> + <i>h</i>`)} pour ${M.inline(`<i>h</i> = ${h.toHTML()}`)} (c'est-à-dire entre ${M.inline(a.toHTML())} et ${M.inline(ah.toHTML())}).</p>
        `,
        inputs: [{
          id: 'taux',
          labelHTML: `Taux de variation ${M.inline(M.frac(`<i>f</i>(${ah.toHTML()}) − <i>f</i>(${a.toHTML()})`, h.toHTML()))} =`,
          type: 'frac',
          placeholder: 'Ex: 5 ou -3/2',
          expected: taux
        }],
        hintHTML: `Commence par calculer séparément ${M.inline(`<i>f</i>(${a.toHTML()})`)} et ${M.inline(`<i>f</i>(${ah.toHTML()})`)}, puis applique la formule ${M.inline(M.frac('<i>f</i>(<i>a</i> + <i>h</i>) − <i>f</i>(<i>a</i>)', '<i>h</i>'))}.`,
        validate(vals) {
          const r = checkFracField(vals.taux, taux);
          let diag = '';
          if (!r.ok && r.parsed) {
            if (r.parsed.eq(fah.sub(fa))) {
              diag = `Tu as calculé la variation ${M.inline(`<i>f</i>(${ah.toHTML()}) − <i>f</i>(${a.toHTML()}) = ${fah.sub(fa).toHTML()}`)}, mais tu as oublié de diviser par ${M.inline(`<i>h</i> = ${h.toHTML()}`)} !`;
            } else if (r.parsed.eq(taux.neg())) {
              diag = `Attention à l'ordre de la soustraction : c'est ${M.inline('<i>f</i>(<i>a</i> + <i>h</i>) − <i>f</i>(<i>a</i>)')} au numérateur (signe opposé trouvé).`;
            }
          }
          return { isCorrect: r.ok, fieldResults: { taux: r }, diagnosticHTML: diag };
        },
        explanation: {
          formulaHTML: `Le taux de variation de ${M.inline('<i>f</i>')} entre ${M.inline('<i>a</i>')} et ${M.inline('<i>a</i> + <i>h</i>')} est : ${M.inline(M.frac('<i>f</i>(<i>a</i> + <i>h</i>) − <i>f</i>(<i>a</i>)', '<i>h</i>'))}.`,
          stepsHTML: [
            `On calcule l'image de ${M.inline(`<i>a</i> = ${a.toHTML()}`)} : ${M.inline(`<i>f</i>(${a.toHTML()}) = ${fa.toHTML()}`)}.`,
            `On a ${M.inline(`<i>a</i> + <i>h</i> = ${a.toHTML()} + ${h.toHTML({ parensIfNeg: true })} = ${ah.toHTML()}`)}, donc ${M.inline(`<i>f</i>(${ah.toHTML()}) = ${fah.toHTML()}`)}.`,
            `On applique la formule : ${M.inline(`${M.frac(`${fah.toHTML()} − ${fa.toHTML({ parensIfNeg: true })}`, h.toHTML())} = ${M.frac(fah.sub(fa).toHTML(), h.toHTML())} = ${taux.toHTML()}`)}.`
          ],
          tipHTML: `Géométriquement, ce taux de variation ${M.inline(taux.toHTML())} est le <strong>coefficient directeur de la droite sécante (AM)</strong> reliant ${M.inline(M.point('A', a, fa))} et ${M.inline(M.point('M', ah, fah))}.`,
          graphConfig: {
            xMin, xMax, yMin, yMax,
            fn: (x) => Poly.evalNum(coeffs, x),
            secant: { a: a.toNumber(), fa: fa.toNumber(), b: ah.toNumber(), fb: fah.toNumber() },
            legend: [
              { color: '#2563eb', label: 'Courbe C<sub>f</sub>' },
              { color: '#f59e0b', label: `Sécante (AM) de pente ${taux.toPlain()}` }
            ]
          }
        }
      };
    }

    if (diff === 'moyen') {
      // Exprimer le taux de variation en fonction de h puis déduire f'(a)
      const c2 = R.pick([1, 1, 2, -1, -2]);
      const c1 = R.int(-4, 4);
      const c0 = R.int(-5, 5);
      const coeffs = [Frac.of(c0), Frac.of(c1), Frac.of(c2)];
      const a = Frac.of(R.int(-3, 3));
      // f(a+h) - f(a) = c2*(2ah + h^2) + c1*h = h * (c2*h + 2*c2*a + c1)
      const coefH = Frac.of(c2);
      const constTerm = Frac.of(2 * c2).mul(a).add(c1);
      const fa = Poly.evalFrac(coeffs, a);
      const fpa = constTerm;
      const win = autoWindow(a.toNumber(), fa.toNumber(), fpa.toNumber());

      return {
        id: nextId('taux', diff),
        category: 'taux',
        categoryLabel: 'Taux de variation',
        difficulty: diff,
        title: 'Expression du taux de variation en fonction de h',
        statementHTML: `
          <p>Soit ${M.inline('<i>f</i>')} la fonction définie sur ${M.inline('ℝ')} par :</p>
          ${M.block(`<i>f</i>(<i>x</i>) = ${M.poly(coeffs)}`)}
          <p><strong>1)</strong> Pour ${M.inline('<i>h</i> ≠ 0')}, exprimer le taux de variation ${M.inline(M.frac(`<i>f</i>(${a.toHTML()} + <i>h</i>) − <i>f</i>(${a.toHTML()})`, '<i>h</i>'))} en fonction de ${M.inline('<i>h</i>')} (sous forme simplifiée).</p>
          <p><strong>2)</strong> En déduire le nombre dérivé ${M.inline(`<i>f</i>′(${a.toHTML()})`)} lorsque ${M.inline('<i>h</i>')} tend vers ${M.inline('0')}.</p>
        `,
        inputs: [
          {
            id: 'tau_h',
            labelHTML: `1) Taux de variation en fonction de ${M.inline('<i>h</i>')} :`,
            type: 'linear_h',
            placeholder: 'Ex: 2h + 5 ou -h + 3',
            expected: { m: coefH, p: constTerm }
          },
          {
            id: 'fprime',
            labelHTML: `2) Nombre dérivé ${M.inline(`<i>f</i>′(${a.toHTML()})`)} =`,
            type: 'frac',
            placeholder: 'Ex: 5',
            expected: fpa
          }
        ],
        hintHTML: `Développe ${M.inline(`(${a.toHTML()} + <i>h</i>)<sup>2</sup>`)} à l'aide de l'identité remarquable, soustrais ${M.inline(`<i>f</i>(${a.toHTML()}) = ${fa.toHTML()}`)}, puis factorise par ${M.inline('<i>h</i>')} au numérateur pour simplifier la fraction !`,
        validate(vals) {
          const r1 = checkLinearHField(vals.tau_h, coefH, constTerm);
          const r2 = checkFracField(vals.fprime, fpa);
          let diag = '';
          if (!r1.ok && r1.parsed && r1.parsed.m.isZero() && r1.parsed.p.eq(fpa)) {
            diag = `À la question 1, le taux de variation dépend encore de ${M.inline('<i>h</i>')} avant de faire tendre ${M.inline('<i>h</i>')} vers 0 !`;
          } else if (r1.ok && !r2.ok) {
            diag = `Ton taux de variation est exact ! Pour la question 2, il suffit de remplacer ${M.inline('<i>h</i>')} par ${M.inline('0')} dans ${M.inline(M.poly([constTerm, coefH], 'h'))}.`;
          }
          return { isCorrect: r1.ok && r2.ok, fieldResults: { tau_h: r1, fprime: r2 }, diagnosticHTML: diag };
        },
        explanation: {
          formulaHTML: `Le nombre dérivé est la limite du taux de variation : ${M.inline(`${M.lim('h', '0')} ${M.frac('<i>f</i>(<i>a</i> + <i>h</i>) − <i>f</i>(<i>a</i>)', '<i>h</i>')} = <i>f</i>′(<i>a</i>)`)}.`,
          stepsHTML: [
            `On calcule d'abord ${M.inline(`<i>f</i>(${a.toHTML()}) = ${fa.toHTML()}`)}.`,
            `On développe ${M.inline(`<i>f</i>(${a.toHTML()} + <i>h</i>)`)} : en développant ${M.inline(`(${a.toHTML()} + <i>h</i>)<sup>2</sup> = ${a.mul(a).toHTML()} ${a.mul(2).isZero() ? '' : (a.mul(2).isPos() ? '+ ' + a.mul(2).toHTML() + '<i>h</i>' : '− ' + a.mul(2).abs().toHTML() + '<i>h</i>')} + <i>h</i><sup>2</sup>`)}, on obtient ${M.inline(`<i>f</i>(${a.toHTML()} + <i>h</i>) − <i>f</i>(${a.toHTML()}) = ${M.poly([0, constTerm, coefH], 'h')}`)}.`,
            `Pour ${M.inline('<i>h</i> ≠ 0')}, on factorise par ${M.inline('<i>h</i>')} et on simplifie : ${M.inline(`${M.frac(`<i>h</i>(${M.poly([constTerm, coefH], 'h')})`, '<i>h</i>')} = ${M.poly([constTerm, coefH], 'h')}`)}.`,
            `Quand ${M.inline('<i>h</i> → 0')}, le terme ${M.inline(M.poly([0, coefH], 'h'))} tend vers ${M.inline('0')}, donc le taux de variation tend vers ${M.inline(fpa.toHTML())}. Ainsi, ${M.inline(`<i>f</i>′(${a.toHTML()}) = ${fpa.toHTML()}`)}.`
          ],
          tipHTML: `Dans le développement de ${M.inline('<i>f</i>(<i>a</i> + <i>h</i>) − <i>f</i>(<i>a</i>)')}, <strong>tous les termes sans <i>h</i> doivent s'annuler</strong> ! C'est un excellent moyen de vérifier ton calcul en contrôle.`,
          graphConfig: {
            ...win,
            fn: (x) => Poly.evalNum(coeffs, x),
            tangents: [{ a: a.toNumber(), fa: fa.toNumber(), slope: fpa.toNumber(), label: 'A', showSlopeTriangle: true, dx: 1 }]
          }
        }
      };
    }

    // Difficile : Fonction inverse k/x (comme l'exemple 2 de la feuille 3 !) ou trinôme complet négatif
    const k = R.pick([1, 2, 3, -1, -2, 4]);
    const a = Frac.of(R.pick([-4, -3, -2, -1, 1, 2, 3, 4]));
    const h = Frac.of(R.pick([1, 2, -1]));
    const ah = a.add(h).isZero() ? a.add(h.mul(2)) : a.add(h);
    const hUsed = ah.sub(a);
    const fa = Frac.of(k).div(a);
    const fah = Frac.of(k).div(ah);
    const tauxNum = fah.sub(fa).div(hUsed); // = -k / (a * (a+h))
    const fpa = Frac.of(-k).div(a.mul(a));

    return {
      id: nextId('taux', diff),
      category: 'taux',
      categoryLabel: 'Taux de variation',
      difficulty: diff,
      title: 'Taux de variation et limite d\'une fonction inverse',
      statementHTML: `
        <p>Soit ${M.inline('<i>g</i>')} la fonction définie sur ${M.inline('ℝ \\ {0}')} par :</p>
        ${M.block(`<i>g</i>(<i>x</i>) = ${M.frac(k, '<i>x</i>')}`)}
        <p><strong>1)</strong> Calculer la valeur exacte du taux de variation de ${M.inline('<i>g</i>')} entre ${M.inline(`<i>a</i> = ${a.toHTML()}`)} et ${M.inline(`<i>a</i> + <i>h</i> = ${ah.toHTML()}`)} (soit ${M.inline(`<i>h</i> = ${hUsed.toHTML()}`)}).</p>
        <p><strong>2)</strong> En passant à la limite quand ${M.inline('<i>h</i> → 0')}, déterminer le nombre dérivé ${M.inline(`<i>g</i>′(${a.toHTML()})`)} sous forme de fraction irréductible.</p>
      `,
      inputs: [
        {
          id: 'taux',
          labelHTML: `1) Taux de variation pour ${M.inline(`<i>h</i> = ${hUsed.toHTML()}`)} :`,
          type: 'frac',
          placeholder: 'Ex: -1/6',
          expected: tauxNum
        },
        {
          id: 'fprime',
          labelHTML: `2) Nombre dérivé ${M.inline(`<i>g</i>′(${a.toHTML()})`)} =`,
          type: 'frac',
          placeholder: 'Ex: -1/9',
          expected: fpa
        }
      ],
      hintHTML: `Réduis au même dénominateur ${M.inline(`${M.frac(k, '<i>a</i> + <i>h</i>')} − ${M.frac(k, '<i>a</i>')}`)} puis divise par ${M.inline('<i>h</i>')}. Tu retrouveras la formule ${M.inline(M.frac(-k, '<i>a</i>(<i>a</i> + <i>h</i>)'))} (comme dans le cours pour ${M.inline(M.frac(1, '<i>x</i>'))}) !`,
      validate(vals) {
        const r1 = checkFracField(vals.taux, tauxNum);
        const r2 = checkFracField(vals.fprime, fpa);
        let diag = '';
        if (!r2.ok && r2.parsed && r2.parsed.eq(fpa.neg())) {
          diag = `Attention au signe de la dérivée de ${M.inline(M.frac(k, '<i>x</i>'))} : comme ${M.inline(`(${M.frac(1, '<i>x</i>')})′ = −${M.frac(1, '<i>x</i><sup>2</sup>')}`)}, le signe s'inverse !`;
        }
        return { isCorrect: r1.ok && r2.ok, fieldResults: { taux: r1, fprime: r2 }, diagnosticHTML: diag };
      },
      explanation: {
        formulaHTML: `Pour ${M.inline(`<i>g</i>(<i>x</i>) = ${M.frac(k, '<i>x</i>')}`)}, le taux de variation entre ${M.inline('<i>a</i>')} et ${M.inline('<i>a</i> + <i>h</i>')} vaut ${M.inline(M.frac(-k, '<i>a</i>(<i>a</i> + <i>h</i>)'))} et ${M.inline(`<i>g</i>′(<i>a</i>) = ${M.frac(-k, '<i>a</i><sup>2</sup>')}`)}.`,
        stepsHTML: [
          `On met au même dénominateur : ${M.inline(`${M.frac(k, '<i>a</i> + <i>h</i>')} − ${M.frac(k, '<i>a</i>')} = ${M.frac(`${k}<i>a</i> − ${k}(<i>a</i> + <i>h</i>)`, '<i>a</i>(<i>a</i> + <i>h</i>)')} = ${M.frac(`${-k}<i>h</i>`, '<i>a</i>(<i>a</i> + <i>h</i>)')}`)}.`,
          `En divisant par ${M.inline('<i>h</i> ≠ 0')}, le facteur ${M.inline('<i>h</i>')} se simplifie : ${M.inline(`${M.frac('<i>g</i>(<i>a</i> + <i>h</i>) − <i>g</i>(<i>a</i>)', '<i>h</i>')} = ${M.frac(-k, '<i>a</i>(<i>a</i> + <i>h</i>)')}`)}.`,
          `Pour ${M.inline(`<i>a</i> = ${a.toHTML()}`)} et ${M.inline(`<i>a</i> + <i>h</i> = ${ah.toHTML()}`)}, on obtient : ${M.inline(`${M.frac(-k, `${a.toHTML()} × ${ah.toHTML({ parensIfNeg: true })}`)} = ${tauxNum.toHTML()}`)}.`,
          `Quand ${M.inline('<i>h</i> → 0')}, ${M.inline('<i>a</i> + <i>h</i> → <i>a</i>')}, donc le taux de variation tend vers ${M.inline(`${M.frac(-k, `${a.toHTML({ parensIfNeg: true })}<sup>2</sup>`)} = ${fpa.toHTML()}`)}.`
        ],
        tipHTML: `Retiens bien la technique clé pour la fonction inverse : <strong>mettre au même dénominateur</strong> fait apparaître un facteur ${M.inline('<i>h</i>')} au numérateur qui se simplifie immédiatement !`,
        graphConfig: {
          xMin: -6, xMax: 6, yMin: -6, yMax: 6,
          fn: (x) => Math.abs(x) < 0.05 ? NaN : k / x,
          tangents: [{ a: a.toNumber(), fa: fa.toNumber(), slope: fpa.toNumber(), label: 'A', color: '#e11d48' }]
        }
      }
    };
  }

  /**
   * =========================================================================
   * 2. NOMBRE DÉRIVÉ f'(a) (Cours I.2 & Ex 1-2)
   * =========================================================================
   */
  function genNombreDerive(diff) {
    if (diff === 'facile') {
      const c2 = R.pick([1, 2, 3, -1, -2]);
      const c1 = R.int(-5, 5);
      const c0 = R.int(-6, 6);
      const coeffs = [Frac.of(c0), Frac.of(c1), Frac.of(c2)];
      const dCoeffs = Poly.deriv(coeffs);
      const a = Frac.of(R.int(-4, 5));
      const fa = Poly.evalFrac(coeffs, a);
      const fpa = Poly.evalFrac(dCoeffs, a);
      const win = autoWindow(a.toNumber(), fa.toNumber(), fpa.toNumber());

      return {
        id: nextId('nombre_derive', diff),
        category: 'nombre_derive',
        categoryLabel: 'Nombre dérivé',
        difficulty: diff,
        title: 'Calculer un nombre dérivé f\'(a)',
        statementHTML: `
          <p>Soit ${M.inline('<i>f</i>')} la fonction définie sur ${M.inline('ℝ')} par ${M.inline(`<i>f</i>(<i>x</i>) = ${M.poly(coeffs)}`)}.</p>
          <p>On admet que pour tout réel ${M.inline('<i>a</i>')}, le nombre dérivé de ${M.inline('<i>f</i>')} en ${M.inline('<i>a</i>')} est donné par :</p>
          ${M.block(`<i>f</i>′(<i>a</i>) = ${M.poly(dCoeffs, 'a')}`)}
          <p>Calculer le nombre dérivé ${M.inline(`<i>f</i>′(${a.toHTML()})`)}.</p>
        `,
        inputs: [{
          id: 'fprime',
          labelHTML: `${M.inline(`<i>f</i>′(${a.toHTML()})`)} =`,
          type: 'frac',
          placeholder: 'Ex: -7',
          expected: fpa
        }],
        hintHTML: `Il suffit de remplacer ${M.inline('<i>a</i>')} par ${M.inline(a.toHTML())} dans l'expression de ${M.inline('<i>f</i>′(<i>a</i>)')} (et non dans ${M.inline('<i>f</i>(<i>x</i>)')} !).`,
        validate(vals) {
          const r = checkFracField(vals.fprime, fpa);
          let diag = '';
          if (!r.ok && r.parsed && r.parsed.eq(fa) && !fa.eq(fpa)) {
            diag = `Attention : tu as calculé ${M.inline(`<i>f</i>(${a.toHTML()}) = ${fa.toHTML()}`)} au lieu du nombre dérivé ${M.inline(`<i>f</i>′(${a.toHTML()})`)} !`;
          }
          return { isCorrect: r.ok, fieldResults: { fprime: r }, diagnosticHTML: diag };
        },
        explanation: {
          formulaHTML: `On utilise l'expression du nombre dérivé : ${M.inline(`<i>f</i>′(<i>a</i>) = ${M.poly(dCoeffs, 'a')}`)}.`,
          stepsHTML: [
            `On remplace ${M.inline('<i>a</i>')} par ${M.inline(a.toHTML())} dans ${M.inline('<i>f</i>′(<i>a</i>)')} :`,
            `${M.inline(`<i>f</i>′(${a.toHTML()}) = ${dCoeffs[1].toHTML()} × ${a.toHTML({ parensIfNeg: true })} ${dCoeffs[0].isZero() ? '' : (dCoeffs[0].isPos() ? '+ ' + dCoeffs[0].toHTML() : '− ' + dCoeffs[0].abs().toHTML())} = ${fpa.toHTML()}`)}.`
          ],
          tipHTML: `Le nombre dérivé ${M.inline(`<i>f</i>′(${a.toHTML()}) = ${fpa.toHTML()}`)} donne la <strong>pente de la tangente</strong> à ${M.inline(M.cf())} au point d'abscisse ${M.inline(a.toHTML())}. Ici la tangente est ${fpa.isPos() ? 'montante (pente positive)' : fpa.isNeg() ? 'descendante (pente négative)' : 'horizontale (pente nulle)'}.`,
          graphConfig: {
            ...win,
            fn: (x) => Poly.evalNum(coeffs, x),
            tangents: [{ a: a.toNumber(), fa: fa.toNumber(), slope: fpa.toNumber(), label: 'A', showSlopeTriangle: true, dx: 1 }]
          }
        }
      };
    }

    if (diff === 'moyen') {
      // Polynôme de degré 3 (style Exercice 2) ou fonction inverse
      const mode = R.pick(['poly3', 'poly3', 'inverse']);
      if (mode === 'poly3') {
        const c3 = R.pick([1, 2, -1, -2]);
        const c2 = R.int(-5, 5);
        const c1 = R.int(-5, 5);
        const c0 = R.int(-4, 4);
        const coeffs = [Frac.of(c0), Frac.of(c1), Frac.of(c2), Frac.of(c3)];
        const dCoeffs = Poly.deriv(coeffs);
        const a = Frac.of(R.pick([-2, -1, 1, 2, 3]));
        const fa = Poly.evalFrac(coeffs, a);
        const fpa = Poly.evalFrac(dCoeffs, a);
        return {
          id: nextId('nombre_derive', diff),
          category: 'nombre_derive',
          categoryLabel: 'Nombre dérivé',
          difficulty: diff,
          title: 'Nombre dérivé d\'une fonction cubique',
          statementHTML: `
            <p>Soit ${M.inline('<i>f</i>')} définie sur ${M.inline('ℝ')} par ${M.inline(`<i>f</i>(<i>x</i>) = ${M.poly(coeffs)}`)}.</p>
            <p>On admet que ${M.inline(`<i>f</i>′(<i>a</i>) = ${M.poly(dCoeffs, 'a')}`)}.</p>
            <p>Calculer ${M.inline(`<i>f</i>(${a.toHTML()})`)} et ${M.inline(`<i>f</i>′(${a.toHTML()})`)}.</p>
          `,
          inputs: [
            { id: 'fa', labelHTML: `${M.inline(`<i>f</i>(${a.toHTML()})`)} =`, type: 'frac', placeholder: 'Ex: -4', expected: fa },
            { id: 'fprime', labelHTML: `${M.inline(`<i>f</i>′(${a.toHTML()})`)} =`, type: 'frac', placeholder: 'Ex: 7', expected: fpa }
          ],
          hintHTML: `Fais bien attention aux priorités opératoires et aux signes des puissances quand ${M.inline('<i>a</i>')} est négatif : ${M.inline('(−<i>k</i>)<sup>2</sup> > 0')} alors que ${M.inline('(−<i>k</i>)<sup>3</sup> < 0')} !`,
          validate(vals) {
            const r1 = checkFracField(vals.fa, fa);
            const r2 = checkFracField(vals.fprime, fpa);
            let diag = '';
            if (!r2.ok && a.isNeg()) {
              diag = `Vérifie le signe du carré ${M.inline(`${a.toHTML({ parensIfNeg: true })}<sup>2</sup> = ${a.mul(a).toHTML()}`)} (un carré est toujours positif !).`;
            }
            return { isCorrect: r1.ok && r2.ok, fieldResults: { fa: r1, fprime: r2 }, diagnosticHTML: diag };
          },
          explanation: {
            formulaHTML: `On évalue séparément ${M.inline('<i>f</i>(<i>a</i>)')} (ordonnée du point) et ${M.inline('<i>f</i>′(<i>a</i>)')} (pente de la tangente).`,
            stepsHTML: [
              `Pour ${M.inline(`<i>a</i> = ${a.toHTML()}`)}, on a ${M.inline(`<i>a</i><sup>2</sup> = ${a.pow(2).toHTML()}`)} et ${M.inline(`<i>a</i><sup>3</sup> = ${a.pow(3).toHTML()}`)}.`,
              `Calcul de ${M.inline(`<i>f</i>(${a.toHTML()})`)} : ${M.inline(`<i>f</i>(${a.toHTML()}) = ${fa.toHTML()}`)}.`,
              `Calcul de ${M.inline(`<i>f</i>′(${a.toHTML()})`)} : ${M.inline(`<i>f</i>′(${a.toHTML()}) = ${dCoeffs[2].toHTML()} × ${a.pow(2).toHTML()} ${dCoeffs[1].isZero() ? '' : (dCoeffs[1].isPos() ? '+ ' + dCoeffs[1].toHTML() : '− ' + dCoeffs[1].abs().toHTML()) + ' × ' + a.toHTML({ parensIfNeg: true })} ${dCoeffs[0].isZero() ? '' : (dCoeffs[0].isPos() ? '+ ' + dCoeffs[0].toHTML() : '− ' + dCoeffs[0].abs().toHTML())} = ${fpa.toHTML()}`)}.`
            ],
            tipHTML: `Ces deux nombres ${M.inline(`<i>f</i>(${a.toHTML()})`)} et ${M.inline(`<i>f</i>′(${a.toHTML()})`)} sont précisément les deux ingrédients indispensables pour écrire l'équation de la tangente en ${M.inline(`<i>a</i> = ${a.toHTML()}`)} !`
          }
        };
      } else {
        const k = R.pick([1, 2, 3, 4, -2, -3]);
        const a = Frac.of(R.pick([-4, -3, -2, 2, 3, 4, 5]));
        const fpa = Frac.of(-k).div(a.pow(2));
        return {
          id: nextId('nombre_derive', diff),
          category: 'nombre_derive',
          categoryLabel: 'Nombre dérivé',
          difficulty: diff,
          title: 'Nombre dérivé de la fonction inverse',
          statementHTML: `
            <p>Soit ${M.inline('<i>g</i>')} la fonction définie sur ${M.inline('ℝ \\ {0}')} par :</p>
            ${M.block(`<i>g</i>(<i>x</i>) = ${M.frac(k, '<i>x</i>')}`)}
            <p>Calculer la valeur exacte du nombre dérivé ${M.inline(`<i>g</i>′(${a.toHTML()})`)} (sous forme de fraction irréductible).</p>
          `,
          inputs: [{
            id: 'fprime',
            labelHTML: `${M.inline(`<i>g</i>′(${a.toHTML()})`)} =`,
            type: 'frac',
            placeholder: 'Ex: -1/9',
            expected: fpa
          }],
          hintHTML: `Rappelle-toi la dérivée de la fonction inverse vue dans le cours : si ${M.inline(`<i>f</i>(<i>x</i>) = ${M.frac(1, '<i>x</i>')}`)}, alors ${M.inline(`<i>f</i>′(<i>a</i>) = −${M.frac(1, '<i>a</i><sup>2</sup>')}`)}.`,
          validate(vals) {
            const r = checkFracField(vals.fprime, fpa);
            let diag = '';
            if (!r.ok && r.parsed && r.parsed.eq(fpa.neg())) {
              diag = `Erreur de signe ! Le carré ${M.inline(`${a.toHTML({ parensIfNeg: true })}<sup>2</sup> = ${a.pow(2).toHTML()}`)} est positif, donc le signe de ${M.inline(`<i>g</i>′(${a.toHTML()})`)} est l'opposé de ${M.inline(String(k))}.`;
            }
            return { isCorrect: r.ok, fieldResults: { fprime: r }, diagnosticHTML: diag };
          },
          explanation: {
            formulaHTML: `Pour ${M.inline(`<i>g</i>(<i>x</i>) = ${M.frac(k, '<i>x</i>')} = ${k} × ${M.frac(1, '<i>x</i>')}`)}, on a ${M.inline(`<i>g</i>′(<i>a</i>) = ${M.frac(-k, '<i>a</i><sup>2</sup>')}`)} pour tout ${M.inline('<i>a</i> ≠ 0')}.`,
            stepsHTML: [
              `On remplace ${M.inline('<i>a</i>')} par ${M.inline(a.toHTML())} : ${M.inline(`${a.toHTML({ parensIfNeg: true })}<sup>2</sup> = ${a.pow(2).toHTML()}`)}.`,
              `Donc ${M.inline(`<i>g</i>′(${a.toHTML()}) = ${M.frac(-k, a.pow(2).toHTML())} = ${fpa.toHTML()}`)}.`
            ],
            tipHTML: `La dérivée de ${M.inline(M.frac(1, '<i>x</i>'))} est toujours négative car la fonction inverse est strictement décroissante sur ${M.inline(']−∞ ; 0[')} et sur ${M.inline(']0 ; +∞[')}.`
          }
        };
      }
    }

    // Difficile : Dériver soi-même (racine carrée ou polynôme avec a fractionnaire)
    const variant = R.pick(['sqrt', 'frac_a']);
    if (variant === 'sqrt') {
      const k = R.pick([2, 3, 4, 6, -2, -4]);
      const b = R.int(-3, 3);
      const aVal = R.pick([1, 4, 9, 16]);
      const sqrtA = Math.round(Math.sqrt(aVal));
      const a = Frac.of(aVal);
      // f(x) = k*sqrt(x) + b*x  => f'(a) = k/(2*sqrt(a)) + b
      const fpa = new Frac(k, 2 * sqrtA).add(b);
      const fExpr = `${k}&#8239;${M.sqrt('<i>x</i>')}${b === 0 ? '' : (b > 0 ? ` + ${b === 1 ? '' : b}<i>x</i>` : ` − ${Math.abs(b) === 1 ? '' : Math.abs(b)}<i>x</i>`)}`;

      return {
        id: nextId('nombre_derive', diff),
        category: 'nombre_derive',
        categoryLabel: 'Nombre dérivé',
        difficulty: diff,
        title: 'Nombre dérivé avec la fonction racine carrée',
        statementHTML: `
          <p>Soit ${M.inline('<i>f</i>')} la fonction définie sur ${M.inline('[0 ; +∞[')} par :</p>
          ${M.block(`<i>f</i>(<i>x</i>) = ${fExpr}`)}
          <p>Déterminer la valeur exacte du nombre dérivé ${M.inline(`<i>f</i>′(${aVal})`)}.</p>
        `,
        inputs: [{
          id: 'fprime',
          labelHTML: `${M.inline(`<i>f</i>′(${aVal})`)} =`,
          type: 'frac',
          placeholder: 'Ex: 5/2',
          expected: fpa
        }],
        hintHTML: `La fonction racine carrée ${M.inline(M.sqrt('<i>x</i>'))} est dérivable sur ${M.inline(']0 ; +∞[')} et sa dérivée vaut ${M.inline(M.frac(1, `2${M.sqrt('<i>x</i>')}`))}. N'oublie pas la dérivée du terme en ${M.inline('<i>x</i>')} !`,
        validate(vals) {
          const r = checkFracField(vals.fprime, fpa);
          let diag = '';
          if (!r.ok && r.parsed && r.parsed.eq(new Frac(k, sqrtA).add(b))) {
            diag = `Attention : la dérivée de ${M.inline(M.sqrt('<i>x</i>'))} est ${M.inline(M.frac(1, `2${M.sqrt('<i>x</i>')}`))} (tu as oublié le facteur <strong>2</strong> au dénominateur !).`;
          }
          return { isCorrect: r.ok, fieldResults: { fprime: r }, diagnosticHTML: diag };
        },
        explanation: {
          formulaHTML: `Pour ${M.inline('<i>x</i> > 0')}, ${M.inline(`(${M.sqrt('<i>x</i>')})′ = ${M.frac(1, `2${M.sqrt('<i>x</i>')}`)}`)} et ${M.inline('(<i>bx</i>)′ = <i>b</i>')}.`,
          stepsHTML: [
            `On dérive terme à terme : ${M.inline(`<i>f</i>′(<i>x</i>) = ${M.frac(k, `2${M.sqrt('<i>x</i>')}`)} ${b === 0 ? '' : (b > 0 ? '+ ' + b : '− ' + Math.abs(b))}`)}.`,
            `Pour ${M.inline(`<i>a</i> = ${aVal}`)}, on a ${M.inline(`${M.sqrt(aVal)} = ${sqrtA}`)}, donc ${M.inline(`${M.frac(k, `2 × ${sqrtA}`)} = ${new Frac(k, 2 * sqrtA).toHTML()}`)}.`,
            `Finalement : ${M.inline(`<i>f</i>′(${aVal}) = ${new Frac(k, 2 * sqrtA).toHTML()} ${b === 0 ? '' : (b > 0 ? '+ ' + b : '− ' + Math.abs(b))} = ${fpa.toHTML()}`)}.`
          ],
          tipHTML: `La fonction ${M.inline(M.sqrt('<i>x</i>'))} n'est <strong>pas dérivable en 0</strong> (sa tangente y est verticale) : on calcule toujours ${M.inline('<i>f</i>′(<i>a</i>)')} pour ${M.inline('<i>a</i> > 0')}.`
        }
      };
    } else {
      const c3 = R.pick([1, 2, -1]);
      const c2 = R.pick([-3, -2, 2, 3]);
      const c1 = R.int(-4, 4);
      const c0 = R.int(-3, 3);
      const coeffs = [Frac.of(c0), Frac.of(c1), Frac.of(c2), Frac.of(c3)];
      const dCoeffs = Poly.deriv(coeffs);
      const a = R.pick([new Frac(1, 2), new Frac(-1, 2), new Frac(1, 3), new Frac(-2, 3)]);
      const fpa = Poly.evalFrac(dCoeffs, a);
      return {
        id: nextId('nombre_derive', diff),
        category: 'nombre_derive',
        categoryLabel: 'Nombre dérivé',
        difficulty: diff,
        title: 'Dérivation d\'un polynôme en une abscisse fractionnaire',
        statementHTML: `
          <p>Soit ${M.inline('<i>f</i>')} la fonction définie sur ${M.inline('ℝ')} par :</p>
          ${M.block(`<i>f</i>(<i>x</i>) = ${M.poly(coeffs)}`)}
          <p>Déterminer la fonction dérivée ${M.inline('<i>f</i>′')}, puis calculer la valeur exacte de ${M.inline(`<i>f</i>′(${a.toHTML()})`)} sous forme de fraction irréductible.</p>
        `,
        inputs: [{
          id: 'fprime',
          labelHTML: `${M.inline(`<i>f</i>′(${a.toHTML()})`)} =`,
          type: 'frac',
          placeholder: 'Ex: -5/4',
          expected: fpa
        }],
        hintHTML: `Utilise ${M.inline('(<i>x</i><sup>3</sup>)′ = 3<i>x</i><sup>2</sup>')}, ${M.inline('(<i>x</i><sup>2</sup>)′ = 2<i>x</i>')}, ${M.inline('(<i>x</i>)′ = 1')} et ${M.inline('(<i>c</i>)′ = 0')}, puis remplace ${M.inline('<i>x</i>')} par ${M.inline(a.toHTML())}.`,
        validate(vals) {
          const r = checkFracField(vals.fprime, fpa);
          return { isCorrect: r.ok, fieldResults: { fprime: r }, diagnosticHTML: '' };
        },
        explanation: {
          formulaHTML: `La dérivée d'un polynôme ${M.inline('<i>ax</i><sup>3</sup> + <i>bx</i><sup>2</sup> + <i>cx</i> + <i>d</i>')} est ${M.inline('3<i>ax</i><sup>2</sup> + 2<i>bx</i> + <i>c</i>')}.`,
          stepsHTML: [
            `On dérive terme à terme : ${M.inline(`<i>f</i>′(<i>x</i>) = ${M.poly(dCoeffs)}`)}.`,
            `Pour ${M.inline(`<i>a</i> = ${a.toHTML()}`)}, on calcule ${M.inline(`<i>a</i><sup>2</sup> = ${a.pow(2).toHTML()}`)}.`,
            `On substitue : ${M.inline(`<i>f</i>′(${a.toHTML()}) = ${fpa.toHTML()}`)}.`
          ],
          tipHTML: `Avec une fraction, calcule d'abord le carré (${M.inline(`${a.toHTML({ parensIfNeg: true })}<sup>2</sup> = ${a.pow(2).toHTML()}`)}), puis réduis tous les termes au même dénominateur avant d'additionner.`
        }
      };
    }
  }

  /**
   * Construit un polynôme cubique passant exactement par (x1, y1) avec pente m1
   * et par (x2, y2) avec pente m2 (interpolation d'Hermite exacte !).
   * Garantit une courbe super jolie et fidèle pour les exercices de lecture graphique.
   */
  function buildHermiteCubic(x1, y1, m1, x2, y2, m2) {
    const dx = x2 - x1;
    return (x) => {
      const t = (x - x1) / dx;
      const h00 = 2 * t * t * t - 3 * t * t + 1;
      const h10 = t * t * t - 2 * t * t + t;
      const h01 = -2 * t * t * t + 3 * t * t;
      const h11 = t * t * t - t * t;
      return h00 * y1 + h10 * dx * m1 + h01 * y2 + h11 * dx * m2;
    };
  }

  /**
   * =========================================================================
   * 3. LECTURE GRAPHIQUE (Directement inspiré de l'Exercice 3 !)
   * =========================================================================
   */
  function genLectureGraphique(diff) {
    if (diff === 'facile') {
      // Une parabole ou cubique douce, 1 tangente à pente entière, lire f(a) et f'(a)
      const a = Frac.of(R.int(-3, 3));
      const fa = Frac.of(R.int(-2, 3));
      const slope = Frac.of(R.pick([-2, -1, 0, 1, 2, 3]));
      const curv = R.pick([-0.35, -0.25, 0.25, 0.35]);
      const fn = (x) => curv * Math.pow(x - a.toNumber(), 2) + slope.toNumber() * (x - a.toNumber()) + fa.toNumber();

      // Choisir un 2e point guide sur le quadrillage bien dans le cadre
      const dx = a.toNumber() <= 2 ? 1 : -1;
      const dy = slope.toNumber() * dx;
      const gx = a.toNumber() + dx;
      const gy = fa.toNumber() + dy;

      const baseGraph = {
        xMin: -5, xMax: 5, yMin: -5, yMax: 6, xStep: 1, yStep: 1,
        fn,
        tangents: [{
          a: a.toNumber(), fa: fa.toNumber(), slope: slope.toNumber(),
          label: 'A', color: '#e11d48', dashed: true,
          guidePoints: [{ x: gx, y: gy }]
        }]
      };

      const corrGraph = {
        ...baseGraph,
        tangents: [{
          a: a.toNumber(), fa: fa.toNumber(), slope: slope.toNumber(),
          label: 'A', color: '#e11d48', dashed: true,
          showSlopeTriangle: true, dx: 1
        }]
      };

      return {
        id: nextId('lecture_graphique', diff),
        category: 'lecture_graphique',
        categoryLabel: 'Lecture graphique',
        difficulty: diff,
        title: 'Lire graphiquement f(a) et f\'(a)',
        statementHTML: `
          <p>Ci-dessous sont tracées la courbe ${M.inline(M.cf())} d'une fonction ${M.inline('<i>f</i>')} et sa <strong>tangente</strong> au point ${M.inline('A')} d'abscisse ${M.inline(`<i>a</i> = ${a.toHTML()}`)}.</p>
          <p>Par lecture graphique (les points marqués sont sur des nœuds du quadrillage), déterminer ${M.inline(`<i>f</i>(${a.toHTML()})`)} et le nombre dérivé ${M.inline(`<i>f</i>′(${a.toHTML()})`)}.</p>
        `,
        graphConfig: baseGraph,
        inputs: [
          { id: 'fa', labelHTML: `Image ${M.inline(`<i>f</i>(${a.toHTML()})`)} =`, type: 'frac', placeholder: 'Ex: 2', expected: fa },
          { id: 'fprime', labelHTML: `Nombre dérivé ${M.inline(`<i>f</i>′(${a.toHTML()})`)} =`, type: 'frac', placeholder: 'Ex: -1', expected: slope }
        ],
        hintHTML: `${M.inline(`<i>f</i>(${a.toHTML()})`)} est l'ordonnée du point ${M.inline('A')}. Pour ${M.inline(`<i>f</i>′(${a.toHTML()})`)}, pars de ${M.inline('A')}, avance de <strong>1 unité vers la droite</strong> et lis de combien tu montes (+) ou descends (−) pour retomber sur la tangente !`,
        validate(vals) {
          const r1 = checkFracField(vals.fa, fa);
          const r2 = checkFracField(vals.fprime, slope);
          let diag = '';
          if (!r2.ok && r2.parsed) {
            if (r2.parsed.eq(slope.neg()) && !slope.isZero()) {
              diag = `Attention au signe de ${M.inline('<i>f</i>′(<i>a</i>)')} ! De gauche à droite, la tangente ${slope.isPos() ? '<strong>monte</strong> (pente positive)' : '<strong>descend</strong> (pente négative)'}.`;
            } else if (r2.parsed.eq(fa) && !fa.eq(slope)) {
              diag = `Tu as donné l'ordonnée ${M.inline('<i>f</i>(<i>a</i>)')} à la place du coefficient directeur ${M.inline('<i>f</i>′(<i>a</i>)')} !`;
            }
          }
          return { isCorrect: r1.ok && r2.ok, fieldResults: { fa: r1, fprime: r2 }, diagnosticHTML: diag };
        },
        explanation: {
          formulaHTML: `Le nombre dérivé ${M.inline('<i>f</i>′(<i>a</i>)')} est le <strong>coefficient directeur</strong> de la tangente en ${M.inline('A')} : ${M.inline(`<i>f</i>′(<i>a</i>) = ${M.frac('Δ<i>y</i>', 'Δ<i>x</i>')}`)}.`,
          stepsHTML: [
            `Le point de tangence a pour coordonnées ${M.inline(M.point('A', a, fa))}, donc ${M.inline(`<i>f</i>(${a.toHTML()}) = ${fa.toHTML()}`)}.`,
            `Sur la tangente, en partant de ${M.inline('A')} et en avançant de ${M.inline('Δ<i>x</i> = +1')} vers la droite, on se déplace verticalement de ${M.inline(`Δ<i>y</i> = ${slope.toHTML({ showPlus: true })}`)}.`,
            `On obtient donc ${M.inline(`<i>f</i>′(${a.toHTML()}) = ${M.frac(slope.toHTML(), '1')} = ${slope.toHTML()}`)}.`
          ],
          tipHTML: `Moyen mnémotechnique : ${M.inline('<i>f</i>(<i>a</i>)')} = <em>hauteur</em> du point A ; ${M.inline('<i>f</i>′(<i>a</i>)')} = <em>inclinaison (pente)</em> de la tangente en A. Si la tangente est horizontale, ${M.inline('<i>f</i>′(<i>a</i>) = 0')} !`,
          graphConfig: corrGraph
        }
      };
    }

    if (diff === 'moyen') {
      // Pente entière ou fractionnaire simple -> lire f'(a) ET donner l'équation réduite y = mx + p
      const slopes = [
        new Frac(1, 2), new Frac(-1, 2), new Frac(3, 2), new Frac(-3, 2),
        new Frac(2, 3), new Frac(-2, 3), new Frac(2, 1), new Frac(-2, 1), new Frac(-1, 1)
      ];
      const slope = R.pick(slopes);
      const a = Frac.of(R.int(-2, 2));
      const fa = Frac.of(R.int(-2, 2));
      const p = fa.sub(slope.mul(a));
      const curv = slope.isPos() ? -0.25 : 0.25;
      const fn = (x) => curv * Math.pow(x - a.toNumber(), 2) + slope.toNumber() * (x - a.toNumber()) + fa.toNumber();

      // Nœud exact suivant sur la tangente : avancer de dx = slope.d
      const dx = slope.d;
      const dy = slope.n;
      const gx = a.toNumber() + dx;
      const gy = fa.toNumber() + dy;

      const baseGraph = {
        xMin: -5, xMax: 6, yMin: -5, yMax: 6, xStep: 1, yStep: 1,
        fn,
        tangents: [{
          a: a.toNumber(), fa: fa.toNumber(), slope: slope.toNumber(),
          label: 'A', color: '#e11d48', dashed: true,
          guidePoints: [{ x: gx, y: gy }]
        }]
      };

      const corrGraph = {
        ...baseGraph,
        tangents: [{
          a: a.toNumber(), fa: fa.toNumber(), slope: slope.toNumber(),
          label: 'A', color: '#e11d48', dashed: true,
          showSlopeTriangle: true, dx
        }]
      };

      return {
        id: nextId('lecture_graphique', diff),
        category: 'lecture_graphique',
        categoryLabel: 'Lecture graphique',
        difficulty: diff,
        title: 'Lecture graphique : nombre dérivé et équation de tangente',
        statementHTML: `
          <p>Sur le graphique ci-dessous figurent la courbe ${M.inline(M.cf())} et sa tangente ${M.inline('<i>T</i><sub>A</sub>')} au point ${M.inline(M.point('A', a, fa))}.</p>
          <p><strong>1)</strong> Lire graphiquement le nombre dérivé ${M.inline(`<i>f</i>′(${a.toHTML()})`)}.</p>
          <p><strong>2)</strong> Déterminer l'<strong>équation réduite</strong> de la tangente ${M.inline('<i>T</i><sub>A</sub>')}.</p>
        `,
        graphConfig: baseGraph,
        inputs: [
          { id: 'fprime', labelHTML: `1) ${M.inline(`<i>f</i>′(${a.toHTML()})`)} =`, type: 'frac', placeholder: 'Ex: -2/3 ou 1,5', expected: slope },
          { id: 'eq', labelHTML: `2) Équation réduite de ${M.inline('<i>T</i><sub>A</sub>')} :`, type: 'linear_x', placeholder: 'Ex: y = -2/3 x + 1', expected: { m: slope, p } }
        ],
        hintHTML: `Repère les 2 points exacts sur le quadrillage : ${M.inline(M.point('A', a, fa))} et ${M.inline(M.point('B', gx, gy))}. Calcule ${M.inline(`<i>m</i> = ${M.frac('<i>y</i><sub>B</sub> − <i>y</i><sub>A</sub>', '<i>x</i><sub>B</sub> − <i>x</i><sub>A</sub>')}`)}, puis applique ${M.inline('<i>y</i> = <i>f</i>′(<i>a</i>)(<i>x</i> − <i>a</i>) + <i>f</i>(<i>a</i>)')} !`,
        validate(vals) {
          const r1 = checkFracField(vals.fprime, slope);
          const r2 = checkLineField(vals.eq, slope, p);
          let diag = '';
          if (!r1.ok && r1.parsed && !slope.isZero() && r1.parsed.eq(new Frac(slope.d, slope.n))) {
            diag = `Attention : tu as inversé le numérateur et le dénominateur (${M.inline(M.frac('Δ<i>x</i>', 'Δ<i>y</i>'))} au lieu de ${M.inline(M.frac('Δ<i>y</i>', 'Δ<i>x</i>'))}) ! C'est toujours le déplacement <strong>vertical</strong> divisé par l'<strong>horizontal</strong>.`;
          } else if (r1.ok && !r2.ok) {
            diag = diagnoseTangentError(r2.parsed, a, fa, slope, vals.eq);
          }
          return { isCorrect: r1.ok && r2.ok, fieldResults: { fprime: r1, eq: r2 }, diagnosticHTML: diag };
        },
        explanation: {
          formulaHTML: `Coefficient directeur : ${M.inline(`<i>f</i>′(<i>a</i>) = ${M.frac('<i>y</i><sub>B</sub> − <i>y</i><sub>A</sub>', '<i>x</i><sub>B</sub> − <i>x</i><sub>A</sub>')}`)}, puis ${M.inline('<i>y</i> = <i>f</i>′(<i>a</i>)(<i>x</i> − <i>a</i>) + <i>f</i>(<i>a</i>)')}.`,
          stepsHTML: [
            `La tangente passe exactement par ${M.inline(M.point('A', a, fa))} et par le nœud ${M.inline(M.point('B', gx, gy))}.`,
            `On calcule la pente : ${M.inline(`<i>f</i>′(${a.toHTML()}) = ${M.frac(`${gy} − ${fa.toHTML({ parensIfNeg: true })}`, `${gx} − ${a.toHTML({ parensIfNeg: true })}`)} = ${M.frac(dy, dx)} = ${slope.toHTML()}`)}.`,
            `On écrit l'équation de la tangente en ${M.inline(`<i>a</i> = ${a.toHTML()}`)} : ${M.inline(`<i>y</i> = ${slope.toHTML()}${M.xMinusA(a)} ${fa.isZero() ? '' : (fa.isPos() ? '+ ' + fa.toHTML() : '− ' + fa.abs().toHTML())}`)}.`,
            `En développant, on obtient l'équation réduite : ${M.inline(M.lineEq(slope, p))}.`
          ],
          tipHTML: `Même si l'ordonnée à l'origine ${M.inline(`<i>p</i> = ${p.toHTML()}`)} n'est pas un entier lisible facilement sur l'axe des ordonnées, la formule ${M.inline('<i>y</i> = <i>f</i>′(<i>a</i>)(<i>x</i> − <i>a</i>) + <i>f</i>(<i>a</i>)')} donne toujours sa valeur <strong>exacte</strong> !`,
          graphConfig: corrGraph
        }
      };
    }

    // Difficile : Multi-tangentes sur une même courbe (exactement dans l'esprit de l'Exercice 3 !)
    const presets = [
      { a1: -2, y1: 3, m1: new Frac(-3, 2), a2: 0, y2: 1, m2: new Frac(1, 2), a3: 3, y3: 2, m3: new Frac(0, 1) },
      { a1: -3, y1: -1, m1: new Frac(2, 1), a2: 1, y2: 2, m2: new Frac(-1, 2), a3: 4, y3: 0, m3: new Frac(-1, 1) },
      { a1: -2, y1: 2, m1: new Frac(-2, 1), a2: 2, y2: -1, m2: new Frac(2, 3), a3: 5, y3: 1, m3: new Frac(1, 1) }
    ];
    // On génère en plus une légère variation verticale aléatoire pour renouveler !
    const base = R.pick(presets);
    const shiftY = R.pick([-1, 0, 1]);
    const xA = Frac.of(base.a1), yA = Frac.of(base.y1 + shiftY), mA = base.m1;
    const xB = Frac.of(base.a2), yB = Frac.of(base.y2 + shiftY), mB = base.m2;
    const fn = buildHermiteCubic(xA.toNumber(), yA.toNumber(), mA.toNumber(), xB.toNumber(), yB.toNumber(), mB.toNumber());
    const pA = yA.sub(mA.mul(xA));
    const pB = yB.sub(mB.mul(xB));

    const baseGraph = {
      xMin: -5, xMax: 5, yMin: -5, yMax: 6, xStep: 1, yStep: 1,
      fn,
      tangents: [
        {
          a: xA.toNumber(), fa: yA.toNumber(), slope: mA.toNumber(),
          label: 'A', color: '#e11d48', dashed: true,
          guidePoints: [{ x: xA.toNumber() + mA.d, y: yA.toNumber() + mA.n }]
        },
        {
          a: xB.toNumber(), fa: yB.toNumber(), slope: mB.toNumber(),
          label: 'B', color: '#0d9488', dashed: true,
          guidePoints: [{ x: xB.toNumber() + mB.d, y: yB.toNumber() + mB.n }]
        }
      ],
      legend: [
        { color: '#2563eb', label: 'Courbe C<sub>f</sub>' },
        { color: '#e11d48', label: `Tangente T<sub>A</sub> en x = ${xA.toPlain()}`, dashed: true },
        { color: '#0d9488', label: `Tangente T<sub>B</sub> en x = ${xB.toPlain()}`, dashed: true }
      ]
    };

    const corrGraph = {
      ...baseGraph,
      tangents: [
        { ...baseGraph.tangents[0], showSlopeTriangle: true, dx: mA.d, triColor: '#e11d48' },
        { ...baseGraph.tangents[1], showSlopeTriangle: true, dx: mB.d, triColor: '#0d9488' }
      ]
    };

    return {
      id: nextId('lecture_graphique', diff),
      category: 'lecture_graphique',
      categoryLabel: 'Lecture graphique',
      difficulty: diff,
      title: 'Étude graphique de deux tangentes (type Exercice 3)',
      statementHTML: `
        <p>Sur le graphique ci-dessous, la courbe ${M.inline(M.cf())} d'une fonction ${M.inline('<i>f</i>')} ainsi que ses tangentes aux points ${M.inline(M.point('A', xA, yA))} et ${M.inline(M.point('B', xB, yB))} ont été tracées.</p>
        <p><strong>1)</strong> Lire graphiquement ${M.inline(`<i>f</i>′(${xA.toHTML()})`)} et ${M.inline(`<i>f</i>′(${xB.toHTML()})`)}.</p>
        <p><strong>2)</strong> Déterminer l'équation réduite de la tangente ${M.inline('<i>T</i><sub>A</sub>')}.</p>
      `,
      graphConfig: baseGraph,
      inputs: [
        { id: 'mA', labelHTML: `1a) ${M.inline(`<i>f</i>′(${xA.toHTML()})`)} =`, type: 'frac', placeholder: 'Ex: -3/2', expected: mA },
        { id: 'mB', labelHTML: `1b) ${M.inline(`<i>f</i>′(${xB.toHTML()})`)} =`, type: 'frac', placeholder: 'Ex: 1/2', expected: mB },
        { id: 'eqA', labelHTML: `2) Équation de ${M.inline('<i>T</i><sub>A</sub>')} :`, type: 'linear_x', placeholder: 'Ex: y = -3/2 x', expected: { m: mA, p: pA } }
      ],
      hintHTML: `Observe les petits cercles creux sur chaque tangente : ce sont des points exacts du quadrillage ! Utilise ${M.inline(M.frac('Δ<i>y</i>', 'Δ<i>x</i>'))} pour chaque droite, puis ${M.inline(`<i>y</i> = <i>f</i>′(${xA.toHTML()})${M.xMinusA(xA)} + <i>f</i>(${xA.toHTML()})`)} pour ${M.inline('<i>T</i><sub>A</sub>')}.`,
      validate(vals) {
        const r1 = checkFracField(vals.mA, mA);
        const r2 = checkFracField(vals.mB, mB);
        const r3 = checkLineField(vals.eqA, mA, pA);
        let diag = '';
        if (r1.ok && !r3.ok) diag = diagnoseTangentError(r3.parsed, xA, yA, mA, vals.eqA);
        return { isCorrect: r1.ok && r2.ok && r3.ok, fieldResults: { mA: r1, mB: r2, eqA: r3 }, diagnosticHTML: diag };
      },
      explanation: {
        formulaHTML: `Chaque tangente au point d'abscisse ${M.inline('<i>a</i>')} a pour pente ${M.inline('<i>f</i>′(<i>a</i>)')} et pour équation ${M.inline('<i>y</i> = <i>f</i>′(<i>a</i>)(<i>x</i> − <i>a</i>) + <i>f</i>(<i>a</i>)')}.`,
        stepsHTML: [
          `Pour ${M.inline('<i>T</i><sub>A</sub>')} (en rouge) : en partant de ${M.inline(M.point('A', xA, yA))}, on avance de ${M.inline(`Δ<i>x</i> = +${mA.d}`)} et on se déplace de ${M.inline(`Δ<i>y</i> = ${mA.n >= 0 ? '+' + mA.n : '−' + Math.abs(mA.n)}`)}, d'où ${M.inline(`<i>f</i>′(${xA.toHTML()}) = ${mA.toHTML()}`)}.`,
          `Pour ${M.inline('<i>T</i><sub>B</sub>')} (en bleu-vert) : en partant de ${M.inline(M.point('B', xB, yB))}, on avance de ${M.inline(`Δ<i>x</i> = +${mB.d}`)} et on se déplace de ${M.inline(`Δ<i>y</i> = ${mB.n >= 0 ? '+' + mB.n : '−' + Math.abs(mB.n)}`)}, d'où ${M.inline(`<i>f</i>′(${xB.toHTML()}) = ${mB.toHTML()}`)}.`,
          `Équation de ${M.inline('<i>T</i><sub>A</sub>')} : ${M.inline(`<i>y</i> = ${mA.toHTML()}${M.xMinusA(xA)} ${yA.isZero() ? '' : (yA.isPos() ? '+ ' + yA.toHTML() : '− ' + yA.abs().toHTML())} = ${M.poly([pA, mA])}`)}.`,
          `(Pour information, ${M.inline('<i>T</i><sub>B</sub>')} a pour équation ${M.inline(M.lineEq(mB, pB))}.)`
        ],
        tipHTML: `Sur un graphique à plusieurs tangentes, vérifie toujours bien à quel point de tangence appartient chaque droite (la tangente « effleure » la courbe au point considéré).`,
        graphConfig: corrGraph
      }
    };
  }

  /**
   * =========================================================================
   * 4. ÉQUATION RÉDUITE DE LA TANGENTE (Directement inspiré des Exercices 1 & 2 !)
   * =========================================================================
   */
  function genEquationTangente(diff) {
    if (diff === 'facile') {
      // Polynôme degré 2 entier, f'(a) donnée
      const c2 = R.pick([1, 2, -1, -2]);
      const c1 = R.int(-4, 4);
      const c0 = R.int(-5, 5);
      const coeffs = [Frac.of(c0), Frac.of(c1), Frac.of(c2)];
      const dCoeffs = Poly.deriv(coeffs);
      const a = Frac.of(R.int(-2, 3));
      const fa = Poly.evalFrac(coeffs, a);
      const fpa = Poly.evalFrac(dCoeffs, a);
      const p = fa.sub(fpa.mul(a));
      const win = autoWindow(a.toNumber(), fa.toNumber(), fpa.toNumber());

      return {
        id: nextId('equation_tangente', diff),
        category: 'equation_tangente',
        categoryLabel: 'Équation de tangente',
        difficulty: diff,
        title: 'Équation réduite de la tangente (polynôme du 2nd degré)',
        statementHTML: `
          <p>Soit ${M.inline('<i>f</i>')} la fonction définie sur ${M.inline('ℝ')} par ${M.inline(`<i>f</i>(<i>x</i>) = ${M.poly(coeffs)}`)}.</p>
          <p>On admet que pour tout réel ${M.inline('<i>a</i>')}, ${M.inline(`<i>f</i>′(<i>a</i>) = ${M.poly(dCoeffs, 'a')}`)}.</p>
          <p>Déterminer l'<strong>équation réduite</strong> de la tangente à ${M.inline(M.cf())} au point ${M.inline('A')} d'abscisse ${M.inline(`<i>a</i> = ${a.toHTML()}`)}.</p>
        `,
        inputs: [
          { id: 'fa', labelHTML: `Étape 1 — ${M.inline(`<i>f</i>(${a.toHTML()})`)} =`, type: 'frac', placeholder: 'Ex: 3', expected: fa },
          { id: 'fpa', labelHTML: `Étape 2 — ${M.inline(`<i>f</i>′(${a.toHTML()})`)} =`, type: 'frac', placeholder: 'Ex: -2', expected: fpa },
          { id: 'eq', labelHTML: `Étape 3 — Équation réduite :`, type: 'linear_x', placeholder: 'Ex: y = -2x + 5', expected: { m: fpa, p } }
        ],
        hintHTML: `Calcule ${M.inline(`<i>f</i>(${a.toHTML()})`)} et ${M.inline(`<i>f</i>′(${a.toHTML()})`)}, puis remplace dans le théorème du cours : ${M.inline('<i>y</i> = <i>f</i>′(<i>a</i>)(<i>x</i> − <i>a</i>) + <i>f</i>(<i>a</i>)')} et développe.`,
        validate(vals) {
          const r1 = checkFracField(vals.fa, fa);
          const r2 = checkFracField(vals.fpa, fpa);
          const r3 = checkLineField(vals.eq, fpa, p);
          let diag = '';
          if (r1.ok && r2.ok && !r3.ok) {
            diag = diagnoseTangentError(r3.parsed, a, fa, fpa, vals.eq);
          }
          return { isCorrect: r1.ok && r2.ok && r3.ok, fieldResults: { fa: r1, fpa: r2, eq: r3 }, diagnosticHTML: diag };
        },
        explanation: {
          formulaHTML: `Théorème : l'équation réduite de la tangente à ${M.inline(M.cf())} en ${M.inline('<i>a</i>')} est ${M.inline('<i>y</i> = <i>f</i>′(<i>a</i>)(<i>x</i> − <i>a</i>) + <i>f</i>(<i>a</i>)')}.`,
          stepsHTML: [
            `On calcule l'ordonnée du point ${M.inline('A')} : ${M.inline(`<i>f</i>(${a.toHTML()}) = ${fa.toHTML()}`)}.`,
            `On calcule le coefficient directeur : ${M.inline(`<i>f</i>′(${a.toHTML()}) = ${fpa.toHTML()}`)}.`,
            `On applique la formule : ${M.inline(`<i>y</i> = ${fpa.toHTML({ parensIfNeg: true })}${M.xMinusA(a)} ${fa.isZero() ? '' : (fa.isPos() ? '+ ' + fa.toHTML() : '− ' + fa.abs().toHTML())}`)}.`,
            `On développe et on réduit : ${M.inline(M.lineEq(fpa, p))}.`
          ],
          tipHTML: `Astuce de vérification rapide : remplace ${M.inline('<i>x</i>')} par ${M.inline(a.toHTML())} dans ton équation finale ${M.inline(M.lineEq(fpa, p))} ! Tu dois impérativement retrouver ${M.inline(`<i>y</i> = <i>f</i>(${a.toHTML()}) = ${fa.toHTML()}`)} !`,
          graphConfig: {
            ...win,
            fn: (x) => Poly.evalNum(coeffs, x),
            tangents: [{ a: a.toNumber(), fa: fa.toNumber(), slope: fpa.toNumber(), label: 'A', showSlopeTriangle: true, dx: 1 }]
          }
        }
      };
    }

    if (diff === 'moyen') {
      // Alternance entre style Exercice 1 (décimaux 0,2x² + ...) et style Exercice 2 (polynôme degré 3)
      const style = R.pick(['ex1_decimal', 'ex2_cubic', 'ex2_cubic']);
      if (style === 'ex1_decimal') {
        const c2 = R.pick([new Frac(1, 5), new Frac(-1, 5), new Frac(1, 2), new Frac(-1, 2), new Frac(2, 5)]);
        const c1 = Frac.of(R.int(-2, 3));
        const c0 = Frac.of(R.int(-3, 3));
        const coeffs = [c0, c1, c2];
        const dCoeffs = Poly.deriv(coeffs);
        const a = Frac.of(R.pick([-5, -3, -2, 0, 2, 4, 5]));
        const fa = Poly.evalFrac(coeffs, a);
        const fpa = Poly.evalFrac(dCoeffs, a);
        const p = fa.sub(fpa.mul(a));
        const win = autoWindow(a.toNumber(), fa.toNumber(), fpa.toNumber(), 6);

        return {
          id: nextId('equation_tangente', diff),
          category: 'equation_tangente',
          categoryLabel: 'Équation de tangente',
          difficulty: diff,
          title: 'Équation de tangente avec coefficients décimaux (type Exercice 1)',
          statementHTML: `
            <p>Soit ${M.inline('<i>f</i>')} la fonction définie sur ${M.inline('ℝ')} par ${M.inline(`<i>f</i>(<i>x</i>) = ${M.poly(coeffs, 'x', true)}`)}.</p>
            <p>On admet que pour tout réel ${M.inline('<i>a</i>')}, ${M.inline(`<i>f</i>′(<i>a</i>) = ${M.poly(dCoeffs, 'a', true)}`)}.</p>
            <p>Déterminer l'équation réduite de la tangente à ${M.inline(M.cf())} au point d'abscisse ${M.inline(`<i>a</i> = ${a.toHTML()}`)}.</p>
          `,
          inputs: [
            { id: 'eq', labelHTML: `Équation réduite de la tangente :`, type: 'linear_x', placeholder: 'Ex: y = 0,4x - 2 (fractions acceptées)', expected: { m: fpa, p }, preferDecimal: true }
          ],
          hintHTML: `Calcule d'abord ${M.inline(`<i>f</i>(${a.toHTML()})`)} et ${M.inline(`<i>f</i>′(${a.toHTML()})`)}, puis développe ${M.inline(`<i>y</i> = <i>f</i>′(${a.toHTML()})${M.xMinusA(a)} + <i>f</i>(${a.toHTML()})`)}. Tu peux répondre en décimaux (ex: <code>0,4</code>) ou en fractions (ex: <code>2/5</code>).`,
          validate(vals) {
            const r = checkLineField(vals.eq, fpa, p, true);
            const diag = r.ok ? '' : diagnoseTangentError(r.parsed, a, fa, fpa, vals.eq);
            return { isCorrect: r.ok, fieldResults: { eq: r }, diagnosticHTML: diag };
          },
          explanation: {
            formulaHTML: `Équation de la tangente en ${M.inline('<i>a</i>')} : ${M.inline('<i>y</i> = <i>f</i>′(<i>a</i>)(<i>x</i> − <i>a</i>) + <i>f</i>(<i>a</i>)')}.`,
            stepsHTML: [
              `On calcule ${M.inline(`<i>f</i>(${a.toHTML()}) = ${M.numWithAlt(fa, true)}`)}.`,
              `On calcule ${M.inline(`<i>f</i>′(${a.toHTML()}) = ${M.numWithAlt(fpa, true)}`)}.`,
              `On applique le théorème : ${M.inline(`<i>y</i> = ${fpa.toHTML({ preferDecimal: true, parensIfNeg: true })}${M.xMinusA(a)} ${fa.isZero() ? '' : (fa.isPos() ? '+ ' + fa.toHTML({ preferDecimal: true }) : '− ' + fa.abs().toHTML({ preferDecimal: true }))}`)}.`,
              `On développe : ${M.inline(M.lineEq(fpa, p, true))}.`
            ],
            tipHTML: `Les décimaux comme ${M.inline('0,2 = ' + M.frac(1, 5))} ou ${M.inline('0,4 = ' + M.frac(2, 5))} donnent des calculs exacts : ne fais jamais d'arrondi intermédiaire !`,
            graphConfig: {
              ...win,
              fn: (x) => Poly.evalNum(coeffs, x),
              tangents: [{ a: a.toNumber(), fa: fa.toNumber(), slope: fpa.toNumber(), label: 'A' }]
            }
          }
        };
      } else {
        // Style Exercice 2 : Polynôme degré 3
        const c3 = R.pick([1, 2, -1, -2]);
        const c2 = R.int(-5, 5);
        const c1 = R.int(-4, 4);
        const c0 = R.int(-3, 3);
        const coeffs = [Frac.of(c0), Frac.of(c1), Frac.of(c2), Frac.of(c3)];
        const dCoeffs = Poly.deriv(coeffs);
        const a = Frac.of(R.pick([-2, -1, 0, 1, 2, 3]));
        const fa = Poly.evalFrac(coeffs, a);
        const fpa = Poly.evalFrac(dCoeffs, a);
        const p = fa.sub(fpa.mul(a));
        const win = autoWindow(a.toNumber(), fa.toNumber(), Math.min(4, Math.max(-4, fpa.toNumber())), 4);

        return {
          id: nextId('equation_tangente', diff),
          category: 'equation_tangente',
          categoryLabel: 'Équation de tangente',
          difficulty: diff,
          title: 'Équation de tangente à une cubique (type Exercice 2)',
          statementHTML: `
            <p>Soit ${M.inline('<i>f</i>')} la fonction définie sur ${M.inline('ℝ')} par :</p>
            ${M.block(`<i>f</i>(<i>x</i>) = ${M.poly(coeffs)}`)}
            <p>On admet que pour tout réel ${M.inline('<i>a</i>')}, ${M.inline(`<i>f</i>′(<i>a</i>) = ${M.poly(dCoeffs, 'a')}`)}.</p>
            <p>Déterminer l'équation réduite de la tangente à ${M.inline(M.cf())} au point d'abscisse ${M.inline(`<i>a</i> = ${a.toHTML()}`)}.</p>
          `,
          inputs: [
            { id: 'eq', labelHTML: `Équation réduite de la tangente :`, type: 'linear_x', placeholder: 'Ex: y = 7x - 13', expected: { m: fpa, p } }
          ],
          hintHTML: `Calcule soigneusement ${M.inline(`<i>f</i>(${a.toHTML()})`)} et ${M.inline(`<i>f</i>′(${a.toHTML()})`)}, puis développe ${M.inline(`<i>y</i> = <i>f</i>′(${a.toHTML()})${M.xMinusA(a)} + <i>f</i>(${a.toHTML()})`)}.`,
          validate(vals) {
            const r = checkLineField(vals.eq, fpa, p);
            const diag = r.ok ? '' : diagnoseTangentError(r.parsed, a, fa, fpa, vals.eq);
            return { isCorrect: r.ok, fieldResults: { eq: r }, diagnosticHTML: diag };
          },
          explanation: {
            formulaHTML: `Équation de la tangente en ${M.inline('<i>a</i>')} : ${M.inline('<i>y</i> = <i>f</i>′(<i>a</i>)(<i>x</i> − <i>a</i>) + <i>f</i>(<i>a</i>)')}.`,
            stepsHTML: [
              `Calcul de l'image : ${M.inline(`<i>f</i>(${a.toHTML()}) = ${fa.toHTML()}`)}.`,
              `Calcul du nombre dérivé : ${M.inline(`<i>f</i>′(${a.toHTML()}) = ${fpa.toHTML()}`)}.`,
              `Application de la formule : ${M.inline(`<i>y</i> = ${fpa.toHTML({ parensIfNeg: true })}${M.xMinusA(a)} ${fa.isZero() ? '' : (fa.isPos() ? '+ ' + fa.toHTML() : '− ' + fa.abs().toHTML())}`)}.`,
              `Développement et réduction : ${M.inline(M.lineEq(fpa, p))}.`
            ],
            tipHTML: `Vérification express : pour ${M.inline(`<i>x</i> = ${a.toHTML()}`)}, ${M.inline(`${fpa.toHTML()} × ${a.toHTML({ parensIfNeg: true })} ${p.isZero() ? '' : (p.isPos() ? '+ ' + p.toHTML() : '− ' + p.abs().toHTML())} = ${fa.toHTML()}`)}, ce qui correspond bien à ${M.inline(`<i>f</i>(${a.toHTML()})`)} !`,
            graphConfig: {
              ...win,
              fn: (x) => Poly.evalNum(coeffs, x),
              tangents: [{ a: a.toNumber(), fa: fa.toNumber(), slope: fpa.toNumber(), label: 'A' }]
            }
          }
        };
      }
    }

    // Difficile : Sans f'(a) donnée (fonction inverse k/x ou racine carrée k*sqrt(x))
    const mode = R.pick(['inverse', 'sqrt']);
    if (mode === 'inverse') {
      const k = R.pick([1, 2, 3, 4, -2, -3]);
      const a = Frac.of(R.pick([-3, -2, -1, 1, 2, 3]));
      const fa = Frac.of(k).div(a);
      const fpa = Frac.of(-k).div(a.pow(2));
      const p = fa.sub(fpa.mul(a)); // = 2k / a !
      return {
        id: nextId('equation_tangente', diff),
        category: 'equation_tangente',
        categoryLabel: 'Équation de tangente',
        difficulty: diff,
        title: 'Tangente à une hyperbole (sans f\'(a) donnée)',
        statementHTML: `
          <p>Soit ${M.inline('<i>f</i>')} la fonction définie sur ${M.inline('ℝ \\ {0}')} par :</p>
          ${M.block(`<i>f</i>(<i>x</i>) = ${M.frac(k, '<i>x</i>')}`)}
          <p>Déterminer l'équation réduite de la tangente à ${M.inline(M.cf())} au point d'abscisse ${M.inline(`<i>a</i> = ${a.toHTML()}`)} (coefficients sous forme exacte).</p>
        `,
        inputs: [
          { id: 'eq', labelHTML: `Équation réduite de la tangente :`, type: 'linear_x', placeholder: 'Ex: y = -1/4 x + 1', expected: { m: fpa, p } }
        ],
        hintHTML: `Commence par retrouver la dérivée : ${M.inline(`<i>f</i>′(<i>x</i>) = ${M.frac(-k, '<i>x</i><sup>2</sup>')}`)}, puis calcule ${M.inline(`<i>f</i>(${a.toHTML()})`)} et ${M.inline(`<i>f</i>′(${a.toHTML()})`)} en gardant des fractions exactes.`,
        validate(vals) {
          const r = checkLineField(vals.eq, fpa, p);
          const diag = r.ok ? '' : diagnoseTangentError(r.parsed, a, fa, fpa, vals.eq);
          return { isCorrect: r.ok, fieldResults: { eq: r }, diagnosticHTML: diag };
        },
        explanation: {
          formulaHTML: `Pour ${M.inline(`<i>f</i>(<i>x</i>) = ${M.frac(k, '<i>x</i>')}`)}, on a ${M.inline(`<i>f</i>′(<i>x</i>) = ${M.frac(-k, '<i>x</i><sup>2</sup>')}`)}, puis ${M.inline('<i>y</i> = <i>f</i>′(<i>a</i>)(<i>x</i> − <i>a</i>) + <i>f</i>(<i>a</i>)')}.`,
          stepsHTML: [
            `Image de ${M.inline(`<i>a</i> = ${a.toHTML()}`)} : ${M.inline(`<i>f</i>(${a.toHTML()}) = ${M.frac(k, a.toHTML())} = ${fa.toHTML()}`)}.`,
            `Nombre dérivé en ${M.inline(`<i>a</i> = ${a.toHTML()}`)} : ${M.inline(`<i>f</i>′(${a.toHTML()}) = ${M.frac(-k, a.pow(2).toHTML())} = ${fpa.toHTML()}`)}.`,
            `Formule de la tangente : ${M.inline(`<i>y</i> = ${fpa.toHTML({ parensIfNeg: true })}${M.xMinusA(a)} ${fa.isPos() ? '+ ' + fa.toHTML() : '− ' + fa.abs().toHTML()}`)}.`,
            `Après développement : ${M.inline(M.lineEq(fpa, p))}.`
          ],
          tipHTML: `Propriété remarquable de l'hyperbole ${M.inline(`<i>y</i> = ${M.frac(k, '<i>x</i>')}`)} : l'ordonnée à l'origine de la tangente en ${M.inline('<i>a</i>')} vaut toujours exactement ${M.inline('2<i>f</i>(<i>a</i>)')} !`,
          graphConfig: {
            xMin: -6, xMax: 6, yMin: -6, yMax: 6,
            fn: (x) => Math.abs(x) < 0.05 ? NaN : k / x,
            tangents: [{ a: a.toNumber(), fa: fa.toNumber(), slope: fpa.toNumber(), label: 'A' }]
          }
        }
      };
    } else {
      const k = R.pick([1, 2, 3, 4]);
      const aVal = R.pick([1, 4, 9]);
      const sq = Math.round(Math.sqrt(aVal));
      const a = Frac.of(aVal);
      const fa = Frac.of(k * sq);
      const fpa = new Frac(k, 2 * sq);
      const p = fa.sub(fpa.mul(a)); // = k*sq/2
      return {
        id: nextId('equation_tangente', diff),
        category: 'equation_tangente',
        categoryLabel: 'Équation de tangente',
        difficulty: diff,
        title: 'Tangente à la courbe racine carrée',
        statementHTML: `
          <p>Soit ${M.inline('<i>f</i>')} la fonction définie sur ${M.inline('[0 ; +∞[')} par :</p>
          ${M.block(`<i>f</i>(<i>x</i>) = ${k === 1 ? '' : k + '&#8239;'}${M.sqrt('<i>x</i>')}`)}
          <p>Déterminer l'équation réduite de la tangente à ${M.inline(M.cf())} au point d'abscisse ${M.inline(`<i>a</i> = ${aVal}`)}.</p>
        `,
        inputs: [
          { id: 'eq', labelHTML: `Équation réduite de la tangente :`, type: 'linear_x', placeholder: 'Ex: y = 1/4 x + 1', expected: { m: fpa, p } }
        ],
        hintHTML: `La dérivée de ${M.inline(M.sqrt('<i>x</i>'))} est ${M.inline(M.frac(1, `2${M.sqrt('<i>x</i>')}`))}. Ici ${M.inline(`${M.sqrt(aVal)} = ${sq}`)}.`,
        validate(vals) {
          const r = checkLineField(vals.eq, fpa, p);
          const diag = r.ok ? '' : diagnoseTangentError(r.parsed, a, fa, fpa, vals.eq);
          return { isCorrect: r.ok, fieldResults: { eq: r }, diagnosticHTML: diag };
        },
        explanation: {
          formulaHTML: `Pour ${M.inline('<i>x</i> > 0')}, ${M.inline(`<i>f</i>′(<i>x</i>) = ${M.frac(k, `2${M.sqrt('<i>x</i>')}`)}`)} puis ${M.inline('<i>y</i> = <i>f</i>′(<i>a</i>)(<i>x</i> − <i>a</i>) + <i>f</i>(<i>a</i>)')}.`,
          stepsHTML: [
            `Image de ${M.inline(`<i>a</i> = ${aVal}`)} : ${M.inline(`<i>f</i>(${aVal}) = ${k === 1 ? '' : k + ' × '}${sq} = ${fa.toHTML()}`)}.`,
            `Nombre dérivé : ${M.inline(`<i>f</i>′(${aVal}) = ${M.frac(k, `2 × ${sq}`)} = ${fpa.toHTML()}`)}.`,
            `Application de la formule : ${M.inline(`<i>y</i> = ${fpa.toHTML()}(<i>x</i> − ${aVal}) + ${fa.toHTML()}`)}.`,
            `Après développement : ${M.inline(M.lineEq(fpa, p))}.`
          ],
          tipHTML: `La courbe racine carrée est concave : toutes ses tangentes sont situées <strong>au-dessus</strong> de la courbe !`,
          graphConfig: {
            xMin: -1, xMax: Math.max(10, aVal + 3), yMin: -1, yMax: Math.ceil(fa.toNumber() + 4),
            fn: (x) => x < 0 ? NaN : k * Math.sqrt(x),
            tangents: [{ a: aVal, fa: fa.toNumber(), slope: fpa.toNumber(), label: 'A' }]
          }
        }
      };
    }
  }

  /**
   * =========================================================================
   * 5. TRACER LA TANGENTE (Interactif, inspiré de l'Exercice 1 !)
   * =========================================================================
   */
  function genTracerTangente(diff) {
    // Vérifie si 2 points placés (p1, p2) appartiennent exactement à la droite y = m*x + p
    function checkDrawnLine(pts, m, p) {
      if (!pts || pts.length < 2) {
        return { ok: false, reason: 'Tu n\'as pas encore tracé la tangente sur le repère (clique sur le quadrillage).' };
      }
      const [p1, p2] = pts;
      if (p1.x === p2.x && p1.y === p2.y) {
        return { ok: false, reason: 'Les deux points doivent être distincts.' };
      }
      const onLine = (pt) => {
        const expectedY = m.mul(Frac.of(pt.x)).add(p);
        return expectedY.eq(Frac.of(pt.y));
      };
      if (onLine(p1) && onLine(p2)) {
        return { ok: true, reason: '' };
      }
      // Vérifie si la pente est bonne mais mal placée
      const dx = Frac.of(p2.x - p1.x);
      const dy = Frac.of(p2.y - p1.y);
      if (!dx.isZero() && dy.div(dx).eq(m)) {
        return { ok: false, reason: 'Ta droite a la <strong>bonne pente</strong> (elle est parallèle à la tangente), mais elle ne passe pas par le point de tangence !' };
      }
      if (!dx.isZero() && dy.div(dx).eq(m.neg()) && !m.isZero()) {
        return { ok: false, reason: 'Attention au <strong>signe de la pente</strong> sur ton tracé : tu es monté au lieu de descendre (ou inversement) !' };
      }
      return { ok: false, reason: 'La droite tracée ne correspond pas à la tangente attendue (la vraie tangente apparaît maintenant en vert pointillé).' };
    }

    if (diff === 'facile') {
      // Point A déjà placé, pente entière : calculer f'(a) et placer un 2e point
      const a = Frac.of(R.int(-2, 2));
      const fa = Frac.of(R.int(-2, 2));
      const slope = Frac.of(R.pick([-2, -1, 0, 1, 2]));
      const c2 = R.pick([new Frac(1, 2), new Frac(-1, 2)]);
      // f(x) = c2*(x - a)^2 + slope*(x - a) + fa  => développer en [c0, c1, c2]
      const c1 = slope.sub(c2.mul(a).mul(2));
      const c0 = fa.add(c2.mul(a).mul(a)).sub(slope.mul(a));
      const coeffs = [c0, c1, c2];
      const dCoeffs = Poly.deriv(coeffs);
      const p = fa.sub(slope.mul(a));

      return {
        id: nextId('tracer_tangente', diff),
        category: 'tracer_tangente',
        categoryLabel: 'Tracer la tangente',
        difficulty: diff,
        title: 'Tracer la tangente à partir du point A et de f\'(a)',
        statementHTML: `
          <p>Soit ${M.inline(`<i>f</i>(<i>x</i>) = ${M.poly(coeffs, 'x', true)}`)} avec ${M.inline(`<i>f</i>′(<i>a</i>) = ${M.poly(dCoeffs, 'a', true)}`)}.</p>
          <p>Le point ${M.inline(M.point('A', a, fa))} est déjà placé sur ${M.inline(M.cf())}.</p>
          <p><strong>1)</strong> Calculer ${M.inline(`<i>f</i>′(${a.toHTML()})`)}.</p>
          <p><strong>2)</strong> Sur le repère ci-dessous, <strong>cliquer sur un 2<sup>e</sup> point du quadrillage</strong> pour tracer précisément la tangente en ${M.inline('A')}.</p>
        `,
        interactiveGraph: {
          xMin: -5, xMax: 5, yMin: -5, yMax: 5, xStep: 1, yStep: 1, snap: 1,
          needBothPoints: false,
          fixedPoint: { x: a.toNumber(), y: fa.toNumber(), label: 'A' },
          fn: (x) => Poly.evalNum(coeffs, x),
          solution: { a: a.toNumber(), fa: fa.toNumber(), slope: slope.toNumber(), dx: 1, label: 'A' }
        },
        inputs: [
          { id: 'fpa', labelHTML: `1) ${M.inline(`<i>f</i>′(${a.toHTML()})`)} =`, type: 'frac', placeholder: 'Ex: 2', expected: slope }
        ],
        hintHTML: `Une fois ${M.inline(`<i>f</i>′(${a.toHTML()})`)} trouvé, pars du point ${M.inline('A')}, avance de <strong>1 carreau vers la droite</strong> puis monte (si positif) ou descends (si négatif) de ${M.inline(`|<i>f</i>′(${a.toHTML()})|`)} carreaux et clique !`,
        validate(vals, drawnPts) {
          const r1 = checkFracField(vals.fpa, slope);
          const gRes = checkDrawnLine(drawnPts, slope, p);
          return {
            isCorrect: r1.ok && gRes.ok,
            fieldResults: {
              fpa: r1,
              graph: {
                ok: gRes.ok,
                userDisplay: gRes.ok ? 'Tracé exact !' : 'Tracé incorrect',
                expectedDisplay: `Droite passant par ${M.inline(M.point('A', a, fa))} et ${M.inline(M.point('B', a.add(1), fa.add(slope)))}`
              }
            },
            diagnosticHTML: !gRes.ok ? gRes.reason : ''
          };
        },
        explanation: {
          formulaHTML: `La tangente en ${M.inline('A(<i>a</i> ; <i>f</i>(<i>a</i>))')} a pour coefficient directeur ${M.inline('<i>f</i>′(<i>a</i>)')}.`,
          stepsHTML: [
            `On calcule la pente : ${M.inline(`<i>f</i>′(${a.toHTML()}) = ${slope.toHTML()}`)}.`,
            `À partir de ${M.inline(M.point('A', a, fa))}, on avance de ${M.inline('+1')} en abscisse et on se déplace de ${M.inline(slope.toHTML({ showPlus: true }))} en ordonnée.`,
            `On obtient le 2<sup>e</sup> point exact ${M.inline(M.point('B', a.add(1), fa.add(slope)))}. La tangente a pour équation réduite ${M.inline(M.lineEq(slope, p))}.`
          ],
          tipHTML: `Pour un tracé encore plus précis sur feuille, tu peux aussi reporter le déplacement plusieurs fois (${M.inline('+2')} en abscisse et ${M.inline(`${slope.mul(2).toHTML({ showPlus: true })}`)} en ordonnée) afin d'espacer tes deux points !`
        }
      };
    }

    if (diff === 'moyen') {
      // Style Exercice 1 : placer soi-même 2 points (ex: A et un 2e point) + trouver l'équation
      const a = Frac.of(R.pick([-3, -2, -1, 0, 1, 2]));
      const fa = Frac.of(R.int(-2, 2));
      const slope = Frac.of(R.pick([-2, -1, 1, 2]));
      const c2 = R.pick([new Frac(1, 5), new Frac(-1, 5), new Frac(1, 2), new Frac(-1, 2)]);
      const c1 = slope.sub(c2.mul(a).mul(2));
      const c0 = fa.add(c2.mul(a).mul(a)).sub(slope.mul(a));
      const coeffs = [c0, c1, c2];
      const dCoeffs = Poly.deriv(coeffs);
      const p = fa.sub(slope.mul(a));

      return {
        id: nextId('tracer_tangente', diff),
        category: 'tracer_tangente',
        categoryLabel: 'Tracer la tangente',
        difficulty: diff,
        title: 'Déterminer et tracer la tangente (type Exercice 1)',
        statementHTML: `
          <p>La courbe ci-dessous représente ${M.inline(`<i>f</i>(<i>x</i>) = ${M.poly(coeffs, 'x', true)}`)} et on admet que ${M.inline(`<i>f</i>′(<i>a</i>) = ${M.poly(dCoeffs, 'a', true)}`)}.</p>
          <p><strong>1)</strong> Déterminer l'équation réduite de la tangente à ${M.inline(M.cf())} au point ${M.inline('A')} d'abscisse ${M.inline(`<i>a</i> = ${a.toHTML()}`)}.</p>
          <p><strong>2)</strong> <strong>Tracer précisément cette tangente</strong> sur le repère en cliquant sur <strong>2 points du quadrillage</strong> appartenant à la tangente.</p>
        `,
        interactiveGraph: {
          xMin: -5, xMax: 5, yMin: -5, yMax: 5, xStep: 1, yStep: 1, snap: 1,
          needBothPoints: true,
          fn: (x) => Poly.evalNum(coeffs, x),
          solution: { a: a.toNumber(), fa: fa.toNumber(), slope: slope.toNumber(), dx: 1, label: 'A' }
        },
        inputs: [
          { id: 'eq', labelHTML: `1) Équation réduite de la tangente :`, type: 'linear_x', placeholder: 'Ex: y = 2x - 3', expected: { m: slope, p }, preferDecimal: true }
        ],
        hintHTML: `Calcule ${M.inline(`<i>f</i>(${a.toHTML()})`)} pour trouver les coordonnées du point ${M.inline('A')}, puis ${M.inline(`<i>f</i>′(${a.toHTML()})`)} pour la pente. Place ${M.inline('A')} puis un 2<sup>e</sup> point grâce à la pente (ou l'ordonnée à l'origine ${M.inline('(0 ; <i>p</i>)')}) !`,
        validate(vals, drawnPts) {
          const r1 = checkLineField(vals.eq, slope, p, true);
          const gRes = checkDrawnLine(drawnPts, slope, p);
          let diag = '';
          if (!r1.ok) diag = diagnoseTangentError(r1.parsed, a, fa, slope);
          else if (!gRes.ok) diag = `Ton équation est <strong>exacte</strong> ! Pour le tracé : ${gRes.reason}`;
          return {
            isCorrect: r1.ok && gRes.ok,
            fieldResults: {
              eq: r1,
              graph: {
                ok: gRes.ok,
                userDisplay: gRes.ok ? 'Tracé exact !' : 'Tracé incorrect',
                expectedDisplay: `Par ex. ${M.inline(M.point('A', a, fa))} et ${M.inline(M.point('B', a.add(1), fa.add(slope)))}`
              }
            },
            diagnosticHTML: diag
          };
        },
        explanation: {
          formulaHTML: `Équation : ${M.inline('<i>y</i> = <i>f</i>′(<i>a</i>)(<i>x</i> − <i>a</i>) + <i>f</i>(<i>a</i>)')}.`,
          stepsHTML: [
            `On calcule ${M.inline(`<i>f</i>(${a.toHTML()}) = ${fa.toHTML()}`)}, donc le point de tangence est ${M.inline(M.point('A', a, fa))}.`,
            `On calcule la pente : ${M.inline(`<i>f</i>′(${a.toHTML()}) = ${slope.toHTML()}`)}.`,
            `Équation réduite : ${M.inline(`<i>y</i> = ${slope.toHTML()}${M.xMinusA(a)} ${fa.isZero() ? '' : (fa.isPos() ? '+ ' + fa.toHTML() : '− ' + fa.abs().toHTML())} = ${M.poly([p, slope])}`)}.`,
            `Pour le tracé : on place ${M.inline(M.point('A', a, fa))}, puis on avance de ${M.inline('+1')} et on monte/descend de ${M.inline(slope.toHTML({ showPlus: true }))} jusqu'au point ${M.inline(M.point('B', a.add(1), fa.add(slope)))}.`
          ],
          tipHTML: `Astuce : tu peux aussi vérifier ton tracé avec l'ordonnée à l'origine ${M.inline(`(0 ; ${p.toHTML()})`)} si elle est dans le cadre du graphique !`
        }
      };
    }

    // Difficile : Pente fractionnaire (ex: 2/3, -3/2, -1/2, 3/4) !
    const slope = R.pick([new Frac(1, 2), new Frac(-1, 2), new Frac(2, 3), new Frac(-2, 3), new Frac(3, 2), new Frac(-3, 2)]);
    const a = Frac.of(R.int(-2, 1));
    const fa = Frac.of(R.int(-1, 2));
    const p = fa.sub(slope.mul(a));
    const curv = slope.isPos() ? -0.25 : 0.25;
    const c2 = Frac.of(curv);
    const c1 = slope.sub(c2.mul(a).mul(2));
    const c0 = fa.add(c2.mul(a).mul(a)).sub(slope.mul(a));
    const coeffs = [c0, c1, c2];
    const dCoeffs = Poly.deriv(coeffs);
    const dx = slope.d;
    const dy = slope.n;

    return {
      id: nextId('tracer_tangente', diff),
      category: 'tracer_tangente',
      categoryLabel: 'Tracer la tangente',
      difficulty: diff,
      title: 'Tracer précisément une tangente à pente fractionnaire',
      statementHTML: `
        <p>On considère une fonction ${M.inline('<i>f</i>')} dont la courbe ${M.inline(M.cf())} passe par ${M.inline(M.point('A', a, fa))}, avec ${M.inline(`<i>f</i>′(${a.toHTML()}) = ${slope.toHTML()}`)}.</p>
        <p><strong>1)</strong> Déterminer l'équation réduite de la tangente en ${M.inline('A')}.</p>
        <p><strong>2)</strong> Tracer cette tangente sur le repère en plaçant <strong>2 nœuds exacts du quadrillage</strong>.</p>
      `,
      interactiveGraph: {
        xMin: -5, xMax: 5, yMin: -5, yMax: 5, xStep: 1, yStep: 1, snap: 1,
        needBothPoints: true,
        fn: (x) => Poly.evalNum(coeffs, x),
        solution: { a: a.toNumber(), fa: fa.toNumber(), slope: slope.toNumber(), dx, label: 'A' }
      },
      inputs: [
        { id: 'eq', labelHTML: `1) Équation réduite :`, type: 'linear_x', placeholder: 'Ex: y = -2/3 x + 1/3', expected: { m: slope, p } }
      ],
      hintHTML: `Pour tracer exactement une pente fractionnaire ${M.inline(M.frac(dy, dx))} sans tomber entre deux carreaux : pars de ${M.inline(M.point('A', a, fa))}, avance horizontalement du <strong>dénominateur (${dx})</strong>, puis monte/descends du <strong>numérateur (${dy})</strong> !`,
      validate(vals, drawnPts) {
        const r1 = checkLineField(vals.eq, slope, p);
        const gRes = checkDrawnLine(drawnPts, slope, p);
        let diag = '';
        if (!r1.ok) diag = diagnoseTangentError(r1.parsed, a, fa, slope);
        else if (!gRes.ok) diag = gRes.reason;
        return {
          isCorrect: r1.ok && gRes.ok,
          fieldResults: {
            eq: r1,
            graph: {
              ok: gRes.ok,
              userDisplay: gRes.ok ? 'Tracé exact !' : 'Tracé incorrect',
              expectedDisplay: `Par ex. ${M.inline(M.point('A', a, fa))} et ${M.inline(M.point('B', a.add(dx), fa.add(dy)))}`
            }
          },
          diagnosticHTML: diag
        };
      },
      explanation: {
        formulaHTML: `Avec une pente ${M.inline(`<i>m</i> = ${M.frac(dy, dx)}`)}, un déplacement ${M.inline(`(Δ<i>x</i> = +${dx} ; Δ<i>y</i> = ${dy >= 0 ? '+' + dy : '−' + Math.abs(dy)})`)} retombe toujours sur un nœud exact !`,
        stepsHTML: [
          `On applique ${M.inline(`<i>y</i> = ${slope.toHTML()}${M.xMinusA(a)} ${fa.isZero() ? '' : (fa.isPos() ? '+ ' + fa.toHTML() : '− ' + fa.abs().toHTML())}`)}.`,
          `Après développement et réduction : ${M.inline(M.lineEq(slope, p))}.`,
          `Pour le tracé exact : on place ${M.inline(M.point('A', a, fa))}, puis on avance de ${M.inline(`+${dx}`)} en abscisse et de ${M.inline(dy >= 0 ? `+${dy}` : `−${Math.abs(dy)}`)} en ordonnée, ce qui donne le point ${M.inline(M.point('B', a.add(dx), fa.add(dy)))}.`
        ],
        tipHTML: `Cette méthode du <strong>dénominateur en horizontal / numérateur en vertical</strong> marche pour toutes les droites à coefficient directeur rationnel !`
      }
    };
  }

  /**
   * =========================================================================
   * 6. DÉFIS & PROBLÈMES DE TANGENTES (Approfondissement DS)
   * =========================================================================
   */
  function genProblemes(diff) {
    if (diff === 'facile') {
      // Tangente horizontale f'(a) = 0 pour une parabole
      const c2 = R.pick([1, 2, -1, -2, 3]);
      const aSol = Frac.of(R.int(-4, 4));
      // f'(x) = 2*c2*x + c1 = 0 en aSol => c1 = -2*c2*aSol
      const c1 = Frac.of(-2 * c2).mul(aSol);
      const c0 = Frac.of(R.int(-4, 4));
      const coeffs = [c0, c1, Frac.of(c2)];
      const dCoeffs = Poly.deriv(coeffs);
      const fa = Poly.evalFrac(coeffs, aSol);
      const win = autoWindow(aSol.toNumber(), fa.toNumber(), 0);

      return {
        id: nextId('problemes', diff),
        category: 'problemes',
        categoryLabel: 'Défis & Problèmes',
        difficulty: diff,
        title: 'Trouver une tangente horizontale',
        statementHTML: `
          <p>Soit ${M.inline('<i>f</i>')} la fonction définie sur ${M.inline('ℝ')} par ${M.inline(`<i>f</i>(<i>x</i>) = ${M.poly(coeffs)}`)}.</p>
          <p>On admet que ${M.inline(`<i>f</i>′(<i>a</i>) = ${M.poly(dCoeffs, 'a')}`)}.</p>
          <p>Déterminer l'abscisse ${M.inline('<i>a</i>')} du point de ${M.inline(M.cf())} où la tangente est <strong>horizontale</strong>.</p>
        `,
        inputs: [
          { id: 'a', labelHTML: `Abscisse ${M.inline('<i>a</i>')} =`, type: 'frac', placeholder: 'Ex: 2', expected: aSol }
        ],
        hintHTML: `Une droite horizontale a un coefficient directeur égal à <strong>0</strong>. Il faut donc résoudre l'équation ${M.inline('<i>f</i>′(<i>a</i>) = 0')} !`,
        validate(vals) {
          const r = checkFracField(vals.a, aSol);
          let diag = '';
          if (!r.ok && r.parsed && r.parsed.eq(aSol.neg()) && !aSol.isZero()) {
            diag = `Attention au signe en passant le terme constant de l'autre côté de l'équation ${M.inline(`${M.poly(dCoeffs, 'a')} = 0`)} !`;
          }
          return { isCorrect: r.ok, fieldResults: { a: r }, diagnosticHTML: diag };
        },
        explanation: {
          formulaHTML: `La tangente en ${M.inline('<i>a</i>')} est horizontale ${M.inline('⇔ <i>f</i>′(<i>a</i>) = 0')}.`,
          stepsHTML: [
            `Une tangente horizontale a pour coefficient directeur ${M.inline('0')}. On résout ${M.inline('<i>f</i>′(<i>a</i>) = 0')}.`,
            `${M.inline(`${M.poly(dCoeffs, 'a')} = 0 ⇔ ${M.poly([0, dCoeffs[1]], 'a')} = ${dCoeffs[0].neg().toHTML()} ⇔ <i>a</i> = ${aSol.toHTML()}`)}.`,
            `En ce point, l'ordonnée vaut ${M.inline(`<i>f</i>(${aSol.toHTML()}) = ${fa.toHTML()}`)} et la tangente a pour équation ${M.inline(`<i>y</i> = ${fa.toHTML()}`)}.`
          ],
          tipHTML: `Pour une parabole, le point où la tangente est horizontale est toujours le <strong>sommet</strong> (minimum ou maximum de la fonction) !`,
          graphConfig: {
            ...win,
            fn: (x) => Poly.evalNum(coeffs, x),
            tangents: [{ a: aSol.toNumber(), fa: fa.toNumber(), slope: 0, label: 'S', color: '#059669' }]
          }
        }
      };
    }

    if (diff === 'moyen') {
      const mode = R.pick(['parallel', 'point_on_tangent']);
      if (mode === 'parallel') {
        const c2 = R.pick([1, 2, -1, -2]);
        const aSol = Frac.of(R.int(-3, 3));
        const m = Frac.of(R.nonZeroInt(-5, 5));
        const pLine = Frac.of(R.int(-4, 4));
        // 2*c2*aSol + c1 = m => c1 = m - 2*c2*aSol
        const c1 = m.sub(Frac.of(2 * c2).mul(aSol));
        const c0 = Frac.of(R.int(-3, 3));
        const coeffs = [c0, c1, Frac.of(c2)];
        const dCoeffs = Poly.deriv(coeffs);
        const fa = Poly.evalFrac(coeffs, aSol);
        const win = autoWindow(aSol.toNumber(), fa.toNumber(), m.toNumber());

        return {
          id: nextId('problemes', diff),
          category: 'problemes',
          categoryLabel: 'Défis & Problèmes',
          difficulty: diff,
          title: 'Tangente parallèle à une droite donnée',
          statementHTML: `
            <p>Soit ${M.inline('<i>f</i>')} définie sur ${M.inline('ℝ')} par ${M.inline(`<i>f</i>(<i>x</i>) = ${M.poly(coeffs)}`)} (avec ${M.inline(`<i>f</i>′(<i>a</i>) = ${M.poly(dCoeffs, 'a')}`)}).</p>
            <p>Déterminer l'abscisse ${M.inline('<i>a</i>')} du point de ${M.inline(M.cf())} où la tangente est <strong>parallèle</strong> à la droite ${M.inline('<i>d</i>')} d'équation :</p>
            ${M.block(M.lineEq(m, pLine))}
          `,
          inputs: [
            { id: 'a', labelHTML: `Abscisse ${M.inline('<i>a</i>')} =`, type: 'frac', placeholder: 'Ex: -1', expected: aSol }
          ],
          hintHTML: `Deux droites sont parallèles si et seulement si elles ont le <strong>même coefficient directeur</strong> ! Ici la droite ${M.inline('<i>d</i>')} a pour coefficient directeur ${M.inline(m.toHTML())}. Résous ${M.inline(`<i>f</i>′(<i>a</i>) = ${m.toHTML()}`)} !`,
          validate(vals) {
            const r = checkFracField(vals.a, aSol);
            return { isCorrect: r.ok, fieldResults: { a: r }, diagnosticHTML: '' };
          },
          explanation: {
            formulaHTML: `Tangente en ${M.inline('<i>a</i>')} parallèle à ${M.inline('<i>y</i> = <i>mx</i> + <i>p</i>')} ${M.inline('⇔ <i>f</i>′(<i>a</i>) = <i>m</i>')}.`,
            stepsHTML: [
              `Le coefficient directeur de la droite ${M.inline('<i>d</i>')} est ${M.inline(`<i>m</i> = ${m.toHTML()}`)} (l'ordonnée à l'origine ${M.inline(pLine.toHTML())} n'intervient pas pour le parallélisme).`,
              `On résout ${M.inline(`<i>f</i>′(<i>a</i>) = ${m.toHTML()}`)}, soit ${M.inline(`${M.poly(dCoeffs, 'a')} = ${m.toHTML()}`)}.`,
              `On obtient ${M.inline(`${M.poly([0, dCoeffs[1]], 'a')} = ${m.sub(dCoeffs[0]).toHTML()}`)}, d'où ${M.inline(`<i>a</i> = ${aSol.toHTML()}`)}.`
            ],
            tipHTML: `Retiens ce réflexe classique de contrôle : « parallèle à ${M.inline('<i>y</i> = <i>mx</i> + <i>p</i>')} » se traduit immédiatement par l'équation ${M.inline('<i>f</i>′(<i>a</i>) = <i>m</i>')} !`,
            graphConfig: {
              ...win,
              fn: (x) => Poly.evalNum(coeffs, x),
              extraLines: [{ m: m.toNumber(), p: pLine.toNumber(), color: '#64748b', dashed: false, width: 1.8 }],
              tangents: [{ a: aSol.toNumber(), fa: fa.toNumber(), slope: m.toNumber(), label: 'A', color: '#e11d48' }],
              legend: [
                { color: '#2563eb', label: 'Courbe C<sub>f</sub>' },
                { color: '#64748b', label: `Droite d : y = ${M.poly([pLine, m])}` },
                { color: '#e11d48', label: `Tangente en a = ${aSol.toPlain()}`, dashed: true }
              ]
            }
          }
        };
      } else {
        // Un point P appartient-il à la tangente en a ?
        const c2 = R.pick([1, -1, 2]);
        const c1 = R.int(-3, 3);
        const c0 = R.int(-3, 3);
        const coeffs = [Frac.of(c0), Frac.of(c1), Frac.of(c2)];
        const dCoeffs = Poly.deriv(coeffs);
        const a = Frac.of(R.int(-2, 2));
        const fa = Poly.evalFrac(coeffs, a);
        const fpa = Poly.evalFrac(dCoeffs, a);
        const p = fa.sub(fpa.mul(a));
        const xP = Frac.of(a.toNumber() + R.pick([-3, -2, 2, 3]));
        const yExpected = fpa.mul(xP).add(p);
        const belongs = R.pick([true, false]);
        const yP = belongs ? yExpected : yExpected.add(R.pick([-2, -1, 1, 2]));
        const expectedChoice = belongs ? 'oui' : 'non';

        return {
          id: nextId('problemes', diff),
          category: 'problemes',
          categoryLabel: 'Défis & Problèmes',
          difficulty: diff,
          title: 'Un point appartient-il à la tangente ?',
          statementHTML: `
            <p>Soit ${M.inline(`<i>f</i>(<i>x</i>) = ${M.poly(coeffs)}`)} (avec ${M.inline(`<i>f</i>′(<i>a</i>) = ${M.poly(dCoeffs, 'a')}`)}).</p>
            <p>On note ${M.inline('<i>T</i>')} la tangente à ${M.inline(M.cf())} au point d'abscisse ${M.inline(`<i>a</i> = ${a.toHTML()}`)}.</p>
            <p><strong>1)</strong> Déterminer l'équation réduite de ${M.inline('<i>T</i>')}.</p>
            <p><strong>2)</strong> Le point ${M.inline(M.point('P', xP, yP))} appartient-il à la tangente ${M.inline('<i>T</i>')} ?</p>
          `,
          inputs: [
            { id: 'eq', labelHTML: `1) Équation de ${M.inline('<i>T</i>')} :`, type: 'linear_x', placeholder: 'Ex: y = 3x - 2', expected: { m: fpa, p } },
            {
              id: 'belongs',
              labelHTML: `2) ${M.inline(M.point('P', xP, yP))} appartient-il à ${M.inline('<i>T</i>')} ?`,
              type: 'choice',
              choices: [
                { value: 'oui', labelHTML: 'Oui, P ∈ T' },
                { value: 'non', labelHTML: 'Non, P ∉ T' }
              ],
              expected: expectedChoice
            }
          ],
          hintHTML: `Trouve d'abord l'équation ${M.inline('<i>y</i> = <i>mx</i> + <i>p</i>')} de ${M.inline('<i>T</i>')}, puis remplace ${M.inline('<i>x</i>')} par ${M.inline(`<i>x</i><sub>P</sub> = ${xP.toHTML()}`)} et compare avec ${M.inline(`<i>y</i><sub>P</sub> = ${yP.toHTML()}`)} !`,
          validate(vals) {
            const r1 = checkLineField(vals.eq, fpa, p);
            const ok2 = vals.belongs === expectedChoice;
            const r2 = {
              ok: ok2,
              userDisplay: vals.belongs === 'oui' ? 'Oui' : vals.belongs === 'non' ? 'Non' : '<em>non sélectionné</em>',
              expectedDisplay: belongs ? 'Oui (P ∈ T)' : 'Non (P ∉ T)'
            };
            const diag = !r1.ok ? diagnoseTangentError(r1.parsed, a, fa, fpa) : '';
            return { isCorrect: r1.ok && ok2, fieldResults: { eq: r1, belongs: r2 }, diagnosticHTML: diag };
          },
          explanation: {
            formulaHTML: `Un point ${M.inline('P(<i>x</i><sub>P</sub> ; <i>y</i><sub>P</sub>)')} appartient à ${M.inline('<i>T</i> : <i>y</i> = <i>mx</i> + <i>p</i>')} si et seulement si ${M.inline('<i>y</i><sub>P</sub> = <i>m</i><i>x</i><sub>P</sub> + <i>p</i>')}.`,
            stepsHTML: [
              `On calcule ${M.inline(`<i>f</i>(${a.toHTML()}) = ${fa.toHTML()}`)} et ${M.inline(`<i>f</i>′(${a.toHTML()}) = ${fpa.toHTML()}`)}.`,
              `L'équation de la tangente ${M.inline('<i>T</i>')} est ${M.inline(M.lineEq(fpa, p))}.`,
              `On teste ${M.inline(`<i>x</i><sub>P</sub> = ${xP.toHTML()}`)} : ${M.inline(`${fpa.toHTML()} × ${xP.toHTML({ parensIfNeg: true })} ${p.isZero() ? '' : (p.isPos() ? '+ ' + p.toHTML() : '− ' + p.abs().toHTML())} = ${yExpected.toHTML()}`)}.`,
              belongs
                ? `On obtient bien ${M.inline(`<i>y</i><sub>P</sub> = ${yP.toHTML()}`)}, donc <strong>oui, ${M.inline('P ∈ <i>T</i>')}</strong>.`
                : `Or ${M.inline(`${yExpected.toHTML()} ≠ ${yP.toHTML()}`)}, donc <strong>non, ${M.inline('P ∉ <i>T</i>')}</strong>.`
            ],
            tipHTML: `Pour tester l'appartenance d'un point à une droite, calcule toujours le membre de droite avec ${M.inline('<i>x</i><sub>P</sub>')} séparément, puis compare à ${M.inline('<i>y</i><sub>P</sub>')}.`
          }
        };
      }
    }

    // Difficile : Deux tangentes parallèles pour un polynôme de degré 3 (résolution 2nd degré !)
    // OU intersection de deux tangentes à une parabole
    const mode = R.pick(['cubic_parallel', 'intersection']);
    if (mode === 'cubic_parallel') {
      // Construire à rebours f'(x) - m = 3*k*(x - r1)*(x - r2) avec r1 < r2 entiers !
      const r1 = R.int(-3, 0);
      const r2 = r1 + R.pick([2, 3, 4]);
      const k = R.pick([1, -1]);
      const m = R.int(-3, 4);
      // f'(x) = 3k*x^2 - 3k*(r1+r2)*x + 3k*r1*r2 + m
      // => f(x) = k*x^3 - (3k*(r1+r2)/2)*x^2 + (3k*r1*r2 + m)*x + c0
      // Pour que c2 soit entier, assurons que (r1 + r2) est pair !
      const r2Adj = ((r1 + r2) % 2 === 0) ? r2 : r2 + 1;
      const c3 = Frac.of(k);
      const c2 = Frac.of(-3 * k * (r1 + r2Adj) / 2);
      const c1 = Frac.of(3 * k * r1 * r2Adj + m);
      const c0 = Frac.of(R.int(-3, 3));
      const coeffs = [c0, c1, c2, c3];
      const dCoeffs = Poly.deriv(coeffs);
      const expectedSet = [Frac.of(r1), Frac.of(r2Adj)];

      return {
        id: nextId('problemes', diff),
        category: 'problemes',
        categoryLabel: 'Défis & Problèmes',
        difficulty: diff,
        title: 'Tangentes parallèles à une droite (polynôme de degré 3)',
        statementHTML: `
          <p>Soit ${M.inline('<i>f</i>')} définie sur ${M.inline('ℝ')} par :</p>
          ${M.block(`<i>f</i>(<i>x</i>) = ${M.poly(coeffs)}`)}
          <p>Déterminer les <strong>deux abscisses</strong> où la courbe ${M.inline(M.cf())} admet une tangente parallèle à la droite d'équation ${M.inline(M.lineEq(m, 2))}.</p>
        `,
        inputs: [
          {
            id: 'roots',
            labelHTML: `Les deux abscisses (séparées par un point-virgule ${M.inline(';')}) :`,
            type: 'num_list',
            placeholder: 'Ex: -1 ; 3',
            expected: expectedSet
          }
        ],
        hintHTML: `Calcule ${M.inline('<i>f</i>′(<i>x</i>)')}, puis résous l'équation du second degré ${M.inline(`<i>f</i>′(<i>x</i>) = ${m}`)} (en utilisant le discriminant ${M.inline('Δ = <i>b</i><sup>2</sup> − 4<i>ac</i>')} ou en factorisant par ${M.inline(String(3 * k))}) !`,
        validate(vals) {
          const parsed = AP.parseNumberList(vals.roots);
          let ok = false;
          if (parsed && parsed.length === 2) {
            const [u, v] = parsed;
            ok = (u.eq(expectedSet[0]) && v.eq(expectedSet[1])) || (u.eq(expectedSet[1]) && v.eq(expectedSet[0]));
          }
          const userDisp = parsed
            ? parsed.map(f => M.inline(f.toHTML())).join(' et ')
            : (vals.roots ? `« ${vals.roots} »` : '<em>vide</em>');
          return {
            isCorrect: ok,
            fieldResults: {
              roots: {
                ok,
                userDisplay: userDisp,
                expectedDisplay: `${M.inline(String(r1))} et ${M.inline(String(r2Adj))}`
              }
            },
            diagnosticHTML: !ok && parsed && parsed.length === 1
              ? 'Il y a <strong>deux</strong> solutions distinctes à cette équation du second degré ! Sépare-les par un point-virgule (ex : <code>-1 ; 3</code>).'
              : ''
          };
        },
        explanation: {
          formulaHTML: `On résout ${M.inline(`<i>f</i>′(<i>x</i>) = ${m}`)}, ce qui donne une équation du second degré.`,
          stepsHTML: [
            `On dérive ${M.inline('<i>f</i>')} : ${M.inline(`<i>f</i>′(<i>x</i>) = ${M.poly(dCoeffs)}`)}.`,
            `La tangente est parallèle à ${M.inline(M.lineEq(m, 2))} ssi ${M.inline(`<i>f</i>′(<i>x</i>) = ${m}`)}, soit ${M.inline(`${M.poly([dCoeffs[0].sub(m), dCoeffs[1], dCoeffs[2]])} = 0`)}.`,
            `En divisant par ${M.inline(String(3 * k))}, on obtient ${M.inline(`${M.poly([r1 * r2Adj, -(r1 + r2Adj), 1])} = 0`)}, soit ${M.inline(`${M.xMinusA(r1)}${M.xMinusA(r2Adj)} = 0`)}.`,
            `Les deux abscisses solutions sont donc ${M.inline(`<i>a</i><sub>1</sub> = ${r1}`)} et ${M.inline(`<i>a</i><sub>2</sub> = ${r2Adj}`)}.`
          ],
          tipHTML: `Avant de calculer le discriminant ${M.inline('Δ')}, regarde toujours si tu peux <strong>simplifier l'équation</strong> en divisant par le coefficient de ${M.inline('<i>x</i><sup>2</sup>')} : cela évite bien des erreurs de calcul !`
        }
      };
    } else {
      // Intersection de deux tangentes à une parabole
      const c2 = R.pick([1, -1, 2]);
      const c1 = R.int(-2, 2);
      const c0 = R.int(-2, 2);
      const coeffs = [Frac.of(c0), Frac.of(c1), Frac.of(c2)];
      const dCoeffs = Poly.deriv(coeffs);
      const a1 = Frac.of(R.int(-2, 0));
      const a2 = a1.add(R.pick([2, 4])); // somme paire -> xI entier !
      const fa1 = Poly.evalFrac(coeffs, a1), fpa1 = Poly.evalFrac(dCoeffs, a1), p1 = fa1.sub(fpa1.mul(a1));
      const fa2 = Poly.evalFrac(coeffs, a2), fpa2 = Poly.evalFrac(dCoeffs, a2), p2 = fa2.sub(fpa2.mul(a2));
      // Intersection : (fpa1 - fpa2) * x = p2 - p1 => xI = (a1 + a2)/2 !
      const xI = a1.add(a2).div(2);
      const yI = fpa1.mul(xI).add(p1);
      const win = autoWindow(xI.toNumber(), yI.toNumber(), 1, 5);

      return {
        id: nextId('problemes', diff),
        category: 'problemes',
        categoryLabel: 'Défis & Problèmes',
        difficulty: diff,
        title: 'Point d\'intersection de deux tangentes',
        statementHTML: `
          <p>Soit ${M.inline('<i>f</i>')} définie sur ${M.inline('ℝ')} par ${M.inline(`<i>f</i>(<i>x</i>) = ${M.poly(coeffs)}`)}.</p>
          <p>On note ${M.inline('<i>T</i><sub>1</sub>')} et ${M.inline('<i>T</i><sub>2</sub>')} les tangentes à ${M.inline(M.cf())} aux points d'abscisses respectives ${M.inline(`<i>a</i><sub>1</sub> = ${a1.toHTML()}`)} et ${M.inline(`<i>a</i><sub>2</sub> = ${a2.toHTML()}`)}.</p>
          <p>Déterminer les coordonnées ${M.inline('(<i>x</i><sub>I</sub> ; <i>y</i><sub>I</sub>)')} du <strong>point d'intersection I</strong> des deux tangentes.</p>
        `,
        inputs: [
          { id: 'xI', labelHTML: `Abscisse ${M.inline('<i>x</i><sub>I</sub>')} =`, type: 'frac', placeholder: 'Ex: 1', expected: xI },
          { id: 'yI', labelHTML: `Ordonnée ${M.inline('<i>y</i><sub>I</sub>')} =`, type: 'frac', placeholder: 'Ex: -3', expected: yI }
        ],
        hintHTML: `Détermine l'équation réduite de ${M.inline('<i>T</i><sub>1</sub>')} et celle de ${M.inline('<i>T</i><sub>2</sub>')}, puis résous ${M.inline('<i>m</i><sub>1</sub><i>x</i> + <i>p</i><sub>1</sub> = <i>m</i><sub>2</sub><i>x</i> + <i>p</i><sub>2</sub>')} !`,
        validate(vals) {
          const r1 = checkFracField(vals.xI, xI);
          const r2 = checkFracField(vals.yI, yI);
          return { isCorrect: r1.ok && r2.ok, fieldResults: { xI: r1, yI: r2 }, diagnosticHTML: '' };
        },
        explanation: {
          formulaHTML: `Le point d'intersection vérifie simultanément les équations de ${M.inline('<i>T</i><sub>1</sub>')} et ${M.inline('<i>T</i><sub>2</sub>')}.`,
          stepsHTML: [
            `On dérive : ${M.inline(`<i>f</i>′(<i>x</i>) = ${M.poly(dCoeffs)}`)}.`,
            `En ${M.inline(`<i>a</i><sub>1</sub> = ${a1.toHTML()}`)} : ${M.inline(`<i>f</i>(${a1.toHTML()}) = ${fa1.toHTML()}`)} et ${M.inline(`<i>f</i>′(${a1.toHTML()}) = ${fpa1.toHTML()}`)}, donc ${M.inline(`<i>T</i><sub>1</sub> : ${M.lineEq(fpa1, p1)}`)}.`,
            `En ${M.inline(`<i>a</i><sub>2</sub> = ${a2.toHTML()}`)} : ${M.inline(`<i>f</i>(${a2.toHTML()}) = ${fa2.toHTML()}`)} et ${M.inline(`<i>f</i>′(${a2.toHTML()}) = ${fpa2.toHTML()}`)}, donc ${M.inline(`<i>T</i><sub>2</sub> : ${M.lineEq(fpa2, p2)}`)}.`,
            `Intersection : ${M.inline(`${M.poly([p1, fpa1])} = ${M.poly([p2, fpa2])} ⇔ <i>x</i><sub>I</sub> = ${xI.toHTML()}`)}, puis ${M.inline(`<i>y</i><sub>I</sub> = ${yI.toHTML()}`)}. Ainsi ${M.inline(M.point('I', xI, yI))}.`
          ],
          tipHTML: `Jolie propriété des paraboles : l'abscisse du point d'intersection de deux tangentes vaut <strong>toujours la moyenne</strong> ${M.inline(M.frac('<i>a</i><sub>1</sub> + <i>a</i><sub>2</sub>', 2))} des deux abscisses de tangence !`,
          graphConfig: {
            ...win,
            fn: (x) => Poly.evalNum(coeffs, x),
            tangents: [
              { a: a1.toNumber(), fa: fa1.toNumber(), slope: fpa1.toNumber(), label: 'A₁', color: '#e11d48' },
              { a: a2.toNumber(), fa: fa2.toNumber(), slope: fpa2.toNumber(), label: 'A₂', color: '#0d9488' }
            ],
            points: [{ x: xI.toNumber(), y: yI.toNumber(), label: 'I', color: '#7c3aed', r: 5.5 }]
          }
        }
      };
    }
  }

  const GENERATORS = {
    taux: genTaux,
    nombre_derive: genNombreDerive,
    lecture_graphique: genLectureGraphique,
    equation_tangente: genEquationTangente,
    tracer_tangente: genTracerTangente,
    problemes: genProblemes
  };

  function generate(category, difficulty) {
    const cat = category === 'all' ? R.pick(CATEGORIES).id : category;
    const diff = difficulty === 'mixte' ? R.pick(['facile', 'moyen', 'difficile']) : difficulty;
    const fn = GENERATORS[cat] || genEquationTangente;
    return fn(diff);
  }

  ns.CATEGORIES = CATEGORIES;
  ns.DIFF_LABELS = DIFF_LABELS;
  ns.generateExercise = generate;
})(window.DerivApp);
