// Analisi: dove tailwind-merge cambierebbe il risultato di cn() rispetto a una semplice unione.
// (a) dentro una stessa chiamata cn(...) ; (b) classi passate da fuori (className="...") a un
// componente che le unisce alle proprie con cn(..., className).
const fs = require('fs'), path = require('path');
const { parse } = require('@babel/parser');
const traverse = require('@babel/traverse').default;
const { extendTailwindMerge } = require('tailwind-merge');
const twMerge = extendTailwindMerge(require('./config.js'));

const R = process.argv[2];
const radici = ['packages/ui/src', 'packages/auth/src', 'apps/pro-frontend/src', 'apps/app-frontend/src'].map(d => path.join(R, d));
const file = [];
const giro = d => { for (const v of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, v.name); if (v.isDirectory()) { if (v.name !== 'node_modules') giro(p); } else if (/\.(tsx|ts)$/.test(v.name)) file.push(p); } };
radici.forEach(giro);

/** Possibili stringhe di un'espressione (alternative), o null se non si sa */
let scopeCorrente = null;
function valoreDi(nome) {
  const b = scopeCorrente && scopeCorrente.getBinding(nome);
  const init = b && b.path.node.init;
  return init || null;
}
function alternative(n, prof = 0) {
  if (!n) return [''];
  if (prof > 4) return null;
  switch (n.type) {
    case 'MemberExpression': {
      // mappa locale: sizeClasses[size] -> tutti i valori stringa dell'oggetto
      const o = n.object.type === 'Identifier' ? valoreDi(n.object.name) : null;
      if (o && o.type === 'ObjectExpression') {
        const v = []; for (const pr of o.properties) { if (pr.value) { const a = alternative(pr.value, prof + 1); if (a) v.push(...a); else if (pr.value.type === 'ObjectExpression') { for (const q of pr.value.properties) { const b = alternative(q.value, prof + 1); if (b) v.push(...b); } } } }
        return v.length ? v : null;
      }
      if (o && o.type === 'TSAsExpression' && o.expression.type === 'ObjectExpression') { const v = []; for (const pr of o.expression.properties) { const a = alternative(pr.value, prof + 1); if (a) v.push(...a); } return v.length ? v : null; }
      return null;
    }
    case 'CallExpression': return (n.callee.type === 'Identifier' && n.callee.name === 'cn') ? [n.arguments.map(a => (alternative(a, prof + 1) || [''])[0]).join(' ')] : null;
    case 'TSAsExpression': return alternative(n.expression, prof + 1);
    case 'StringLiteral': return [n.value];
    case 'TemplateLiteral': return [n.quasis.map(q => q.value.cooked).join(' ')];
    case 'ConditionalExpression': { const a = alternative(n.consequent), b = alternative(n.alternate); return [...(a || ['']), ...(b || [''])]; }
    case 'LogicalExpression': { const b = alternative(n.right); return b ? ['', ...b] : ['']; }
    case 'BooleanLiteral': case 'NullLiteral': case 'NumericLiteral': return [''];
    case 'Identifier': { if (n.name === 'undefined') return ['']; const v = valoreDi(n.name); return v && v.type !== 'Identifier' ? alternative(v, prof + 1) : null; }
    default: return null;
  }
}
const classi = s => s.split(/\s+/).filter(Boolean);
function combinazioni(liste, max = 256) {
  let out = [[]];
  for (const l of liste) { const n = []; for (const o of out) for (const v of l) { n.push([...o, v]); if (n.length > max) break; } out = n; }
  return out;
}
/** Classi tolte da twMerge rispetto all'unione */
const tolte = s => { const prima = classi(s), dopo = new Set(classi(twMerge(s))); return prima.filter(c => !dopo.has(c)); };

const casiA = new Map(); // chiave -> descrizione
const componenti = new Map(); // nome -> { file, classi:Set }
const usi = []; // { file, riga, nome, classi }

for (const f of file) {
  const src = fs.readFileSync(f, 'utf8');
  let ast; try { ast = parse(src, { sourceType: 'module', plugins: ['typescript', 'jsx'] }); } catch { continue; }
  const rel = path.relative(R, f);
  traverse(ast, {
    CallExpression(p) {
      const c = p.node.callee;
      if (!(c.type === 'Identifier' && c.name === 'cn')) return;
      scopeCorrente = p.scope;
      const args = p.node.arguments;
      const liste = args.map(a => alternative(a) ?? ['']);
      for (const combo of combinazioni(liste)) {
        const s = combo.join(' ');
        const t = tolte(s);
        if (t.length) {
          const k = `${rel}:${p.node.loc.start.line}|${t.join(',')}`;
          if (!casiA.has(k)) casiA.set(k, { dove: `${rel}:${p.node.loc.start.line}`, tolte: t, risultato: twMerge(s), unione: s.replace(/\s+/g, ' ').trim() });
        }
      }
      // componente che riceve className da fuori: classi proprie = unione di tutte le alternative
      if (args.some(a => a.type === 'Identifier' && a.name === 'className')) {
        const fn = p.getFunctionParent();
        let nome = null, q = p;
        while (q) { if (q.node.type === 'VariableDeclarator' && q.node.id.name && /^[A-Z]/.test(q.node.id.name)) { nome = q.node.id.name; break; } if (q.node.type === 'FunctionDeclaration' && q.node.id && /^[A-Z]/.test(q.node.id.name)) { nome = q.node.id.name; break; } q = q.parentPath; }
        if (nome) {
          const e = componenti.get(nome) ?? { file: rel, classi: new Set(), ambiguo: false };
          if (e.file !== rel) e.ambiguo = true;
          liste.flat().forEach(s => classi(s).forEach(x => e.classi.add(x)));
          componenti.set(nome, e);
        }
      }
    },
    JSXOpeningElement(p) {
      const n = p.node.name; if (n.type !== 'JSXIdentifier' || !/^[A-Z]/.test(n.name)) return;
      const a = p.node.attributes.find(x => x.type === 'JSXAttribute' && x.name.name === 'className');
      if (!a || !a.value) return;
      scopeCorrente = p.scope;
      let alt = null;
      if (a.value.type === 'StringLiteral') alt = [a.value.value];
      else if (a.value.type === 'JSXExpressionContainer') alt = alternative(a.value.expression);
      if (!alt) return;
      usi.push({ dove: `${rel}:${p.node.loc.start.line}`, nome: n.name, alt });
    },
  });
}

const casiB = [];
for (const u of usi) {
  const c = componenti.get(u.nome); if (!c) continue;
  for (const s of u.alt) {
    const proprie = [...c.classi];
    const t = tolte([...proprie, ...classi(s)].join(' ')).filter(x => proprie.includes(x) && !classi(s).includes(x));
    if (t.length) casiB.push({ dove: u.dove, componente: `${u.nome} (${c.file}${c.ambiguo ? ', nome ambiguo' : ''})`, passate: s, tolte: t });
  }
}
console.log(JSON.stringify({ file: file.length, componentiConClassName: componenti.size, usiConClassName: usi.length, casiA: [...casiA.values()], casiB }, null, 1));
