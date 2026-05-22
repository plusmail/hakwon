import { Router } from "express";
import { getFacilities, createFacility, updateFacility, deleteFacility } from "../controllers/facilityController.js";
import { asyncHandler } from "../lib/asyncHandler.js";

const router = Router();

router.get("/", asyncHandler(getFacilities));
router.post("/", asyncHandler(createFacility));
router.put("/:id", asyncHandler(updateFacility));
router.delete("/:id", asyncHandler(deleteFacility));

export default router;
