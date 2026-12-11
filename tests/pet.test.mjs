import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { Pet, bootCommands, githubLink, keyCode } from '../site/emulator.js';
import links from '../site/links.js';

const program = readFileSync(new URL('../site/syndicate.prg', import.meta.url));
const firmware = readFileSync(new URL('../site/firmware.bin', import.meta.url));
const { projects } = JSON.parse(readFileSync(new URL('../site/catalogue.json', import.meta.url), 'utf8'));
const column = (machine, row, x) => machine.screen[row * 40 + x];
function line(machine, row) {
  return Array.from(machine.screen.slice(row * 40, row * 40 + 40), code => {
    const glyph = code & 127;
    return glyph >= 1 && glyph <= 26 ? String.fromCharCode(glyph + 64) : String.fromCharCode(glyph);
  }).join('').trim();
}
function press(machine, key) {
  machine.press(keyCode(key));
  assert.equal(machine.run(40_000), true, 'guest returns to its keyboard routine');
}
function boot(onLink = () => {}) {
  const machine = new Pet(program, onLink);
  assert.equal(machine.run(40_000), true);
  assert.equal(line(machine, 3), 'SYNDICATE SYSTEMS');
  assert.equal(line(machine, 20), 'S32 GE');
  assert.equal(column(machine, 4, 15), 160);
  press(machine, 'Enter');
  return machine;
}

test('S32 GE boot firmware types, loads and runs the mounted PRG', () => {
  const machine = new Pet(program, () => {}, firmware);
  assert.equal(machine.run(40_000), true);
  assert.equal(line(machine, 6), 'READY.');
  assert.equal(machine.ram[0x040d], 0);
  const type = command => {
    for (const char of command + '\r') {
      machine.press(char.charCodeAt(0));
      assert.equal(machine.run(40_000), true);
    }
  };
  type('RUN');
  assert.equal(machine.ram[0x040d], 0);
  type(bootCommands[0]);
  assert.equal(line(machine, 8), bootCommands[0]);
  assert.equal(line(machine, 10), 'LOADING COMPLETE');
  assert.equal(machine.ram[0x040d], program[14]);
  type(bootCommands[1]);
  assert.equal(line(machine, 3), 'SYNDICATE SYSTEMS');
  press(machine, 'Enter');
  assert.equal(line(machine, 10), 'MAIN MENU');
});

test('PET program boots and owns graphics, menus, cursor selection, and back keys', () => {
  const machine = boot();
  assert.match(line(machine, 4), /SYNDICATE SYSTEMS/);
  assert.equal(column(machine, 4, 4), 160); // Reversed space forms the native mark.
  assert.equal(column(machine, 12, 2), 177); // Selected item 1 is reversed.
  assert.deepEqual([12, 14, 16, 18, 20].map(row => machine.hitKeys[row]), [49, 50, 51, 52, 53]);
  press(machine, 'ArrowDown');
  assert.equal(column(machine, 12, 2), 49);
  assert.equal(column(machine, 14, 2), 178);
  press(machine, 'Enter');
  assert.equal(line(machine, 4), 'PS2 UTILITIES');
  press(machine, '1');
  assert.equal(line(machine, 4), 'TXR0-SAVE-EDITOR');
  assert.equal(line(machine, 16), 'NO PUBLISHED GITHUB RELEASE');
  assert.equal(machine.hitKeys[20], 0);
  press(machine, 'Backspace');
  assert.equal(line(machine, 4), 'PS2 UTILITIES');
  machine.press(0xc2); // Shifted PETSCII B
  assert.equal(machine.run(40_000), true);
  assert.equal(line(machine, 10), 'MAIN MENU');
  press(machine, '3');
  assert.equal(line(machine, 10), 'NO PRODUCTS FILED IN THIS DIVISION.');
  press(machine, 'Enter');
  assert.equal(line(machine, 4), 'MISCELLANEOUS PROJECTS');
  press(machine, 'h');
  press(machine, '5');
  assert.equal(line(machine, 4), 'CORPORATE INFORMATION');
  assert.match([9, 10, 11, 12].map(row => line(machine, row)).join(' '), /NOT A REAL CORPORATION\. MY PERSONAL PORTFOLIO WEBSITE\. YES, THIS IS A REAL COMMODORE PET PROGRAM RUNNING ON A LOCAL EMULATOR\./);
  assert.equal(line(machine, 16), 'S32 GE / SUPER 32 GROOVY EDITION');
});

test('product records and the profile send numeric archive requests through the bridge', () => {
  const requests = [];
  const machine = boot(id => requests.push(githubLink(links, id)));
  press(machine, '1');
  assert.equal(line(machine, 4), 'CHESS ENGINES');
  press(machine, '1');
  const neoBlue = projects.find(project => project.name === 'NeoBlue');
  assert.equal(line(machine, 16), `RELEASE ${neoBlue.release.tag.toUpperCase()}`);
  press(machine, '1');
  press(machine, '2');
  assert.match(line(machine, 23), /ARCHIVE LINK SENT/);
  press(machine, 'b');
  press(machine, '2');
  assert.equal(line(machine, 4), 'NEOSTELLA');
  const neoStella = projects.find(project => project.name === 'NeoStella');
  assert.equal(line(machine, 16), `RELEASE ${neoStella.release.tag.toUpperCase()}`);
  press(machine, 'h');
  press(machine, '4');
  press(machine, 'Enter');
  assert.deepEqual(requests, [
    'https://github.com/Voccccc/NeoBlue',
    `https://github.com/Voccccc/NeoBlue/releases/download/${neoBlue.release.tag}/${neoBlue.release.asset}`,
    'https://github.com/Voccccc'
  ]);
});

test('a missing bridge keeps navigation working and reports the offline link', () => {
  class HardwarePet extends Pet {
    read(address) {
      return address >= 0x9000 && address <= 0x9003 ? 0xff : super.read(address);
    }
  }
  const machine = new HardwarePet(program, () => assert.fail('hardware must never issue a browser request'));
  machine.run(40_000);
  assert.equal(line(machine, 3), 'SYNDICATE SYSTEMS');
  press(machine, 'Enter');
  press(machine, '4');
  press(machine, '1');
  assert.match(line(machine, 23), /WEB LINK OFFLINE/);
  press(machine, 'b');
  assert.equal(line(machine, 10), 'MAIN MENU');
});

test('bridge rejects outside or unrecognized locations', () => {
  assert.equal(githubLink(links, 255), null);
  for (const url of [
    'https://example.com/Voccccc', 'https://github.com/other/project',
    'https://github.com/Voccccc/NeoBlue/issues', 'https://github.com/Voccccc?redirect=example.com', 'https://[',
    'https://name@github.com/Voccccc', 'javascript:alert(1)'
  ]) assert.equal(githubLink([null, url], 1), null);
});
