import { Schema, model, Document, Types } from 'mongoose';

export const TICKET_TYPES = ['contact', 'support'] as const;
export type TicketType = (typeof TICKET_TYPES)[number];

export const TICKET_STATUSES = ['Open', 'InProgress', 'Resolved', 'Reopened'] as const;
export type TicketStatus = (typeof TICKET_STATUSES)[number];

export interface ITicketReply {
  _id?: Types.ObjectId;
  authorId: Types.ObjectId | null;
  authorName: string;
  authorRole: string;
  message: string;
  createdAt: Date;
}

export interface ITicket extends Document {
  _id: Types.ObjectId;
  reference: string;
  type: TicketType;
  userId: Types.ObjectId | null;
  name: string;
  email: string;
  subject: string;
  message: string;
  status: TicketStatus;
  assignedTo: Types.ObjectId | null;
  replies: ITicketReply[];
  resolvedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const replySchema = new Schema<ITicketReply>(
  {
    authorId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    authorName: { type: String, required: true, trim: true },
    authorRole: { type: String, required: true, trim: true },
    message: { type: String, required: true, trim: true, maxlength: 4000 },
    createdAt: { type: Date, default: () => new Date() },
  },
  { _id: true }
);

const ticketSchema = new Schema<ITicket>(
  {
    reference: { type: String, required: true, trim: true },
    type: { type: String, enum: TICKET_TYPES, default: 'support', required: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', default: null, index: true },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    email: { type: String, required: true, trim: true, lowercase: true, maxlength: 254 },
    subject: { type: String, required: true, trim: true, maxlength: 200 },
    message: { type: String, required: true, trim: true, maxlength: 5000 },
    status: { type: String, enum: TICKET_STATUSES, default: 'Open', required: true, index: true },
    assignedTo: { type: Schema.Types.ObjectId, ref: 'User', default: null, index: true },
    replies: { type: [replySchema], default: [] },
    resolvedAt: { type: Date, default: null },
  },
  {
    timestamps: true,
    collection: 'tickets',
    toJSON: {
      transform(_doc, ret) {
        const { _id, __v, ...rest } = ret;
        void __v;
        return { id: String(_id), ...rest };
      },
    },
  }
);

ticketSchema.index({ reference: 1 }, { unique: true });

export const TicketModel = model<ITicket>('Ticket', ticketSchema);
