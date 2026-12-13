'use strict';
const fs=require('fs'),path=require('path'),assert=require('assert');
process.chdir(path.join(__dirname,'..'));
const read=f=>fs.readFileSync(f,'utf8');
const b=require('../package.json').build;
for(const k of ['main/**/*','renderer/**/*','web/**/*','build/icon.png'])assert.ok(b.files.includes(k),k);
assert.ok(fs.existsSync(b.win.icon));assert.ok(read('CHANGELOG.md').length>50);
console.log('release-files-test: OK');
