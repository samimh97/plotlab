/* PlotLab — Origin-style column formula evaluator (owner: Antigravity) */
(function () {
  'use strict';

  const FUNCTIONS = {
    sin:   { min: 1, max: 1, fn: Math.sin },
    cos:   { min: 1, max: 1, fn: Math.cos },
    tan:   { min: 1, max: 1, fn: Math.tan },
    asin:  { min: 1, max: 1, fn: Math.asin },
    acos:  { min: 1, max: 1, fn: Math.acos },
    atan:  { min: 1, max: 1, fn: Math.atan },
    sqrt:  { min: 1, max: 1, fn: Math.sqrt },
    abs:   { min: 1, max: 1, fn: Math.abs },
    exp:   { min: 1, max: 1, fn: Math.exp },
    ln:    { min: 1, max: 1, fn: Math.log },
    log:   { min: 1, max: 1, fn: Math.log10 },
    floor: { min: 1, max: 1, fn: Math.floor },
    ceil:  { min: 1, max: 1, fn: Math.ceil },
    round: { min: 1, max: 1, fn: Math.round },
    min:   { min: 2, max: Infinity, fn: Math.min },
    max:   { min: 2, max: Infinity, fn: Math.max },
    pow:   { min: 2, max: 2, fn: Math.pow }
  };

  const CONSTANTS = {
    pi: Math.PI,
    e: Math.E
  };

  function tokenize(expr) {
    const tokens = [];
    const n = expr.length;
    let i = 0;

    while (i < n) {
      const ch = expr[i];

      if (ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r') {
        i++;
        continue;
      }

      // Number literal (including scientific notation like 1.5e-3, .5, 2e5)
      if ((ch >= '0' && ch <= '9') || (ch === '.' && i + 1 < n && expr[i + 1] >= '0' && expr[i + 1] <= '9')) {
        const start = i;
        while (i < n && expr[i] >= '0' && expr[i] <= '9') i++;
        if (i < n && expr[i] === '.') {
          i++;
          while (i < n && expr[i] >= '0' && expr[i] <= '9') i++;
        }
        if (i < n && (expr[i] === 'e' || expr[i] === 'E')) {
          let j = i + 1;
          if (j < n && (expr[j] === '+' || expr[j] === '-')) j++;
          if (j < n && expr[j] >= '0' && expr[j] <= '9') {
            i = j;
            while (i < n && expr[i] >= '0' && expr[i] <= '9') i++;
          }
        }
        const raw = expr.slice(start, i);
        const val = Number(raw);
        if (!Number.isFinite(val)) {
          throw new Error(`Invalid number "${raw}"`);
        }
        tokens.push({ type: 'num', value: val, text: raw, pos: start });
        continue;
      }

      // Identifier
      if ((ch >= 'A' && ch <= 'Z') || (ch >= 'a' && ch <= 'z') || ch === '_') {
        const start = i;
        i++;
        while (i < n) {
          const c = expr[i];
          if ((c >= 'A' && c <= 'Z') || (c >= 'a' && c <= 'z') || (c >= '0' && c <= '9') || c === '_') {
            i++;
          } else {
            break;
          }
        }
        const name = expr.slice(start, i);
        tokens.push({ type: 'id', value: name, text: name, pos: start });
        continue;
      }

      // Operators and delimiters
      if ('+-*/^(),'.indexOf(ch) !== -1) {
        tokens.push({ type: ch, value: ch, text: ch, pos: i });
        i++;
        continue;
      }

      throw new Error(`Unexpected character "${ch}" at position ${i + 1}`);
    }

    tokens.push({ type: 'eof', value: '', text: 'end of expression', pos: n });
    return tokens;
  }

  function parse(tokens, columns) {
    let pos = 0;
    const peek = () => tokens[pos];
    const next = () => tokens[pos++];
    const hasColumn = (name) => Object.prototype.hasOwnProperty.call(columns, name);

    function expect(type, msg) {
      const tok = peek();
      if (tok.type !== type) {
        throw new Error(msg || `Expected "${type}", got "${tok.text}"`);
      }
      return next();
    }

    function parseExpression() {
      return parseAddSub();
    }

    function parseAddSub() {
      let left = parseMulDiv();
      while (peek().type === '+' || peek().type === '-') {
        const op = next().type;
        const right = parseMulDiv();
        left = { type: 'bin', op, left, right };
      }
      return left;
    }

    function parseMulDiv() {
      let left = parseUnary();
      while (peek().type === '*' || peek().type === '/') {
        const op = next().type;
        const right = parseUnary();
        left = { type: 'bin', op, left, right };
      }
      return left;
    }

    function parseUnary() {
      if (peek().type === '+') {
        next();
        return parseUnary();
      }
      if (peek().type === '-') {
        next();
        return { type: 'neg', arg: parseUnary() };
      }
      return parsePower();
    }

    function parsePower() {
      const left = parsePrimary();
      if (peek().type === '^') {
        next();
        // Right-associative; unary minus binds looser than ^ (-A^2 == -(A^2)),
        // while still allowing 2^-2 via parseUnary().
        const right = parseUnary();
        return { type: 'bin', op: '^', left, right };
      }
      return left;
    }

    function parsePrimary() {
      const tok = peek();

      if (tok.type === 'num') {
        next();
        return { type: 'num', value: tok.value };
      }

      if (tok.type === '(') {
        next();
        const node = parseExpression();
        expect(')', 'Missing closing parenthesis ")"');
        return node;
      }

      if (tok.type === 'id') {
        next();
        const name = tok.value;

        // Function call or col(...)
        if (peek().type === '(') {
          next(); // consume '('

          if (name === 'col') {
            const argTok = peek();
            if (argTok.type !== 'id' || !/^[A-Z]+$/.test(argTok.value)) {
              throw new Error('col(...) requires an uppercase column name, e.g. col(A)');
            }
            next();
            expect(')', 'Expected ")" after column name in col(...)');
            if (!hasColumn(argTok.value)) {
              throw new Error(`Unknown column "${argTok.value}"`);
            }
            return { type: 'col', name: argTok.value };
          }

          const spec = Object.prototype.hasOwnProperty.call(FUNCTIONS, name) ? FUNCTIONS[name] : null;
          if (!spec) {
            throw new Error(`Unknown function "${name}"`);
          }

          const args = [];
          if (peek().type !== ')') {
            args.push(parseExpression());
            while (peek().type === ',') {
              next();
              args.push(parseExpression());
            }
          }
          expect(')', `Expected ")" after arguments to ${name}(...)`);

          if (args.length < spec.min || args.length > spec.max) {
            const expected = spec.min === spec.max
              ? `${spec.min}`
              : `${spec.min} or more`;
            throw new Error(`Function "${name}" expects ${expected} argument(s), got ${args.length}`);
          }

          return { type: 'call', fn: spec.fn, args };
        }

        // Row index
        if (name === 'i') {
          return { type: 'index' };
        }

        // Named constants
        if (Object.prototype.hasOwnProperty.call(CONSTANTS, name)) {
          return { type: 'num', value: CONSTANTS[name] };
        }

        // Bare column reference (uppercase letters)
        if (/^[A-Z]+$/.test(name)) {
          if (!hasColumn(name)) {
            throw new Error(`Unknown column "${name}"`);
          }
          return { type: 'col', name };
        }

        throw new Error(`Unknown identifier "${name}"`);
      }

      if (tok.type === 'eof') {
        throw new Error('Unexpected end of formula');
      }
      throw new Error(`Unexpected token "${tok.text}"`);
    }

    const ast = parseExpression();
    if (peek().type !== 'eof') {
      throw new Error(`Unexpected token "${peek().text}"`);
    }
    return ast;
  }

  function evalNode(node, rowIdx, columns) {
    switch (node.type) {
      case 'num':
        return node.value;
      case 'index':
        return rowIdx + 1;
      case 'col': {
        const arr = columns[node.name];
        if (!arr || rowIdx >= arr.length) return NaN;
        const v = arr[rowIdx];
        return (typeof v === 'number' && Number.isFinite(v)) ? v : NaN;
      }
      case 'neg':
        return -evalNode(node.arg, rowIdx, columns);
      case 'bin': {
        const a = evalNode(node.left, rowIdx, columns);
        const b = evalNode(node.right, rowIdx, columns);
        switch (node.op) {
          case '+': return a + b;
          case '-': return a - b;
          case '*': return a * b;
          case '/': return a / b;
          case '^': return Math.pow(a, b);
        }
        return NaN;
      }
      case 'call': {
        const args = node.args;
        if (args.length === 1) {
          return node.fn(evalNode(args[0], rowIdx, columns));
        }
        if (args.length === 2) {
          return node.fn(
            evalNode(args[0], rowIdx, columns),
            evalNode(args[1], rowIdx, columns)
          );
        }
        const vals = new Array(args.length);
        for (let k = 0; k < args.length; k++) {
          vals[k] = evalNode(args[k], rowIdx, columns);
        }
        return node.fn.apply(null, vals);
      }
      default:
        return NaN;
    }
  }

  function evaluate(expr, ctx) {
    if (typeof expr !== 'string' || !expr.trim()) {
      throw new Error('Formula cannot be empty');
    }
    if (!ctx || typeof ctx !== 'object') {
      throw new Error('Formula context is required');
    }
    const columns = ctx.columns && typeof ctx.columns === 'object' ? ctx.columns : {};
    const rowCount = Number.isInteger(ctx.rowCount) && ctx.rowCount >= 0 ? ctx.rowCount : 0;

    const tokens = tokenize(expr);
    const ast = parse(tokens, columns);

    const out = new Array(rowCount);
    for (let r = 0; r < rowCount; r++) {
      const v = evalNode(ast, r, columns);
      out[r] = Number.isFinite(v) ? v : NaN;
    }
    return out;
  }

  window.PlotFormula = { evaluate };
})();
