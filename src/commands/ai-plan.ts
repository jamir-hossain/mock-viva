// Manual prompt check against a real LLM (costs a few cents).
// Usage: pnpm ai:plan tests/fixtures/sample-notes.txt [viva|interview] [en|bn] [300|600|1200]
import { readFileSync } from 'node:fs';
import { getLlm } from '@/lib/ai/llm';
import { buildPlanPrompt } from '@/lib/ai/prompts/plan';
import { planOutputSchema } from '@/lib/ai/schemas';

async function main() {
   const [file, mode = 'viva', language = 'en', duration = '300'] =
      process.argv.slice(2);

   if (!file) throw new Error('Pass a text file path');

   const text = readFileSync(file, 'utf8');
   // Fixtures are plain text here; real materials are split by the materials service (Week 4).
   const { system, prompt, questionCount } = buildPlanPrompt({
      mode: mode as 'viva' | 'interview',
      language: language as 'en' | 'bn',
      durationSec: Number(duration),
      materials: [
         { title: file, kind: 'notes', sections: [{ heading: '', text }] },
      ],
   });

   const llm = getLlm();
   const { data, usage } = await llm.generateJson({
      system,
      prompt,
      schema: planOutputSchema,
   });
   console.log(JSON.stringify(data, null, 2));
   console.log(
      `\nexpected ${questionCount}, got ${data.questions.length}; tokens`,
      usage,
   );
}

main().catch((err) => {
   console.error(err);
   process.exit(1);
});
