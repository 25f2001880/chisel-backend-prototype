import mongoose, { Document, Schema, Types } from 'mongoose'
import { CommentSchema, IComment, IMedia } from './Comment'

export interface IIssue extends Document {
  name: string
  description: string
  openedBy: Types.ObjectId
  comments: IComment[]
  media?: IMedia
}

const MediaSchema = new Schema<IMedia>(
  {
    url: { type: String, required: true },
    publicId: { type: String, required: true },
  },
  { _id: false }
)

const IssueSchema = new Schema<IIssue>(
  {
    name: { type: String, required: true },
    description: { type: String, required: true },
    openedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    comments: { type: [CommentSchema], default: [] },
    media: { type: MediaSchema, required: false },
  },
  { timestamps: true }
)

export default mongoose.model<IIssue>('Issue', IssueSchema)
