// Find a Connect Group: ChurchSuite's small groups. Tap one for its page, where
// you can ask to join.

import { ChurchPage } from "@/components/ChurchParts";
import { ConnectGroupList } from "@/components/ConnectGroupList";
import { useConnectGroups } from "@/lib/queries";

export default function ConnectGroups() {
  const { refetch } = useConnectGroups();
  return (
    <ChurchPage title="Connect Groups" lead="Small groups meeting through the week, to make friends and grow in faith together." refresh={() => refetch()}>
      <ConnectGroupList />
    </ChurchPage>
  );
}
