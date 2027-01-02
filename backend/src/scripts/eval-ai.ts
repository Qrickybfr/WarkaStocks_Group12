import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { z } from 'zod';
import { env } from '../config/env';
import { extractRowsFromPhoto } from '../modules/ai-import/gemini';
import { scoreRows } from '../modules/ai-import/score';
import { AppError, ERROR_CODES } from '../shared/errors';

// Measures the photo import against the real Gemini API. Run it by hand, never
// in CI. See backend/tests/ai/README.md.
const PHOTO_DIR = path.resolve(__dirname, '../../tests/ai/photos');
const REPORT_DIR = path.resolve(__dirname, '../../../docs/ai-eval');
const TARGET = 0.9;
const MIN_PHOTOS = 20;
const PAUSE_MS = 7_000; // stays under the free limit of requests per minute

const MIME_TYPES: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
};

const expectedSchema = z
  .array(
    z.strictObject({
      name: z.string().min(1),
      quantity: z.number().int().min(0),
      unit: z.string().optional(),
      costPrice: z.string().nullish(),
      sellingPrice: z.string().nullish(),
    })
  )
  .min(1);

async function main(): Promise<void> {
  if (!env.GEMINI_API_KEY) throw new Error('GEMINI_API_KEY is not set');
  const files = await readdir(PHOTO_DIR).catch(() => [] as string[]);
  const photos = files.filter((f) => path.extname(f).toLowerCase() in MIME_TYPES).sort();
  if (photos.length === 0) throw new Error(`There are no photos in ${PHOTO_DIR}`);

  let correct = 0;
  let total = 0;
  const lines: string[] = [];
  for (const [index, photo] of photos.entries()) {
    if (index > 0) await new Promise((resolve) => setTimeout(resolve, PAUSE_MS));
    const { name, ext } = path.parse(photo);
    const expected = expectedSchema.parse(
      JSON.parse(await readFile(path.join(PHOTO_DIR, `${name}.json`), 'utf8'))
    );
    const image = await readFile(path.join(PHOTO_DIR, photo));
    const rows = await extractRowsFromPhoto(image, MIME_TYPES[ext.toLowerCase()]).catch(
      (err: unknown) => {
        // Unreadable counts as every row missed. A busy or refusing service says
        // nothing about accuracy, so that stops the run.
        if (err instanceof AppError && err.code === ERROR_CODES.AI_UNREADABLE) return [];
        throw err;
      }
    );
    const score = scoreRows(expected, rows);
    correct += score.correct;
    total += score.total;
    lines.push(
      `| ${photo} | ${score.correct} / ${score.total} | ${score.problems.join('; ').replaceAll('|', '/') || '-'} |`
    );
    console.log(`${photo}: ${score.correct} / ${score.total}`);
  }

  const share = correct / total;
  const passed = share >= TARGET && photos.length >= MIN_PHOTOS;
  const date = new Date().toISOString().slice(0, 10);
  const report = [
    `# Photo import accuracy, ${date}`,
    '',
    `- Result: **${(share * 100).toFixed(1)}%** of rows correct (${correct} of ${total}); target ${TARGET * 100}%`,
    `- Photos: ${photos.length}; the target needs at least ${MIN_PHOTOS}`,
    `- Models: ${env.GEMINI_MODEL}, then ${env.GEMINI_FALLBACK_MODEL}`,
    `- Release check: **${passed ? 'passed' : 'not passed'}**`,
    '',
    '| Photo | Correct | Problems |',
    '| --- | --- | --- |',
    ...lines,
    '',
  ].join('\n');
  await mkdir(REPORT_DIR, { recursive: true });
  const reportPath = path.join(REPORT_DIR, `photo-import-${date}.md`);
  await writeFile(reportPath, report);
  console.log(`\n${(share * 100).toFixed(1)}% correct. Report: ${reportPath}`);
  if (!passed) process.exitCode = 1;
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
