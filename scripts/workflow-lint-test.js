'use strict';
const fs=require('fs'),path=require('path'),assert=require('assert');
process.chdir(path.join(__dirname,'..'));
const read=f=>fs.readFileSync(f,'utf8');
const y=read('.github/workflows/build-exe.yml');
for(const k of ['workflow_dispatch','cancel-in-progress: false','!inputs.check_blocking','FFMPEG_LICENSE','50MB','dist/SLED-Control-Center.exe','extraMetadata.sledUpdateUrl='])assert.ok(y.includes(k),k);
assert.ok(!y.includes('continue-on-error: true'));
assert.ok(/\n      check_blocking:\n(        .*\n){2}        default: true\n/.test(y.replace(/\r/g,'')), 'check_blocking mặc định bật');
console.log('workflow-lint-test: OK');
