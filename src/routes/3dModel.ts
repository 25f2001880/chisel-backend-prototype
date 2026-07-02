import { Router, Request, Response } from "express";
import { authenticate } from "../middleware/auth";

const router = Router();

router.use(authenticate);

router.post("/convert", async (req: Request, res: Response): Promise<void> => {
  res.status(500).json({ message: "route hit " });
  return;
});
export default router;
