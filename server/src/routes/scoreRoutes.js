import { Router } from "express";
import { getScores, upsertScore } from "../controllers/scoreController.js";
import { asyncHandler } from "../lib/asyncHandler.js";

const router = Router();

router.get("/", asyncHandler(getScores));
router.put("/:traineeId/:roundNum", asyncHandler(upsertScore));

export default router;
