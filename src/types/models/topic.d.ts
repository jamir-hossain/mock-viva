// One row of the Progress page's topic table (offset-paginated). Dates are ISO strings.
interface TopicRowDto extends TableCommon {
   topic: string;
   /** Title of the material the topic belongs to; null if that material was deleted. */
   materialTitle: string | null;
   /** Rolling score from 0 to 10, one decimal. */
   rollingScore: number;
   lastPracticedAt: string;
}
