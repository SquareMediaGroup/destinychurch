// Android has no Apple Maps: cards there keep the address and their Maps button.
// The map itself is AddressMap.ios.tsx.

import type { ComponentType } from "react";

export type AddressMapProps = {
  address: string;
  /** Under the pin. */
  label: string;
  height: number;
};

export const AddressMap: ComponentType<AddressMapProps> | null = null;
