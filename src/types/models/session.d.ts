// One row of the History list (offset-paginated). Dates are ISO strings; format them in the UI.
interface SessionRowDto extends TableCommon {
   mode: 'viva' | 'interview';
   language: 'en' | 'bn';
   durationSec: number;
   status: string;
   overallScore: number | null;
   secondsUsed: number | null;
   /** Titles of the study materials used (a deleted material is left out). */
   materialTitles: string[];
}
