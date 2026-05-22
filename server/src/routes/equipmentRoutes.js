import { Router } from "express";
import { getEquipment, createEquipment, updateEquipment, deleteEquipment } from "../controllers/equipmentController.js";
import { asyncHandler } from "../lib/asyncHandler.js";

const router = Router();

router.get("/", asyncHandler(getEquipment));
router.post("/", asyncHandler(createEquipment));
router.put("/:id", asyncHandler(updateEquipment));
router.delete("/:id", asyncHandler(deleteEquipment));

export default router;
