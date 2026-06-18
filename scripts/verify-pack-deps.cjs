/**
 * 打包前检查：electron 主进程引用的第三方包必须在 dependencies 中
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const ELECTRON_DIR = path.join(ROOT, 'electron');
const PKG = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));

const BUILTIN = new Set([
  'electron', 'fs', 'fs/promises', 'path', 'url', 'os', 'child_process', 'module', 'crypto',
]);

const REQUIRED_MAIN_DEPS = [
  '@supabase/supabase-js',
  'electron-updater',
];

function collectElectronImports() {
  const imports = new Set();
  const files = fs.readdirSync(ELECTRON_DIR).filter((f) => /\.(js|mjs|cjs)$/.test(f));

  for (const file of files) {
    const content = fs.readFileSync(path.join(ELECTRON_DIR, file), 'utf8');
    const importRe = /(?:import\s+[^'"]+from\s+|import\s*\(|require\s*\(\s*)['"]([^./][^'"]*)['"]/g;
    let match;
    while ((match = importRe.exec(content)) !== null) {
      const pkg = match[1].startsWith('@')
        ? match[1].split('/').slice(0, 2).join('/')
        : match[1].split('/')[0];
      if (!BUILTIN.has(pkg) && !pkg.startsWith('.')) imports.add(pkg);
    }
  }
  return imports;
}

const deps = PKG.dependencies || {};
const devDeps = PKG.devDependencies || {};
const electronImports = collectElectronImports();
const errors = [];

for (const pkg of electronImports) {
  if (devDeps[pkg] && !deps[pkg]) {
    errors.push(`主进程依赖 "${pkg}" 在 devDependencies 中，应移至 dependencies`);
  }
  if (!deps[pkg] && !devDeps[pkg]) {
    errors.push(`主进程依赖 "${pkg}" 未在 package.json 中声明`);
  }
}

for (const pkg of REQUIRED_MAIN_DEPS) {
  if (!deps[pkg]) {
    errors.push(`缺少主进程依赖 "${pkg}"（应在 dependencies 中）`);
  }
}

if (!PKG.build?.asarUnpack?.length) {
  errors.push('build.asarUnpack 未配置');
}

const asarUnpack = (PKG.build?.asarUnpack || []).join(' ');
if (!asarUnpack.includes('@supabase')) {
  errors.push('build.asarUnpack 应包含 @supabase 相关路径');
}

if (errors.length) {
  console.error('\n❌ 打包依赖检查失败:\n');
  errors.forEach((e) => console.error(`  - ${e}`));
  console.error('\n请修复 package.json / scripts/before-build.cjs 后重试。\n');
  process.exit(1);
}

console.log('✅ 打包依赖检查通过');
console.log(`   electron 主进程第三方包: ${[...electronImports].join(', ') || '(无)'}`);
console.log(`   dependencies: ${Object.keys(deps).join(', ')}`);
