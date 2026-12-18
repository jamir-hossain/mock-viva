import {
   model,
   models,
   Schema,
   type InferSchemaType,
   type Model,
} from 'mongoose';
import { MATERIAL_KINDS, SOURCE_TYPES } from '@/lib/constants';

const materialSchema = new Schema(
   {
      userId: {
         type: Schema.Types.ObjectId,
         ref: 'User',
         required: true,
         index: true,
      },
      title: { type: String, required: true, trim: true, maxlength: 120 },
      kind: { type: String, enum: MATERIAL_KINDS, default: 'notes' },
      sourceType: { type: String, enum: SOURCE_TYPES, required: true },
      originalFileName: { type: String },
      // About 200,000 characters at most, well under MongoDB's 16 MB document limit.
      text: { type: String, required: true, maxlength: 200_000 },
      sections: [
         {
            _id: false,
            heading: { type: String, default: '' },
            text: { type: String, required: true },
         },
      ],
      charCount: { type: Number, required: true },
   },
   { timestamps: true },
);
materialSchema.index({ userId: 1, createdAt: -1 });

export type MaterialDoc = InferSchemaType<typeof materialSchema>;
export const Material: Model<MaterialDoc> =
   models.Material ?? model<MaterialDoc>('Material', materialSchema);
