// Compile trusted project templates into JS functions at build time.
// The browser never parses template syntax or evaluates generated code.
export function compileTemplate(source, name = 'template') {
  const tokens = source.split(/({{{\w+}}}|{{(?:#(?:each|if) \w+|\/(?:each|if)|\w+)}})/g);
  let position = 0;
  function block(closing) {
    const expressions = [];
    while (position < tokens.length) {
      const token = tokens[position++];
      if (token === '{{/' + closing + '}}') return expressions.join(' + ') || '""';
      if (/^{{\//.test(token)) throw new Error(`Неверный закрывающий блок в ${name}`);
      const start = token.match(/^{{#(each|if) (\w+)}}$/);
      if (start) {
        const [, type, key] = start;
        const body = block(type);
        if (type === 'each') expressions.push(`((vOuter) => (vOuter[${JSON.stringify(key)}] ?? []).map(item => { const v = { ...vOuter, ...item }; return ${body}; }).join(''))(v)`);
        else expressions.push(`(v[${JSON.stringify(key)}] ? (${body}) : '')`);
      } else {
        const field = token.match(/^{{{(\w+)}}}$|^{{(\w+)}}$/);
        expressions.push(field
          ? field[1] ? `String(v[${JSON.stringify(field[1])}] ?? '')` : `escape(v[${JSON.stringify(field[2])}])`
          : JSON.stringify(token));
      }
    }
    if (closing) throw new Error(`Незакрытый блок ${closing} в ${name}`);
    return expressions.join(' + ') || '""';
  }
  return `(v = {}) => ${block()}`;
}
