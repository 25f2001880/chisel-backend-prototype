import mongoose, { Document, Schema, Types } from 'mongoose'
import { CommentSchema, IComment } from './Comment'

export interface IIssue extends Document {
  name: string
  description: string
  status: 'open' | 'in_progress' | 'resolved'
  priority: 'low' | 'medium' | 'high'
  openedBy: Types.ObjectId
  assignedTo?: Types.ObjectId
  position?: { x: number; z: number }
  comments: IComment[]
}

const IssueSchema = new Schema<IIssue>(
  {
    name: { type: String, required: true },
    description: { type: String, required: true },
    status: {
      type: String,
      enum: ['open', 'in_progress', 'resolved'],
      default: 'open',
    },
    priority: {
      type: String,
      enum: ['low', 'medium', 'high'],
      default: 'medium',
    },
    openedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    assignedTo: { type: Schema.Types.ObjectId, ref: 'User', required: false },
    position: {
      x: { type: Number, required: false },
      z: { type: Number, required: false },
    },
    comments: { type: [CommentSchema], default: [] },
  },
  { timestamps: true }
)

export default mongoose.model<IIssue>('Issue', IssueSchema)
