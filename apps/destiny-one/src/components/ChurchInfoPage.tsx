// The frame for the pages about the church itself (ministries, the team,
// visiting, courses): they all come from one answer, GET /one/church-info.

import type { ReactNode } from "react";
import type { D1ChurchInfo } from "@destiny/shared";
import { ChurchPage } from "@/components/ChurchParts";
import { ErrorState, SkeletonRows } from "@/components/ui";
import { useChurchInfo } from "@/lib/queries";
import { errorMessage } from "@/state/session";

export function ChurchInfoPage({ title, lead, children }: { title: string; lead?: string; children: (info: D1ChurchInfo) => ReactNode }) {
  const { data, error, refetch } = useChurchInfo();
  return (
    <ChurchPage title={title} lead={lead} refresh={() => refetch()}>
      {data ? children(data) : error ? <ErrorState message={errorMessage(error)} onRetry={() => void refetch()} /> : <SkeletonRows count={5} avatar={56} />}
    </ChurchPage>
  );
}
