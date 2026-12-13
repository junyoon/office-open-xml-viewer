/** Clip a local x interval across the device viewport, preserving vertical
 * overflow. Projected corners and their y interval must be representable as
 * finite numbers; singular or unrepresentable geometry leaves clipping unchanged.
 * The caller owns save/restore. PPTX cells consume this primitive. DOCX uses
 * layout-owned 2-D clipBounds; XLSX clips row height and adjacent-cell ranges.
 */
export function clipCanvasHorizontally(
  ctx: CanvasRenderingContext2D, left: number, width: number,
): void {
  clipCanvasAxis(ctx, left, width, false);
}

/** Clip a local y interval, preserving horizontal overflow. */
export function clipCanvasVertically(
  ctx: CanvasRenderingContext2D, top: number, height: number,
): void {
  clipCanvasAxis(ctx, top, height, true);
}

function clipCanvasAxis(
  ctx: CanvasRenderingContext2D, start: number, extent: number, vertical: boolean,
): void {
  const m = typeof ctx.getTransform === 'function' ? ctx.getTransform()
    : { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };
  if (![start, extent, start + extent, ctx.canvas.width, ctx.canvas.height,
    m.a, m.b, m.c, m.d, m.e, m.f].every(Number.isFinite)) return;
  // Swap the local axes for a vertical clip so localY always means the
  // unrestricted direction in the calculation below.
  const [ma, mb, mc, md] = vertical ? [m.c, m.d, m.a, m.b] : [m.a, m.b, m.c, m.d];
  // Normalize each matrix row before inversion. Direct a*d - b*c can
  // overflow/underflow for an otherwise invertible, representable viewport.
  const xScale = Math.max(Math.abs(ma), Math.abs(mc));
  const yScale = Math.max(Math.abs(mb), Math.abs(md));
  if (xScale === 0 || yScale === 0) return;
  const a = ma / xScale, c = mc / xScale;
  const b = mb / yScale, d = md / yScale;
  const det = a * d - b * c;
  if (det === 0) return;
  let top = Infinity;
  let bottom = -Infinity;
  for (const x of [0, ctx.canvas.width]) for (const y of [0, ctx.canvas.height]) {
    const localY = ((b === 0 ? 0 : -b * ((x - m.e) / xScale)) +
      (a === 0 ? 0 : a * ((y - m.f) / yScale))) / det;
    if (!Number.isFinite(localY)) return;
    top = Math.min(top, localY);
    bottom = Math.max(bottom, localY);
  }
  const height = bottom - top;
  if (!Number.isFinite(height)) return;
  ctx.beginPath();
  if (vertical) ctx.rect(top, start, height, extent);
  else ctx.rect(start, top, extent, height);
  ctx.clip();
}
