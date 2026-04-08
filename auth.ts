import bcrypt from "bcryptjs";
import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import HuggingFace from "next-auth/providers/huggingface";
import { PrismaAdapter } from "@auth/prisma-adapter";
import type { UserRole } from "@prisma/client";
import { prisma } from "@/lib/db";

const huggingFaceEnabled = Boolean(
  process.env.HUGGINGFACE_CLIENT_ID && process.env.HUGGINGFACE_CLIENT_SECRET
);
const defaultUserRole: UserRole = "USER";

export const { handlers, auth, signIn, signOut } = NextAuth({
  adapter: PrismaAdapter(prisma),
  session: {
    strategy: "jwt",
  },
  secret: process.env.AUTH_SECRET || process.env.APP_SECRET,
  trustHost: true,
  pages: {
    signIn: "/login",
  },
  providers: [
    Credentials({
      name: "Email and Password",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      authorize: async (credentials) => {
        const email =
          typeof credentials?.email === "string"
            ? credentials.email.trim().toLowerCase()
            : "";
        const password =
          typeof credentials?.password === "string"
            ? credentials.password
            : "";

        if (!email || !password) {
          return null;
        }

        const user = await prisma.user.findUnique({
          where: { email },
        });

        if (!user?.passwordHash) {
          return null;
        }

        const isValid = await bcrypt.compare(password, user.passwordHash);

        if (!isValid) {
          return null;
        }

        return {
          id: user.id,
          email: user.email,
          name: user.name,
          image: user.image,
          role: user.role,
        };
      },
    }),
    ...(huggingFaceEnabled
      ? [
          HuggingFace({
            clientId: process.env.HUGGINGFACE_CLIENT_ID!,
            clientSecret: process.env.HUGGINGFACE_CLIENT_SECRET!,
            authorization: {
              params: {
                scope: "openid profile email",
              },
            },
            allowDangerousEmailAccountLinking: true,
          }),
        ]
      : []),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user?.id) {
        token.sub = user.id;
      }
      if (user && "role" in user) {
        token.role = (user.role as UserRole | undefined) ?? defaultUserRole;
      }

      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        if (token.sub) {
          session.user.id = token.sub;
        }
        session.user.role = (token.role as UserRole | undefined) ?? defaultUserRole;
      }

      return session;
    },
    async signIn({ user, account, profile }) {
      if (account?.provider === "huggingface") {
        const email =
          user.email ||
          (profile && typeof profile === "object" && "email" in profile
            ? String(profile.email || "")
            : "");

        return Boolean(email);
      }

      return true;
    },
  },
});
