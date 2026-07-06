import mongoose, { Document, Schema, Types } from "mongoose";

export interface IWorkerRole {
  worker: Types.ObjectId;
  role: string;
}

export interface IProject extends Document {
  projectName: string;
  headOfConstruction: Types.ObjectId;
  workers: IWorkerRole[];
  issues: Types.ObjectId[];
  map_3d?: Record<string, unknown>;
}

const WorkerRoleSchema = new Schema<IWorkerRole>(
  {
    worker: { type: Schema.Types.ObjectId, ref: "User", required: true },
    role: { type: String, required: true },
  },
  { _id: false },
);

const ProjectSchema = new Schema<IProject>(
  {
    projectName: { type: String, required: true, unique: true },
    headOfConstruction: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    workers: { type: [WorkerRoleSchema], default: [] },
    issues: { type: [Schema.Types.ObjectId], ref: "Issue", default: [] },
    map_3d: { type: Schema.Types.Mixed, required: false },
  },
  { timestamps: true },
);

export default mongoose.model<IProject>("Project", ProjectSchema);
