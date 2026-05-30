import NextAuth from "next-auth";
import Google from "next-auth/providers/google";

import { connectToDatabase } from "@/lib/db";
import { User } from "@/models/User";

/**
 * Auth.js (NextAuth v5) configuration.
 *
 * - Google sign-in only.
 * - JWT session strategy, so Mongoose stays the single database layer (no
 *   separate native-driver session adapter).
 * - On sign-in we upsert the user into MongoDB and carry their db id on the
 *   token/session so other server code can scope data to the user.
 *
 * Env (auto-read by Auth.js): AUTH_SECRET, AUTH_GOOGLE_ID, AUTH_GOOGLE_SECRET.
 */
export const { handlers, auth, signIn, signOut } = NextAuth({
  providers: [Google],
  session: { strategy: "jwt" },
  callbacks: {
    async jwt({ token, profile }) {
      // `profile` is only present on initial sign-in.
      if (profile?.email) {
        try {
          await connectToDatabase();
          const user = await User.findOneAndUpdate(
            { email: profile.email },
            {
              $set: {
                name: profile.name,
                image: (profile as { picture?: string }).picture,
              },
            },
            { upsert: true, new: true, setDefaultsOnInsert: true },
          );
          token.userId = user._id.toString();
        } catch (err) {
          console.error("[auth] failed to upsert user:", err);
        }
      }
      return token;
    },
    async session({ session, token }) {
      if (token.userId && session.user) {
        session.user.id = String(token.userId);
      }
      return session;
    },
  },
});
