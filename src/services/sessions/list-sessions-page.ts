import type { Types } from 'mongoose';
import { connectDb } from '@/lib/db';
import { MODES } from '@/lib/constants';
import {
   buildPagination,
   escapeRegex,
   resolvePage,
   type ListParams,
} from '@/lib/pagination';
import { Material } from '@/models/material';
import { Report } from '@/models/report';
import { Session } from '@/models/session';
import { scheduleEvaluation } from '@/services/evaluation/schedule-evaluation';
import { cleanupSessions } from './cleanup-sessions';

export const HISTORY_FILTER_KEY = 'history';
export const HISTORY_MODE_PARAM = `${HISTORY_FILTER_KEY}_mode`;

export type HistoryMode = (typeof MODES)[number];

/** Reads `history_mode` from the page's search params; anything else means "all". */
export function parseHistoryMode(
   raw: Record<string, string | string[] | undefined>,
): HistoryMode | undefined {
   const v = raw[HISTORY_MODE_PARAM];
   const value = Array.isArray(v) ? v[0] : v;

   return MODES.find((m) => m === value);
}

type Row = {
   _id: Types.ObjectId;
   mode: SessionRowDto['mode'];
   language: SessionRowDto['language'];
   durationSec: number;
   status: string;
   secondsUsed?: number | null;
   materialIds?: Types.ObjectId[];
   createdAt: Date;
   updatedAt: Date;
};

// The student's sessions, newest first, as an offset-paginated list for the History page.
// Search matches the title of the study material a session used. Ownership is in every query.
export async function listSessionsPage(
   userId: string,
   params: ListParams,
   path: string,
   { mode }: { mode?: HistoryMode } = {},
): Promise<Pagination<SessionRowDto>> {
   await connectDb();
   scheduleEvaluation(await cleanupSessions(userId));

   let materialFilter = {};

   if (params.search) {
      const materials = await Material.find({
         userId,
         title: { $regex: escapeRegex(params.search), $options: 'i' },
      })
         .select('_id')
         .lean();
      materialFilter = { materialIds: { $in: materials.map((m) => m._id) } };
   }
   const filter = { userId, ...(mode ? { mode } : {}), ...materialFilter };

   const total = await Session.countDocuments(filter);
   const { currentPage, lastPage, skip } = resolvePage(
      total,
      params.page,
      params.perPage,
   );

   const rows = (await Session.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip(skip)
      .limit(params.perPage)
      .lean()) as unknown as Row[];

   // Scores and material titles for the page only: one query each, not one per row.
   const materialIds = [
      ...new Set(rows.flatMap((s) => (s.materialIds ?? []).map(String))),
   ];
   const [reports, materials] = await Promise.all([
      Report.find({ userId, sessionId: { $in: rows.map((s) => s._id) } })
         .select('sessionId overallScore')
         .lean(),
      Material.find({ userId, _id: { $in: materialIds } })
         .select('title')
         .lean(),
   ]);
   const scoreBySession = new Map(
      reports.map((r) => [r.sessionId.toString(), r.overallScore]),
   );
   const titleById = new Map(materials.map((m) => [m._id.toString(), m.title]));

   const data: SessionRowDto[] = rows.map((s) => ({
      id: s._id.toString(),
      createdAt: s.createdAt.toISOString(),
      updatedAt: s.updatedAt.toISOString(),
      mode: s.mode,
      language: s.language,
      durationSec: s.durationSec,
      status: s.status,
      overallScore: scoreBySession.get(s._id.toString()) ?? null,
      secondsUsed: s.secondsUsed ?? null,
      materialTitles: (s.materialIds ?? [])
         .map((id) => titleById.get(id.toString()))
         .filter((t): t is string => Boolean(t)),
   }));

   return buildPagination({
      data,
      total,
      perPage: params.perPage,
      path,
      filterKey: HISTORY_FILTER_KEY,
      currentPage,
      lastPage,
      params,
   });
}
