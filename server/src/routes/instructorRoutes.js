import { Router } from "express";
import { getInstructors, createInstructor, updateInstructor, deleteInstructor } from "../controllers/instructorController.js";
import { asyncHandler } from "../lib/asyncHandler.js";

const router = Router();

router.get("/", asyncHandler(getInstructors));
router.post("/", asyncHandler(createInstructor));
router.put("/:id", asyncHandler(updateInstructor));
router.delete("/:id", asyncHandler(deleteInstructor));

export default router;
