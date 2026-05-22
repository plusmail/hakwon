import { Router } from "express";
import { getCourses, createCourse, updateCourse, deleteCourse } from "../controllers/courseController.js";
import { asyncHandler } from "../lib/asyncHandler.js";

const router = Router();

router.get("/", asyncHandler(getCourses));
router.post("/", asyncHandler(createCourse));
router.put("/:id", asyncHandler(updateCourse));
router.delete("/:id", asyncHandler(deleteCourse));

export default router;
