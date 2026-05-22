import { Router } from "express";
import {
  getTrainees, getTrainee, createTrainee, updateTrainee, deleteTrainee,
} from "../controllers/traineeController.js";
import { asyncHandler } from "../lib/asyncHandler.js";

const router = Router();

router.get("/", asyncHandler(getTrainees));
router.get("/:id", asyncHandler(getTrainee));
router.post("/", asyncHandler(createTrainee));
router.put("/:id", asyncHandler(updateTrainee));
router.delete("/:id", asyncHandler(deleteTrainee));

export default router;
