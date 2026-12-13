'use strict';
const fs=require('fs'),path=require('path'),assert=require('assert');
process.chdir(path.join(__dirname,'..'));
const read=f=>fs.readFileSync(f,'utf8');
const d=read('docs/BUILD_GITHUB.md'),y=read('.github/workflows/build-exe.yml'),p=require('../package.json');
for(const k of [p.build.artifactName,'win-v1.','check_blocking','bundle_ffmpeg']){assert.ok(d.includes(k),k);assert.ok(y.includes(k),k);}
console.log('build-doc-test: OK');
