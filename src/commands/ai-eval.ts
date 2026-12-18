// Manual check of the evaluation prompt against a real LLM (costs a few cents).
// Usage: pnpm ai:eval tests/fixtures/transcripts/strong.json [tests/fixtures/plan-sample.json] [notes.txt]
import { readFileSync } from 'node:fs';
import { getLlm } from '@/lib/ai/llm';
import { buildEvaluationPrompt } from '@/lib/ai/prompts/evaluation';
import { evaluationOutputSchema } from '@/lib/ai/schemas';
import { calculateOverallScore } from '@/services/evaluation/calculate-score';
import { splitIntoSections } from '@/services/materials/split-sections';

async function main() {
   const [
      transcriptFile,
      planFile = 'tests/fixtures/plan-sample.json',
      notesFile = 'tests/fixtures/sample-notes.txt',
   ] = process.argv.slice(2);

   if (!transcriptFile) throw new Error('Pass a transcript JSON file');

   const plan = JSON.parse(readFileSync(planFile, 'utf8'));
   const turns = JSON.parse(readFileSync(transcriptFile, 'utf8'));
   const sections = splitIntoSections(readFileSync(notesFile, 'utf8'));

   const { system, prompt } = buildEvaluationPrompt({
      mode: plan.mode,
      language: plan.language,
      questions: plan.questions,
      turns,
      materials: [{ title: notesFile, sections }],
   });
   const { data, usage } = await getLlm().generateJson({
      system,
      prompt,
      schema: evaluationOutputSchema,
   });

   console.log(JSON.stringify(data, null, 2));
   console.log(
      '\noverallScore (calculated in code):',
      calculateOverallScore(data.questionResults),
      '| tokens',
      usage,
   );
}

main().catch((err) => {
   console.error(err);
   process.exit(1);
});
