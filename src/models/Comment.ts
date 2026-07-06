import { Schema, Types } from "mongoose";

export interface IMedia {
  url: string;
  publicId: string;
}

export interface IComment {
  author: Types.ObjectId;
  content: string;
  createdAt: Date;
  media?: IMedia;
}

const MediaSchema = new Schema<IMedia>(
  {
    url: { type: String, required: true },
    publicId: { type: String, required: true },
  },
  { _id: false },
);

export const CommentSchema = new Schema<IComment>(
  {
    author: { type: Schema.Types.ObjectId, ref: "User", required: true },
    content: { type: String, required: true },
    createdAt: { type: Date, default: Date.now },
    media: { type: MediaSchema, required: false },
  },
  { _id: true },
);
