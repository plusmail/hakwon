import { Router } from "express";
import {
  getExamQuestions,
  saveAnswers,
  submitAnswers,
  getSubmissions,
  scoreAnswer,
} from "../controllers/examController.js";

const router = Router();

router.get("/exam/:subjectId", getExamQuestions);
router.put("/exam/:subjectId/answers", saveAnswers);
router.post("/exam/:subjectId/submit", submitAnswers);
router.get("/exam/:subjectId/submissions", getSubmissions);
router.put("/exam/answers/:answerId/score", scoreAnswer);

export default router;
