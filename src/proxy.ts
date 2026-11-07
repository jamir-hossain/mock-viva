import NextAuth from "next-auth";
import { NextResponse } from "next/server";
import { authConfig } from "@/lib/auth.config";

const { auth } = NextAuth(authConfig);

// Optimistic redirect only. Real checks happen in requireUser()/requireAdmin(),
// because the proxy sees the JWT, not the database.
export const proxy = auth((req) => {
  const { nextUrl } = req;
  if (!req.auth) {
    const login = new URL("/login", nextUrl);
    login.searchParams.set("callbackUrl", nextUrl.pathname);
    return NextResponse.redirect(login);
  }
  if (nextUrl.pathname.startsWith("/admin") && req.auth.user.role !== "admin") {
    return NextResponse.redirect(new URL("/dashboard", nextUrl));
  }
});

// Page paths of the (app) and (admin) route groups; API routes check for themselves.
export const config = {
  matcher: [
    "/dashboard/:path*",
    "/materials/:path*",
    "/sessions/:path*",
    "/history/:path*",
    "/admin/:path*",
  ],
};
