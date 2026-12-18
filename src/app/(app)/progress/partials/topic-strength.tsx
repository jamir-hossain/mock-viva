import { TableEmptyRow } from '@/components/table/table-empty-row';
import { TableFilter } from '@/components/table/table-filter';
import { TableFooter } from '@/components/table/table-footer';
import { TableHeader } from '@/components/table/table-header';
import { Card, CardContent } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableRow } from '@/components/ui/table';
import { formatDate } from '@/lib/format-date';
import { parseListParams, TABLE_PAGE_SIZES } from '@/lib/pagination';
import { cn } from '@/lib/utils';
import {
   countWeakTopics,
   listTopicsPage,
   parseTopicLevel,
   TOPICS_FILTER_KEY,
   TOPICS_LEVEL_PARAM,
   type TopicLevel,
} from '@/services/progress/list-topics-page';
import { BookOpen } from 'lucide-react';
import Link from 'next/link';

type RawParams = Record<string, string | string[] | undefined>;

// How well each topic is known: a table with search, a weak/strong filter, rows per page and page
// navigation (the data-list pattern, like History). Weakest topics come first.
export async function TopicStrength({
   userId,
   raw,
}: {
   userId: string;
   raw: RawParams;
}) {
   const params = parseListParams(raw, TOPICS_FILTER_KEY);
   const level = parseTopicLevel(raw);
   const [topics, weakCount] = await Promise.all([
      listTopicsPage(userId, params, '/progress', { level }),
      countWeakTopics(userId),
   ]);

   const emptyText =
      params.search || level
         ? 'No topics match your filters.'
         : 'Topics are scored from the questions asked in your sessions.';

   return (
      <section aria-labelledby="topics-heading" className="space-y-3">
         <h2 id="topics-heading" className="text-lg font-semibold">
            Topic strength
         </h2>
         {weakCount > 0 ? (
            <p className="text-sm text-muted-foreground">
               {weakCount} topic{weakCount === 1 ? '' : 's'} below 6 out of 10.
               Your next session on the same material brings them back.
            </p>
         ) : null}

         <Card className="gap-0 py-0">
            <TableFilter
               data={topics}
               title="Topics"
               globalSearch
               tablePageSizes={TABLE_PAGE_SIZES}
               filterKey={TOPICS_FILTER_KEY}
            />

            <CardContent className="p-0">
               {/* Phones: one card per topic. */}
               <ul className="divide-y border-t md:hidden">
                  {topics.data.length === 0 && (
                     <li className="px-5 py-8 text-center text-sm text-muted-foreground">
                        {emptyText}
                     </li>
                  )}
                  {topics.data.map((t) => (
                     <li key={t.id} className="space-y-2 px-5 py-4">
                        <div className="flex items-baseline justify-between gap-3">
                           <span className="text-[15px] font-semibold">
                              {t.topic}
                           </span>
                           <span className="shrink-0 text-sm font-semibold">
                              {t.rollingScore}/10
                           </span>
                        </div>
                        <ScoreBar topic={t.topic} score={t.rollingScore} />
                        <p className="text-xs text-muted-foreground">
                           {t.materialTitle ?? '–'} · practiced{' '}
                           {formatDate(t.lastPracticedAt, 'date')}
                        </p>
                     </li>
                  ))}
               </ul>

               {/* Tablet and desktop: the table. */}
               <div className="hidden md:block">
                  <Table>
                     <TableHeader
                        columns={[
                           { label: 'Topic', className: 'px-6 py-3' },
                           { label: 'Material', className: 'px-6 py-3' },
                           { label: 'Strength', className: 'w-64 px-6 py-3' },
                           { label: 'Last practiced', className: 'px-6 py-3' },
                        ]}
                     />
                     <TableBody>
                        {topics.data.length === 0 && (
                           <TableEmptyRow colSpan={4} icon={BookOpen}>
                              {emptyText}
                           </TableEmptyRow>
                        )}
                        {topics.data.map((t) => (
                           <TableRow key={t.id}>
                              <TableCell className="px-6 py-4 font-semibold whitespace-normal">
                                 {t.topic}
                              </TableCell>
                              <TableCell className="max-w-56 truncate px-6 py-4 text-muted-foreground">
                                 {t.materialTitle ?? '–'}
                              </TableCell>
                              <TableCell className="px-6 py-4">
                                 <div className="flex items-center gap-3">
                                    <ScoreBar
                                       topic={t.topic}
                                       score={t.rollingScore}
                                       className="flex-1"
                                    />
                                    <span className="w-12 shrink-0 text-right text-sm font-semibold">
                                       {t.rollingScore}/10
                                    </span>
                                 </div>
                              </TableCell>
                              <TableCell className="px-6 py-4 text-muted-foreground">
                                 {formatDate(t.lastPracticedAt, 'date')}
                              </TableCell>
                           </TableRow>
                        ))}
                     </TableBody>
                  </Table>
               </div>
            </CardContent>

            <TableFooter
               paginationInfo={topics}
               paginationKey={TOPICS_FILTER_KEY}
            />
         </Card>
      </section>
   );
}

function ScoreBar({
   topic,
   score,
   className,
}: {
   topic: string;
   score: number;
   className?: string;
}) {
   return (
      <div
         role="img"
         aria-label={`${topic}: ${score} out of 10`}
         className={cn(
            'h-2 w-full overflow-hidden rounded-full bg-muted',
            className,
         )}
      >
         <div
            className={cn(
               'h-full rounded-full',
               score < 6 ? 'bg-destructive' : 'bg-primary',
            )}
            style={{ width: `${score * 10}%` }}
         />
      </div>
   );
}

const LEVEL_TABS: { label: string; value: TopicLevel | undefined }[] = [
   { label: 'All', value: undefined },
   { label: 'Weak', value: 'weak' },
   { label: 'Strong', value: 'strong' },
];

// Segmented control. Plain links: choosing a level keeps the search and page size and goes back to page 1.
function LevelTabs({
   active,
   raw,
}: {
   active: TopicLevel | undefined;
   raw: RawParams;
}) {
   const href = (value: TopicLevel | undefined) => {
      const q = new URLSearchParams();
      for (const key of ['search', 'per_page']) {
         const v = raw[`${TOPICS_FILTER_KEY}_${key}`];
         const first = Array.isArray(v) ? v[0] : v;

         if (first) q.set(`${TOPICS_FILTER_KEY}_${key}`, first);
      }
      if (value) q.set(TOPICS_LEVEL_PARAM, value);
      const text = q.toString();

      return text ? `/progress?${text}` : '/progress';
   };

   return (
      <nav
         aria-label="Filter by strength"
         className="inline-flex w-full gap-1 rounded-xl bg-muted p-1 sm:w-auto"
      >
         {LEVEL_TABS.map((tab) => (
            <Link
               key={tab.label}
               href={href(tab.value)}
               aria-current={active === tab.value ? 'page' : undefined}
               className={cn(
                  'flex h-10 flex-1 items-center justify-center rounded-lg px-5 text-sm font-semibold transition-colors sm:flex-none',
                  active === tab.value
                     ? 'bg-card text-foreground shadow-sm'
                     : 'text-muted-foreground hover:text-foreground',
               )}
            >
               {tab.label}
            </Link>
         ))}
      </nav>
   );
}
