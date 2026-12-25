import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

export const dynamic = 'force-static';

// Serve the standalone game without the portfolio layout or global styles.
export async function GET() {
  const html = await readFile(join(process.cwd(), 'app/jasons-game/game.html'), 'utf8');
  return new Response(html, {
    headers: { 'Content-Type': 'text/html; charset=utf-8' },
  });
}
