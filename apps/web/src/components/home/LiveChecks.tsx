"use client";

import { RecentChecks } from "../RecentChecks";
import { useActivity } from "@/lib/queries";

export function LiveChecks() {
  const activity = useActivity(10);
  return (
    <RecentChecks
      items={activity.data}
      loading={activity.isPending}
      // A failed refresh keeps the rows already on screen.
      error={activity.isError && !activity.data}
      onRetry={() => activity.refetch()}
    />
  );
}
