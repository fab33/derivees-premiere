/**
 * Moteur mathématique exact (arithmétique rationnelle, polynômes, rendu HTML, analyse de réponses).
 * Fonctionne 100% hors-ligne, sans erreurs d'arrondi virgule flottante.
 */
window.DerivApp = window.DerivApp || {};

(function (ns) {
  'use strict';

  function gcd(a, b) {
    a = Math.abs(Math.trunc(a));
    b = Math.abs(Math.trunc(b));
    while (b !== 0) {
      const t = b;
      b = a % b;
      a = t;
    }
    return a || 1;
  }

  /**
   * Nombre rationnel exact n / d (d > 0, réduit).
   */
  class Frac {
    constructor(n, d = 1) {
      if (n instanceof Frac) {
        this.n = n.n;
        this.d = n.d;
        return;
      }
      if (d === 0) throw new Error('Division par zéro dans Frac');
      // Gestion d'un nombre décimal passé directement (ex: 0.2 -> 1/5)
      if (!Number.isInteger(n) || !Number.isInteger(d)) {
        const s = String(n);
        if (s.includes('.')) {
          const dec = s.split('.')[1].length;
          const mult = Math.pow(10, dec);
          n = Math.round(n * mult);
          d = Math.round(d * mult);
        } else {
          n = Math.round(n);
          d = Math.round(d);
        }
      }
      if (d < 0) {
        n = -n;
        d = -d;
      }
      const g = gcd(n, d);
      this.n = n / g;
      this.d = d / g;
      if (this.n === 0) this.d = 1;
    }

    static of(x, d = 1) {
      if (x instanceof Frac) return x;
      return new Frac(x, d);
    }

    add(other) {
      const o = Frac.of(other);
      return new Frac(this.n * o.d + o.n * this.d, this.d * o.d);
    }

    sub(other) {
      const o = Frac.of(other);
      return new Frac(this.n * o.d - o.n * this.d, this.d * o.d);
    }

    mul(other) {
      const o = Frac.of(other);
      return new Frac(this.n * o.n, this.d * o.d);
    }

    div(other) {
      const o = Frac.of(other);
      if (o.n === 0) throw new Error('Division par zéro');
      return new Frac(this.n * o.d, this.d * o.n);
    }

    neg() {
      return new Frac(-this.n, this.d);
    }

    abs() {
      return new Frac(Math.abs(this.n), this.d);
    }

    pow(k) {
      if (k === 0) return new Frac(1, 1);
      if (k < 0) return new Frac(Math.pow(this.d, -k), Math.pow(this.n, -k));
      return new Frac(Math.pow(this.n, k), Math.pow(this.d, k));
    }

    eq(other) {
      const o = Frac.of(other);
      return this.n === o.n && this.d === o.d;
    }

    isZero() {
      return this.n === 0;
    }

    isInt() {
      return this.d === 1;
    }

    isNeg() {
      return this.n < 0;
    }

    isPos() {
      return this.n > 0;
    }

    /** Retourne vrai si la fraction a une écriture décimale exacte courte (d divise 100) */
    isCleanDecimal() {
      if (this.d === 1) return true;
      let d = this.d;
      while (d % 2 === 0) d /= 2;
      while (d % 5 === 0) d /= 5;
      if (d !== 1) return false;
      // Limite à 2 décimales max pour que l'écriture reste lisible
      return (100 % this.d) === 0;
    }

    toNumber() {
      return this.n / this.d;
    }

    /** Écriture texte simple (ex: "-3/2", "0,4" si preferDecimal, "5") */
    toPlain(preferDecimal = false) {
      if (this.d === 1) return String(this.n);
      if (preferDecimal && this.isCleanDecimal()) {
        return String(this.n / this.d).replace('.', ',');
      }
      return `${this.n}/${this.d}`;
    }

    /** Écriture HTML mathématique élégante */
    toHTML(opts = {}) {
      const { preferDecimal = false, parensIfNeg = false, showPlus = false } = opts;
      let sign = '';
      if (this.n < 0) sign = '−';
      else if (showPlus && this.n > 0) sign = '+';

      const absF = this.abs();
      let core;
      if (absF.d === 1) {
        core = String(absF.n);
      } else if (preferDecimal && absF.isCleanDecimal()) {
        core = String(absF.n / absF.d).replace('.', ',');
      } else {
        core = MathFmt.frac(String(absF.n), String(absF.d));
      }

      const content = sign + core;
      if (parensIfNeg && this.n < 0) {
        return `<span class="m-paren">(</span>${content}<span class="m-paren">)</span>`;
      }
      return content;
    }
  }

  /**
   * Utilitaires de mise en forme mathématique HTML/CSS (100% hors-ligne).
   */
  const MathFmt = {
    inline(html) {
      return `<span class="math">${html}</span>`;
    },

    block(html) {
      return `<div class="math-block"><span class="math">${html}</span></div>`;
    },

    frac(num, den) {
      return `<span class="m-frac"><span class="m-num">${num}</span><span class="m-den">${den}</span></span>`;
    },

    lim(varName, target) {
      return `<span class="m-lim"><span class="m-lim-word">lim</span><span class="m-lim-sub"><i>${varName}</i> → ${target}</span></span>`;
    },

    sqrt(inner) {
      return `<span class="m-sqrt">√<span class="m-sqrt-bar">${inner}</span></span>`;
    },

    pow(base, exp) {
      return `${base}<sup>${exp}</sup>`;
    },

    v(name) {
      return `<i>${name}</i>`;
    },

    cf(name = 'f') {
      return `<span class="m-cal">C</span><sub><i>${name}</i></sub>`;
    },

    /** Formate un polynôme donné par ses coefficients [c0, c1, c2, c3] en c3*x^3 + ... + c0 */
    poly(coeffs, varName = 'x', preferDecimal = false) {
      const parts = [];
      for (let deg = coeffs.length - 1; deg >= 0; deg--) {
        const c = Frac.of(coeffs[deg]);
        if (c.isZero()) continue;
        const isFirst = parts.length === 0;
        const absC = c.abs();
        let signStr = '';
        if (c.isNeg()) {
          signStr = isFirst ? '−' : ' − ';
        } else if (!isFirst) {
          signStr = ' + ';
        }

        let termStr = '';
        if (deg === 0) {
          termStr = absC.toHTML({ preferDecimal });
        } else {
          const varPart = deg === 1 ? `<i>${varName}</i>` : `<i>${varName}</i><sup>${deg}</sup>`;
          if (absC.eq(1)) {
            termStr = varPart;
          } else {
            const coefHtml = absC.toHTML({ preferDecimal });
            termStr = absC.isInt() || (preferDecimal && absC.isCleanDecimal())
              ? `${coefHtml}${varPart}`
              : `${coefHtml}&#8239;${varPart}`;
          }
        }
        parts.push(signStr + termStr);
      }
      return parts.length ? parts.join('') : '0';
    },

    /** Formate y = mx + p */
    lineEq(m, p, preferDecimal = false) {
      return `<i>y</i> = ${MathFmt.poly([p, m], 'x', preferDecimal)}`;
    },

    /** Formate (x - a) proprement, ex: (x - 2), (x + 3), x */
    xMinusA(a, preferDecimal = false) {
      const fa = Frac.of(a);
      if (fa.isZero()) return '<i>x</i>';
      if (fa.isPos()) return `(<i>x</i> − ${fa.toHTML({ preferDecimal })})`;
      return `(<i>x</i> + ${fa.abs().toHTML({ preferDecimal })})`;
    },

    /** Formate un point A(a ; b) */
    point(label, x, y, preferDecimal = false) {
      const fx = Frac.of(x).toHTML({ preferDecimal });
      const fy = Frac.of(y).toHTML({ preferDecimal });
      return `${label}(${fx} ; ${fy})`;
    },

    /** Formate un nombre avec possibilité d'afficher les deux écritures (fraction + décimale) si utile */
    numWithAlt(f, preferDecimal = false) {
      const fr = Frac.of(f);
      const main = fr.toHTML({ preferDecimal });
      if (!fr.isInt() && fr.isCleanDecimal()) {
        const alt = fr.toHTML({ preferDecimal: !preferDecimal });
        return `${main} <span class="m-alt">(soit ${alt})</span>`;
      }
      return main;
    }
  };

  /**
   * Évaluation exacte et flottante de polynômes [c0, c1, c2, ...].
   */
  const Poly = {
    evalFrac(coeffs, x) {
      const fx = Frac.of(x);
      let acc = new Frac(0);
      for (let i = coeffs.length - 1; i >= 0; i--) {
        acc = acc.mul(fx).add(Frac.of(coeffs[i]));
      }
      return acc;
    },

    evalNum(coeffs, x) {
      let acc = 0;
      for (let i = coeffs.length - 1; i >= 0; i--) {
        acc = acc * x + Frac.of(coeffs[i]).toNumber();
      }
      return acc;
    },

    deriv(coeffs) {
      if (coeffs.length <= 1) return [new Frac(0)];
      const res = [];
      for (let i = 1; i < coeffs.length; i++) {
        res.push(Frac.of(coeffs[i]).mul(i));
      }
      return res;
    }
  };

  /**
   * Analyseur intelligent des réponses saisies par l'élève.
   */
  const AnswerParser = {
    normalize(raw) {
      if (typeof raw !== 'string') return '';
      return raw
        .trim()
        .replace(/−|–|—/g, '-')
        .replace(/,/g, '.')
        .replace(/\s+/g, '')
        .replace(/×|\*/g, '*')
        .toLowerCase();
    },

    /**
     * Analyse un nombre rationnel (entier, décimal ou fraction "a/b", "-a/b", "(a)/(b)").
     * Retourne une instance de Frac ou null si invalide.
     */
    parseFrac(raw) {
      let s = this.normalize(raw);
      if (!s) return null;
      // Enlève parenthèses extérieures redondantes
      while (s.startsWith('(') && s.endsWith(')')) {
        const inner = s.slice(1, -1);
        if (this._balancedParens(inner)) s = inner;
        else break;
      }
      // Fraction a/b
      if (s.includes('/')) {
        const parts = s.split('/');
        if (parts.length !== 2) return null;
        const a = this.parseFrac(parts[0]);
        const b = this.parseFrac(parts[1]);
        if (!a || !b || b.isZero()) return null;
        return a.div(b);
      }
      // Nombre décimal ou entier
      if (!/^[+-]?(\d+(\.\d+)?|\.\d+)$/.test(s)) return null;
      const sign = s.startsWith('-') ? -1 : 1;
      const clean = s.replace(/^[+-]/, '');
      if (clean.includes('.')) {
        const [intPart, decPart] = clean.split('.');
        const den = Math.pow(10, decPart.length);
        const num = parseInt((intPart || '0') + decPart, 10) * sign;
        return new Frac(num, den);
      }
      return new Frac(parseInt(clean, 10) * sign, 1);
    },

    _balancedParens(s) {
      let depth = 0;
      for (const ch of s) {
        if (ch === '(') depth++;
        else if (ch === ')') depth--;
        if (depth < 0) return false;
      }
      return depth === 0;
    },

    /**
     * Analyse une expression linéaire en `varName` (ex: "y = 2x - 3", "-3 + 0,5x", "y = (2/3)x - 1/2", "4", "2h + 6").
     * Retourne { m: Frac, p: Frac } représentant m * varName + p, ou null si invalide.
     */
    parseLinear(raw, varName = 'x', allowOptionalY = true) {
      let s = this.normalize(raw);
      if (!s) return null;
      if (allowOptionalY && varName === 'x') {
        if (s.startsWith('y=')) s = s.slice(2);
        else if (s.startsWith('t:') && s.includes('y=')) {
          s = s.slice(s.indexOf('y=') + 2);
        }
      }
      if (!s || s.includes('=')) return null;

      // Normalise les signes consécutifs (+-, -+, --, ++) hors parenthèses ou simples
      s = s.replace(/\+-|-\+/g, '-').replace(/--|\+\+/g, '+');
      // Découpe en termes signés au niveau parenthèse 0
      const terms = [];
      let cur = '';
      let depth = 0;
      for (let i = 0; i < s.length; i++) {
        const ch = s[i];
        if (ch === '(') depth++;
        else if (ch === ')') depth--;
        if (depth === 0 && (ch === '+' || ch === '-') && i > 0) {
          const prev = s[i - 1];
          if (prev !== '/' && prev !== '*' && prev !== '(') {
            terms.push(cur);
            cur = ch;
            continue;
          }
        }
        cur += ch;
      }
      if (cur) terms.push(cur);
      if (depth !== 0 || terms.length === 0) return null;

      let m = new Frac(0);
      let p = new Frac(0);
      const v = varName.toLowerCase();

      for (const rawTerm of terms) {
        let t = rawTerm;
        if (!t) return null;
        if (t.includes(v)) {
          // Vérifier qu'il n'y a pas v^2 ou plusieurs v
          const idx = t.indexOf(v);
          if (t.indexOf(v, idx + 1) !== -1) return null;
          let before = t.slice(0, idx);
          let after = t.slice(idx + 1);
          // Cas "x/2" ou "-x/3" ou "2x/3"
          let denom = new Frac(1);
          if (after) {
            if (after.startsWith('/')) {
              const d = this.parseFrac(after.slice(1));
              if (!d || d.isZero()) return null;
              denom = d;
            } else {
              return null; // ex: x^2 ou x2 invalide pour linéaire
            }
          }
          if (before.endsWith('*')) before = before.slice(0, -1);
          let coef;
          if (before === '' || before === '+') coef = new Frac(1);
          else if (before === '-') coef = new Frac(-1);
          else {
            coef = this.parseFrac(before);
            if (!coef) return null;
          }
          m = m.add(coef.div(denom));
        } else {
          const val = this.parseFrac(t);
          if (!val) return null;
          p = p.add(val);
        }
      }
      return { m, p };
    },

    /**
     * Analyse une liste de nombres (ex: "-2 ; 3" ou "3 et -2" ou "-2, 3")
     * Attention : la virgule décimale "0,5" vs séparateur "2, 3" -> privilégier ";" ou "et" ou espace si décimal.
     */
    parseNumberList(raw) {
      if (typeof raw !== 'string') return null;
      const cleaned = raw.trim().replace(/−|–|—/g, '-');
      if (!cleaned) return null;
      let parts;
      if (cleaned.includes(';') || /\bet\b/i.test(cleaned)) {
        parts = cleaned.split(/;|\bet\b/i);
      } else if (/\s+/.test(cleaned) && !cleaned.includes('/')) {
        parts = cleaned.split(/\s+/);
      } else {
        parts = [cleaned];
      }
      const res = [];
      for (const p of parts) {
        const trimmed = p.trim();
        if (!trimmed) continue;
        const f = this.parseFrac(trimmed);
        if (!f) return null;
        res.push(f);
      }
      return res.length ? res : null;
    }
  };

  /** Utilitaires aléatoires */
  const Rand = {
    int(min, max) {
      return Math.floor(Math.random() * (max - min + 1)) + min;
    },
    pick(arr) {
      return arr[Math.floor(Math.random() * arr.length)];
    },
    nonZeroInt(min, max) {
      let x = 0;
      while (x === 0) x = this.int(min, max);
      return x;
    },
    shuffle(arr) {
      const a = arr.slice();
      for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
      }
      return a;
    }
  };

  ns.Frac = Frac;
  ns.Poly = Poly;
  ns.MathFmt = MathFmt;
  ns.AnswerParser = AnswerParser;
  ns.Rand = Rand;
})(window.DerivApp);
