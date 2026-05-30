import { handlers } from "@/auth";

// Auth.js handlers. Node runtime because the sign-in callback touches Mongoose.
export const runtime = "nodejs";

export const { GET, POST } = handlers;
