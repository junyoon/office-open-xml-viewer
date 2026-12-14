import { Canvas } from 'skia-canvas';
import { describe, expect, it } from 'vitest';
import { drawShapeText } from '../../xlsx/src/renderer.js';
import type { ShapeText } from '../../xlsx/src/types.js';

function render(
  horizontal: boolean,
  vertical: boolean,
  {
    text = 'MMMMMMMM\nMMMMMMMM', wrap = 'none', anchor = 't',
    width = 60, height = 24, zoom = 1, tIns = 0, bIns = 0,
  } = {},
): Uint8ClampedArray {
  const ctx = new Canvas(180, 320).getContext('2d');
  ctx.translate(20, 20);
  const body: ShapeText = {
    anchor, wrap, lIns: 0, tIns, rIns: 0, bIns,
    clipTextHorizontally: horizontal,
    clipTextVertically: vertical,
    paragraphs: [{
      align: 'l',
      runs: [{
        type: 'text', text, size: 15,
        bold: false, italic: false, fontFace: 'sans-serif',
      }],
    }],
  };
  drawShapeText(ctx as unknown as CanvasRenderingContext2D, body, width * zoom, height * zoom, zoom);
  // The clip must be scoped to this text box.
  ctx.fillRect(100, 60, 5, 5);
  return ctx.getImageData(0, 0, 180, 320).data;
}

describe('XLSX DrawingML text overflow', () => {
  it.each([
    [false, false], [true, false], [false, true], [true, true],
  ])('honors horizontal=%s and vertical=%s independently', (horizontal, vertical) => {
    const pixels = render(horizontal, vertical);
    const hasInk = (x: number, y: number, width: number, height: number) => {
      for (let row = y; row < y + height; row++) {
        for (let col = x; col < x + width; col++) {
          if (pixels[(row * 180 + col) * 4 + 3] > 0) return true;
        }
      }
      return false;
    };
    expect(hasInk(20, 20, 60, 24)).toBe(true);
    expect(hasInk(80, 20, 90, 24)).toBe(!horizontal);
    expect(hasInk(20, 44, 60, 30)).toBe(!vertical);
    expect(hasInk(120, 80, 5, 5)).toBe(true);
  });
  it.each(['MMMM MMMM', 'MMMM\nMMMM'])(
    'centers the visible first line when %j exceeds the available height',
    (text) => {
      const box = { anchor: 'ctr', wrap: 'square', width: 90, height: 36 };
      const firstLine = Buffer.from(render(true, true, { ...box, text: 'MMMM' }));
      expect(Buffer.from(render(true, true, { ...box, text })).equals(firstLine)).toBe(true);
      expect(Buffer.from(render(true, false, { ...box, text })).equals(firstLine)).toBe(false);
    },
  );
  it.each([
    { zoom: 1, height: 48, tIns: 0, bIns: 0 },
    { zoom: 0.7, height: 48, tIns: 0, bIns: 0 },
    // 87 and 88 px insets leave 48 px for the same two lines.
    { zoom: 1, height: 223, tIns: 828675, bIns: 838200 },
    { zoom: 1.2, height: 223, tIns: 828675, bIns: 838200 },
  ])('retains both exact-fit lines at zoom $zoom with shape height $height', (geometry) => {
    const box = { ...geometry, text: 'MMMM\nMMMM' };
    const bothLines = Buffer.from(render(false, false, box));
    const firstLine = Buffer.from(render(false, false, { ...box, text: 'MMMM' }));
    expect(bothLines.equals(firstLine)).toBe(false);
    expect(Buffer.from(render(false, true, box)).equals(bothLines)).toBe(true);
    expect(Buffer.from(render(false, true, { ...box, height: box.height - 1 })).equals(firstLine)).toBe(true);
  });
});
