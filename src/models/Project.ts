import mongoose, { Document, Schema, Types } from "mongoose";
import { IMedia } from "./Comment";

export interface IProject extends Document {
  projectName: string;
  owner: Types.ObjectId;
  workers: Types.ObjectId[];
  issues: Types.ObjectId[];
  media?: IMedia;
}

const MediaSchema = new Schema<IMedia>(
  {
    url: { type: String, required: true },
    publicId: { type: String, required: true },
  },
  { _id: false },
);

const ProjectSchema = new Schema<IProject>(
  {
    projectName: { type: String, required: true, unique: true },
    owner: { type: Schema.Types.ObjectId, ref: "User", required: true },
    workers: { type: [Schema.Types.ObjectId], ref: "User", default: [] },
    issues: { type: [Schema.Types.ObjectId], ref: "Issue", default: [] },
    media: { type: MediaSchema, required: false },
  },
  { timestamps: true },
);

export default mongoose.model<IProject>("Project", ProjectSchema);
