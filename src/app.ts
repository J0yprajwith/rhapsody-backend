import { config, missingConfig } from "./config.js";
import { createApp } from "./create-app.js";
import { connectDB } from "./db.js";

const missing = missingConfig();
if (missing.length > 0)
  console.warn(`Missing settings: ${missing.join(", ")}. See .env.example.`);

try {
  await connectDB();
  createApp().listen(config.port, () => {
    console.log(`Rhapsody API is running on http://localhost:${config.port}`);
  });
} catch (error) {
  console.error("Could not start:", error);
  process.exit(1);
}
