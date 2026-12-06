import type { MetadataRoute } from "next";
import { isStaging } from "@/lib/environment";

export const dynamic = "force-dynamic";

export default function robots(): MetadataRoute.Robots {
  if (isStaging()) return { rules: [{ userAgent: "*", disallow: "/" }] };
  return { rules: [{ userAgent: "*", allow: "/", disallow: ["/admin", "/staff", "/api/"] }] };
}
