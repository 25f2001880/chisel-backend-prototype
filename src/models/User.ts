import mongoose, { Document, Schema, Types } from "mongoose";

export interface IUser extends Document {
  username: string;
  password: string;
  projects: Types.ObjectId[];
}
//t6TqhsUfrxpD3Dqr

const UserSchema = new Schema<IUser>(
  {
    username: { type: String, required: true, unique: true },
    password: { type: String, required: true },
    projects: { type: [Schema.Types.ObjectId], ref: "Project", default: [] },
  },
  { timestamps: true },
);

export default mongoose.model<IUser>("User", UserSchema);
