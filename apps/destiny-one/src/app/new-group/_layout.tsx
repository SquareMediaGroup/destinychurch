// New group is one sheet. Add people is a page inside it, so Back goes back a
// page rather than closing a second sheet.

import { Stack } from "expo-router";
import { useTheme } from "@/theme/tokens";

export default function NewGroupLayout() {
  const t = useTheme();
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: t.grouped } }} />;
}
