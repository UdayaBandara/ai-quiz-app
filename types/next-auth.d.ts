import type { DefaultSession } from "next-auth";

/** Add our MongoDB user id onto the session + JWT. */
declare module "next-auth" {
  interface Session {
    user: {
      id?: string;
    } & DefaultSession["user"];
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    userId?: string;
  }
}
