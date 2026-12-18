import type { MaterialDoc } from '@/models/material';

type MaterialLike = MaterialDoc & { _id: { toString(): string } };

export const toMaterialDto = (m: MaterialLike) => ({
   id: m._id.toString(),
   title: m.title,
   kind: m.kind,
   charCount: m.charCount,
   text: m.text,
   sections: m.sections.map((s) => ({ heading: s.heading, text: s.text })),
});
export type MaterialDto = ReturnType<typeof toMaterialDto>;

// The create response lists headings only, not the section text.
export const toCreatedMaterialDto = (m: MaterialLike) => ({
   id: m._id.toString(),
   title: m.title,
   kind: m.kind,
   charCount: m.charCount,
   sections: m.sections.map((s) => ({ heading: s.heading })),
});

type MaterialSummaryLike = Pick<MaterialDoc, 'title' | 'kind' | 'charCount'> & {
   _id: { toString(): string };
   createdAt: Date;
};

export const toMaterialSummaryDto = (m: MaterialSummaryLike) => ({
   id: m._id.toString(),
   title: m.title,
   kind: m.kind,
   charCount: m.charCount,
   createdAt: m.createdAt,
});
