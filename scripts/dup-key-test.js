// SA.1: không có tên lệnh/khoá trùng trong cùng một object ở main/ (dò theo thụt lề).
const fs = require('fs'), path = require('path');
const dir = path.join(__dirname, '..', 'main'), bad = [];
for (const f of fs.readdirSync(dir).filter(n => n.endsWith('.js'))) {
  const stack = [];
  fs.readFileSync(path.join(dir, f), 'utf8').split(/\r?\n/).forEach((line, i) => {
    if (!line.trim()) return;
    const ind = line.length - line.trimStart().length;
    while (stack.length && stack[stack.length - 1].ind > ind) stack.pop();
    let top = stack[stack.length - 1];
    if (!top || top.ind < ind) stack.push(top = { ind, keys: new Map() });
    const m = /^([A-Za-z_$][\w$]*)\s*:(?!:)/.exec(line.trim());
    if (!m || /^(default|case)$/.test(m[1])) return;
    if (top.keys.has(m[1])) bad.push(`main/${f}:${i + 1} «${m[1]}» trùng dòng ${top.keys.get(m[1])}`);
    top.keys.set(m[1], i + 1);
  });
}
if (bad.length) { console.error(bad.join('\n')); process.exit(1); }
console.log('dup-key: đạt');
