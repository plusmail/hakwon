import express from "express";
import cors from "cors";
import { fileURLToPath } from "url";
import path from "path";
const __dirname = path.dirname(fileURLToPath(import.meta.url));

import traineeRoutes from "./routes/traineeRoutes.js";
import courseRoutes from "./routes/courseRoutes.js";
import subjectRoutes from "./routes/subjectRoutes.js";
import retestRoutes from "./routes/retestRoutes.js";
import instructorRoutes from "./routes/instructorRoutes.js";
import facilityRoutes from "./routes/facilityRoutes.js";
import equipmentRoutes from "./routes/equipmentRoutes.js";
import textbookRoutes from "./routes/textbookRoutes.js";
import scoreRoutes from "./routes/scoreRoutes.js";
import settingsRoutes from "./routes/settingsRoutes.js";
import ncsRoutes from "./routes/ncsRoutes.js";
import hrdnetRoutes from "./routes/hrdnetRoutes.js";
import chatRoutes from "./routes/chatRoutes.js";
import uploadRoutes from "./routes/uploadRoutes.js";
import examRoutes from "./routes/examRoutes.js";

const app = express();

app.use(cors());
app.use(express.json());
app.use("/uploads", express.static(path.join(__dirname, "../../uploads")));

app.get("/api/health", (_, res) => res.json({ ok: true }));

app.use("/api/trainees", traineeRoutes);
app.use("/api/courses", courseRoutes);
app.use("/api/subjects", subjectRoutes);
app.use("/api/retests", retestRoutes);
app.use("/api/instructors", instructorRoutes);
app.use("/api/facilities", facilityRoutes);
app.use("/api/equipment", equipmentRoutes);
app.use("/api/textbooks", textbookRoutes);
app.use("/api/scores", scoreRoutes);
app.use("/api/settings", settingsRoutes);
app.use("/api", ncsRoutes);
app.use("/api", hrdnetRoutes);
app.use("/api", chatRoutes);
app.use("/api", uploadRoutes);
app.use("/api", examRoutes);

/* 전역 에러 핸들러 */
app.use((err, req, res, _next) => {
  console.error(err.message);
  res.status(500).json({ message: err.message });
});

export default app;
