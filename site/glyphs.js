// Original 5×7 artwork, stored in PET screen-code slots.
// Five low bits are the lit pixels of a row in each 8×8 character cell.
const alphabet = [
  '0e11111f111111','1e11111e11111e','0e11101010110e','1e11111111111e',
  '1f10101e10101f','1f10101e101010','0e11101711110f','1111111f111111',
  '0e04040404040e','0702020212120c','11121418141211','1010101010101f',
  '111b1515111111','11191915131311','0e11111111110e','1e11111e101010',
  '0e11111115120d','1e11111e141211','0f10100e01011e','1f040404040404',
  '1111111111110e','11111111110a04','11111115151b11','11110a040a1111',
  '1111110a040404','1f01020408101f'
];
const numbers = [
  '0e11131519110e','040c040404040e','0e11010204081f','1e01010601011e',
  '02060a121f0202','1f10101e01011e','0608101e11110e','1f010204080808',
  '0e11110e11110e','0e11110f01020c'
];
const marks = {
  0: '0e11171517100e', 32: '00000000000000', 33: '04040404040004',
  34: '0a0a0a00000000', 35: '0a0a1f0a1f0a0a', 36: '040f140e051e04',
  37: '19190204081313', 38: '0c12140a15120d', 39: '04040800000000',
  40: '02040808080402', 41: '08040202020408', 42: '0004150e150400',
  43: '0004041f040400', 44: '00000000040408', 45: '0000001f000000',
  46: '00000000000c0c', 47: '01020204080810', 58: '000c0c000c0c00',
  59: '000c0c00040408', 60: '02040810080402', 61: '00001f001f0000',
  62: '08040201020408', 63: '0e110102040004'
};
const tiles = Array.from({ length: 128 }, () => new Uint8Array(8));
for (const [index, data] of [
  ...alphabet.map((data, index) => [index + 1, data]),
  ...numbers.map((data, index) => [index + 48, data]),
  ...Object.entries(marks)
]) {
  tiles[index].set(data.match(/../g).map(row => parseInt(row, 16) << 2));
}
tiles[64][3] = 255;
tiles[119].fill(255, 0, 2);
tiles[121].fill(255, 5);

export function phosphor(canvas) {
  const context = canvas.getContext('2d', { alpha: false });
  const image = context.createImageData(320, 200);
  const lit = [163, 255, 155];
  const dark = [9, 30, 19];
  return (screen, crt) => {
    for (let index = 0; index < screen.length; index++) {
      const value = screen[index];
      const tile = tiles[value & 127];
      const reverse = value >> 7;
      const left = index % 40 * 8;
      const top = Math.floor(index / 40) * 8;
      for (let y = 0; y < 8; y++) {
        for (let x = 0; x < 8; x++) {
          const pixel = ((top + y) * 320 + left + x) * 4;
          const color = ((tile[y] >> (7 - x) & 1) ^ reverse) ? lit : dark;
          image.data.set(color, pixel);
          image.data[pixel + 3] = 255;
        }
      }
    }
    context.putImageData(image, 0, 0);
    if (crt && 'filter' in context) {
      context.save();
      context.filter = 'blur(1px)';
      context.globalCompositeOperation = 'screen';
      context.globalAlpha = 0.3;
      context.drawImage(canvas, 0, 0);
      context.restore();
    }
  };
}
