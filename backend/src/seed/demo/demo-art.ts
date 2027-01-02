import sharp from 'sharp';

const phone = (x: number, y: number, h: number, body: string, tilt: number) => {
  const w = h * 0.48;
  const lens = w * 0.13;
  return `<g transform="translate(${x} ${y}) rotate(${tilt} ${w / 2} ${h / 2})">
    <rect x="${w * 0.06}" y="${h * 0.03}" width="${w}" height="${h}" rx="${w * 0.17}" fill="#000" opacity=".28"/>
    <rect width="${w}" height="${h}" rx="${w * 0.17}" fill="${body}" stroke="#fff" stroke-opacity=".28" stroke-width="${w * 0.018}"/>
    <rect x="${w * 0.09}" y="${w * 0.09}" width="${w * 0.46}" height="${w * 0.46}" rx="${w * 0.13}" fill="#000" opacity=".22"/>
    ${[[0.21, 0.21], [0.43, 0.32], [0.21, 0.43]].map(([cx, cy]) => `<circle cx="${w * cx}" cy="${w * cy}" r="${lens}" fill="#14181b"/><circle cx="${w * cx}" cy="${w * cy}" r="${lens * 0.45}" fill="#33505f"/>`).join('')}
  </g>`;
};

/** A drawn picture of phones on a coloured ground, for the photos and covers of the demo. */
export function phonesPicture(ground: string, width: number, height: number, count = 3): Promise<Buffer> {
  const wide = width > height;
  const h = wide ? height * 0.86 : height * 0.58;
  const y = (height - h) / 2;
  const bodies = ['#d9dcdf', '#8fa9bf', '#e2a06c'];
  const phones = wide
    ? bodies
        .slice(0, count)
        .map((body, i) => phone(width * (0.5 + (i - (count - 1) / 2) * 0.26) - h * 0.24, y + (i % 2 ? -height * 0.03 : height * 0.06), h, body, (i - (count - 1) / 2) * 9))
        .join('')
    : phone(width / 2 - h * 0.24, y, h, bodies[0], -7);
  return sharp(
    Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
      <defs>
        <linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".2"/><stop offset="1" stop-color="#000" stop-opacity=".38"/></linearGradient>
      </defs>
      <rect width="100%" height="100%" fill="${ground}"/><rect width="100%" height="100%" fill="url(#g)"/>${phones}
    </svg>`),
  )
    .png()
    .toBuffer();
}
