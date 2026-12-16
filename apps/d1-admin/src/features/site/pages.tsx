// What draws each website section, by its address there (src/lib/areas.ts).

import type { ReactElement } from "react";
import { Watch, WhatsOn } from "@/features/church/Church";
import { Hero } from "@/features/store/Hero";
import { Orders } from "@/features/store/Orders";
import { Products } from "@/features/store/Products";
import { AuditLog, Help, Users } from "@/features/system/System";
import { Design } from "@/features/team/Design";
import { Applications, Checklists, Documents, HrOverview, Jobs, Leave, Reviews, Staff } from "@/features/team/Hr";
import { Announcements } from "@/features/website/Announcements";
import { Courses } from "@/features/website/Courses";
import { Analytics, Status } from "@/features/website/Health";
import { Links } from "@/features/website/Links";
import { Nfc, Redirects, Refresh, SongRequests, TalentShow } from "@/features/website/Lists";
import { Posts } from "@/features/website/Posts";
import { Sermons } from "@/features/website/Sermons";
import { Training } from "@/features/website/Training";

export const SITE_PAGE: Record<string, (p: { id?: string }) => ReactElement> = {
  "/sermons": Watch,
  "/whats-on": WhatsOn,
  "/admin/posts": Posts,
  "/admin/sermons": Sermons,
  "/admin/training": Training,
  "/admin/alpha": Courses,
  "/admin/popup": Announcements,
  "/admin/links": Links,
  "/admin/nfc": Nfc,
  "/admin/redirects": Redirects,
  "/admin/song-requests": SongRequests,
  "/admin/talent-show": TalentShow,
  "/admin/analytics": Analytics,
  "/admin/status": Status,
  "/admin/cache": Refresh,
  "/admin/store/orders": Orders,
  "/admin/store": Products,
  "/admin/store/hero": Hero,
  "/admin/design": Design,
  "/admin/hr": HrOverview,
  "/admin/hr/staff": Staff,
  "/admin/hr/leave": Leave,
  "/admin/hr/jobs": Jobs,
  "/admin/hr/applications": Applications,
  "/admin/hr/documents": Documents,
  "/admin/hr/reviews": Reviews,
  "/admin/hr/checklists": Checklists,
  "/admin/users": Users,
  "/admin/audit": AuditLog,
  "/admin/help": Help,
};
