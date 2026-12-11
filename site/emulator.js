import Cpu6502 from './vendor/cpu6502.js';

export const CLOCK_HZ = 1_000_000;
const BASIC = 0x0401;
const ENTRY = 0x040d;
const ROM = 0xf000;
const GETIN = 0xffe4;
const BOARD = 0x9000;
const VIDEO = 0x8000;
const CELLS = 40 * 25;
const KEYBOARD = BOARD + 8;
const DISK = BOARD + 9;
const signature = [83, 51, 50, 71]; // S32G
export const bootCommands = ['LOAD "SYNDICATE",8', 'RUN'];
// Original compatibility firmware: LDA $9008 / RTS at the PET GETIN vector.
const getinCode = [0xad, KEYBOARD & 0xff, KEYBOARD >> 8, 0x60];

export class Pet {
  ram = new Uint8Array(32 * 1024);
  screen = new Uint8Array(CELLS).fill(32);
  hitKeys = new Uint8Array(25);
  dirty = true;
  keys = [];

  constructor(prg, onLink, firmware) {
    const load = prg[0] | (prg[1] << 8);
    if (load !== BASIC || load + prg.length - 2 > this.ram.length || prg.length <= ENTRY - BASIC + 2) {
      throw new Error('The PET program has an invalid load address or size.');
    }
    if (firmware && (!firmware.length || firmware.length > GETIN - ROM)) {
      throw new Error('The S32 GE firmware has an invalid size.');
    }
    this.firmware = firmware;
    this.mountedProgram = prg.subarray(2);
    this.loaded = !firmware;
    if (this.loaded) this.ram.set(this.mountedProgram, BASIC);
    this.onLink = onLink;
    this.cpu = new Cpu6502(this);
    this.cpu.reset();
  }

  read(address) {
    if (address < VIDEO) return this.ram[address];
    if (address < VIDEO + CELLS) return this.screen[address - VIDEO];
    if (address >= BOARD && address < BOARD + signature.length) return signature[address - BOARD];
    if (address === KEYBOARD) return this.keys.shift() ?? 0;
    if (address === DISK) return Number(this.loaded);
    if (this.firmware && address >= ROM && address < ROM + this.firmware.length) return this.firmware[address - ROM];
    if (address >= GETIN && address < GETIN + getinCode.length) return getinCode[address - GETIN];
    if (address === 0xfffc) return (this.firmware ? ROM : ENTRY) & 0xff;
    if (address === 0xfffd) return (this.firmware ? ROM : ENTRY) >> 8;
    return 0xff;
  }

  write(address, value) {
    if (address < VIDEO) {
      this.ram[address] = value;
    } else if (address < VIDEO + CELLS) {
      const index = address - VIDEO;
      this.dirty ||= this.screen[index] !== value;
      this.screen[index] = value;
    } else if (address === BOARD + 4) {
      this.onLink(value);
    } else if (address === DISK && this.firmware && value === 1) {
      this.ram.set(this.mountedProgram, BASIC);
      this.loaded = true;
    } else if (address >= BOARD + 0x10 && address < BOARD + 0x10 + 25) {
      this.hitKeys[address - BOARD - 0x10] = value;
    }
  }

  press(petscii) {
    if (this.keys.length < 16) this.keys.push(petscii);
  }

  run(cycles) {
    for (let cycle = 0; cycle < cycles; cycle++) {
      // There are no asynchronous guest peripherals. Pause at the keyboard
      // routine until input is available instead of spinning the guest poll.
      if (!this.keys.length && this.cpu.getPc() === GETIN) return true;
      this.cpu.cycle();
    }
    return false;
  }
}

export function keyCode(key) {
  const controls = { Enter: 13, Backspace: 20, Escape: 20,
    ArrowUp: 145, ArrowDown: 17, ArrowLeft: 157, ArrowRight: 29 };
  return Object.hasOwn(controls, key) ? controls[key] : /^[a-z0-9 ]$/i.test(key) ? key.toUpperCase().charCodeAt(0) : 0;
}

export function githubLink(links, id) {
  const link = links[id];
  if (typeof link !== 'string' || !URL.canParse(link)) return null;
  const url = new URL(link);
  const repo = '[A-Za-z0-9_.-]+';
  const part = '[A-Za-z0-9_.!~*\'()%+-]+';
  const path = new RegExp(`^/Voccccc(?:/${repo}(?:/releases/(?:tag/${part}|download/${part}/${part}))?)?$`);
  return url.origin === 'https://github.com' && !url.username && !url.password &&
    !url.search && !url.hash && path.test(url.pathname) ? url.href : null;
}
