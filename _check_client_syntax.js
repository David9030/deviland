const fs = require('fs');
const vm = require('vm');
const html = fs.readFileSync('index.html', 'utf8');
const re = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
let m, i = 0, errores = 0;
while ((m = re.exec(html)) !== null) {
    const attrs = m[1] || '';
    if (/\bsrc\s*=/.test(attrs)) continue;
    i++;
    const code = m[2];
    if (!code.trim()) continue;
    try {
        new vm.Script(code, { filename: `inline_script_${i}.js` });
    } catch (e) {
        errores++;
        console.log(`❌ Bloque script #${i} (offset ${m.index}): ${e.message}`);
        const line = (code.slice(0, e.lineNumber ? 0 : 0), '');
        console.log(`   cerca de: ${String(e.stack).split('\n').slice(0, 3).join(' | ')}`);
    }
}
console.log(`Bloques inline revisados: ${i}. Errores: ${errores}`);
process.exit(errores ? 1 : 0);
