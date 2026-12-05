-- AlterTable
ALTER TABLE "Site" ADD COLUMN     "indexNowKey" TEXT;

-- AlterTable
ALTER TABLE "Keyword" DROP COLUMN "cpc",
DROP COLUMN "difficulty";

-- AlterTable
ALTER TABLE "RankCheck" DROP COLUMN "citedInAiOverview",
DROP COLUMN "hasAiOverview",
DROP COLUMN "hasFeaturedSnippet",
DROP COLUMN "ownsFeaturedSnippet",
ADD COLUMN     "clicks" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "impressions" INTEGER NOT NULL DEFAULT 0,
ALTER COLUMN "position" SET DATA TYPE DOUBLE PRECISION;

