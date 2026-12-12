import { NextResponse, type NextRequest } from "next/server";
import { AUTH_COOKIE, authToken } from "@/lib/auth";

export async function middleware(request: NextRequest) {
  const password = process.env.APP_PASSWORD || "";
  if (!password) return NextResponse.next();

  const cookie = request.cookies.get(AUTH_COOKIE)?.value;
  if (cookie) {
    const expected = await authToken(password);
    if (cookie === expected) return NextResponse.next();
  }

  const url = request.nextUrl.clone();
  url.pathname = "/login";
  url.searchParams.set("next", request.nextUrl.pathname);
  return NextResponse.redirect(url);
}

export const config = {
  matcher: [
    "/((?!api/media|api/sources|api/login|api/health|login|_next/static|_next/image|favicon.ico|robots.txt).*)",
  ],
};
