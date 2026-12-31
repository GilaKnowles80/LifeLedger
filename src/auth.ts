import NextAuth from "next-auth";
import Resend from "next-auth/providers/resend";
import { NeonAuthAdapter } from "@/lib/neondatabase/auth-adapter";

export const { handlers, auth, signIn, signOut } = NextAuth({
  adapter: NeonAuthAdapter(),
  providers: [
    Resend({
      apiKey: process.env.RESEND_API_KEY,
      from: process.env.RESEND_FROM_EMAIL || "support@lifeledger.live",
    }),
  ],
  session: {
    strategy: "jwt",
  },
  callbacks: {
    jwt({ token, user }) {
      if (user?.id) {
        token.id = user.id;
      }
      return token;
    },
    session({ session, token }) {
      if (session.user) {
        const id = token.id ?? token.sub;
        if (id) {
          session.user.id = String(id);
        }
      }
      return session;
    },
  },
  pages: {
    signIn: "/login",
  },
});
