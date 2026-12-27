// See GlassHeader.tsx. Check `liquidGlass` before drawing it: on iOS before 26 it's empty.

import { requireNativeView } from "expo";
import type { ComponentType } from "react";
import type { GlassHeaderProps } from "./GlassHeader";

export const GlassHeader: ComponentType<GlassHeaderProps> | null = requireNativeView<GlassHeaderProps>("GlassHeader");
