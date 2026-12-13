'use strict';
const assert = require('assert'), L = require('../main/license');
const g = '12345678-ABCD-1234-abcd-1234567890ab';
assert.match(L.machineCode(g, 'cpu'), /^[0-9A-F]{4}(-[0-9A-F]{4}){3}$/);
assert.strictEqual(L.machineCode(g, 'cpu'), L.machineCode(g.toLowerCase(), 'cpu '));
assert.notStrictEqual(L.machineCode(g, 'cpu'), L.machineCode(g, 'cpu2'));
assert.strictEqual(L.parseGuid('    MachineGuid    REG_SZ    ' + g), g);
assert.ok(L.readMachine(() => { throw new Error('x'); }));
console.log('license-machine-test: OK');
