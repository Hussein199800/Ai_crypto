CREATE TABLE "MarketIntelligenceReport" (
    "id" TEXT NOT NULL,
    "requestKey" TEXT NOT NULL,
    "origin" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "query" TEXT,
    "shariaOnly" BOOLEAN NOT NULL,
    "verdict" TEXT NOT NULL,
    "data" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "MarketIntelligenceReport_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "MarketIntelligenceReport_requestKey_key" ON "MarketIntelligenceReport"("requestKey");
CREATE INDEX "MarketIntelligenceReport_kind_shariaOnly_createdAt_idx" ON "MarketIntelligenceReport"("kind", "shariaOnly", "createdAt");
CREATE INDEX "MarketIntelligenceReport_createdAt_id_idx" ON "MarketIntelligenceReport"("createdAt", "id");
