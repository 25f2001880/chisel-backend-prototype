import express from "express";
import mongoose from "mongoose";
import cors from "cors";
import dotenv from "dotenv";
import authRoutes from "./src/routes/auth";
import model3D from "./src/routes/3dModel";
import projectRoutes from "./src/routes/project";
dotenv.config();

const app = express();
const MONGO_URI = process.env.MONGO_PROD_URI;
if (!MONGO_URI) {
  throw new Error("MONGO_PROD_URI is not defined");
}

app.use(cors());
app.use(express.json());

let cachedDb: typeof mongoose | null = null;
async function ensureDbConnected() {
  if (cachedDb) return;
  cachedDb = await mongoose.connect(MONGO_URI!);
}

app.use(async (_req, _res, next) => {
  try {
    await ensureDbConnected();
    next();
  } catch (err) {
    next(err);
  }
});

app.use("/api", authRoutes);
app.use("/api", projectRoutes);
app.use("/convert_3d", model3D);

const PORT = process.env.PORT || 3000;
if (process.env.NODE_ENV !== "production") {
  ensureDbConnected().then(() => {
    app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
  });
}

export default app;
