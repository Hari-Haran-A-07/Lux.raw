import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { aggregateMeshHealth } from "@/lib/polyglot/health-checker";

export const dynamic = "force-dynamic";

interface CheckStatus {
  status: "UP" | "DEGRADED" | "DOWN";
  latencyMs: number;
  detail?: string;
}

/**
 * Liveness & readiness probe for Lux.raw web and polyglot orchestration services.
 */
export async function GET() {
  const startedAt = Date.now();

  const dbCheck: CheckStatus = { status: "UP", latencyMs: 0 };
  const dbStart = Date.now();
  try {
    await prisma.$queryRaw`SELECT 1`;
    dbCheck.latencyMs = Date.now() - dbStart;
  } catch (error) {
    dbCheck.status = "DOWN";
    dbCheck.latencyMs = Date.now() - dbStart;
    dbCheck.detail = error instanceof Error ? error.message : "Database probe failed";
  }

  const meshCheck: CheckStatus = { status: "UP", latencyMs: 0 };
  const meshStart = Date.now();
  let activeEngines = 0;
  let totalEngines = 0;
  try {
    const meshReport = await aggregateMeshHealth();
    activeEngines = meshReport.activeEngines;
    totalEngines = meshReport.totalEngines;
    meshCheck.latencyMs = Date.now() - meshStart;
    meshCheck.status = meshReport.overallStatus === "HEALTHY" ? "UP" : "DEGRADED";
    meshCheck.detail = `${activeEngines}/${totalEngines} engines active`;
  } catch (error) {
    meshCheck.status = "DEGRADED";
    meshCheck.latencyMs = Date.now() - meshStart;
    meshCheck.detail = error instanceof Error ? error.message : "Mesh probe failed";
  }

  const isHealthy = dbCheck.status === "UP";
  const overallStatus = !isHealthy
    ? "UNHEALTHY"
    : meshCheck.status === "UP"
      ? "HEALTHY"
      : "DEGRADED";

  return NextResponse.json(
    {
      service: "lux-raw-maison",
      status: overallStatus,
      timestamp: new Date().toISOString(),
      uptimeSeconds: Math.round(process.uptime()),
      runtime: {
        nodeVersion: process.version,
        environment: process.env.NODE_ENV || "development",
      },
      checks: {
        database: dbCheck,
        polyglotMesh: meshCheck,
      },
      totalCheckDurationMs: Date.now() - startedAt,
    },
    {
      status: isHealthy ? 200 : 503,
      headers: {
        "Cache-Control": "no-store, max-age=0",
      },
    }
  );
}
